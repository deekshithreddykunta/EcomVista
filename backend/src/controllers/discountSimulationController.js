
import prisma from "../config/prisma.js";

const round = (value, decimals = 2) =>
  Number(Number(value || 0).toFixed(decimals));

const toNumber = (value) => Number(value ?? 0);

const calculateMargin = (price, cost) => {
  if (price <= 0) return null;

  return round(((price - cost) / price) * 100);
};

const isValidPositiveNumber = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value > 0;

export const simulateDiscount = async (req, res) => {
  try {
    const businessId = req.businessId;

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        message: "A valid request body is required."
      });
    }

    const {
      productId,
      discountPercentage,
      expectedSalesQuantity
    } = req.body;

    // Validate product ID.
    if (
      typeof productId !== "string" ||
      !productId.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid productId is required."
      });
    }

    // Validate discount percentage.
    if (
      typeof discountPercentage !== "number" ||
      !Number.isFinite(discountPercentage) ||
      discountPercentage < 0 ||
      discountPercentage > 100
    ) {
      return res.status(400).json({
        success: false,
        message:
          "discountPercentage must be a number between 0 and 100."
      });
    }

    // Validate optional expected quantity.
    if (
      expectedSalesQuantity !== undefined &&
      (
        !Number.isInteger(expectedSalesQuantity) ||
        expectedSalesQuantity < 0 ||
        expectedSalesQuantity > 1000000
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "expectedSalesQuantity must be a whole number between 0 and 1000000."
      });
    }

    // Retrieve an active product belonging to this business.
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        businessId,
        isActive: true
      },
      select: {
        id: true,
        name: true,
        sku: true,
        category: true,
        sellingPrice: true,
        costPrice: true,
        stockQuantity: true,
        reorderLevel: true
      }
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message:
          "Product not found or does not belong to this business."
      });
    }

    const originalPrice = toNumber(product.sellingPrice);
    const costPrice = toNumber(product.costPrice);

    if (!isValidPositiveNumber(originalPrice)) {
      return res.status(400).json({
        success: false,
        message:
          "The product must have a valid selling price greater than zero."
      });
    }

    if (!Number.isFinite(costPrice) || costPrice < 0) {
      return res.status(400).json({
        success: false,
        message: "The product has an invalid cost price."
      });
    }

    // Calculate discount and discounted price.
    const discountedPrice = round(
      originalPrice * (1 - discountPercentage / 100)
    );

    const discountAmount = round(
      originalPrice - discountedPrice
    );

    const originalProfit =
      originalPrice - costPrice;

    const discountedProfit =
      discountedPrice - costPrice;

    const originalMargin =
      calculateMargin(originalPrice, costPrice);

    const discountedMargin =
      calculateMargin(discountedPrice, costPrice);

    // Retrieve valid sales from the previous 30 days.
    const historyStart = new Date();
    historyStart.setUTCDate(
      historyStart.getUTCDate() - 30
    );

    const historicalItems = await prisma.orderItem.findMany({
      where: {
        productId: product.id,
        order: {
          businessId,
          orderDate: {
            gte: historyStart
          },
          status: {
            notIn: ["CANCELLED", "RETURNED"]
          }
        }
      },
      select: {
        quantity: true,
        unitPrice: true
      }
    });

    const historicalUnitsSold = historicalItems.reduce(
      (sum, item) => sum + item.quantity,
      0
    );

    const historicalRevenue = historicalItems.reduce(
      (sum, item) =>
        sum + item.quantity * toNumber(item.unitPrice),
      0
    );

    const historicalAverageSellingPrice =
      historicalUnitsSold > 0
        ? historicalRevenue / historicalUnitsSold
        : null;

    // Clearly identify the quantity source.
    const quantitySource =
      expectedSalesQuantity !== undefined
        ? "USER_ASSUMPTION"
        : "HISTORICAL_30_DAY_UNITS";

    const quantityUsed =
      expectedSalesQuantity !== undefined
        ? expectedSalesQuantity
        : historicalUnitsSold;

    // Compare original and discounted scenarios.
    const originalExpectedRevenue =
      originalPrice * quantityUsed;

    const discountedExpectedRevenue =
      discountedPrice * quantityUsed;

    const originalExpectedProfit =
      originalProfit * quantityUsed;

    const discountedExpectedProfit =
      discountedProfit * quantityUsed;

    const warnings = [];

    if (discountedPrice < costPrice) {
      warnings.push(
        "The discount reduces the selling price below cost price and results in a loss per unit."
      );
    }

    if (discountedPrice === 0) {
      warnings.push(
        "A 100% discount results in a zero selling price and no sales revenue."
      );
    }

    if (historicalUnitsSold === 0) {
      warnings.push(
        "No valid sales were found in the last 30 days. Historical demand cannot be used to estimate sales quantity."
      );
    }

    if (
      expectedSalesQuantity === undefined &&
      historicalUnitsSold > product.stockQuantity
    ) {
      warnings.push(
        "Historical sales quantity is greater than current stock. Expected results do not account for stock replenishment."
      );
    }

    if (expectedSalesQuantity !== undefined) {
      warnings.push(
        "Expected sales quantity is a user-provided assumption, not a guaranteed sales forecast."
      );
    } else {
      warnings.push(
        "Historical 30-day units sold are used as a comparison quantity. A discount may change actual customer demand."
      );
    }

    if (discountedMargin === null) {
      warnings.push(
        "Discounted selling price is zero, so discounted profit margin cannot be calculated."
      );
    }

    return res.status(200).json({
      success: true,

      simulation: {
        product: {
          id: product.id,
          name: product.name,
          sku: product.sku,
          category: product.category || "Uncategorized"
        },

        discount: {
          discountPercentage: round(discountPercentage),
          originalPrice: round(originalPrice),
          discountAmount: round(discountAmount),
          discountedPrice: round(discountedPrice)
        },

        current: {
          sellingPrice: round(originalPrice),
          costPrice: round(costPrice),
          profitPerUnit: round(originalProfit),
          profitMargin: originalMargin,
          expectedRevenue: round(originalExpectedRevenue),
          expectedProfit: round(originalExpectedProfit)
        },

        discounted: {
          sellingPrice: round(discountedPrice),
          costPrice: round(costPrice),
          profitPerUnit: round(discountedProfit),
          profitMargin: discountedMargin,
          expectedRevenue: round(discountedExpectedRevenue),
          expectedProfit: round(discountedExpectedProfit)
        },

        changes: {
          sellingPrice: round(
            discountedPrice - originalPrice
          ),
          profitPerUnit: round(
            discountedProfit - originalProfit
          ),
          profitMarginPercentagePoints:
            originalMargin === null || discountedMargin === null
              ? null
              : round(discountedMargin - originalMargin),
          expectedRevenue: round(
            discountedExpectedRevenue - originalExpectedRevenue
          ),
          expectedProfit: round(
            discountedExpectedProfit - originalExpectedProfit
          )
        },

        salesContext: {
          periodDays: 30,
          historicalUnitsSold,
          historicalRevenue: round(historicalRevenue),
          historicalAverageSellingPrice:
            historicalAverageSellingPrice === null
              ? null
              : round(historicalAverageSellingPrice),
          expectedSalesQuantity: quantityUsed,
          quantitySource
        },

        inventoryContext: {
          currentStock: product.stockQuantity,
          reorderLevel: product.reorderLevel,
          sufficientForAssumedQuantity:
            quantityUsed <= product.stockQuantity
        },

        warnings,

        assumptions: [
          "Product cost price remains unchanged.",
          "The discount is applied to the entire selling price.",
          "The proposed discount is assumed to apply to all simulated units.",
          "Taxes, shipping, payment fees, operating expenses and additional costs are excluded.",
          "The calculation does not model price elasticity or guarantee an increase in customer demand.",
          "The simulation does not modify actual products, orders or inventory."
        ]
      }
    });
  } catch (error) {
    console.error("Discount simulation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to complete discount simulation."
    });
  }
};
