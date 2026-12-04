
import prisma from "../config/prisma.js";

const round = (value, decimals = 2) => {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

const toNumber = (value) => Number(value ?? 0);

const createRecommendation = (data) => ({
  ...data,
  generatedAt: new Date().toISOString()
});

const summarize = (items) => ({
  total: items.length,
  critical: items.filter((item) => item.priority === "CRITICAL").length,
  high: items.filter((item) => item.priority === "HIGH").length,
  medium: items.filter((item) => item.priority === "MEDIUM").length,
  low: items.filter((item) => item.priority === "LOW").length
});

const validateFilter = (value, allowedValues, fieldName) => {
  if (value === undefined) return null;

  if (typeof value !== "string") {
    return `${fieldName} must be a single value.`;
  }

  const normalized = value.trim().toUpperCase();

  if (!allowedValues.includes(normalized)) {
    return `Invalid ${fieldName}. Allowed values: ${allowedValues.join(", ")}.`;
  }

  return normalized;
};

export const getRecommendations = async (req, res) => {
  try {
    const businessId = req.businessId;

    // --------------------------------------------------
    // 1. VALIDATE OPTIONAL FILTERS
    // --------------------------------------------------

    const categoryFilter = validateFilter(
      req.query.category,
      ["INVENTORY", "PROFITABILITY", "SALES"],
      "category"
    );

    const priorityFilter = validateFilter(
      req.query.priority,
      ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
      "priority"
    );

    const confidenceFilter = validateFilter(
      req.query.confidence,
      ["HIGH", "MEDIUM", "LOW"],
      "confidence"
    );

    for (const filter of [
      categoryFilter,
      priorityFilter,
      confidenceFilter
    ]) {
      if (
        typeof filter === "string" &&
        (
          filter.includes("Invalid ") ||
          filter.endsWith("must be a single value.")
        )
      ) {
        return res.status(400).json({
          success: false,
          message: filter
        });
      }
    }

    const now = new Date();

    const currentPeriodStart = new Date(now);
    currentPeriodStart.setDate(currentPeriodStart.getDate() - 30);

    const previousPeriodStart = new Date(currentPeriodStart);
    previousPeriodStart.setDate(previousPeriodStart.getDate() - 30);

    const LOW_MARGIN_THRESHOLD = 10;
    const SALES_DECLINE_THRESHOLD = 10;

    // --------------------------------------------------
    // 2. FETCH BUSINESS, PRODUCTS AND ORDERS
    // --------------------------------------------------

    const [business, products, orders] = await Promise.all([
      prisma.business.findUnique({
        where: { id: businessId },
        select: { currency: true }
      }),

      prisma.product.findMany({
        where: {
          businessId,
          isActive: true
        },
        select: {
          id: true,
          sku: true,
          name: true,
          category: true,
          sellingPrice: true,
          costPrice: true,
          stockQuantity: true,
          reorderLevel: true,
          createdAt: true
        },
        orderBy: { name: "asc" }
      }),

      prisma.order.findMany({
        where: {
          businessId,
          orderDate: {
            gte: previousPeriodStart,
            lt: now
          },
          status: {
            notIn: ["CANCELLED", "RETURNED"]
          }
        },
        select: {
          id: true,
          orderDate: true,
          total: true,
          items: {
            select: {
              productId: true,
              quantity: true
            }
          }
        },
        orderBy: { orderDate: "asc" }
      })
    ]);

    if (!business) {
      return res.status(404).json({
        success: false,
        message: "Business not found."
      });
    }

    const currency = business.currency || "INR";
    const recommendations = [];
    const dataQualityWarnings = [];

    // --------------------------------------------------
    // 3. AGGREGATE PRODUCT SALES
    // --------------------------------------------------

    const currentOrders = orders.filter(
      (order) => order.orderDate >= currentPeriodStart
    );

    const previousOrders = orders.filter(
      (order) => order.orderDate < currentPeriodStart
    );

    const productSales = new Map();

    for (const order of currentOrders) {
      for (const item of order.items) {
        const existing = productSales.get(item.productId) || {
          unitsSold: 0,
          salesDays: new Set()
        };

        existing.unitsSold += item.quantity;
        existing.salesDays.add(
          order.orderDate.toISOString().slice(0, 10)
        );

        productSales.set(item.productId, existing);
      }
    }

    // --------------------------------------------------
    // 4. DATA-QUALITY CHECKS
    // --------------------------------------------------

    const invalidStockProducts = products.filter(
      (product) =>
        !Number.isInteger(product.stockQuantity) ||
        product.stockQuantity < 0 ||
        !Number.isInteger(product.reorderLevel) ||
        product.reorderLevel < 0
    );

    const invalidPricingProducts = products.filter(
      (product) => {
        const sellingPrice = toNumber(product.sellingPrice);
        const costPrice = toNumber(product.costPrice);

        return (
          !Number.isFinite(sellingPrice) ||
          !Number.isFinite(costPrice) ||
          sellingPrice <= 0 ||
          costPrice < 0
        );
      }
    );

    if (orders.length < 10) {
      dataQualityWarnings.push(
        "Limited order history is available. Sales-based recommendations may have low confidence."
      );
    }

    if (invalidStockProducts.length > 0) {
      dataQualityWarnings.push(
        "Some products have invalid stock or reorder-level values. Inventory recommendations were skipped for those products."
      );
    }

    if (invalidPricingProducts.length > 0) {
      dataQualityWarnings.push(
        "Some products have invalid selling-price or cost-price values. Margin recommendations were skipped for those products."
      );
    }

    // --------------------------------------------------
    // 5. LOW-STOCK RECOMMENDATIONS
    // --------------------------------------------------

    for (const product of products) {
      const stock = product.stockQuantity;
      const reorderLevel = product.reorderLevel;

      if (
        !Number.isInteger(stock) ||
        stock < 0 ||
        !Number.isInteger(reorderLevel) ||
        reorderLevel < 0
      ) {
        continue;
      }

      if (stock > reorderLevel) continue;

      const isOutOfStock = stock === 0;
      const shortfall = Math.max(0, reorderLevel - stock);

      recommendations.push(
        createRecommendation({
          id: `LOW_STOCK_${product.id}`,
          title: isOutOfStock
            ? `${product.name} is out of stock`
            : `${product.name} is below its reorder level`,
          category: "INVENTORY",
          priority: isOutOfStock ? "CRITICAL" : "HIGH",
          description:
            "Available inventory is at or below the configured reorder threshold.",
          evidence: {
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            currentStock: stock,
            reorderLevel,
            stockShortfall: shortfall
          },
          recommendationReason: isOutOfStock
            ? "There is currently no available stock for this product."
            : `Current stock (${stock}) is at or below the configured reorder level (${reorderLevel}).`,
          suggestedAction: isOutOfStock
            ? "Check supplier availability and arrange replenishment."
            : shortfall === 0
              ? "Stock is exactly at the configured reorder level. Review expected demand and supplier lead time before deciding whether to replenish."
              : `Review replenishment and consider ordering at least ${shortfall} units to reach the configured reorder level.`,
          assumptions: [
            "Uses current recorded stock quantity.",
            "Uses the configured product reorder level.",
            "Does not predict a future stockout."
          ],
          expectedImpact: {
            type: "OPERATIONAL",
            description:
              "Replenishment may reduce the risk of missed sales caused by insufficient available stock.",
            estimatedFinancialImpact: null,
            currency,
            estimateAvailable: false,
            reason:
              "A reliable financial estimate requires additional demand and sales information."
          },
          confidence: "HIGH",
          dataLimitations: []
        })
      );
    }

    // --------------------------------------------------
    // 6. SLOW-MOVING INVENTORY RECOMMENDATIONS
    // --------------------------------------------------

    for (const product of products) {
      const stock = product.stockQuantity;

      if (
        !Number.isInteger(stock) ||
        stock <= product.reorderLevel ||
        stock <= 0
      ) {
        continue;
      }

      if (product.createdAt > currentPeriodStart) {
        continue;
      }

      const sales = productSales.get(product.id);
      const unitsSold = sales?.unitsSold || 0;
      const salesDays = sales?.salesDays.size || 0;

      if (unitsSold > 1) continue;

      const enoughOrderHistory = currentOrders.length >= 10;

      recommendations.push(
        createRecommendation({
          id: `SLOW_MOVING_${product.id}`,
          title: `${product.name} may be slow-moving`,
          category: "INVENTORY",
          priority: enoughOrderHistory ? "MEDIUM" : "LOW",
          description:
            "The product has available stock but limited recorded sales during the last 30 days.",
          evidence: {
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            currentStock: stock,
            reorderLevel: product.reorderLevel,
            unitsSoldLast30Days: unitsSold,
            salesDaysLast30Days: salesDays,
            analysisPeriodDays: 30
          },
          recommendationReason:
            `${unitsSold} unit(s) were sold across ${salesDays} sales day(s) during the last 30 days, while ${stock} units remain in stock.`,
          suggestedAction:
            "Review demand, purchasing plans and pricing before ordering additional stock.",
          assumptions: [
            "The product existed before the 30-day analysis period.",
            "Cancelled and returned orders are excluded.",
            "Seasonality and external demand factors are not considered."
          ],
          expectedImpact: {
            type: "INVENTORY_EFFICIENCY",
            description:
              "Reviewing purchasing plans may reduce excess inventory and capital tied up in slow-moving products.",
            estimatedFinancialImpact: null,
            currency,
            estimateAvailable: false,
            reason:
              "A financial estimate requires a validated carrying-cost or inventory holding-cost figure."
          },
          confidence: enoughOrderHistory ? "MEDIUM" : "LOW",
          dataLimitations: enoughOrderHistory
            ? []
            : ["Fewer than 10 orders are available in the current analysis period."]
        })
      );
    }

    // --------------------------------------------------
    // 7. LOW PRODUCT-MARGIN RECOMMENDATIONS
    // --------------------------------------------------

    for (const product of products) {
      const sellingPrice = toNumber(product.sellingPrice);
      const costPrice = toNumber(product.costPrice);

      if (
        !Number.isFinite(sellingPrice) ||
        !Number.isFinite(costPrice) ||
        sellingPrice <= 0 ||
        costPrice < 0
      ) {
        continue;
      }

      const unitProfit = sellingPrice - costPrice;
      const marginPercentage = (unitProfit / sellingPrice) * 100;

      if (marginPercentage >= LOW_MARGIN_THRESHOLD) continue;

      const sales = productSales.get(product.id);
      const unitsSold = sales?.unitsSold || 0;

      // Estimate the additional gross profit if the product reached
      // the target margin, assuming the same sales volume.
      const targetSellingPrice =
        costPrice / (1 - LOW_MARGIN_THRESHOLD / 100);

      const potentialAdditionalProfit =
        unitsSold > 0
          ? Math.max(
              0,
              (targetSellingPrice - sellingPrice) * unitsSold
            )
          : null;

      recommendations.push(
        createRecommendation({
          id: `LOW_MARGIN_${product.id}`,
          title: `${product.name} has a low estimated margin`,
          category: "PROFITABILITY",
          priority: marginPercentage < 0 ? "CRITICAL" : "HIGH",
          description:
            "The current selling price and recorded product cost indicate a margin below the configured threshold.",
          evidence: {
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            sellingPrice,
            costPrice,
            estimatedUnitProfit: round(unitProfit),
            estimatedMarginPercentage: round(marginPercentage),
            marginThresholdPercentage: LOW_MARGIN_THRESHOLD,
            unitsSoldLast30Days: unitsSold
          },
          recommendationReason:
            `The estimated product margin is ${round(marginPercentage)}%, below the ${LOW_MARGIN_THRESHOLD}% review threshold.`,
          suggestedAction:
            "Review selling price, supplier cost and other product-related expenses before making a pricing change.",
          assumptions: [
            "Uses current selling price and current recorded product cost.",
            "Does not include operating expenses, taxes or payment fees.",
            "Historical product costs may differ from current costs."
          ],
          expectedImpact: {
            type: "ESTIMATED_GROSS_PROFIT_OPPORTUNITY",
            description:
              potentialAdditionalProfit === null
                ? "A potential margin improvement can be assessed, but a sales-volume-based financial estimate is not available."
                : "Estimated additional gross profit if the product reached the target margin and the same sales volume continued.",
            estimatedFinancialImpact:
              potentialAdditionalProfit === null
                ? null
                : round(potentialAdditionalProfit),
            currency,
            estimateAvailable: potentialAdditionalProfit !== null,
            targetMarginPercentage: LOW_MARGIN_THRESHOLD,
            estimatedTargetSellingPrice: round(targetSellingPrice),
            unitsAssumed: unitsSold,
            reason:
              "This is a scenario estimate, not a guaranteed result. It assumes unchanged sales volume after a price adjustment."
          },
          confidence: unitsSold >= 5 ? "MEDIUM" : "LOW",
          dataLimitations:
            unitsSold >= 5
              ? []
              : ["Limited product sales volume is available for estimating financial impact."]
        })
      );
    }

    // --------------------------------------------------
    // 8. DECLINING SALES RECOMMENDATIONS
    // --------------------------------------------------

    const currentRevenue = currentOrders.reduce(
      (sum, order) => sum + toNumber(order.total),
      0
    );

    const previousRevenue = previousOrders.reduce(
      (sum, order) => sum + toNumber(order.total),
      0
    );

    const currentOrderCount = currentOrders.length;
    const previousOrderCount = previousOrders.length;

    const currentSalesDays = new Set(
      currentOrders.map((order) =>
        order.orderDate.toISOString().slice(0, 10)
      )
    ).size;

    const previousSalesDays = new Set(
      previousOrders.map((order) =>
        order.orderDate.toISOString().slice(0, 10)
      )
    ).size;

    const enoughComparisonData =
      currentOrderCount >= 3 &&
      previousOrderCount >= 3 &&
      currentSalesDays >= 3 &&
      previousSalesDays >= 3;

    if (
      enoughComparisonData &&
      previousRevenue > 0 &&
      currentRevenue < previousRevenue
    ) {
      const revenueDeclinePercentage =
        ((previousRevenue - currentRevenue) / previousRevenue) * 100;

      if (revenueDeclinePercentage >= SALES_DECLINE_THRESHOLD) {
        const confidence =
          currentOrderCount >= 10 &&
          previousOrderCount >= 10 &&
          currentSalesDays >= 7 &&
          previousSalesDays >= 7
            ? "MEDIUM"
            : "LOW";

        recommendations.push(
          createRecommendation({
            id: "DECLINING_SALES_30_DAYS",
            title: "Sales revenue has declined",
            category: "SALES",
            priority:
              revenueDeclinePercentage >= 25 ? "HIGH" : "MEDIUM",
            description:
              "Revenue in the current 30-day period is lower than in the preceding 30-day period.",
            evidence: {
              currentPeriodDays: 30,
              previousPeriodDays: 30,
              currentRevenue: round(currentRevenue),
              previousRevenue: round(previousRevenue),
              revenueDifference: round(
                previousRevenue - currentRevenue
              ),
              revenueDeclinePercentage: round(
                revenueDeclinePercentage
              ),
              currentOrderCount,
              previousOrderCount,
              currentSalesDays,
              previousSalesDays
            },
            recommendationReason:
              `Revenue declined by ${round(revenueDeclinePercentage)}% compared with the preceding 30-day period.`,
            suggestedAction:
              "Review product performance, order patterns, pricing and sales trends to identify possible causes.",
            assumptions: [
              "Uses two consecutive 30-day periods.",
              "Cancelled and returned orders are excluded.",
              "A decline does not by itself establish its cause."
            ],
            expectedImpact: {
              type: "REVENUE_GAP",
              description:
                "The revenue difference between the two periods is a comparison figure, not a guaranteed recoverable amount.",
              estimatedFinancialImpact: round(
                previousRevenue - currentRevenue
              ),
              currency,
              estimateAvailable: true,
              reason:
                "This value measures the observed revenue gap. It is not a prediction of future revenue."
            },
            confidence,
            dataLimitations:
              confidence === "LOW"
                ? ["Order volume or sales-day coverage is limited."]
                : []
          })
        );
      }
    } else if (!enoughComparisonData) {
      dataQualityWarnings.push(
        "There are not enough orders and sales days in both 30-day periods to generate a reliable sales-decline recommendation."
      );
    }

    // --------------------------------------------------
    // 9. SORT RECOMMENDATIONS
    // --------------------------------------------------

    const priorityOrder = {
      CRITICAL: 1,
      HIGH: 2,
      MEDIUM: 3,
      LOW: 4
    };

    recommendations.sort(
      (a, b) =>
        priorityOrder[a.priority] - priorityOrder[b.priority] ||
        a.title.localeCompare(b.title)
    );

    // --------------------------------------------------
    // 10. APPLY FILTERS
    // --------------------------------------------------

    const filteredRecommendations = recommendations.filter(
      (item) =>
        (!categoryFilter || item.category === categoryFilter) &&
        (!priorityFilter || item.priority === priorityFilter) &&
        (!confidenceFilter || item.confidence === confidenceFilter)
    );

    // --------------------------------------------------
    // 11. RESPONSE
    // --------------------------------------------------

    return res.status(200).json({
      success: true,
      businessId,
      currency,
      generatedAt: now.toISOString(),

      analysisPeriod: {
        currentPeriodStart: currentPeriodStart.toISOString(),
        previousPeriodStart: previousPeriodStart.toISOString(),
        endDate: now.toISOString(),
        periodLengthDays: 30
      },

      filters: {
        category: categoryFilter || "ALL",
        priority: priorityFilter || "ALL",
        confidence: confidenceFilter || "ALL"
      },

      summary: summarize(filteredRecommendations),

      totalGenerated: recommendations.length,
      returnedCount: filteredRecommendations.length,

      dataQuality: {
        productsAnalyzed: products.length,
        ordersAnalyzed: orders.length,
        currentPeriodOrders: currentOrderCount,
        previousPeriodOrders: previousOrderCount,
        currentPeriodSalesDays: currentSalesDays,
        previousPeriodSalesDays: previousSalesDays,
        invalidStockProducts: invalidStockProducts.length,
        invalidPricingProducts: invalidPricingProducts.length,
        salesComparisonAvailable: enoughComparisonData,
        warnings: dataQualityWarnings
      },

      recommendations: filteredRecommendations
    });
  } catch (error) {
    console.error("Get recommendations error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate business recommendations."
    });
  }
};
