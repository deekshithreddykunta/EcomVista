
import prisma from "../config/prisma.js";
import { parseDatasetFile } from "../utils/datasetParser.js";
import { validateDataset } from "../utils/datasetValidator.js";
import { readDatasetFile } from "../utils/datasetStorage.js";

const IMPORT_TIMEOUT_MINUTES = 30;

const getImportTimeoutDate = () =>
  new Date(Date.now() - IMPORT_TIMEOUT_MINUTES * 60 * 1000);

// Import valid PRODUCTS rows into the Product table.
export const importProductsDataset = async (req, res) => {
  const businessId = req.businessId;
  const { datasetId } = req.params;

  let claimed = false;
  let transactionCommitted = false;
  let validRowCount = 0;
  let invalidRowCount = 0;
  let skippedRowCount = 0;

  try {
    const dataset = await prisma.dataset.findFirst({
      where: {
        id: datasetId,
        businessId
      },
      select: {
        id: true,
        businessId: true,
        datasetType: true,
        originalName: true,
        storagePath: true,
        status: true,
        importStatus: true
      }
    });

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: "Dataset not found."
      });
    }

    if (dataset.datasetType !== "PRODUCTS") {
      return res.status(400).json({
        success: false,
        message: "Only PRODUCTS datasets can currently be imported."
      });
    }

    if (dataset.status !== "COMPLETED") {
      return res.status(400).json({
        success: false,
        message: "Only successfully validated datasets can be imported."
      });
    }

    if (!dataset.storagePath) {
      return res.status(400).json({
        success: false,
        message: "The original dataset file is unavailable."
      });
    }

    if (dataset.importStatus === "COMPLETED") {
      return res.status(409).json({
        success: false,
        message: "This dataset has already been imported."
      });
    }

    // Recover an import abandoned for more than 30 minutes.
    if (dataset.importStatus === "PROCESSING") {
      const recovery = await prisma.dataset.updateMany({
        where: {
          id: datasetId,
          businessId,
          importStatus: "PROCESSING",
          importStartedAt: {
            lt: getImportTimeoutDate()
          }
        },
        data: {
          importStatus: "FAILED",
          importStartedAt: null
        }
      });

      if (recovery.count !== 1) {
        return res.status(409).json({
          success: false,
          message: "This dataset is already being imported."
        });
      }
    }

    // Atomically claim the dataset to prevent concurrent imports.
    const claim = await prisma.dataset.updateMany({
      where: {
        id: datasetId,
        businessId,
        status: "COMPLETED",
        importStatus: {
          in: ["PENDING", "FAILED"]
        }
      },
      data: {
        importStatus: "PROCESSING",
        importStartedAt: new Date(),
        importedRows: 0,
        skippedRows: 0,
        failedRows: 0,
        importedAt: null
      }
    });

    if (claim.count !== 1) {
      return res.status(409).json({
        success: false,
        message: "The dataset cannot be imported in its current state."
      });
    }

    claimed = true;

    // Read the privately stored original file.
    const buffer = await readDatasetFile(dataset.storagePath);

    const parsedData = await parseDatasetFile({
      buffer,
      originalname: dataset.originalName,
      datasetType: dataset.datasetType
    });

    // Revalidate the original file before importing.
    const validationResult = validateDataset({
      datasetType: "PRODUCTS",
      headers: parsedData.headers,
      rows: parsedData.rows
    });

    invalidRowCount = validationResult.invalidRows;

    const invalidRowNumbers = new Set(
      validationResult.issues
        .filter((issue) => issue.rowNumber !== null)
        .map((issue) => issue.rowNumber)
    );

    const hasHeaderErrors = validationResult.issues.some(
      (issue) => issue.rowNumber === null
    );

    const validRows = hasHeaderErrors
      ? []
      : parsedData.rows.filter(
          (row) => !invalidRowNumbers.has(row.rowNumber)
        );

    // Find existing SKUs for this business.
    const existingProducts = await prisma.product.findMany({
      where: {
        businessId
      },
      select: {
        sku: true
      }
    });

    const existingSkus = new Set(
      existingProducts.map((product) =>
        product.sku.trim().toLowerCase()
      )
    );

    // Never overwrite an existing product.
    const newProducts = validRows
      .filter((row) => {
        const sku = String(row.data.sku).trim().toLowerCase();
        return !existingSkus.has(sku);
      })
      .map((row) => ({
        businessId,
        sku: String(row.data.sku).trim(),
        name: String(row.data.name).trim(),
        category: String(row.data.category).trim(),
        sellingPrice: Number(row.data.selling_price),
        costPrice: Number(row.data.cost_price),
        stockQuantity: Number(row.data.stock_quantity),
        reorderLevel: Number(row.data.reorder_level)
      }));

    validRowCount = newProducts.length;

    skippedRowCount =
      invalidRowCount + (validRows.length - newProducts.length);

    // Insert products, record opening stock and update import tracking together.
    const result = await prisma.$transaction(async (tx) => {
      const insertedProducts = newProducts.length > 0
        ? await tx.product.createManyAndReturn({
            data: newProducts,
            skipDuplicates: true,
            select: {
              id: true,
              stockQuantity: true
            }
          })
        : [];

      // Record opening stock only for products actually inserted.
      const openingStockMovements = insertedProducts
        .filter((product) => product.stockQuantity > 0)
        .map((product) => ({
          businessId,
          productId: product.id,
          type: "STOCK_IN",
          quantity: product.stockQuantity,
          note: `Opening stock imported from dataset: ${dataset.originalName}`
        }));

      if (openingStockMovements.length > 0) {
        await tx.inventoryMovement.createMany({
          data: openingStockMovements
        });
      }

      const importedRows = insertedProducts.length;

      const skippedRows =
        skippedRowCount + (newProducts.length - importedRows);

      const updatedDataset = await tx.dataset.update({
        where: {
          id: datasetId
        },
        data: {
          importStatus: "COMPLETED",
          importStartedAt: null,
          importedRows,
          skippedRows,
          failedRows: 0,
          importedAt: new Date()
        },
        select: {
          id: true,
          datasetType: true,
          importStatus: true,
          importedRows: true,
          skippedRows: true,
          failedRows: true,
          importedAt: true
        }
      });

      return {
        updatedDataset,
        importedRows,
        skippedRows
      };
    });
    transactionCommitted = true;

    return res.status(200).json({
      success: true,
      message: "Products imported successfully.",
      dataset: result.updatedDataset,
      importSummary: {
        totalRows: validationResult.totalRows,
        importedRows: result.importedRows,
        skippedRows: result.skippedRows,
        failedRows: 0
      }
    });
  } catch (error) {
    console.error("Products dataset import error:", error);

    if (claimed && !transactionCommitted) {
      try {
        await prisma.dataset.updateMany({
          where: {
            id: datasetId,
            businessId,
            importStatus: "PROCESSING"
          },
          data: {
            importStatus: "FAILED",
            importStartedAt: null,
            failedRows: validRowCount,
            skippedRows: skippedRowCount
          }
        });
      } catch (updateError) {
        console.error(
          "Unable to update failed import status:",
          updateError
        );
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to import the PRODUCTS dataset."
    });
  }
};

// Maximum Decimal(12,2) value represented in paise.
const SALES_MAX_CENTS = 999999999999;

// Convert a monetary value into integer paise.
const toSalesCents = (value) => {
  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return null;
  }

  const cents = Math.round(number * 100);

  if (
    !Number.isSafeInteger(cents) ||
    cents > SALES_MAX_CENTS ||
    Math.abs(number * 100 - cents) > 0.000001
  ) {
    return null;
  }

  return cents;
};

// Convert a validated date value into a JavaScript Date.
const toSalesDate = (value) => {
  const date = value instanceof Date
    ? new Date(value.getTime())
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

// Compare calendar dates instead of exact timestamps.
const getSalesDateKey = (value) => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }

  const text = String(value ?? "").trim();
  const isoMatch = text.match(/^(\d{4}-\d{2}-\d{2})/);

  if (isoMatch) {
    return isoMatch[1];
  }

  const date = toSalesDate(value);

  return date
    ? date.toISOString().slice(0, 10)
    : null;
};

// Import historical SALES rows as completed orders.
// This importer never changes current inventory.
export const importSalesDataset = async (req, res) => {
  const businessId = req.businessId;
  const { datasetId } = req.params;

  let claimed = false;
  let transactionCommitted = false;
  let attemptedRowCount = 0;
  let skippedRowCount = 0;
  let totalRowCount = 0;

  try {
    const dataset = await prisma.dataset.findFirst({
      where: {
        id: datasetId,
        businessId
      },
      select: {
        id: true,
        businessId: true,
        datasetType: true,
        originalName: true,
        storagePath: true,
        status: true,
        importStatus: true
      }
    });

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: "Dataset not found."
      });
    }

    if (dataset.datasetType !== "SALES") {
      return res.status(400).json({
        success: false,
        message: "Only SALES datasets can be imported using this endpoint."
      });
    }

    if (dataset.status !== "COMPLETED") {
      return res.status(400).json({
        success: false,
        message: "Only successfully validated datasets can be imported."
      });
    }

    if (!dataset.storagePath) {
      return res.status(400).json({
        success: false,
        message: "The original dataset file is unavailable."
      });
    }

    if (dataset.importStatus === "COMPLETED") {
      return res.status(409).json({
        success: false,
        message: "This dataset has already been imported."
      });
    }

    // Recover an import abandoned for more than 30 minutes.
    if (dataset.importStatus === "PROCESSING") {
      const recovery = await prisma.dataset.updateMany({
        where: {
          id: datasetId,
          businessId,
          importStatus: "PROCESSING",
          importStartedAt: {
            lt: getImportTimeoutDate()
          }
        },
        data: {
          importStatus: "FAILED",
          importStartedAt: null
        }
      });

      if (recovery.count !== 1) {
        return res.status(409).json({
          success: false,
          message: "This dataset is already being imported."
        });
      }
    }

    // Atomically claim the dataset.
    const claim = await prisma.dataset.updateMany({
      where: {
        id: datasetId,
        businessId,
        status: "COMPLETED",
        importStatus: {
          in: ["PENDING", "FAILED"]
        }
      },
      data: {
        importStatus: "PROCESSING",
        importStartedAt: new Date(),
        importedRows: 0,
        skippedRows: 0,
        failedRows: 0,
        importedAt: null
      }
    });

    if (claim.count !== 1) {
      return res.status(409).json({
        success: false,
        message: "The dataset cannot be imported in its current state."
      });
    }

    claimed = true;

    // Read the original privately stored file.
    const buffer = await readDatasetFile(dataset.storagePath);

    const parsedData = await parseDatasetFile({
      buffer,
      originalname: dataset.originalName,
      datasetType: dataset.datasetType
    });

    totalRowCount = parsedData.rows.length;

    // Find active products belonging to this business.
    const products = await prisma.product.findMany({
      where: {
        businessId,
        isActive: true
      },
      select: {
        id: true,
        sku: true
      }
    });

    const productMap = new Map(
      products.map((product) => [
        product.sku.trim().toLowerCase(),
        product.id
      ])
    );

    // Revalidate the SALES dataset and product references.
    const validationResult = validateDataset({
      datasetType: "SALES",
      headers: parsedData.headers,
      rows: parsedData.rows,
      existingProductSkus: products.map(
        (product) => product.sku
      )
    });

    const invalidRowNumbers = new Set(
      validationResult.issues
        .filter((issue) => issue.rowNumber !== null)
        .map((issue) => issue.rowNumber)
    );

    const hasHeaderErrors = validationResult.issues.some(
      (issue) => issue.rowNumber === null
    );

    // Group all rows belonging to the same order.
    // Case-insensitive grouping prevents duplicate order groups.
    const orderGroups = new Map();

    for (const row of parsedData.rows) {
      const orderNumber = String(
        row.data.order_number ?? ""
      ).trim();

      const groupKey = orderNumber.toLowerCase();

      if (!orderGroups.has(groupKey)) {
        orderGroups.set(groupKey, []);
      }

      orderGroups.get(groupKey).push(row);
    }

    const orderNumbers = [
      ...new Set(
        [...orderGroups.values()]
          .map((group) =>
            String(group[0].data.order_number ?? "").trim()
          )
          .filter(Boolean)
      )
    ];

    // Check existing order numbers without case sensitivity.
    const existingOrders = orderNumbers.length
      ? await prisma.order.findMany({
          where: {
            businessId,
            OR: orderNumbers.map((orderNumber) => ({
              orderNumber: {
                equals: orderNumber,
                mode: "insensitive"
              }
            }))
          },
          select: {
            orderNumber: true
          }
        })
      : [];

    const existingOrderNumbers = new Set(
      existingOrders.map((order) =>
        order.orderNumber.trim().toLowerCase()
      )
    );

    const ordersToImport = [];

    // Validate each complete order group.
    for (const [groupKey, groupRows] of orderGroups) {
      const orderNumber = String(
        groupRows[0].data.order_number ?? ""
      ).trim();

      if (hasHeaderErrors) {
        skippedRowCount += groupRows.length;
        continue;
      }

      // If any row is invalid, skip the entire order.
      if (
        groupRows.some((row) =>
          invalidRowNumbers.has(row.rowNumber)
        )
      ) {
        skippedRowCount += groupRows.length;
        continue;
      }

      // Never import an existing order again.
      if (existingOrderNumbers.has(groupKey)) {
        skippedRowCount += groupRows.length;
        continue;
      }

      const firstRow = groupRows[0].data;

      const orderDate = toSalesDate(firstRow.order_date);
      const orderDateKey = getSalesDateKey(firstRow.order_date);

      if (!orderDate || !orderDateKey) {
        skippedRowCount += groupRows.length;
        continue;
      }

      // An empty discount means zero.
      const discountCents =
        firstRow.discount === null ||
        firstRow.discount === undefined ||
        String(firstRow.discount).trim() === ""
          ? 0
          : toSalesCents(firstRow.discount);

      if (discountCents === null) {
        skippedRowCount += groupRows.length;
        continue;
      }

      let subtotalCents = 0;
      let groupInvalid = false;

      const items = [];

      for (const row of groupRows) {
        const data = row.data;

        const rowDate = toSalesDate(data.order_date);
        const rowDateKey = getSalesDateKey(data.order_date);

        const rowDiscount =
          data.discount === null ||
          data.discount === undefined ||
          String(data.discount).trim() === ""
            ? 0
            : toSalesCents(data.discount);

        // All rows must have the same calendar date and discount.
        if (
          !rowDate ||
          !rowDateKey ||
          rowDateKey !== orderDateKey ||
          rowDiscount === null ||
          rowDiscount !== discountCents
        ) {
          groupInvalid = true;
          break;
        }

        const sku = String(data.product_sku)
          .trim()
          .toLowerCase();

        const productId = productMap.get(sku);

        const quantity = Number(data.quantity);
const unitPriceCents = toSalesCents(data.unit_price);

const unitCostCents =
  data.unit_cost === null ||
  data.unit_cost === undefined ||
  String(data.unit_cost).trim() === ""
    ? null
    : toSalesCents(data.unit_cost);

        if (
          !productId ||
          !Number.isInteger(quantity) ||
          quantity <= 0 ||
          quantity > 2147483647 ||
                    unitPriceCents === null ||
          unitPriceCents <= 0 ||
          (
            unitCostCents !== null &&
            unitCostCents < 0
          ) ||
          (
            data.unit_cost !== null &&
            data.unit_cost !== undefined &&
            String(data.unit_cost).trim() !== "" &&
            unitCostCents === null
          )
        ) {
          groupInvalid = true;
          break;
        }

        const lineTotalCents = quantity * unitPriceCents;

        if (
          !Number.isSafeInteger(lineTotalCents) ||
          lineTotalCents > SALES_MAX_CENTS
        ) {
          groupInvalid = true;
          break;
        }

        subtotalCents += lineTotalCents;

        if (
          !Number.isSafeInteger(subtotalCents) ||
          subtotalCents > SALES_MAX_CENTS
        ) {
          groupInvalid = true;
          break;
        }

       items.push({
  productId,
  quantity,
  unitPrice: unitPriceCents / 100,
  unitCost:
    unitCostCents === null
      ? null
      : unitCostCents / 100,
  lineTotal: lineTotalCents / 100
});
      }

      // Reject the whole order if any condition fails.
      if (
        groupInvalid ||
        items.length !== groupRows.length ||
        discountCents > subtotalCents
      ) {
        skippedRowCount += groupRows.length;
        continue;
      }

      ordersToImport.push({
        businessId,
        orderNumber,
        orderDate,
        status: "DELIVERED",
        subtotal: subtotalCents / 100,
        discount: discountCents / 100,
        total: (subtotalCents - discountCents) / 100,
        items: {
          create: items
        },
        sourceRowCount: groupRows.length
      });
    }

    attemptedRowCount = ordersToImport.reduce(
      (sum, order) => sum + order.sourceRowCount,
      0
    );

    // Insert orders and update import tracking atomically.
    const result = await prisma.$transaction(
      async (tx) => {
        let importedRows = 0;

        for (const order of ordersToImport) {
          const { sourceRowCount, ...orderData } = order;

          await tx.order.create({
            data: orderData
          });

          importedRows += sourceRowCount;
        }

        const updatedDataset = await tx.dataset.update({
          where: {
            id: datasetId
          },
          data: {
            importStatus: "COMPLETED",
            importStartedAt: null,
            importedRows,
            skippedRows: skippedRowCount,
            failedRows: 0,
            importedAt: new Date()
          },
          select: {
            id: true,
            datasetType: true,
            importStatus: true,
            importedRows: true,
            skippedRows: true,
            failedRows: true,
            importedAt: true
          }
        });

        return {
          updatedDataset,
          importedRows
        };
      },
      {
        maxWait: 10000,
        timeout: 120000
      }
    );

    transactionCommitted = true;

    return res.status(200).json({
      success: true,
      message: "Sales dataset imported successfully.",
      dataset: result.updatedDataset,
      importSummary: {
        totalRows: totalRowCount,
        importedRows: result.importedRows,
        skippedRows: skippedRowCount,
        failedRows: 0
      }
    });
  } catch (error) {
    console.error("Sales dataset import error:", error);

    if (claimed && !transactionCommitted) {
      try {
        await prisma.dataset.updateMany({
          where: {
            id: datasetId,
            businessId,
            importStatus: "PROCESSING"
          },
          data: {
            importStatus: "FAILED",
            importStartedAt: null,
            importedRows: 0,
            skippedRows: skippedRowCount,
            failedRows: attemptedRowCount
          }
        });
      } catch (updateError) {
        console.error(
          "Unable to update failed SALES import status:",
          updateError
        );
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to import the SALES dataset."
    });
  }
};

// Import INVENTORY movements and update stock atomically.

// Import INVENTORY movements and update stock atomically.
export const importInventoryDataset = async (req, res) => {
  const businessId = req.businessId;
  const { datasetId } = req.params;

  let claimed = false;
  let transactionCommitted = false;
  let attemptedRowCount = 0;

  try {
    const dataset = await prisma.dataset.findFirst({
      where: { id: datasetId, businessId },
      select: {
        id: true,
        businessId: true,
        datasetType: true,
        originalName: true,
        storagePath: true,
        status: true,
        importStatus: true
      }
    });

    if (!dataset) {
      return res.status(404).json({
        success: false,
        message: "Dataset not found."
      });
    }

    if (dataset.datasetType !== "INVENTORY") {
      return res.status(400).json({
        success: false,
        message: "Only INVENTORY datasets can be imported."
      });
    }

    if (dataset.status !== "COMPLETED" || !dataset.storagePath) {
      return res.status(400).json({
        success: false,
        message: "Only successfully validated datasets with an available original file can be imported."
      });
    }

    if (dataset.importStatus === "COMPLETED") {
      return res.status(409).json({
        success: false,
        message: "This dataset has already been imported."
      });
    }

    // Recover an import abandoned for more than 30 minutes.
    if (dataset.importStatus === "PROCESSING") {
      const recovery = await prisma.dataset.updateMany({
        where: {
          id: datasetId,
          businessId,
          importStatus: "PROCESSING",
          importStartedAt: {
            lt: getImportTimeoutDate()
          }
        },
        data: {
          importStatus: "FAILED",
          importStartedAt: null
        }
      });

      if (recovery.count !== 1) {
        return res.status(409).json({
          success: false,
          message: "This dataset is already being imported."
        });
      }
    }

    // Atomically claim the dataset.
    const claim = await prisma.dataset.updateMany({
      where: {
        id: datasetId,
        businessId,
        status: "COMPLETED",
        importStatus: {
          in: ["PENDING", "FAILED"]
        }
      },
      data: {
        importStatus: "PROCESSING",
        importStartedAt: new Date(),
        importedRows: 0,
        skippedRows: 0,
        failedRows: 0,
        importedAt: null
      }
    });

    if (claim.count !== 1) {
      return res.status(409).json({
        success: false,
        message: "The dataset cannot be imported in its current state."
      });
    }

    claimed = true;

    // Read and parse the privately stored original file.
    const buffer = await readDatasetFile(dataset.storagePath);

    const parsedData = await parseDatasetFile({
      buffer,
      originalname: dataset.originalName,
      datasetType: dataset.datasetType
    });

    attemptedRowCount = parsedData.rows.length;

    // Load active products belonging to this business.
    const products = await prisma.product.findMany({
      where: {
        businessId,
        isActive: true
      },
      select: {
        id: true,
        sku: true,
        stockQuantity: true
      }
    });

    const productsBySku = new Map(
      products.map((product) => [
        product.sku.trim().toLowerCase(),
        product
      ])
    );

    // Revalidate the original dataset and product references.
    const validationResult = validateDataset({
      datasetType: "INVENTORY",
      headers: parsedData.headers,
      rows: parsedData.rows,
      existingProductSkus: products.map(
        (product) => product.sku
      )
    });

    const invalidRowNumbers = new Set(
      validationResult.issues
        .filter((issue) => issue.rowNumber !== null)
        .map((issue) => issue.rowNumber)
    );

    const hasHeaderErrors = validationResult.issues.some(
      (issue) => issue.rowNumber === null
    );

    const validRows = hasHeaderErrors
      ? []
      : parsedData.rows.filter(
          (row) => !invalidRowNumbers.has(row.rowNumber)
        );

    // Mark an invalid import without changing any stock.
    const failImport = async (issues, failedRows) => {
      await prisma.dataset.updateMany({
        where: {
          id: datasetId,
          businessId,
          importStatus: "PROCESSING"
        },
        data: {
          importStatus: "FAILED",
          importStartedAt: null,
          importedRows: 0,
          skippedRows: 0,
          failedRows
        }
      });

      claimed = false;

      return res.status(422).json({
        success: false,
        message: "Inventory dataset validation failed. No stock changes were applied.",
        validation: {
          totalRows: parsedData.rows.length,
          validRows: 0,
          invalidRows: failedRows,
          issues
        }
      });
    };

    if (
      hasHeaderErrors ||
      validationResult.invalidRows > 0 ||
      validRows.length === 0
    ) {
      const failedRows = Math.max(
        validationResult.invalidRows,
        validRows.length === 0 ? 1 : 0
      );

      return await failImport(
        validationResult.issues.length > 0
          ? validationResult.issues
          : [{
              rowNumber: null,
              column: "dataset",
              message: "The inventory dataset contains no importable rows."
            }],
        failedRows
      );
    }

    // Simulate movements in file order before modifying the database.
    const simulatedStock = new Map(
      products.map((product) => [
        product.id,
        product.stockQuantity
      ])
    );

    const movements = [];
    const stockIssues = [];

    for (const row of validRows) {
      const data = row.data;

      const sku = String(data.product_sku)
        .trim()
        .toLowerCase();

      const product = productsBySku.get(sku);

      if (!product) {
        stockIssues.push({
          rowNumber: row.rowNumber,
          column: "product_sku",
          message: "The product is unavailable or inactive."
        });
        continue;
      }

      const type = String(data.movement_type)
        .trim()
        .toUpperCase();

      const quantity = Number(data.quantity);
      const currentStock = simulatedStock.get(product.id);

      let nextStock = currentStock;

      if (type === "STOCK_IN" || type === "RETURN") {
        nextStock += quantity;
      } else if (type === "STOCK_OUT") {
        nextStock -= quantity;
      } else if (type === "ADJUSTMENT") {
        nextStock += quantity;
      }

      if (
        !Number.isSafeInteger(nextStock) ||
        nextStock < 0 ||
        nextStock > 2147483647
      ) {
        stockIssues.push({
          rowNumber: row.rowNumber,
          column: "quantity",
          message: `This movement would make stock invalid. Current simulated stock: ${currentStock}.`
        });
        continue;
      }

      // Use the existing Sales date conversion helper.
      const movementDate = toSalesDate(data.movement_date);

      if (!movementDate) {
        stockIssues.push({
          rowNumber: row.rowNumber,
          column: "movement_date",
          message: "The movement date could not be interpreted."
        });
        continue;
      }

      simulatedStock.set(product.id, nextStock);

      movements.push({
        businessId,
        productId: product.id,
        type,
        quantity,
        note: data.note
          ? String(data.note).trim()
          : `Imported from dataset: ${dataset.originalName}`,
        movementDate
      });
    }

    if (stockIssues.length > 0) {
      const failedRows = new Set(
        stockIssues.map((issue) => issue.rowNumber)
      ).size;

      return await failImport(stockIssues, failedRows);
    }

    // Identify only products referenced by imported movements.
    const affectedProductIds = new Set(
      movements.map((movement) => movement.productId)
    );

    // Update affected stock, movement records and import tracking
    // within one database transaction.
    const result = await prisma.$transaction(
      async (tx) => {
        for (const product of products) {
          if (!affectedProductIds.has(product.id)) {
            continue;
          }

          const finalStock = simulatedStock.get(product.id);

          const updated = await tx.product.updateMany({
            where: {
              id: product.id,
              businessId,
              isActive: true,
              stockQuantity: product.stockQuantity
            },
            data: {
              stockQuantity: finalStock
            }
          });

          if (updated.count !== 1) {
            throw new Error(
              "Inventory changed during import. Please retry the dataset."
            );
          }
        }

        // Record every imported movement.
        await tx.inventoryMovement.createMany({
          data: movements
        });

        // Mark the dataset completed in the same transaction.
        // Mark the dataset completed in the same transaction.
const updatedDataset = await tx.dataset.updateMany({
  where: {
    id: datasetId,
    businessId,
    importStatus: "PROCESSING"
  },
  data: {
    importStatus: "COMPLETED",
    importStartedAt: null,
    importedRows: movements.length,
    skippedRows: 0,
    failedRows: 0,
    importedAt: new Date()
  }
});

if (updatedDataset.count !== 1) {
  throw new Error(
    "Dataset import state changed unexpectedly. Please retry."
  );
}

return tx.dataset.findFirstOrThrow({
  where: {
    id: datasetId,
    businessId
  },
  select: {
    id: true,
    datasetType: true,
    importStatus: true,
    importedRows: true,
    skippedRows: true,
    failedRows: true,
    importedAt: true
  }
});
        return updatedDataset;
      },
      {
        maxWait: 10000,
        timeout: 120000
      }
    );

    transactionCommitted = true;

    return res.status(200).json({
      success: true,
      message: "Inventory dataset imported successfully.",
      dataset: result,
      importSummary: {
        totalRows: attemptedRowCount,
        importedRows: movements.length,
        skippedRows: 0,
        failedRows: 0
      }
    });
  } catch (error) {
    console.error("Inventory dataset import error:", error);

    if (claimed && !transactionCommitted) {
      try {
        await prisma.dataset.updateMany({
          where: {
            id: datasetId,
            businessId,
            importStatus: "PROCESSING"
          },
          data: {
            importStatus: "FAILED",
            importStartedAt: null,
            importedRows: 0,
            skippedRows: 0,
            failedRows: attemptedRowCount
          }
        });
      } catch (updateError) {
        console.error(
          "Unable to update failed INVENTORY import status:",
          updateError
        );
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to import the INVENTORY dataset."
    });
  }
};
