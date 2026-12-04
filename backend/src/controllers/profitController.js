
import prisma from "../config/prisma.js";

const round = (value) => Number(Number(value || 0).toFixed(2));

const getGrowth = (current, previous) => {
  if (current === null || previous === null) {
    return { percentage: null, isNew: false };
  }

  if (previous === 0) {
    return {
      percentage: null,
      isNew: current > 0
    };
  }

  return {
    percentage: round(((current - previous) / previous) * 100),
    isNew: false
  };
};

const getDateRange = (query) => {
  const endDate = query.endDate
    ? new Date(query.endDate)
    : new Date();

  const startDate = query.startDate
    ? new Date(query.startDate)
    : new Date(endDate.getTime() - 29 * 24 * 60 * 60 * 1000);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate > endDate
  ) {
    return null;
  }

  endDate.setHours(23, 59, 59, 999);

  const duration = endDate.getTime() - startDate.getTime() + 1;

  const previousEnd = new Date(startDate.getTime() - 1);
  const previousStart = new Date(previousEnd.getTime() - duration + 1);

  return {
    startDate,
    endDate,
    previousStart,
    previousEnd
  };
};

const fetchOrders = async (businessId, startDate, endDate) => {
  return prisma.order.findMany({
    where: {
      businessId,
      orderDate: {
        gte: startDate,
        lte: endDate
      },
      status: {
        notIn: ["CANCELLED", "RETURNED"]
      }
    },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              category: true
            }
          }
        }
      }
    },
    orderBy: {
      orderDate: "asc"
    }
  });
};

// Uses the historical cost snapshot saved on each order item.
// Missing historical costs are never replaced with today's product cost.
const calculateOrderProfit = (order) => {
  const subtotal = Number(order.subtotal);
  const discount = Number(order.discount);

  const discountRatio = subtotal > 0
    ? Math.min(Math.max(discount / subtotal, 0), 1)
    : 0;

  let revenue = 0;
  let knownCost = 0;
  let knownGrossProfit = 0;
  let knownCostUnits = 0;
  let unknownCostUnits = 0;

  const items = order.items.map((item) => {
    const quantity = Number(item.quantity);
    const grossItemRevenue = Number(item.lineTotal);
    const itemDiscount = grossItemRevenue * discountRatio;
    const netRevenue = grossItemRevenue - itemDiscount;

    const hasKnownCost =
      item.unitCost !== null &&
      item.unitCost !== undefined;

    let itemCost = null;
    let itemGrossProfit = null;

    if (hasKnownCost) {
      itemCost = Number(item.unitCost) * quantity;
      itemGrossProfit = netRevenue - itemCost;

      knownCost += itemCost;
      knownGrossProfit += itemGrossProfit;
      knownCostUnits += quantity;
    } else {
      unknownCostUnits += quantity;
    }

    revenue += netRevenue;

    return {
      productId: item.product.id,
      productName: item.product.name,
      sku: item.product.sku,
      category: item.product.category || "Uncategorized",
      quantity,
      revenue: round(netRevenue),
      cost: itemCost === null ? null : round(itemCost),
      grossProfit: itemGrossProfit === null
        ? null
        : round(itemGrossProfit),
      costKnown: hasKnownCost
    };
  });

  return {
    revenue: round(revenue),
    knownCost: round(knownCost),
    knownGrossProfit: round(knownGrossProfit),
    knownCostUnits,
    unknownCostUnits,
    totalUnits: knownCostUnits + unknownCostUnits,
    profitDataComplete: unknownCostUnits === 0,
    items
  };
};

const createCostCoverage = (knownUnits, unknownUnits) => {
  const totalUnits = knownUnits + unknownUnits;

  return {
    totalUnits,
    knownCostUnits: knownUnits,
    unknownCostUnits: unknownUnits,
    costCoveragePercent: totalUnits > 0
      ? round((knownUnits / totalUnits) * 100)
      : 100
  };
};

export const getProfitAnalytics = async (req, res) => {
  try {
    const businessId = req.businessId;
    const dates = getDateRange(req.query);

    if (!dates) {
      return res.status(400).json({
        success: false,
        message: "Invalid date range. Check startDate and endDate."
      });
    }

    const {
      startDate,
      endDate,
      previousStart,
      previousEnd
    } = dates;

    const [currentOrders, previousOrders] = await Promise.all([
      fetchOrders(businessId, startDate, endDate),
      fetchOrders(businessId, previousStart, previousEnd)
    ]);

    let totalRevenue = 0;
    let knownCost = 0;
    let knownGrossProfit = 0;
    let totalUnitsSold = 0;
    let knownCostUnits = 0;
    let unknownCostUnits = 0;
    let totalDiscounts = 0;

    const productMap = new Map();
    const categoryMap = new Map();
    const trendMap = new Map();

    for (const order of currentOrders) {
      const result = calculateOrderProfit(order);

      totalRevenue += result.revenue;
      knownCost += result.knownCost;
      knownGrossProfit += result.knownGrossProfit;
      totalUnitsSold += result.totalUnits;
      knownCostUnits += result.knownCostUnits;
      unknownCostUnits += result.unknownCostUnits;
      totalDiscounts += Number(order.discount);

      const orderDate = order.orderDate.toISOString().slice(0, 10);

      if (!trendMap.has(orderDate)) {
        trendMap.set(orderDate, {
          period: orderDate,
          revenue: 0,
          knownCost: 0,
          knownGrossProfit: 0,
          knownCostUnits: 0,
          unknownCostUnits: 0
        });
      }

      const daily = trendMap.get(orderDate);

      daily.revenue += result.revenue;
      daily.knownCost += result.knownCost;
      daily.knownGrossProfit += result.knownGrossProfit;
      daily.knownCostUnits += result.knownCostUnits;
      daily.unknownCostUnits += result.unknownCostUnits;

      for (const item of result.items) {
        if (!productMap.has(item.productId)) {
          productMap.set(item.productId, {
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            quantitySold: 0,
            revenue: 0,
            knownCost: 0,
            knownGrossProfit: 0,
            knownCostUnits: 0,
            unknownCostUnits: 0
          });
        }

        const product = productMap.get(item.productId);

        product.quantitySold += item.quantity;
        product.revenue += item.revenue;

        if (item.costKnown) {
          product.knownCost += item.cost;
          product.knownGrossProfit += item.grossProfit;
          product.knownCostUnits += item.quantity;
        } else {
          product.unknownCostUnits += item.quantity;
        }

        if (!categoryMap.has(item.category)) {
          categoryMap.set(item.category, {
            category: item.category,
            revenue: 0,
            knownCost: 0,
            knownGrossProfit: 0,
            knownCostUnits: 0,
            unknownCostUnits: 0,
            quantitySold: 0
          });
        }

        const category = categoryMap.get(item.category);

        category.revenue += item.revenue;
        category.quantitySold += item.quantity;

        if (item.costKnown) {
          category.knownCost += item.cost;
          category.knownGrossProfit += item.grossProfit;
          category.knownCostUnits += item.quantity;
        } else {
          category.unknownCostUnits += item.quantity;
        }
      }
    }

    let previousRevenue = 0;
    let previousKnownCost = 0;
    let previousKnownGrossProfit = 0;
    let previousKnownCostUnits = 0;
    let previousUnknownCostUnits = 0;

    for (const order of previousOrders) {
      const result = calculateOrderProfit(order);

      previousRevenue += result.revenue;
      previousKnownCost += result.knownCost;
      previousKnownGrossProfit += result.knownGrossProfit;
      previousKnownCostUnits += result.knownCostUnits;
      previousUnknownCostUnits += result.unknownCostUnits;
    }

    const revenue = round(totalRevenue);
    const profitDataComplete = unknownCostUnits === 0;

    const cost = profitDataComplete
      ? round(knownCost)
      : null;

    const grossProfit = profitDataComplete
      ? round(knownGrossProfit)
      : null;

    const profitMargin = profitDataComplete && revenue > 0
      ? round((grossProfit / revenue) * 100)
      : profitDataComplete
        ? 0
        : null;

    const previousProfitComplete = previousUnknownCostUnits === 0;

    const previousCost = previousProfitComplete
      ? round(previousKnownCost)
      : null;

    const previousGrossProfit = previousProfitComplete
      ? round(previousKnownGrossProfit)
      : null;

    const bestProducts = Array.from(productMap.values())
      .map((product) => {
        const complete = product.unknownCostUnits === 0;

        const productRevenue = round(product.revenue);
        const productCost = complete
          ? round(product.knownCost)
          : null;

        const productGrossProfit = complete
          ? round(product.knownGrossProfit)
          : null;

        return {
          productId: product.productId,
          productName: product.productName,
          sku: product.sku,
          quantitySold: product.quantitySold,
          revenue: productRevenue,
          cost: productCost,
          grossProfit: productGrossProfit,
          profitMargin: complete && productRevenue > 0
            ? round((productGrossProfit / productRevenue) * 100)
            : complete
              ? 0
              : null,
          profitDataComplete: complete,
          costCoverage: createCostCoverage(
            product.knownCostUnits,
            product.unknownCostUnits
          ),
          knownCostOfGoodsSold: round(product.knownCost),
          knownCostGrossProfit: round(product.knownGrossProfit)
        };
      })
      .sort((a, b) =>
        (b.grossProfit ?? b.knownCostGrossProfit) -
        (a.grossProfit ?? a.knownCostGrossProfit)
      );

    const categoryPerformance = Array.from(categoryMap.values())
      .map((category) => {
        const complete = category.unknownCostUnits === 0;

        const categoryRevenue = round(category.revenue);
        const categoryCost = complete
          ? round(category.knownCost)
          : null;

        const categoryGrossProfit = complete
          ? round(category.knownGrossProfit)
          : null;

        return {
          category: category.category,
          quantitySold: category.quantitySold,
          revenue: categoryRevenue,
          cost: categoryCost,
          grossProfit: categoryGrossProfit,
          profitMargin: complete && categoryRevenue > 0
            ? round((categoryGrossProfit / categoryRevenue) * 100)
            : complete
              ? 0
              : null,
          profitDataComplete: complete,
          costCoverage: createCostCoverage(
            category.knownCostUnits,
            category.unknownCostUnits
          ),
          knownCostOfGoodsSold: round(category.knownCost),
          knownCostGrossProfit: round(category.knownGrossProfit)
        };
      })
      .sort((a, b) =>
        (b.grossProfit ?? b.knownCostGrossProfit) -
        (a.grossProfit ?? a.knownCostGrossProfit)
      );

    const profitTrend = Array.from(trendMap.values())
      .map((day) => {
        const complete = day.unknownCostUnits === 0;

        return {
          period: day.period,
          revenue: round(day.revenue),
          cost: complete ? round(day.knownCost) : null,
          grossProfit: complete ? round(day.knownGrossProfit) : null,
          profitDataComplete: complete,
          costCoverage: createCostCoverage(
            day.knownCostUnits,
            day.unknownCostUnits
          )
        };
      });

    return res.status(200).json({
      success: true,
      dateRange: {
        startDate,
        endDate
      },
      summary: {
        totalRevenue: revenue,
        costOfGoodsSold: cost,
        grossProfit,
        profitMargin,
        profitDataComplete,
        costCoverage: createCostCoverage(
          knownCostUnits,
          unknownCostUnits
        ),
        knownCostOfGoodsSold: round(knownCost),
        knownCostGrossProfit: round(knownGrossProfit),
        totalUnitsSold,
        totalDiscounts: round(totalDiscounts),
        previousRevenue: round(previousRevenue),
        previousCostOfGoodsSold: previousCost,
        previousGrossProfit,
        revenueGrowth: getGrowth(revenue, round(previousRevenue)),
        profitGrowth: profitDataComplete && previousProfitComplete
          ? getGrowth(grossProfit, previousGrossProfit)
          : null
      },
      productProfitability: bestProducts,
      categoryProfitability: categoryPerformance,
      profitTrend
    });
  } catch (error) {
    console.error("Profit analytics error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to calculate profit analytics."
    });
  }
};
