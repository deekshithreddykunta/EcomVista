
import prisma from "../config/prisma.js";

const round = (value, decimals = 2) =>
  Number(Number(value || 0).toFixed(decimals));

const toNumber = (value) => Number(value ?? 0);

const calculateMargin = (price, cost) => {
  if (price <= 0) return null;

  return round(((price - cost) / price) * 100);
};

const getPercentageChange = (current, simulated) => {
  if (current === 0) {
    return simulated === 0 ? 0 : null;
  }

  return round(((simulated - current) / Math.abs(current)) * 100);
};

const isValidPositiveNumber = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value > 0;

export const simulatePricing = async (req, res) => {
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
      proposedSellingPrice,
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

    // Validate proposed selling price.
    if (!isValidPositiveNumber(proposedSellingPrice) || proposedSellingPrice > 9999999999.99 || Math.abs(proposedSellingPrice * 100 - Math.round(proposedSellingPrice * 100)) > 0.000001) {
      return res.status(400).json({
        success: false,
        message:
          "proposedSellingPrice must be a positive number."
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

    // Retrieve the product within the authenticated business.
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

    const currentPrice = toNumber(product.sellingPrice);
    const costPrice = toNumber(product.costPrice);
    const simulatedPrice = proposedSellingPrice;

    if (!isValidPositiveNumber(currentPrice)) {
      return res.status(400).json({
        success: false,
        message: "The product must have a valid current selling price."
      });
    }

    if (!Number.isFinite(costPrice) || costPrice < 0 || costPrice > 9999999999.99) {
      return res.status(400).json({
        success: false,
        message: "The product has an invalid cost price."
      });
    }

    const currentProfit = currentPrice - costPrice;
    const simulatedProfit = simulatedPrice - costPrice;

    const currentMargin = calculateMargin(
      currentPrice,
      costPrice
    );

    const simulatedMargin = calculateMargin(
      simulatedPrice,
      costPrice
    );

    // Historical sales are used only as contextual evidence.
    const historyStart = new Date();
    historyStart.setUTCDate(historyStart.getUTCDate() - 30);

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

    // Explicitly identify whether quantity is assumed or historical.
    const quantitySource =
      expectedSalesQuantity !== undefined
        ? "USER_ASSUMPTION"
        : "HISTORICAL_30_DAY_UNITS";

    const quantityUsed =
      expectedSalesQuantity !== undefined
        ? expectedSalesQuantity
        : historicalUnitsSold;

    const currentExpectedRevenue =
      currentPrice * quantityUsed;

    const simulatedExpectedRevenue =
      simulatedPrice * quantityUsed;

    const currentExpectedProfit =
      currentProfit * quantityUsed;

    const simulatedExpectedProfit =
      simulatedProfit * quantityUsed;

    const warnings = [];

    if (simulatedPrice < costPrice) {
      warnings.push(
        "The proposed selling price is below cost price and results in a loss per unit."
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
        "Historical 30-day units sold are used as a comparison quantity. Changing the price may change actual customer demand."
      );
    }

    if (currentMargin === null) {
      warnings.push(
        "Current selling price is zero, so current profit margin cannot be calculated."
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

        current: {
          sellingPrice: round(currentPrice),
          costPrice: round(costPrice),
          profitPerUnit: round(currentProfit),
          profitMargin: currentMargin,
          expectedRevenue: round(currentExpectedRevenue),
          expectedProfit: round(currentExpectedProfit)
        },

        proposed: {
          sellingPrice: round(simulatedPrice),
          costPrice: round(costPrice),
          profitPerUnit: round(simulatedProfit),
          profitMargin: simulatedMargin,
          expectedRevenue: round(simulatedExpectedRevenue),
          expectedProfit: round(simulatedExpectedProfit)
        },

        changes: {
          sellingPrice: round(simulatedPrice - currentPrice),
          sellingPricePercentage: getPercentageChange(
            currentPrice,
            simulatedPrice
          ),
          profitPerUnit: round(
            simulatedProfit - currentProfit
          ),
          profitMarginPercentagePoints:
            currentMargin === null || simulatedMargin === null
              ? null
              : round(simulatedMargin - currentMargin),
          expectedRevenue: round(
            simulatedExpectedRevenue - currentExpectedRevenue
          ),
          expectedProfit: round(
            simulatedExpectedProfit - currentExpectedProfit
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
          "The proposed selling price is used for all simulated units.",
          "Taxes, shipping, payment fees, operating expenses and additional costs are excluded.",
          "The calculation does not model price elasticity or changes in customer demand.",
          "The simulation does not modify actual products, orders or inventory."
        ]
      }
    });
  } catch (error) {
    console.error("Pricing simulation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to complete pricing simulation."
    });
  }
};
