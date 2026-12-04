
import prisma from "../config/prisma.js";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isValidPrice = (value) => {
  if (typeof value === "string") {
    const text = value.trim();
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return false;
    return Number.isFinite(Number(text)) && Number(text) <= 9999999999.99;
  }

  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  return value >= 0 &&
    value <= 9999999999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
};

const isValidQuantity = (value) => {
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return false;
  if (typeof value !== "string" && typeof value !== "number") return false;

  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 && number <= 2147483647;
};

// Roles allowed to manage products
const MANAGE_ROLES = ["OWNER", "INVENTORY_MANAGER"];

// Check whether the user can manage products
const canManageProducts = (membership) =>
  membership.roles.includes("OWNER") ||
  membership.roles.includes("INVENTORY_MANAGER");

// CREATE PRODUCT
export const createProduct = async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "A valid product request body is required."
      });
    }

    const {
      sku,
      name,
      category,
      description,
      sellingPrice,
      costPrice,
      stockQuantity,
      reorderLevel
    } = req.body;

    if (
      typeof sku !== "string" || !sku.trim() ||
      typeof name !== "string" || !name.trim() ||
      sellingPrice === undefined || costPrice === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "SKU, name, selling price and cost price are required."
      });
    }

    if (!canManageProducts(req.membership)) {
      return res.status(403).json({
        success: false,
        message: "You cannot create products."
      });
    }

    if (
      (category !== undefined && category !== null && typeof category !== "string") ||
      (description !== undefined && description !== null && typeof description !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Category and description must be text."
      });
    }

    if (
      sku.trim().length > 100 ||
      name.trim().length > 200 ||
      (category != null && category.trim().length > 100) ||
      (description != null && description.trim().length > 2000) ||
      !isValidPrice(sellingPrice) ||
      !isValidPrice(costPrice) ||
      !isValidQuantity(stockQuantity ?? 0) ||
      !isValidQuantity(reorderLevel ?? 10)
    ) {
      return res.status(400).json({
        success: false,
        message: "Product fields contain invalid values or exceed permitted limits."
      });
    }

    const selling = Number(sellingPrice);
    const cost = Number(costPrice);
    const stock = Number(stockQuantity ?? 0);
    const reorder = Number(reorderLevel ?? 10);

    if (
      !Number.isFinite(selling) || selling < 0 ||
      !Number.isFinite(cost) || cost < 0 ||
      !Number.isInteger(stock) || stock < 0 ||
      !Number.isInteger(reorder) || reorder < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter valid non-negative prices and stock quantities."
      });
    }

    const product = await prisma.$transaction(async (tx) => {
      const createdProduct = await tx.product.create({
        data: {
          businessId: req.businessId,
          sku: sku.trim(),
          name: name.trim(),
          category: category?.trim() || null,
          description: description?.trim() || null,
          sellingPrice: selling,
          costPrice: cost,
          stockQuantity: stock,
          reorderLevel: reorder
        }
      });

      if (stock > 0) {
        await tx.inventoryMovement.create({
          data: {
            businessId: req.businessId,
            productId: createdProduct.id,
            type: "STOCK_IN",
            quantity: stock,
            note: "Opening stock when product was created"
          }
        });
      }

      return createdProduct;
    });

    return res.status(201).json({
      success: true,
      message: "Product created successfully.",
      product
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A product with this SKU already exists."
      });
    }

    console.error("Create product error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create product."
    });
  }
};

// GET ALL PRODUCTS
export const getProducts = async (req, res) => {
  try {
    const { search, category, stockStatus } = req.query;

    if (
      (search !== undefined && typeof search !== "string") ||
      (category !== undefined && typeof category !== "string") ||
      (stockStatus !== undefined && typeof stockStatus !== "string") ||
      (stockStatus !== undefined && !["", "low", "out", "available"].includes(stockStatus))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product search or filter parameters."
      });
    }

    const where = {
      businessId: req.businessId,
      isActive: true
    };

    if (search?.trim()) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } }
      ];
    }

    if (category?.trim()) {
      where.category = category.trim();
    }

    if (stockStatus === "out") {
      where.stockQuantity = 0;
    } else if (stockStatus === "available") {
      where.stockQuantity = { gt: 0 };
    }

    let products = await prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" }
    });

    if (stockStatus === "low") {
      products = products.filter(
        (product) => product.stockQuantity <= product.reorderLevel
      );
    }

    return res.json({
      success: true,
      count: products.length,
      products
    });
  } catch (error) {
    console.error("Get products error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve products."
    });
  }
};

// GET SINGLE PRODUCT
export const getProductById = async (req, res) => {
  try {
    const product = await prisma.product.findFirst({
      where: {
        id: req.params.productId,
        businessId: req.businessId,
        isActive: true
      }
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found."
      });
    }

    return res.json({ success: true, product });
  } catch (error) {
    console.error("Get product error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve product."
    });
  }
};

// UPDATE PRODUCT
export const updateProduct = async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "A valid product update body is required."
      });
    }

    if (!canManageProducts(req.membership)) {
      return res.status(403).json({
        success: false,
        message: "You cannot update products."
      });
    }

    const existing = await prisma.product.findFirst({
      where: {
        id: req.params.productId,
        businessId: req.businessId,
        isActive: true
      }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found."
      });
    }

    const allowedFields = [
      "sku", "name", "category", "description",
      "sellingPrice", "costPrice", "stockQuantity", "reorderLevel"
    ];

    const unsupportedFields = Object.keys(req.body).filter(
      (field) => !allowedFields.includes(field)
    );

    if (unsupportedFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Unsupported product update fields."
      });
    }

    const data = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) data[field] = req.body[field];
    }

    for (const field of ["sku", "name"]) {
      if (data[field] !== undefined &&
          (typeof data[field] !== "string" || !data[field].trim())) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${field}. A non-empty text value is required.`
        });
      }
    }

    for (const field of ["category", "description"]) {
      if (data[field] !== undefined &&
          data[field] !== null && typeof data[field] !== "string") {
        return res.status(400).json({
          success: false,
          message: `Invalid ${field}. It must be text or null.`
        });
      }
    }

    for (const field of ["sku", "name"]) {
      if (data[field] !== undefined) {
        data[field] = data[field].trim();
        if (!data[field]) {
          return res.status(400).json({
            success: false,
            message: `${field} cannot be empty.`
          });
        }
      }
    }

    if (
      (data.sku !== undefined && data.sku.trim().length > 100) ||
      (data.name !== undefined && data.name.trim().length > 200) ||
      (data.category != null && data.category.trim().length > 100) ||
      (data.description != null && data.description.trim().length > 2000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Product text fields exceed their permitted lengths."
      });
    }

    for (const field of ["sellingPrice", "costPrice"]) {
      if (data[field] !== undefined) {
        if (!isValidPrice(data[field])) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}.`
          });
        }
        data[field] = Number(data[field]);
        if (!Number.isFinite(data[field]) || data[field] < 0) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}.`
          });
        }
      }
    }

    for (const field of ["stockQuantity", "reorderLevel"]) {
      if (data[field] !== undefined) {
        if (!isValidQuantity(data[field])) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}.`
          });
        }
        data[field] = Number(data[field]);
        if (!Number.isInteger(data[field]) || data[field] < 0) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}.`
          });
        }
      }
    }

    if (data.category !== undefined) {
      data.category = data.category === null ? null : (data.category.trim() || null);
    }

    if (data.description !== undefined) {
      data.description = data.description === null ? null : (data.description.trim() || null);
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update."
      });
    }

    const stockWasProvided = data.stockQuantity !== undefined;
    const stockDifference = stockWasProvided
      ? data.stockQuantity - existing.stockQuantity
      : 0;

    const product = await prisma.$transaction(async (tx) => {
      if (stockWasProvided) {
        const updateResult = await tx.product.updateMany({
          where: {
            id: existing.id,
            businessId: req.businessId,
            isActive: true,
            stockQuantity: existing.stockQuantity
          },
          data
        });

        if (updateResult.count === 0) {
          throw new Error("STOCK_UPDATE_CONFLICT");
        }
      } else {
        await tx.product.update({
          where: { id: existing.id },
          data
        });
      }

      if (stockWasProvided && stockDifference !== 0) {
        await tx.inventoryMovement.create({
          data: {
            businessId: req.businessId,
            productId: existing.id,
            type: "ADJUSTMENT",
            quantity: stockDifference,
            note: "Stock quantity changed through product editing"
          }
        });
      }

      return tx.product.findUnique({
        where: { id: existing.id }
      });
    });

    return res.json({
      success: true,
      message: "Product updated successfully.",
      product
    });
  } catch (error) {
    if (error.message === "STOCK_UPDATE_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Stock changed during this update. Refresh the product and try again."
      });
    }

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A product with this SKU already exists."
      });
    }

    console.error("Update product error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update product."
    });
  }
};

// DELETE PRODUCT (SOFT DELETE)
export const deleteProduct = async (req, res) => {
  try {
    if (!canManageProducts(req.membership)) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete products."
      });
    }

    const existing = await prisma.product.findFirst({
      where: {
        id: req.params.productId,
        businessId: req.businessId,
        isActive: true
      }
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found."
      });
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: { isActive: false }
    });

    return res.json({
      success: true,
      message: "Product deleted successfully."
    });
  } catch (error) {
    console.error("Delete product error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete product."
    });
  }
};
