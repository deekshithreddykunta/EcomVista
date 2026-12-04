
import prisma from "../config/prisma.js";

const excludedStatuses = ["CANCELLED", "RETURNED"];

const getStartOfDay = (date) => {
  const result = new Date(date);
  result.setUTCHours(0, 0, 0, 0);
  return result;
};

const getNextDay = (date) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + 1);
  return result;
};

const formatDate = (date) => date.toISOString().slice(0, 10);

const getPeriodKey = (date, groupBy) => {
  if (groupBy === "month") {
    return date.toISOString().slice(0, 7);
  }

  if (groupBy === "week") {
    const monday = new Date(date);
    const day = monday.getUTCDay();
    monday.setUTCDate(monday.getUTCDate() - (day === 0 ? 6 : day - 1));
    return formatDate(monday);
  }

  return formatDate(date);
};

const calculateRevenue = (orders) =>
  orders.reduce((sum, order) => sum + Number(order.total), 0);
const allocateNetItemRevenue = (order) => {
  const lineCents = order.items.map((item) =>
    Math.max(0, Math.round(Number(item.lineTotal) * 100))
  );

  const subtotalCents = lineCents.reduce((sum, value) => sum + value, 0);

  const discountCents = Math.min(
    subtotalCents,
    Math.max(0, Math.round(Number(order.discount || 0) * 100))
  );

  if (subtotalCents === 0) {
    return lineCents.map(() => 0);
  }

  const allocations = lineCents.map((amount, index) => {
    const numerator = BigInt(discountCents) * BigInt(amount);
    const denominator = BigInt(subtotalCents);

    return {
      index,
      cents: Number(numerator / denominator),
      remainder: numerator % denominator
    };
  });

  let remaining =
    discountCents -
    allocations.reduce((sum, item) => sum + item.cents, 0);

  const sorted = [...allocations].sort((a, b) => {
    if (a.remainder === b.remainder) {
      return a.index - b.index;
    }

    return a.remainder > b.remainder ? -1 : 1;
  });

  for (let i = 0; i < remaining; i++) {
    sorted[i].cents += 1;
  }

  const discountByIndex = new Array(lineCents.length).fill(0);

  for (const allocation of allocations) {
    discountByIndex[allocation.index] = allocation.cents;
  }

  return lineCents.map(
    (amount, index) =>
      (amount - discountByIndex[index]) / 100
  );
};

const calculateGrowth = (current, previous) => {
  if (previous === 0) {
    return {
      percentage: null,
      isNew: current > 0
    };
  }

  return {
    percentage: Number(
      (((current - previous) / previous) * 100).toFixed(2)
    ),
    isNew: false
  };
};

// GET SALES ANALYTICS
export const getSalesAnalytics = async (req, res) => {
  try {
    const { startDate, endDate, groupBy = "day" } = req.query;

    if (!["day", "week", "month"].includes(groupBy)) {
      return res.status(400).json({
        success: false,
        message: "groupBy must be day, week or month."
      });
    }

    const now = new Date();

    let start;
    let end;

    if (startDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        return res.status(400).json({
          success: false,
          message: "Invalid startDate. Use YYYY-MM-DD."
        });
      }

      start = new Date(`${startDate}T00:00:00.000Z`);
    } else {
      const today = getStartOfDay(now);
      start = new Date(today);
      start.setUTCDate(start.getUTCDate() - 29);
    }

    if (endDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return res.status(400).json({
          success: false,
          message: "Invalid endDate. Use YYYY-MM-DD."
        });
      }

      end = new Date(`${endDate}T00:00:00.000Z`);
    } else {
      end = getStartOfDay(now);
    }

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start > end
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date range."
      });
    }

    // End date is inclusive.
    const endExclusive = getNextDay(end);

    const duration = endExclusive.getTime() - start.getTime();
    const previousStart = new Date(start.getTime() - duration);
    const previousEnd = start;

    const orderSelection = {
      businessId: req.businessId,
      status: {
        notIn: excludedStatuses
      }
    };

    const includeOrderDetails = {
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
    };

    const [currentOrders, previousOrders] = await Promise.all([
      prisma.order.findMany({
        where: {
          ...orderSelection,
          orderDate: {
            gte: start,
            lt: endExclusive
          }
        },
        include: includeOrderDetails,
        orderBy: {
          orderDate: "asc"
        }
      }),

      prisma.order.findMany({
        where: {
          ...orderSelection,
          orderDate: {
            gte: previousStart,
            lt: previousEnd
          }
        },
        include: includeOrderDetails
      })
    ]);

    // SUMMARY METRICS
    const totalRevenue = calculateRevenue(currentOrders);
    const previousRevenue = calculateRevenue(previousOrders);

    const totalOrders = currentOrders.length;

    const previousOrderCount = previousOrders.length;

    const totalDiscounts = currentOrders.reduce(
      (sum, order) => sum + Number(order.discount),
      0
    );

    const totalUnitsSold = currentOrders.reduce(
      (sum, order) =>
        sum +
        order.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
      0
    );

    const averageOrderValue =
      totalOrders > 0 ? totalRevenue / totalOrders : 0;

    const revenueGrowth = calculateGrowth(
      totalRevenue,
      previousRevenue
    );

    const orderGrowth = calculateGrowth(
      totalOrders,
      previousOrderCount
    );

    // SALES TREND
const trendMap = new Map();

for (const order of currentOrders) {
  const key = getPeriodKey(order.orderDate, groupBy);

  if (!trendMap.has(key)) {
    trendMap.set(key, {
      period: key,
      revenue: 0,
      orders: 0,
      unitsSold: 0
    });
  }

  const entry = trendMap.get(key);

  entry.revenue += Number(order.total);
  entry.orders += 1;

  entry.unitsSold += order.items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
}
const salesTrend = Array.from(trendMap.values())
  .sort((a, b) => a.period.localeCompare(b.period))
  .map((item) => ({
    ...item,
    revenue: Number(item.revenue.toFixed(2))
  }));

    // BEST-SELLING PRODUCTS
    const productMap = new Map();

   for (const order of currentOrders) {
  const itemRevenues = allocateNetItemRevenue(order);

  for (let itemIndex = 0; itemIndex < order.items.length; itemIndex++) {
    const item = order.items[itemIndex];
    const product = item.product;

    if (!productMap.has(product.id)) {
      productMap.set(product.id, {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        category: product.category || "Uncategorized",
        quantitySold: 0,
        revenue: 0
      });
    }

    const entry = productMap.get(product.id);

    entry.quantitySold += item.quantity;
    entry.revenue += itemRevenues[itemIndex];
  }
}
    const bestSellingProducts = Array.from(productMap.values())
      .map((product) => ({
        ...product,
        revenue: Number(product.revenue.toFixed(2))
      }))
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .slice(0, 10);

    // CATEGORY PERFORMANCE
    const categoryMap = new Map();

    for (const product of productMap.values()) {
      const category = product.category;

      if (!categoryMap.has(category)) {
        categoryMap.set(category, {
          category,
          quantitySold: 0,
          revenue: 0
        });
      }

      const entry = categoryMap.get(category);

      entry.quantitySold += product.quantitySold;
      entry.revenue += product.revenue;
    }

    const categoryPerformance = Array.from(categoryMap.values())
      .map((category) => ({
        ...category,
        revenue: Number(category.revenue.toFixed(2))
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // ORDER STATUS BREAKDOWN
    const statusMap = new Map();

    for (const order of currentOrders) {
      statusMap.set(
        order.status,
        (statusMap.get(order.status) || 0) + 1
      );
    }

    const orderStatusBreakdown = Array.from(statusMap.entries()).map(
      ([status, count]) => ({
        status,
        count
      })
    );

    return res.status(200).json({
      success: true,
      message: "Sales analytics retrieved successfully.",

      filters: {
        startDate: formatDate(start),
        endDate: formatDate(end),
        groupBy
      },

      summary: {
        totalRevenue: Number(totalRevenue.toFixed(2)),
        previousRevenue: Number(previousRevenue.toFixed(2)),
        revenueGrowth,

        totalOrders,
        previousOrders: previousOrderCount,
        orderGrowth,

        averageOrderValue: Number(averageOrderValue.toFixed(2)),
        totalUnitsSold,
        totalDiscounts: Number(totalDiscounts.toFixed(2))
      },

      salesTrend,
      bestSellingProducts,
      categoryPerformance,
      orderStatusBreakdown
    });
  } catch (error) {
    console.error("Sales analytics error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve sales analytics."
    });
  }
};
