
import prisma from "../config/prisma.js";

const round = (value) =>
  Number(Number(value || 0).toFixed(2));

const addDays = (date, days) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

const dateKey = (date) => date.toISOString().slice(0, 10);

const getNumber = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed)) return fallback;

  return Math.min(Math.max(parsed, min), max);
};

const validMethods = [
  "simple_average",
  "moving_average",
  "weighted_moving_average",
  "trend_adjusted"
];

const MIN_SALES_DAYS = 7;
const MIN_ORDERS = 10;
const MIN_BACKTEST_SALES_DAYS = 7;

// Calculate the slope using linear regression.
const calculateTrend = (values) => {
  const recent = values.slice(-14);

  if (recent.length < 2) return 0;

  const n = recent.length;
  const xMean = (n - 1) / 2;

  const yMean =
    recent.reduce((sum, value) => sum + value, 0) / n;

  let numerator = 0;
  let denominator = 0;

  recent.forEach((value, index) => {
    numerator += (index - xMean) * (value - yMean);
    denominator += (index - xMean) ** 2;
  });

  return denominator === 0 ? 0 : numerator / denominator;
};

const countSalesDays = (values) =>
  values.filter((value) => value > 0).length;

// Standard forecasting calculations.
// Keep full precision internally. Round only in the API response.
const forecastSeries = (values, method, horizon) => {
  if (!values.length) {
    return Array(horizon).fill(0);
  }

  const recent = values.slice(-7);

  const simpleAverage =
    values.reduce((sum, value) => sum + value, 0) /
    values.length;

  const movingAverage =
    recent.reduce((sum, value) => sum + value, 0) /
    recent.length;

  let weightedTotal = 0;
  let weightTotal = 0;

  recent.forEach((value, index) => {
    const weight = index + 1;

    weightedTotal += value * weight;
    weightTotal += weight;
  });

  const weightedAverage = weightedTotal / weightTotal;
  const trend = calculateTrend(values);

  let baseline;

  switch (method) {
    case "simple_average":
      baseline = simpleAverage;
      break;

    case "moving_average":
      baseline = movingAverage;
      break;

    case "weighted_moving_average":
      baseline = weightedAverage;
      break;

    case "trend_adjusted":
      baseline = weightedAverage;
      break;

    default:
      baseline = simpleAverage;
  }

  return Array.from({ length: horizon }, (_, index) => {
    const trendAdjustment =
      method === "trend_adjusted"
        ? trend * (index + 1)
        : 0;

    return Math.max(0, baseline + trendAdjustment);
  });
};

// Conservative fallback for sparse sales history.
const forecastWithSafeguards = (
  values,
  requestedMethod,
  horizon
) => {
  const salesDays = countSalesDays(values);

  if (salesDays === 0) {
    return {
      values: Array(horizon).fill(0),
      effectiveMethod: "insufficient_sales_data",
      fallbackApplied: true
    };
  }

  if (salesDays < MIN_SALES_DAYS) {
    const historicalAverage =
      values.reduce((sum, value) => sum + value, 0) /
      values.length;

    const dampeningFactor = Math.min(
      1,
      salesDays / MIN_SALES_DAYS
    );

    const conservativeDailyValue =
      historicalAverage * dampeningFactor;

    return {
      values: Array.from(
        { length: horizon },
        () => conservativeDailyValue
      ),
      effectiveMethod: "conservative_simple_average",
      fallbackApplied: true
    };
  }

  return {
    values: forecastSeries(
      values,
      requestedMethod,
      horizon
    ),
    effectiveMethod: requestedMethod,
    fallbackApplied: false
  };
};

// Historical rolling backtesting.
const calculateBacktest = (values, method) => {
  const salesDays = countSalesDays(values);

  if (values.length < 8) {
    return {
      status: "INSUFFICIENT_HISTORY",
      evaluatedDays: 0,
      meanAbsoluteError: null,
      weightedAbsolutePercentageError: null,
      message:
        "At least 8 historical days are needed for backtesting."
    };
  }

  if (salesDays < MIN_BACKTEST_SALES_DAYS) {
    return {
      status: "INSUFFICIENT_DATA",
      evaluatedDays: 0,
      meanAbsoluteError: null,
      weightedAbsolutePercentageError: null,
      message:
        `Only ${salesDays} days contain sales. At least ${MIN_BACKTEST_SALES_DAYS} sales days are required before comparing forecasting methods.`
    };
  }

  const testDays = Math.min(7, values.length - 7);
  const startIndex = values.length - testDays;

  let absoluteErrorTotal = 0;
  let actualTotal = 0;

  for (let i = startIndex; i < values.length; i++) {
    const trainingValues = values.slice(0, i);
    const actual = values[i];

    const trainingSalesDays =
      countSalesDays(trainingValues);

    let predicted;

    if (trainingSalesDays < MIN_SALES_DAYS) {
      const fallback = forecastWithSafeguards(
        trainingValues,
        "simple_average",
        1
      );

      predicted = fallback.values[0];
    } else {
      predicted = forecastSeries(
        trainingValues,
        method,
        1
      )[0];
    }

    absoluteErrorTotal += Math.abs(actual - predicted);
    actualTotal += actual;
  }

  const mae = absoluteErrorTotal / testDays;

  const wape =
    actualTotal > 0
      ? (absoluteErrorTotal / actualTotal) * 100
      : null;

  return {
    status: "COMPLETED",
    evaluatedDays: testDays,
    meanAbsoluteError: round(mae),
    weightedAbsolutePercentageError:
      wape === null ? null : round(wape),
    message:
      wape === null
        ? "Actual revenue was zero during the evaluation period. Percentage error cannot be calculated."
        : "Accuracy metrics compare historical predictions with actual revenue using rolling historical test periods."
  };
};

const getConfidence = (salesDays, totalOrders) => {
  if (salesDays >= 21 && totalOrders >= 30) {
    return "HIGH";
  }

  if (
    salesDays >= MIN_SALES_DAYS &&
    totalOrders >= MIN_ORDERS
  ) {
    return "MEDIUM";
  }

  return "LOW";
};

export const getForecast = async (req, res) => {
  try {
    const businessId = req.businessId;

    const historyDays = getNumber(
      req.query.historyDays,
      30,
      7,
      365
    );

    const forecastDays = getNumber(
      req.query.forecastDays,
      7,
      1,
      30
    );

    const leadTimeDays = getNumber(
      req.query.leadTimeDays,
      7,
      1,
      90
    );

    const requestedMethod =
      req.query.method || "weighted_moving_average";

    if (!validMethods.includes(requestedMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid forecasting method.",
        allowedMethods: validMethods
      });
    }

    const today = new Date();

    const todayStart = new Date(Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate()
    ));

    const tomorrow = addDays(todayStart, 1);

    const historyStart = addDays(
      todayStart,
      -(historyDays - 1)
    );

    const [orders, products] = await Promise.all([
      prisma.order.findMany({
        where: {
          businessId,
          orderDate: {
            gte: historyStart,
            lt: tomorrow
          },
          status: {
            notIn: ["CANCELLED", "RETURNED"]
          }
        },
        include: {
          items: {
            select: {
              productId: true,
              quantity: true
            }
          }
        },
        orderBy: {
          orderDate: "asc"
        }
      }),

      prisma.product.findMany({
        where: {
          businessId,
          isActive: true
        },
        select: {
          id: true,
          name: true,
          sku: true,
          category: true,
          stockQuantity: true,
          reorderLevel: true
        },
        orderBy: {
          name: "asc"
        }
      })
    ]);

    // Build complete daily history, including zero-sales days.
    const dailyHistory = [];

    for (let i = 0; i < historyDays; i++) {
      const date = addDays(historyStart, i);

      dailyHistory.push({
        date: dateKey(date),
        revenue: 0,
        orders: 0,
        unitsSold: 0
      });
    }

    const dailyIndex = new Map(
      dailyHistory.map((day, index) => [day.date, index])
    );

    const productDailySales = new Map();

    let totalRevenue = 0;
    let totalOrders = 0;
    let totalUnitsSold = 0;

    for (const order of orders) {
      const key = dateKey(order.orderDate);
      const index = dailyIndex.get(key);

      if (index === undefined) continue;

      const day = dailyHistory[index];
      const orderRevenue = Number(order.total);

      day.revenue += orderRevenue;
      day.orders += 1;

      totalRevenue += orderRevenue;
      totalOrders += 1;

      for (const item of order.items) {
        day.unitsSold += item.quantity;
        totalUnitsSold += item.quantity;

        if (!productDailySales.has(item.productId)) {
          productDailySales.set(
            item.productId,
            Array(historyDays).fill(0)
          );
        }

        productDailySales.get(item.productId)[index] +=
          item.quantity;
      }
    }

    const revenueValues = dailyHistory.map(
      (day) => day.revenue
    );

    const orderValues = dailyHistory.map(
      (day) => day.orders
    );

    const unitValues = dailyHistory.map(
      (day) => day.unitsSold
    );

    const salesDays = countSalesDays(orderValues);

    const confidence = getConfidence(
      salesDays,
      totalOrders
    );

    const enoughHistory =
      salesDays >= MIN_SALES_DAYS &&
      totalOrders >= MIN_ORDERS;

    // Compare forecasting methods.
    const methodComparison = validMethods.map((method) => {
      const forecastResult = forecastWithSafeguards(
        revenueValues,
        method,
        forecastDays
      );

      return {
        method,
        effectiveMethod: forecastResult.effectiveMethod,
        fallbackApplied: forecastResult.fallbackApplied,
        expectedRevenue: round(
          forecastResult.values.reduce(
            (sum, value) => sum + value,
            0
          )
        ),
        backtest: calculateBacktest(revenueValues, method)
      };
    });

    const revenueResult = forecastWithSafeguards(
      revenueValues,
      requestedMethod,
      forecastDays
    );

    const orderResult = forecastWithSafeguards(
      orderValues,
      requestedMethod,
      forecastDays
    );

    const unitResult = forecastWithSafeguards(
      unitValues,
      requestedMethod,
      forecastDays
    );

    const revenueForecast = revenueResult.values;
    const orderForecast = orderResult.values;
    const unitForecast = unitResult.values;

    const expectedRevenue = round(
      revenueForecast.reduce((sum, value) => sum + value, 0)
    );

    const expectedOrders = round(
      orderForecast.reduce((sum, value) => sum + value, 0)
    );

    const expectedUnits = round(
      unitForecast.reduce((sum, value) => sum + value, 0)
    );

    const averageDailyRevenue =
      totalRevenue / historyDays;

    const averageDailyOrders =
      totalOrders / historyDays;

    const averageDailyUnits =
      totalUnitsSold / historyDays;

    // Round values for display, not during calculations.
    const forecastTrend = [];

    for (let i = 0; i < forecastDays; i++) {
      forecastTrend.push({
        date: dateKey(addDays(tomorrow, i)),
        expectedRevenue: round(revenueForecast[i]),
        expectedOrders: Number(orderForecast[i] || 0),
        expectedUnits: round(unitForecast[i])
      });
    }

    // Product-level demand and stock recommendations.
    const productForecasts = products.map((product) => {
      const dailyDemandHistory =
        productDailySales.get(product.id) ||
        Array(historyDays).fill(0);

      const unitsSold = dailyDemandHistory.reduce(
        (sum, value) => sum + value,
        0
      );

      const productSalesDays =
        countSalesDays(dailyDemandHistory);

      const averageDailyDemand =
        unitsSold / historyDays;

      const productForecastResult = forecastWithSafeguards(
        dailyDemandHistory,
        requestedMethod,
        forecastDays
      );

      const futureDemand = productForecastResult.values;

      const expectedDemand = round(
        futureDemand.reduce((sum, value) => sum + value, 0)
      );

      const forecastDailyDemand =
        futureDemand.length > 0
          ? futureDemand.reduce(
              (sum, value) => sum + value,
              0
            ) / futureDemand.length
          : 0;

      const currentStock = product.stockQuantity;
      const reorderLevel = product.reorderLevel;

      const reliableProductHistory =
        productSalesDays >= MIN_SALES_DAYS;

      const stockCoverageDays =
        reliableProductHistory && averageDailyDemand > 0
          ? round(currentStock / averageDailyDemand)
          : null;

      const predictedStockoutDate =
        reliableProductHistory && averageDailyDemand > 0
          ? dateKey(
              addDays(
                todayStart,
                Math.ceil(currentStock / averageDailyDemand)
              )
            )
          : null;

      // Sparse history uses the configured reorder threshold only.
      let recommendedReorderQuantity;

      if (!reliableProductHistory) {
        recommendedReorderQuantity = Math.max(
          0,
          reorderLevel - currentStock
        );
      } else {
        const targetStock =
          forecastDailyDemand * leadTimeDays +
          reorderLevel;

        recommendedReorderQuantity = Math.max(
          0,
          Math.ceil(targetStock - currentStock)
        );
      }

      let stockStatus = "NO_SALES_DATA";

      let recommendationReason =
        "There is not enough product sales history to estimate demand reliably.";

      if (currentStock <= 0) {
        stockStatus = "OUT_OF_STOCK";

        recommendationReason =
          "The product currently has no available stock.";
      } else if (currentStock < reorderLevel) {
        stockStatus = "REORDER_SOON";

        if (!reliableProductHistory) {
          recommendationReason =
            `Current stock is below the configured reorder level of ${reorderLevel} units. This is a stock-policy warning, not a demand-based prediction.`;
        } else {
          recommendationReason =
            `Available stock is below the estimated lead-time requirement plus the configured safety-stock allowance of ${reorderLevel} units.`;
        }
      } else if (
        reliableProductHistory &&
        recommendedReorderQuantity > 0
      ) {
        stockStatus = "REORDER_SOON";

        recommendationReason =
          "Forecasted demand during supplier lead time indicates that additional stock may be required.";
      } else if (
        reliableProductHistory &&
        stockCoverageDays !== null &&
        stockCoverageDays <= leadTimeDays
      ) {
        stockStatus = "LOW_STOCK";

        recommendationReason =
          "Estimated stock coverage is within the supplier lead-time period.";
      } else if (reliableProductHistory) {
        stockStatus = "STOCK_SUFFICIENT";

        recommendationReason =
          "Current stock is sufficient based on the available historical demand estimate.";
      }

      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        category: product.category || "Uncategorized",
        currentStock,
        reorderLevel,
        unitsSold,
        productSalesDays,
        averageDailyDemand: round(averageDailyDemand),
        expectedDemand,
        demandForecastMethod:
          productForecastResult.effectiveMethod,
        stockCoverageDays,
        predictedStockoutDate,
        stockoutEstimateStatus: reliableProductHistory
          ? "ESTIMATE_AVAILABLE"
          : "INSUFFICIENT_PRODUCT_HISTORY",
        recommendedReorderQuantity,
        stockStatus,
        recommendationReason
      };
    });

    const reorderRecommendations = productForecasts.filter(
      (product) =>
        product.stockStatus === "REORDER_SOON" ||
        product.stockStatus === "LOW_STOCK" ||
        product.stockStatus === "OUT_OF_STOCK"
    );

    const selectedBacktest = calculateBacktest(
      revenueValues,
      requestedMethod
    );

    return res.status(200).json({
      success: true,

      method: requestedMethod,

      effectiveMethod: revenueResult.effectiveMethod,

      fallbackApplied: revenueResult.fallbackApplied,

      availableMethods: validMethods,

      settings: {
        historyDays,
        forecastDays,
        leadTimeDays
      },

      historicalSummary: {
        totalRevenue: round(totalRevenue),
        totalOrders,
        totalUnitsSold,
        salesDays,
        averageDailyRevenue: round(averageDailyRevenue),
        averageDailyOrders: round(averageDailyOrders),
        averageDailyUnits: round(averageDailyUnits)
      },

      forecastSummary: {
        expectedRevenue,
        expectedOrders,
        expectedUnits,
        confidence
      },

      methodComparison,

      historicalTrend: dailyHistory.map((day) => ({
        ...day,
        revenue: round(day.revenue)
      })),

      forecastTrend,

      productForecasts,

      reorderRecommendations,

      accuracyEvaluation: selectedBacktest,

      dataQuality: {
        confidence,
        sufficientHistory: enoughHistory,

        message: enoughHistory
          ? "There is enough sales history for the selected forecasting method, but future results may still differ from estimates."
          : `Limited sales history: ${salesDays} sales days and ${totalOrders} orders were found. A conservative baseline is being used. Collect at least ${MIN_SALES_DAYS} sales days and ${MIN_ORDERS} orders before relying on advanced forecasts or method comparisons.`,

        backtestingMessage:
          selectedBacktest.status === "COMPLETED"
            ? "Historical backtesting completed. Its errors describe past test periods and do not guarantee future accuracy."
            : selectedBacktest.message
      }
    });
  } catch (error) {
    console.error("Forecasting error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate business forecasts."
    });
  }
};
