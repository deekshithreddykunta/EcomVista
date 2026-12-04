
import prisma from "../config/prisma.js";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const hasValidOptionalNote = (note) =>
  note === undefined || note === null ||
  (typeof note === "string" && note.length <= 500);

const canManageInventory = (membership) =>
  membership.roles.includes("OWNER") ||
  membership.roles.includes("INVENTORY_MANAGER");

// STOCK IN
export const stockIn = async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ success: false, message: "A valid stock request body is required." });
    }

    const { productId, quantity, note } = req.body;

    if (typeof productId !== "string" || !productId.trim() || productId.length > 128 || !hasValidOptionalNote(note)) {
      return res.status(400).json({ success: false, message: "Product ID and a valid text note are required." });
    }

    if (!productId || !Number.isInteger(quantity) || quantity <= 0 || quantity > 2147483647) {
      return res.status(400).json({
        success: false,
        message: "Product ID and a positive whole-number quantity are required."
      });
    }

    if (!canManageInventory(req.membership)) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage inventory."
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: {
          id: productId,
          businessId: req.businessId,
          isActive: true
        }
      });

      if (!product) throw new Error("PRODUCT_NOT_FOUND");

      // Conditional update prevents the database integer stock limit being exceeded,
      // including when multiple stock-in requests run concurrently.
      const update = await tx.product.updateMany({
        where: {
          id: product.id,
          businessId: req.businessId,
          isActive: true,
          stockQuantity: { lte: 2147483647 - quantity }
        },
        data: { stockQuantity: { increment: quantity } }
      });

      if (update.count === 0) throw new Error("STOCK_LIMIT_EXCEEDED");

      const updatedProduct = await tx.product.findUnique({
        where: { id: product.id }
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          businessId: req.businessId,
          productId: product.id,
          type: "STOCK_IN",
          quantity,
          note: note?.trim() || "Stock received"
        }
      });

      return { product: updatedProduct, movement };
    });

    return res.status(201).json({
      success: true,
      message: "Stock added successfully.",
      ...result
    });
  } catch (error) {
    if (error.message === "PRODUCT_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Product not found."
      });
    }

    if (error.message === "STOCK_LIMIT_EXCEEDED") {
      return res.status(409).json({
        success: false,
        message: "Adding this quantity would exceed the maximum supported stock level."
      });
    }

    console.error("Stock in error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to add stock."
    });
  }
};

// STOCK OUT
export const stockOut = async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ success: false, message: "A valid stock request body is required." });
    }

    const { productId, quantity, note } = req.body;

    if (typeof productId !== "string" || !productId.trim() || productId.length > 128 || !hasValidOptionalNote(note)) {
      return res.status(400).json({ success: false, message: "Product ID and a valid text note are required." });
    }

    if (!productId || !Number.isInteger(quantity) || quantity <= 0 || quantity > 2147483647) {
      return res.status(400).json({
        success: false,
        message: "Product ID and a positive whole-number quantity are required."
      });
    }

    if (!canManageInventory(req.membership)) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage inventory."
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: {
          id: productId,
          businessId: req.businessId,
          isActive: true
        }
      });

      if (!product) throw new Error("PRODUCT_NOT_FOUND");

      // Conditional update prevents stock from becoming negative.
      const update = await tx.product.updateMany({
        where: {
          id: product.id,
          businessId: req.businessId,
          stockQuantity: { gte: quantity }
        },
        data: {
          stockQuantity: { decrement: quantity }
        }
      });

      if (update.count === 0) throw new Error("INSUFFICIENT_STOCK");

      const updatedProduct = await tx.product.findUnique({
        where: { id: product.id }
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          businessId: req.businessId,
          productId: product.id,
          type: "STOCK_OUT",
          quantity,
          note: note?.trim() || "Stock removed"
        }
      });

      return { product: updatedProduct, movement };
    });

    return res.status(201).json({
      success: true,
      message: "Stock removed successfully.",
      ...result
    });
  } catch (error) {
    if (error.message === "PRODUCT_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Product not found."
      });
    }

    if (error.message === "INSUFFICIENT_STOCK") {
      return res.status(400).json({
        success: false,
        message: "Insufficient stock available."
      });
    }

    console.error("Stock out error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove stock."
    });
  }
};

// STOCK ADJUSTMENT
export const adjustStock = async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ success: false, message: "A valid stock adjustment body is required." });
    }

    const { productId, newQuantity, note } = req.body;

    if (
      typeof productId !== "string" || !productId.trim() || productId.length > 128 ||
      !Number.isInteger(newQuantity) ||
      newQuantity < 0 || newQuantity > 2147483647 ||
      typeof note !== "string" || !note.trim() || note.length > 500
    ) {
      return res.status(400).json({
        success: false,
        message: "Product ID, a non-negative new quantity and adjustment note are required."
      });
    }

    if (!canManageInventory(req.membership)) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage inventory."
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: {
          id: productId,
          businessId: req.businessId,
          isActive: true
        }
      });

      if (!product) throw new Error("PRODUCT_NOT_FOUND");

      const difference = newQuantity - product.stockQuantity;

      if (difference === 0) {
        return { product, movement: null };
      }

      const updateResult = await tx.product.updateMany({
        where: {
          id: product.id,
          businessId: req.businessId,
          isActive: true,
          stockQuantity: product.stockQuantity
        },
        data: { stockQuantity: newQuantity }
      });

      if (updateResult.count === 0) {
        throw new Error("STOCK_UPDATE_CONFLICT");
      }

      const updatedProduct = await tx.product.findUnique({
        where: { id: product.id }
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          businessId: req.businessId,
          productId: product.id,
          type: "ADJUSTMENT",
          quantity: difference,
          note: note.trim()
        }
      });

      return { product: updatedProduct, movement };
    });

    return res.json({
      success: true,
      message: "Stock adjusted successfully.",
      ...result
    });
  } catch (error) {
    if (error.message === "PRODUCT_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Product not found."
      });
    }

    if (error.message === "STOCK_UPDATE_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Stock changed during this adjustment. Refresh the inventory and try again."
      });
    }

    console.error("Adjust stock error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to adjust stock."
    });
  }
};

// INVENTORY MOVEMENT HISTORY
export const getInventoryHistory = async (req, res) => {
  try {
    const { productId, type } = req.query;

    if (
      (productId !== undefined && (typeof productId !== "string" || !productId.trim())) ||
      (type !== undefined && (typeof type !== "string" || !["STOCK_IN", "STOCK_OUT", "ADJUSTMENT", "RETURN"].includes(type)))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory history filters."
      });
    }

    const where = {
      businessId: req.businessId
    };

    if (productId) where.productId = productId;

    if (type) {
      where.type = type;
    }

    const movements = await prisma.inventoryMovement.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true
          }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    return res.json({
      success: true,
      count: movements.length,
      movements
    });
  } catch (error) {
    console.error("Inventory history error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve inventory history."
    });
  }
};

// LOW STOCK PRODUCTS
export const getLowStockProducts = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: {
        businessId: req.businessId,
        isActive: true
      },
      orderBy: { stockQuantity: "asc" }
    });

    const lowStock = products.filter(
      (product) => product.stockQuantity <= product.reorderLevel
    );

    return res.json({
      success: true,
      count: lowStock.length,
      products: lowStock
    });
  } catch (error) {
    console.error("Low stock error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve low-stock products."
    });
  }
};

// INVENTORY SUMMARY
export const getInventorySummary = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: {
        businessId: req.businessId,
        isActive: true
      }
    });

    const summary = products.reduce(
      (result, product) => {
        const quantity = product.stockQuantity;
        const cost = Number(product.costPrice);

        result.totalProducts += 1;
        result.totalUnits += quantity;
        result.inventoryCostValue += quantity * cost;

        if (quantity === 0) result.outOfStockProducts += 1;
        else if (quantity <= product.reorderLevel) result.lowStockProducts += 1;

        return result;
      },
      {
        totalProducts: 0,
        totalUnits: 0,
        inventoryCostValue: 0,
        lowStockProducts: 0,
        outOfStockProducts: 0
      }
    );

    return res.json({
      success: true,
      summary
    });
  } catch (error) {
    console.error("Inventory summary error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve inventory summary."
    });
  }
};
