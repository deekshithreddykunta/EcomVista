
import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lightbulb,
  Package,
  Search,
  ShoppingBag,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  businessApi,
  getApiErrorMessage,
} from "./services/api.js";

/* --------------------------------------------------
   SAMPLE DATA
   Used only by modules not yet connected to live APIs.
-------------------------------------------------- */

const monthlyData = [
  { month: "Jan", revenue: 72000, orders: 120 },
  { month: "Feb", revenue: 85000, orders: 145 },
  { month: "Mar", revenue: 79000, orders: 132 },
  { month: "Apr", revenue: 105000, orders: 180 },
  { month: "May", revenue: 98000, orders: 172 },
  { month: "Jun", revenue: 118000, orders: 205 },
  { month: "Jul", revenue: 110000, orders: 198 },
  { month: "Aug", revenue: 137000, orders: 235 },
  { month: "Sep", revenue: 128000, orders: 221 },
  { month: "Oct", revenue: 151000, orders: 260 },
  { month: "Nov", revenue: 143000, orders: 248 },
  { month: "Dec", revenue: 172000, orders: 290 },
];

const pageData = {
  Sales: {
    eyebrow: "SALES PERFORMANCE",
    title: "Sales Analytics",
    description: "Understand revenue, order performance and sales trends.",
    metrics: [
      ["Total Revenue", "₹12.8L", "+12.8%", Wallet],
      ["Total Orders", "2,486", "+8.4%", ShoppingBag],
      ["Average Order Value", "₹515", "+5.2%", TrendingUp],
      ["Units Sold", "4,820", "+10.1%", Package],
    ],
    columns: ["Month", "Revenue", "Orders", "Performance"],
    rows: [
      ["January", "₹72,000", "120", "Good"],
      ["February", "₹85,000", "145", "Good"],
      ["March", "₹79,000", "132", "Stable"],
      ["April", "₹1,05,000", "180", "High"],
      ["May", "₹98,000", "172", "Good"],
      ["June", "₹1,18,000", "205", "High"],
    ],
  },

  Products: {
    eyebrow: "PRODUCT INTELLIGENCE",
    title: "Product Analytics",
    description: "Discover your best-performing products and product categories.",
    metrics: [
      ["Total Products", "186", "+12", Package],
      ["Top Product Sales", "₹2.45L", "+18.2%", TrendingUp],
      ["Categories", "12", "+2", ShoppingBag],
      ["Low-performing Products", "14", "-3", AlertTriangle],
    ],
    columns: ["Product", "Category", "Sales", "Units Sold"],
    rows: [
      ["Wireless Headphones", "Electronics", "₹2.45L", "420"],
      ["Smart Watch Pro", "Wearables", "₹1.86L", "315"],
      ["Portable Speaker", "Electronics", "₹1.42L", "280"],
      ["Power Bank 20K", "Accessories", "₹98K", "190"],
      ["Bluetooth Keyboard", "Accessories", "₹76K", "145"],
    ],
  },

  Inventory: {
    eyebrow: "STOCK INTELLIGENCE",
    title: "Inventory Management",
    description: "Monitor stock levels, identify shortages and plan replenishment.",
    metrics: [
      ["Total Products", "186", "Tracked items", Package],
      ["Low Stock Items", "12", "Needs attention", AlertTriangle],
      ["Out of Stock", "4", "Immediate action", AlertTriangle],
      ["Healthy Stock", "170", "Available items", CheckCircle2],
    ],
    columns: ["Product", "Available Stock", "Reorder Level", "Status"],
    rows: [
      ["Wireless Headphones", "18", "25", "Low Stock"],
      ["Smart Watch Pro", "72", "20", "Healthy"],
      ["Portable Speaker", "8", "15", "Low Stock"],
      ["Power Bank 20K", "0", "20", "Out of Stock"],
      ["Bluetooth Keyboard", "54", "15", "Healthy"],
    ],
  },


  "Profit Analysis": {
    eyebrow: "FINANCIAL INTELLIGENCE",
    title: "Profit Analysis",
    description: "Understand how revenue, costs and expenses affect profitability.",
    metrics: [
      ["Total Revenue", "₹12.8L", "Current period", Wallet],
      ["Cost of Goods Sold", "₹9.38L", "Cost coverage", ArrowDownRight],
      ["Gross Profit", "₹3.42L", "Current period", TrendingUp],
      ["Profit Margin", "26.7%", "Current period", BarChart3],
    ],
    columns: ["Category", "Revenue", "Cost", "Gross Profit", "Profit Margin"],
    rows: [],
  },

  Forecasting: {
    eyebrow: "PREDICTIVE ANALYTICS",
    title: "Business Forecasting",
    description: "Explore data-driven sales and product demand forecasts based on your business history.",
    metrics: [],
columns: ["Forecast Date", "Expected Revenue", "Expected Orders", "Expected Units"],
rows: [],
  },

  "Data Management": {
    eyebrow: "DATA WORKSPACE",
    title: "Data Management",
    description: "Select business data files and inspect their structure before analysis.",
    metrics: [
      ["Datasets", "8", "Sample workspace", DatabaseIcon],
      ["Records", "12,450", "Sample records", FileSpreadsheet],
      ["Validation Issues", "6", "Needs review", AlertTriangle],
      ["Data Quality", "98.2%", "Sample score", CheckCircle2],
    ],
    columns: ["Dataset", "Type", "Records", "Status"],
    rows: [
      ["Sales Data", "CSV", "4,250", "Processed"],
      ["Product Data", "CSV", "1,200", "Processed"],
      ["Inventory Data", "CSV", "2,100", "Processed"],
      ["Customer Data", "CSV", "4,900", "Processed"],
    ],
  },

  Recommendations: {
    eyebrow: "EXPLAINABLE INTELLIGENCE",
    title: "Business Recommendations",
    description: "Review suggested actions together with the reasons behind them.",
   metrics: [
  ["Total Recommendations", "â€”", "Generated insights", BrainCircuit],
  ["Critical Priority", "â€”", "Immediate attention", AlertTriangle],
  ["High Priority", "â€”", "Review suggested", Lightbulb],
  ["Products Analyzed", "â€”", "Products evaluated", CheckCircle2],
],
    columns: ["Area", "Observation", "Suggested Action", "Priority"],
    rows: [
      ["Inventory", "Headphones stock is low", "Review reorder quantity", "High"],
      ["Sales", "Revenue is increasing", "Review sales targets", "Medium"],
      ["Products", "Speaker sales are stable", "Monitor demand", "Medium"],
      ["Profit", "Costs increased", "Review product expenses", "High"],
    ],
  },

  Simulations: {
    eyebrow: "WHAT-IF ANALYSIS",
    title: "Business Simulations",
    description: "Explore how pricing and discount changes may affect revenue.",
    metrics: [],
    columns: ["Scenario", "Price Change", "Discount", "Purpose"],
    rows: [
      ["Current Strategy", "0%", "10%", "Baseline"],
      ["Price Increase", "+5%", "10%", "Test higher pricing"],
      ["Discount Offer", "0%", "15%", "Test promotion"],
    ],
  },

  "Decision Tracker": {
    eyebrow: "DECISION INTELLIGENCE",
    title: "Decision Tracker",
    description: "Record business decisions and compare expected outcomes with actual results.",
    metrics: [
      ["Total Decisions", "8", "Sample records", ClipboardIcon],
      ["Implemented", "5", "Completed actions", CheckCircle2],
      ["In Progress", "2", "Being monitored", Activity],
      ["Under Review", "1", "Needs evaluation", AlertTriangle],
    ],
    columns: ["Decision", "Expected Outcome", "Actual Outcome", "Status"],
    rows: [
      ["Headphone reorder", "Avoid stockout", "Stock improved", "Completed"],
      ["Price adjustment", "Increase margin", "Being measured", "In Progress"],
      ["Discount campaign", "Increase orders", "Review pending", "Under Review"],
    ],
  },
  "Employee Management": {
    eyebrow: "TEAM MANAGEMENT",
    title: "Employee Management",
    description: "Invite employees, assign responsibilities and manage your team.",
    metrics: [],
    columns: [],
    rows: [],
  },
  Reports: {
    eyebrow: "BUSINESS REPORTING",
    title: "Reports & Exports",
description: "Explore and export business performance reports generated from your recorded sales data.",
    metrics: [
      ["Available Reports", "8", "Sample reports", FileSpreadsheet],
      ["Sales Reports", "3", "Available", TrendingUp],
      ["Inventory Reports", "2", "Available", Package],
      ["Financial Reports", "3", "Available", Wallet],
    ],
    columns: ["Report", "Category", "Period", "Availability"],
    rows: [
      ["Sales Performance", "Sales", "This year", "Available"],
      ["Product Performance", "Products", "This year", "Available"],
      ["Inventory Summary", "Inventory", "This month", "Available"],
      ["Profit Summary", "Finance", "This year", "Available"],
    ],
  },
};

// Small icon aliases used in the page configuration.
function DatabaseIcon(props) {
  return <FileSpreadsheet {...props} />;
}

function ClipboardIcon(props) {
  return <FileSpreadsheet {...props} />;
}

function downloadCSV(filename, headers, rows) {
  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

function Metric({ item, index }) {
  const [label, value, change, Icon] = item;

  return (
    <motion.div
      className="module-metric"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.07 }}
      whileHover={{ y: -5 }}
    >
      <div className="module-metric-top">
        <span className="module-metric-icon">
          <Icon size={19} />
        </span>
        <span className="module-metric-change">{change}</span>
      </div>

      <div className="module-metric-label">{label}</div>
      <div className="module-metric-value">{value}</div>
    </motion.div>
  );
}

function DataTable({ columns, rows, search, setSearch }) {
  const filtered = rows.filter((row) =>
    row.join(" ").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="module-panel">
      <div className="module-panel-heading">
        <div>
          <h3>Detailed Overview</h3>
          <p>Review and search your business records.</p>
        </div>

        <div className="module-search">
          <Search size={15} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search records..."
          />
        </div>
      </div>

      <div className="module-table-scroll">
        <table className="module-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>

          <tbody>
            {filtered.map((row, index) => (
              <tr key={`${row[0]}-${index}`}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>
                    {cellIndex === row.length - 1 ? (
                      <span className="module-status">{cell}</span>
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="module-empty">
                  No matching records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="module-table-footer">
        Showing {filtered.length} of {rows.length} records
      </div>
    </div>
  );
}




function SimulationPanel({ businessId, products = [] }) {
  const [mode, setMode] = useState("pricing");
  const [productId, setProductId] = useState("");
  const [proposedPrice, setProposedPrice] = useState("");
  const [discountPercentage, setDiscountPercentage] = useState(10);
  const [expectedQuantity, setExpectedQuantity] = useState("");
  const [fixedCosts, setFixedCosts] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedScenarios, setSavedScenarios] = useState([]);
const [scenarioName, setScenarioName] = useState("");
const [scenarioLoading, setScenarioLoading] = useState(false);
const [scenarioMessage, setScenarioMessage] = useState("");
const [selectedScenarioIds, setSelectedScenarioIds] = useState([]);
useEffect(() => {
  let cancelled = false;

  const loadScenarios = async () => {
    setScenarioLoading(true);

    try {
      const response = await businessApi.simulationScenarios(businessId);

      if (!cancelled) {
        setSavedScenarios(response.data?.scenarios || []);
      }
    } catch (err) {
      if (!cancelled) {
        setScenarioMessage(
          getApiErrorMessage(err) ||
            "Unable to load saved scenarios."
        );
      }
    } finally {
      if (!cancelled) {
        setScenarioLoading(false);
      }
    }
  };

  if (businessId) {
    loadScenarios();
  }

  return () => {
    cancelled = true;
  };
}, [businessId]);
const toggleScenarioSelection = (scenarioId) => {
  setSelectedScenarioIds((previous) =>
    previous.includes(scenarioId)
      ? previous.filter((id) => id !== scenarioId)
      : [...previous, scenarioId]
  );
};

const selectedScenarios = savedScenarios.filter((scenario) =>
  selectedScenarioIds.includes(scenario.id)
);
  const selectedProduct = products.find(
    (product) => product.id === productId
  );

  const formatCurrency = (value) =>
    value === null || value === undefined
      ? "Unavailable"
      : `₹${Number(value).toLocaleString("en-IN", {
          maximumFractionDigits: 2,
        })}`;

  const runSimulation = async () => {
    if (!productId) {
      setError("Please select a product.");
      return;
    }

    const quantity =
      expectedQuantity.trim() === ""
        ? undefined
        : Number(expectedQuantity);

    if (
      quantity !== undefined &&
      (!Number.isInteger(quantity) ||
        quantity < 0 ||
        quantity > 1000000)
    ) {
      setError("Expected quantity must be a whole number from 0 to 1000000.");
      return;
    }

    if (
      mode === "pricing" &&
      (!Number.isFinite(Number(proposedPrice)) ||
        Number(proposedPrice) <= 0)
    ) {
      setError("Enter a valid proposed selling price.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    const payload = {
      productId,
      ...(quantity !== undefined
        ? { expectedSalesQuantity: quantity }
        : {}),
      ...(mode === "pricing"
        ? { proposedSellingPrice: Number(proposedPrice) }
        : { discountPercentage: Number(discountPercentage) }),
    };

    try {
      const response =
        mode === "pricing"
          ? await businessApi.simulatePricing(businessId, payload)
          : await businessApi.simulateDiscount(businessId, payload);

      setResult(response.data?.simulation || null);

      if (!response.data?.simulation) {
        setError("The simulation returned no result.");
      }
    } catch (err) {
      setError(
        getApiErrorMessage(err) ||
          "Unable to complete the simulation."
      );
    } finally {
      setLoading(false);
    }
  };

  const saveScenario = async () => {
    if (!result || !selectedProduct) {
      setScenarioMessage("Run a simulation before saving it.");
      return;
    }

    if (!scenarioName.trim()) {
      setScenarioMessage("Enter a name for this scenario.");
      return;
    }

    setScenarioLoading(true);
    setScenarioMessage("");

    const inputs = {
      productId,
      ...(mode === "pricing"
        ? { proposedSellingPrice: Number(proposedPrice) }
        : { discountPercentage: Number(discountPercentage) }),
      ...(expectedQuantity.trim() !== ""
        ? { expectedSalesQuantity: Number(expectedQuantity) }
        : {}),
    };

    try {
      const response = await businessApi.saveSimulationScenario(
        businessId,
        {
          name: scenarioName.trim(),
          simulationType: mode === "pricing" ? "PRICING" : "DISCOUNT",
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          productSku: selectedProduct.sku || null,
          inputs,
          result,
        }
      );

      if (response.data?.scenario) {
        setSavedScenarios((previous) => [
          response.data.scenario,
          ...previous,
        ]);
      }

      setScenarioName("");
      setScenarioMessage("Scenario saved successfully.");
    } catch (err) {
      setScenarioMessage(
        getApiErrorMessage(err) || "Unable to save this scenario."
      );
    } finally {
      setScenarioLoading(false);
    }
  };

  const deleteScenario = async (scenarioId) => {
    setScenarioLoading(true);
    setScenarioMessage("");

    try {
      await businessApi.deleteSimulationScenario(
        businessId,
        scenarioId
      );

      setSavedScenarios((previous) =>
        previous.filter((scenario) => scenario.id !== scenarioId)
      );

      setScenarioMessage("Scenario deleted successfully.");
    } catch (err) {
      setScenarioMessage(
        getApiErrorMessage(err) || "Unable to delete this scenario."
      );
    } finally {
      setScenarioLoading(false);
    }
  };
const exportSavedScenarios = () => {
  const headers = [
    "Scenario Name",
    "Simulation Type",
    "Product",
    "SKU",
    "Saved At",
    "Current Revenue",
    "Simulated Revenue",
    "Current Profit",
    "Simulated Profit",
    "Current Margin",
    "Simulated Margin",
  ];

  const rows = savedScenarios.map((scenario) => {
    const current = scenario.result?.current;
    const simulated =
      scenario.simulationType === "PRICING"
        ? scenario.result?.proposed
        : scenario.result?.discounted;

    return [
      scenario.name,
      scenario.simulationType,
      scenario.productName,
      scenario.productSku || "",
      scenario.createdAt,
      current?.expectedRevenue ?? "",
      simulated?.expectedRevenue ?? "",
      current?.expectedProfit ?? "",
      simulated?.expectedProfit ?? "",
      current?.profitMargin ?? "",
      simulated?.profitMargin ?? "",
    ];
  });

  downloadCSV(
    "ecomvista-saved-simulation-scenarios.csv",
    headers,
    rows
  );
};
  const current = result?.current;
  const simulated =
    mode === "pricing" ? result?.proposed : result?.discounted;
const hasFixedCosts =
  fixedCosts.trim() !== "" &&
  Number.isFinite(Number(fixedCosts)) &&
  Number(fixedCosts) >= 0;

const calculateBreakEven = (scenario) => {
  if (!hasFixedCosts || !scenario) return null;

  const contribution = Number(scenario.profitPerUnit);
  const sellingPrice = Number(scenario.sellingPrice);

  if (
    !Number.isFinite(contribution) ||
    !Number.isFinite(sellingPrice) ||
    contribution <= 0 ||
    sellingPrice <= 0
  ) {
    return null;
  }

  const units = Math.ceil(Number(fixedCosts) / contribution);

  return {
    units,
    revenue: units * sellingPrice,
    contribution,
  };
};

const currentBreakEven = calculateBreakEven(current);
const simulatedBreakEven = calculateBreakEven(simulated);
  return (
    <div className="module-panel">
      <div className="module-panel-heading">
        <div>
          <h3>Pricing & Discount Simulator</h3>
          <p>
            Evaluate how proposed price changes affect product revenue,
            profit and margins using your business data.
          </p>
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
  <button
    type="button"
    onClick={exportSavedScenarios}
    disabled={savedScenarios.length === 0}
  >
    <Download size={16} /> Export Scenarios CSV
  </button>
  <Target size={22} />
</div>
      </div>

      <div className="simulation-controls">
        <label>
          Simulation type
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value);
              setResult(null);
              setError("");
            }}
          >
            <option value="pricing">Pricing Simulation</option>
            <option value="discount">Discount Simulation</option>
          </select>
        </label>

        <label>
          Select product
          <select
            value={productId}
            onChange={(event) => {
              const nextId = event.target.value;
              const product = products.find(
                (item) => item.id === nextId
              );

              setProductId(nextId);
              setProposedPrice(
                product?.sellingPrice != null
                  ? String(product.sellingPrice)
                  : ""
              );
              setResult(null);
              setError("");
            }}
          >
            <option value="">Choose a product</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} ({product.sku})
              </option>
            ))}
          </select>
        </label>

        {selectedProduct && (
          <div className="simulation-comparison">
            <strong>{selectedProduct.name}</strong>
            <p>
              Current price: {formatCurrency(selectedProduct.sellingPrice)}
              {" Â· "}
              Cost: {formatCurrency(selectedProduct.costPrice)}
              {" Â· "}
              Stock: {selectedProduct.stockQuantity ?? 0}
            </p>
          </div>
        )}

        {mode === "pricing" ? (
          <label>
            Proposed selling price (₹)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={proposedPrice}
              onChange={(event) => setProposedPrice(event.target.value)}
              placeholder="Enter proposed price"
            />
          </label>
        ) : (
          <label>
            Discount percentage: {discountPercentage}%
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={discountPercentage}
              onChange={(event) =>
                setDiscountPercentage(Number(event.target.value))
              }
            />
          </label>
        )}

        <label>
          Expected sales quantity (optional)
          <input
            type="number"
            min="0"
            max="1000000"
            step="1"
            value={expectedQuantity}
            onChange={(event) => setExpectedQuantity(event.target.value)}
            placeholder="Leave blank to use historical 30-day units"
          />
        </label>

        <button
          type="button"
          onClick={runSimulation}
          disabled={loading || products.length === 0}
        >
          {loading ? "Calculating..." : "Run Simulation"}
        </button>

        {products.length === 0 && (
          <p>No active products are available for simulation.</p>
        )}

        {error && (
          <p role="alert" className="module-error">
            {error}
          </p>
        )}
      </div>

      {result && current && simulated && (
        <div className="simulation-result">
          <h3>{result.product?.name}</h3>
          <span>
            {mode === "pricing"
              ? "Proposed pricing scenario"
              : "Discount scenario"}
          </span>

          <div className="simulation-comparison">
            <strong>Save this scenario</strong>

            <label>
              Scenario name
              <input
                type="text"
                maxLength={100}
                value={scenarioName}
                onChange={(event) => setScenarioName(event.target.value)}
                placeholder="e.g. Wireless Mouse - 15% price increase"
              />
            </label>

            <button
              type="button"
              onClick={saveScenario}
              disabled={scenarioLoading || !scenarioName.trim()}
            >
              {scenarioLoading ? "Saving..." : "Save Scenario"}
            </button>

            {scenarioMessage && (
              <p role="status">{scenarioMessage}</p>
            )}
          </div>

          <div className="simulation-layout">
            <div>
              <span>Current expected revenue</span>
              <strong>{formatCurrency(current.expectedRevenue)}</strong>

              <span>Simulated expected revenue</span>
              <strong>{formatCurrency(simulated.expectedRevenue)}</strong>

              <span>Revenue change</span>
              <strong>
                {formatCurrency(result.changes?.expectedRevenue)}
              </strong>
            </div>

            <div>
              <span>Current expected profit</span>
              <strong>{formatCurrency(current.expectedProfit)}</strong>

              <span>Simulated expected profit</span>
              <strong>{formatCurrency(simulated.expectedProfit)}</strong>

              <span>Profit change</span>
              <strong>
                {formatCurrency(result.changes?.expectedProfit)}
              </strong>
            </div>

            <div>
              <span>Current profit margin</span>
              <strong>
                {current.profitMargin == null
                  ? "Unavailable"
                  : `${current.profitMargin}%`}
              </strong>

              <span>Simulated profit margin</span>
              <strong>
                {simulated.profitMargin == null
                  ? "Unavailable"
                  : `${simulated.profitMargin}%`}
              </strong>

              <span>Profit per unit after change</span>
              <strong>{formatCurrency(simulated.profitPerUnit)}</strong>
            </div>
          </div>

          <div className="simulation-comparison">
            <strong>Sales context</strong>
            <p>
              Historical units sold in {result.salesContext?.periodDays} days:{" "}
              {result.salesContext?.historicalUnitsSold ?? 0}
            </p>
            <p>
              Quantity used:{" "}
              {result.salesContext?.expectedSalesQuantity ?? 0}
              {" Â· "}
              Source:{" "}
              {result.salesContext?.quantitySource === "USER_ASSUMPTION"
                ? "Your assumption"
                : "Historical sales"}
            </p>
            <p>
              Current stock: {result.inventoryContext?.currentStock ?? 0}
              {" Â· "}
              Reorder level: {result.inventoryContext?.reorderLevel ?? 0}
            </p>
          </div>

          {mode === "discount" && result.discount && (
            <div className="simulation-comparison">
              <strong>Discount details</strong>
              <p>
                Discount: {result.discount.discountPercentage}%
                {" Â· "}
                Discount amount: {formatCurrency(result.discount.discountAmount)}
                {" Â· "}
                Final price: {formatCurrency(result.discount.discountedPrice)}
              </p>
            </div>
          )}

          {result.warnings?.length > 0 && (
            <div className="simulation-comparison">
              <strong>Warnings</strong>
              {result.warnings.map((warning, index) => (
                <p key={index}>â€¢ {warning}</p>
              ))}
            </div>
          )}

          {result.assumptions?.length > 0 && (
            <div className="simulation-comparison">
              <strong>Calculation assumptions</strong>
              {result.assumptions.map((assumption, index) => (
                <p key={index}>â€¢ {assumption}</p>
              ))}
            </div>
          )}
<div className="simulation-comparison">
  <strong>Break-even Analysis</strong>

  <p>
    Enter fixed costs to estimate how many units must be sold
    to recover those costs at each price.
  </p>

  <label>
    Fixed costs (₹)
    <input
      type="number"
      min="0"
      step="0.01"
      value={fixedCosts}
      onChange={(event) => setFixedCosts(event.target.value)}
      placeholder="Enter fixed costs"
    />
  </label>

  {fixedCosts.trim() !== "" && !hasFixedCosts && (
    <p role="alert">
      Enter a valid non-negative fixed-cost amount.
    </p>
  )}

  {hasFixedCosts && (
    <>
      <p>
  <strong>Current price contribution per unit:</strong>{" "}
  {formatCurrency(current.profitPerUnit)}
</p>
     <p>
  <strong>Current price break-even units:</strong>{" "}
  {currentBreakEven
    ? currentBreakEven.units.toLocaleString("en-IN")
    : "Not achievable at this price"}
</p>

      {currentBreakEven && (
        <p>
          Revenue at break-even:{" "}
          {formatCurrency(currentBreakEven.revenue)}
        </p>
      )}

      <p>
  <strong>Simulated price contribution per unit:</strong>{" "}
  {formatCurrency(simulated.profitPerUnit)}
</p>

      <p>
  <strong>Simulated price break-even units:</strong>{" "}
  {simulatedBreakEven
    ? simulatedBreakEven.units.toLocaleString("en-IN")
    : "Not achievable at this price"}
</p>

      {simulatedBreakEven && (
        <p>
          Revenue at break-even:{" "}
          {formatCurrency(simulatedBreakEven.revenue)}
        </p>
      )}
    </>
  )}

  <p>
    This is a product-level contribution estimate based on the
    fixed costs entered. It excludes other variable costs,
    taxes and additional expenses not included in product cost.
    It is not a complete business-wide break-even calculation.
  </p>
</div>
          <p>
            These are scenario calculations, not guaranteed sales forecasts.
            Actual customer demand may change when prices or discounts change.
            No product, order or inventory records are modified.
          </p>

        </div>
      )}

      <div className="simulation-result">
        <div className="module-panel-heading">
          <div>
            <h3>Saved Simulation Scenarios</h3>
            <p>
              Review and compare previously saved pricing and discount
              calculations.
            </p>
          </div>
          <Target size={22} />
        </div>
{selectedScenarios.length >= 2 && (
  <div className="simulation-result">
    <h3>Scenario Comparison</h3>
    <p>
      Comparing {selectedScenarios.length} saved scenarios.
    </p>

    <div style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            {selectedScenarios.map((scenario) => (
              <th key={scenario.id}>{scenario.name}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {[
            {
              label: "Product",
              getValue: (scenario) => scenario.productName,
            },
            {
              label: "Type",
              getValue: (scenario) => scenario.simulationType,
            },
            {
              label: "Current revenue",
              getValue: (scenario) =>
                formatCurrency(scenario.result?.current?.expectedRevenue),
            },
            {
              label: "Simulated revenue",
              getValue: (scenario) =>
                formatCurrency(
                  scenario.result?.proposed?.expectedRevenue ??
                    scenario.result?.discounted?.expectedRevenue
                ),
            },
            {
              label: "Current profit",
              getValue: (scenario) =>
                formatCurrency(scenario.result?.current?.expectedProfit),
            },
            {
              label: "Simulated profit",
              getValue: (scenario) =>
                formatCurrency(
                  scenario.result?.proposed?.expectedProfit ??
                    scenario.result?.discounted?.expectedProfit
                ),
            },
            {
              label: "Current profit margin",
              getValue: (scenario) =>
                scenario.result?.current?.profitMargin == null
                  ? "Unavailable"
                  : `${scenario.result.current.profitMargin}%`,
            },
            {
              label: "Simulated profit margin",
              getValue: (scenario) => {
                const simulated =
                  scenario.result?.proposed ??
                  scenario.result?.discounted;

                return simulated?.profitMargin == null
                  ? "Unavailable"
                  : `${simulated.profitMargin}%`;
              },
            },
          ].map((metric) => (
            <tr key={metric.label}>
              <td>{metric.label}</td>
              {selectedScenarios.map((scenario) => (
                <td key={scenario.id}>
                  {metric.getValue(scenario)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)}
        {scenarioLoading && savedScenarios.length === 0 && (
          <p>Loading saved scenarios...</p>
        )}

        {!scenarioLoading && savedScenarios.length === 0 && (
          <p>No saved scenarios yet. Run and save a simulation to begin.</p>
        )}

        {savedScenarios.map((scenario) => {
          const scenarioResult = scenario.result || {};
          const scenarioCurrent = scenarioResult.current;
          const scenarioSimulated =
            scenario.simulationType === "PRICING"
              ? scenarioResult.proposed
              : scenarioResult.discounted;

          return (
           <div className="simulation-comparison" key={scenario.id}>
  <label>
    <input
      type="checkbox"
      checked={selectedScenarioIds.includes(scenario.id)}
      onChange={() => toggleScenarioSelection(scenario.id)}
    />
    Select for comparison
  </label>

  <strong>{scenario.name}</strong>
              <p>
                {scenario.productName}
                {scenario.productSku ? ` (${scenario.productSku})` : ""}
                {" Â· "}
                {scenario.simulationType}
              </p>

              <p>
                Saved:{" "}
                {new Date(scenario.createdAt).toLocaleString("en-IN")}
              </p>

              {scenarioCurrent && scenarioSimulated && (
                <>
                  <p>
                    Revenue: {formatCurrency(scenarioCurrent.expectedRevenue)}
                    {" â†’ "}
                    {formatCurrency(scenarioSimulated.expectedRevenue)}
                  </p>
                  <p>
                    Profit: {formatCurrency(scenarioCurrent.expectedProfit)}
                    {" â†’ "}
                    {formatCurrency(scenarioSimulated.expectedProfit)}
                  </p>
                  <p>
                    Profit margin:{" "}
                    {scenarioCurrent.profitMargin ?? "Unavailable"}%
                    {" â†’ "}
                    {scenarioSimulated.profitMargin ?? "Unavailable"}%
                  </p>
                </>
              )}

              <button
                type="button"
                onClick={() => deleteScenario(scenario.id)}
                disabled={scenarioLoading}
              >
                Delete Scenario
              </button>
            </div>
          );
        })}

        {scenarioMessage && (
          <p role="status">{scenarioMessage}</p>
        )}
      </div>
    </div>
  );
}


function DecisionPanel({ businessId, analytics, recommendations = [] }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [impactDecision, setImpactDecision] = useState(null);
  const [revenueChange, setRevenueChange] = useState("");
  const [profitChange, setProfitChange] = useState("");


  const currentData = data ?? analytics;
const decisions = currentData?.decisions || [];
const summary = currentData?.summary || {};

  const formatLabel = (value) =>
    String(value || "")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const formatDate = (value) => {
    if (!value) return "â€”";

    return new Date(value).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const refreshDecisions = async () => {
    const response = await businessApi.decisions(businessId);
    setData(response.data);
  };
const createDecision = async (recommendationId) => {
  setLoading(true);
  setError("");
  setMessage("");

  try {
    const response = await businessApi.createDecisionFromRecommendation(
      businessId,
      recommendationId
    );

    setMessage(
      response.data?.message || "Recommendation saved as a decision."
    );

    await refreshDecisions();
  } catch (err) {
    setError(
      err?.response?.data?.message ||
        err?.message ||
        "Unable to create decision."
    );
  } finally {
    setLoading(false);
  }
};
  const updateStatus = async (decisionId, status) => {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await businessApi.updateDecisionStatus(
        businessId,
        decisionId,
        status
      );

      setMessage(response.data?.message || "Decision updated.");
      await refreshDecisions();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to update decision."
      );
    } finally {
      setLoading(false);
    }
  };

  const saveActualImpact = async (event) => {
    event.preventDefault();

    if (!impactDecision) return;

    const actualImpact = {};

    if (revenueChange.trim() !== "") {
      actualImpact.revenueChange = Number(revenueChange);
    }

    if (profitChange.trim() !== "") {
      actualImpact.profitChange = Number(profitChange);
    }

    if (Object.keys(actualImpact).length === 0) {
      setError("Enter at least one actual impact value.");
      return;
    }

    if (
      Object.values(actualImpact).some(
        (value) => !Number.isFinite(value)
      )
    ) {
      setError("Enter valid numeric impact values.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await businessApi.recordActualImpact(
        businessId,
        impactDecision.id,
        actualImpact
      );

      setMessage(
        response.data?.message || "Actual impact recorded successfully."
      );

      setImpactDecision(null);
      setRevenueChange("");
      setProfitChange("");

      await refreshDecisions();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to record actual impact."
      );
    } finally {
      setLoading(false);
    }
  };

  const visibleDecisions =
    filter === "ALL"
      ? decisions
      : decisions.filter((item) => item.status === filter);

  const statusActions = {
    PROPOSED: [
      { label: "Approve", status: "APPROVED" },
      { label: "Reject", status: "REJECTED" },
    ],
    APPROVED: [
      { label: "Mark Implemented", status: "IMPLEMENTED" },
    ],
    IMPLEMENTED: [
      { label: "Complete", status: "COMPLETED" },
    ],
    REJECTED: [],
    COMPLETED: [],
  };

  return (
    <div>
      <div className="module-metric-grid">
        {[
          ["Total Decisions", summary.total || 0, ClipboardIcon],
          ["Proposed", summary.proposed || 0, Lightbulb],
          ["Approved", summary.approved || 0, CheckCircle2],
          ["Implemented", summary.implemented || 0, Activity],
          ["Completed", summary.completed || 0, Target],
          ["Rejected", summary.rejected || 0, AlertTriangle],
        ].map(([label, value, Icon]) => (
          <div className="module-metric" key={label}>
            <div className="module-metric-top">
              <div className="module-metric-icon">
                <Icon size={19} />
              </div>
            </div>
            <div className="module-metric-label">{label}</div>
            <div className="module-metric-value">{value}</div>
          </div>
        ))}
      </div>

      <div className="module-panel">
        <div className="module-panel-heading">
          <div>
            <h3>Business Decisions</h3>
            <p>
              Review recommendations, manage decisions and track actual
              business outcomes.
            </p>
          </div>
          <ClipboardIcon size={22} />
        </div>

        {error && (
          <div className="module-notice" role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className="module-notice">
            {message}
          </div>
        )}
<div className="module-panel-heading">
  <div>
    <h3>Recommendations to Track</h3>
    <p>
      Save a recommendation as a proposed decision to begin tracking its outcome.
    </p>
  </div>
  <Lightbulb size={22} />
</div>

{recommendations.length === 0 ? (
  <div className="module-empty">
    No current recommendations are available.
  </div>
) : (
  <div className="decision-list">
    {recommendations.map((item) => {
     const alreadyTracked = decisions.some(
  (decision) => decision.recommendationId === item.id
);


      return (
        <div className="decision-row" key={item.id}>
          <div className="decision-content">
            <div className="decision-topline">
              <span className="recommendation-category">
                {formatLabel(item.category)}
              </span>
              <span className="module-status">
                {formatLabel(item.priority)} priority
              </span>
            </div>

            <strong>{item.title}</strong>
            <p>{item.description}</p>

            {item.suggestedAction && (
              <p>
                <strong>Suggested action:</strong>{" "}
                {item.suggestedAction}
              </p>
            )}

            <div className="decision-actions">
              <button
                type="button"
                disabled={loading || alreadyTracked}
                onClick={() => createDecision(item.id)}
              >
                {alreadyTracked ? "Already tracked" : "Save as Decision"}
              </button>
            </div>
          </div>
        </div>
      );
    })}
  </div>
)}
        <div className="decision-filter">
          <label htmlFor="decision-status-filter">Filter by status</label>
          <select
            id="decision-status-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="ALL">All decisions</option>
            <option value="PROPOSED">Proposed</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="IMPLEMENTED">Implemented</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        {visibleDecisions.length === 0 ? (
          <div className="module-empty">
            {decisions.length === 0
              ? "No decisions have been created yet. Save a recommendation to start tracking its outcome."
              : "No decisions match this status filter."}
          </div>
        ) : (
          <div className="decision-list">
            {visibleDecisions.map((item) => (
              <div className="decision-row" key={item.id}>
                <div className="decision-content">
                  <div className="decision-topline">
                    <span className="recommendation-category">
                      {formatLabel(item.category)}
                    </span>
                    <span className="module-status">
                      {formatLabel(item.status)}
                    </span>
                  </div>

                  <strong>{item.title}</strong>

                  {item.description && <p>{item.description}</p>}

                  {item.suggestedAction && (
                    <p>
                      <strong>Suggested action:</strong>{" "}
                      {item.suggestedAction}
                    </p>
                  )}

                  {item.recommendationReason && (
                    <p>
                      <strong>Reason:</strong>{" "}
                      {item.recommendationReason}
                    </p>
                  )}

                  {item.expectedImpact && (
                    <p>
                      <strong>Expected impact:</strong>{" "}
                      {typeof item.expectedImpact === "object"
                        ? item.expectedImpact.reason ||
                          item.expectedImpact.description ||
                          "See recommendation details"
                        : String(item.expectedImpact)}
                    </p>
                  )}

                  {item.actualImpact && (
                    <p>
                      <strong>Recorded actual impact:</strong>{" "}
                      {Object.entries(item.actualImpact)
                        .map(
                          ([key, value]) =>
                            `${formatLabel(key)}: ${value}`
                        )
                        .join(" Â· ")}
                    </p>
                  )}

                  <p>
                    Created: {formatDate(item.createdAt)}
                    {item.implementedAt &&
                      ` Â· Implemented: ${formatDate(item.implementedAt)}`}
                    {item.completedAt &&
                      ` Â· Completed: ${formatDate(item.completedAt)}`}
                  </p>

                  <div className="decision-actions">
                    {(statusActions[item.status] || []).map((action) => (
                      <button
                        key={action.status}
                        type="button"
                        className={
                          action.status === "REJECTED"
                            ? "module-secondary-button"
                            : "module-primary-button"
                        }
                        disabled={loading}
                        onClick={() =>
                          updateStatus(item.id, action.status)
                        }
                      >
                        {action.label}
                      </button>
                    ))}

                    {["IMPLEMENTED", "COMPLETED"].includes(item.status) && (
                      <button
                        type="button"
                        className="module-secondary-button"
                        disabled={loading}
                        onClick={() => {
                          setImpactDecision(item);
                          setRevenueChange(
                            item.actualImpact?.revenueChange ?? ""
                          );
                          setProfitChange(
                            item.actualImpact?.profitChange ?? ""
                          );
                          setError("");
                        }}
                      >
                        Record Actual Impact
                      </button>
                    )}
                  </div>

                  {impactDecision?.id === item.id && (
                    <form
                      className="decision-impact-form"
                      onSubmit={saveActualImpact}
                    >
                      <h4>Record actual business impact</h4>
                      <p>
                        Enter the observed changes. These values are
                        manually recorded, not automatically verified.
                      </p>

                      <label>Revenue change</label>
                      <input
                        type="number"
                        step="any"
                        value={revenueChange}
                        onChange={(event) =>
                          setRevenueChange(event.target.value)
                        }
                        placeholder="Example: 1500 or -500"
                      />

                      <label>Profit change</label>
                      <input
                        type="number"
                        step="any"
                        value={profitChange}
                        onChange={(event) =>
                          setProfitChange(event.target.value)
                        }
                        placeholder="Example: 600 or -200"
                      />

                      <div className="decision-actions">
                        <button
                          type="submit"
                          className="module-primary-button"
                          disabled={loading}
                        >
                          Save Actual Impact
                        </button>

                        <button
                          type="button"
                          className="module-secondary-button"
                          disabled={loading}
                          onClick={() => setImpactDecision(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="decision-disclaimer">
  Actual impact is entered by your team and is not independently
  verified against transactions. Decision status changes and
  actual-impact submissions are recorded in the backend audit log.
  Detailed audit history is not currently displayed here.
</p>
      </div>
    </div>
  );
}


function UploadPanel({ businessId, roles = [], onDataImported }) {
  const isOwner = roles.includes("OWNER");
  const canUpload = isOwner || roles.includes("BUSINESS_ANALYST");
  const canImportInventory = isOwner || roles.includes("INVENTORY_MANAGER");
  const canImportSales = isOwner || roles.includes("BUSINESS_ANALYST");

  const availableDatasetTypes = [
    ...(canImportInventory ? ["PRODUCTS", "INVENTORY"] : []),
    ...(canImportSales ? ["SALES"] : []),
  ];

  const [datasetType, setDatasetType] = useState(
    availableDatasetTypes[0] || "SALES"
  );
  const [file, setFile] = useState(null);
  const [validation, setValidation] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleUpload = async (event) => {
    event.preventDefault();
if (!canUpload || availableDatasetTypes.length === 0) {
  setError("You do not have permission to upload business data.");
  return;
}
    if (!file || !businessId) {
      setError("Please select a data file.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");
    setValidation(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("datasetType", datasetType);

      // Step 1: Upload and validate.
      const uploadResponse = await businessApi.uploadDataset(
        businessId,
        formData
      );

      const validationResult = uploadResponse.data.validation;
      const datasetId = uploadResponse.data.dataset?.id;

      setValidation(validationResult);

      if (!datasetId) {
        throw new Error("Dataset ID was not returned by the server.");
      }

      if (validationResult.validRows <= 0) {
        setMessage("No valid records found. Please correct your CSV file.");
        return;
      }

      // Step 2: Automatically import validated records.
      setMessage("Validation successful. Importing your data...");

     const importResponse =
  datasetType === "PRODUCTS"
    ? await businessApi.importProductsDataset(businessId, datasetId)
    : datasetType === "INVENTORY"
      ? await businessApi.importInventoryDataset(businessId, datasetId)
      : await businessApi.importSalesDataset(businessId, datasetId);

      const summary = importResponse.data.importSummary;

      setMessage(
        `Import successful! ${summary.importedRows} records imported. Opening Overview...`
      );

      // Step 3: Refresh analytics and redirect to Overview.
      onDataImported?.();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };
  if (!canUpload || availableDatasetTypes.length === 0) {
    return (
      <div className="module-panel">
        <div className="module-panel-heading">
          <div>
            <h3>Upload Business Data</h3>
            <p>
              You do not have permission to upload business data.
              Please contact your Business Owner or an authorized Business Analyst.
            </p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="module-panel">
      <div className="module-panel-heading">
        <div>
          <h3>Upload Business Data</h3>
          <p>
  Upload your Products, Inventory, or Sales data file to validate
  and import your business data.
</p>
        </div>
      </div>

      <form onSubmit={handleUpload}>
        <div className="dataset-form-grid">
          <label className="dataset-field">
            <span>Dataset Type</span>
            <select
              value={datasetType}
              disabled={loading}
              onChange={(e) => {
                setDatasetType(e.target.value);
                setValidation(null);
                setFile(null);
                setMessage("");
                setError("");
              }}
            >

              {availableDatasetTypes.includes("PRODUCTS") && (
  <option value="PRODUCTS">Products</option>
)}
{availableDatasetTypes.includes("INVENTORY") && (
  <option value="INVENTORY">Inventory</option>
)}
{availableDatasetTypes.includes("SALES") && (
  <option value="SALES">Sales</option>
)}
            </select>
          </label>

          <label className="dataset-field">
            <span>Select Data File</span>
            <input
              type="file"
              accept=".csv,.xlsx"
              disabled={loading}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setValidation(null);
                setMessage("");
                setError("");
              }}
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={loading || !file}
          style={{
            background: "#536DFF",
            color: "#FFFFFF",
            border: "none",
            borderRadius: "10px",
            padding: "13px 26px",
            fontSize: "15px",
            fontWeight: "600",
            cursor: loading || !file ? "not-allowed" : "pointer",
            opacity: loading || !file ? 0.6 : 1,
            marginTop: "18px",
            boxShadow: "0 4px 12px rgba(83,109,255,0.2)",
          }}
        >
          {loading ? "Processing..." : "Upload and Validate"}
        </button>
      </form>

      {error && <p className="upload-error">{error}</p>}
      {message && <p className="upload-message">{message}</p>}

      {validation && validation.validRows <= 0 && (
        <div className="upload-preview">
          <h3>Validation Results</h3>
          <p>Total Rows: {validation.totalRows}</p>
          <p>Valid Rows: {validation.validRows}</p>
          <p>Invalid Rows: {validation.invalidRows}</p>

          {validation.issues?.length > 0 && (
            <>
              <h4>Validation Issues</h4>
              {validation.issues.slice(0, 30).map((issue, index) => (
                <p key={index}>
                  Row {issue.rowNumber}: {issue.column} - {issue.message}
                </p>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}


function RecommendationPanel({ analytics }) {
  const recommendations = analytics?.recommendations || [];
  const warnings = analytics?.dataQuality?.warnings || [];
  const currency = analytics?.currency || "INR";

  const formatLabel = (value) =>
  String(value || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const formatImpact = (impact) => {
    if (
      !impact?.estimateAvailable ||
      impact.estimatedFinancialImpact === null ||
      impact.estimatedFinancialImpact === undefined
    ) {
      return "Financial estimate not available";
    }

    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(impact.estimatedFinancialImpact);
    } catch {
      return `${impact.estimatedFinancialImpact} ${currency}`;
    }
  };

  return (
    <div>
      {warnings.length > 0 && (
        <div className="recommendation-block">
          <strong>Data quality notices</strong>
          {warnings.map((warning, index) => (
            <p key={index}>{warning}</p>
          ))}
        </div>
      )}

      {recommendations.length === 0 ? (
        <div className="recommendation-block">
          <strong>No recommendations available</strong>
          <p>
            There are currently no recommendations matching the available
            business data and selected filters.
          </p>
        </div>
      ) : (
        <div className="recommendation-grid">
          {recommendations.map((item, index) => (
            <motion.div
              className="recommendation-card"
              key={item.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08 }}
            >
              <div className="recommendation-top">
  <span className="recommendation-category">
    {formatLabel(item.category)}
  </span>
  <span className="module-status">
    {formatLabel(item.priority)} priority
  </span>
</div>

              <h3>{item.title}</h3>

              {item.description && <p>{item.description}</p>}


                {item.recommendationReason && (
  <div className="recommendation-block">
    <strong>Why this is suggested</strong>
    <p>{item.recommendationReason}</p>
  </div>
)}

              {item.evidence &&
                Object.entries(item.evidence)
                  .filter(
                    ([key, value]) =>
                      !/id$/i.test(key) &&
                      value !== null &&
                      typeof value !== "object"
                  ).length > 0 && (
                  <div className="recommendation-block">
                    <strong>Supporting evidence</strong>
                    {Object.entries(item.evidence)
                      .filter(
                        ([key, value]) =>
                          !/id$/i.test(key) &&
                          value !== null &&
                          typeof value !== "object"
                      )
                      .map(([key, value]) => (
                        <p key={key}>
                          <strong>{formatLabel(key)}:</strong>{" "}
                          {typeof value === "number"
                            ? value.toLocaleString("en-IN")
                            : String(value)}
                        </p>
                      ))}
                  </div>
                )}

              {item.suggestedAction && (
  <div className="recommendation-block">
    <strong>Suggested action</strong>
    <p>{item.suggestedAction}</p>
  </div>
)}

              {item.expectedImpact && (
                <div className="recommendation-block">
                  <strong>Expected impact</strong>
                  <p>{item.expectedImpact.description}</p>
                  {item.expectedImpact?.estimateAvailable &&
 item.expectedImpact.estimatedFinancialImpact !== null &&
 item.expectedImpact.estimatedFinancialImpact !== undefined && (
  <>
    <p>
      <strong>Estimated financial impact:</strong>{" "}
      {formatImpact(item.expectedImpact)}
    </p>
    {item.expectedImpact.reason && (
      <p>{item.expectedImpact.reason}</p>
    )}
  </>
)}
                </div>
              )}
{item.confidence && (
  <div className="recommendation-block">
    <strong>Confidence</strong>
    <p>{formatLabel(item.confidence)}</p>
  </div>
)}

              {item.assumptions?.length > 0 && (
                <div className="recommendation-block">
                  <strong>Assumptions</strong>
                  {item.assumptions.map((assumption, assumptionIndex) => (
                    <p key={assumptionIndex}>â€¢ {assumption}</p>
                  ))}
                </div>
              )}

              {item.dataLimitations?.length > 0 && (
                <div className="recommendation-block">
                  <strong>Data limitations</strong>
                  {item.dataLimitations.map((limitation, limitationIndex) => (
                    <p key={limitationIndex}>â€¢ {limitation}</p>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
/* --------------------------------------------------
   EMPLOYEE MANAGEMENT
-------------------------------------------------- */

const EMPLOYEE_ROLES = [
  "SALES_MANAGER",
  "INVENTORY_MANAGER",
  "BUSINESS_ANALYST",
];

function EmployeeManagementPanel({
  businessId,
  employees,
  setEmployees,
  invitations,
  setInvitations,
}) {

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [selectedRoles, setSelectedRoles] = useState([]);

  const [editingId, setEditingId] = useState(null);
  const [editingRoles, setEditingRoles] = useState([]);

  const [invitationLink, setInvitationLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
const toggleRole = (role, current, setter) => {
    setter(
      current.includes(role)
        ? current.filter((item) => item !== role)
        : [...current, role]
    );
  };

  const inviteEmployee = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setInvitationLink("");

    if (!selectedRoles.length) {
      setError("Select at least one role.");
      return;
    }

    setLoading(true);

    try {
      const response = await businessApi.createEmployeeInvitation(
        businessId,
        {
          name: name.trim(),
          email: email.trim(),
          roles: selectedRoles,
        }
      );

      if (response.data?.invitation) {
        setInvitations((current) => [
          response.data.invitation,
          ...current,
        ]);
      }

      setInvitationLink(response.data?.invitationLink || "");
      setName("");
      setEmail("");
      setSelectedRoles([]);
      setSuccess("Employee invitation created successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to create employee invitation."
      );
    } finally {
      setLoading(false);
    }
  };

  const saveRoles = async (membershipId) => {
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await businessApi.updateEmployeeRoles(
        businessId,
        membershipId,
        editingRoles
      );

      setEmployees((current) =>
        current.map((employee) =>
          employee.membershipId === membershipId
            ? {
                ...employee,
                roles: response.data?.roles || editingRoles,
              }
            : employee
        )
      );

      setEditingId(null);
      setSuccess("Employee roles updated successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update employee roles."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleEmployeeStatus = async (employee) => {
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const nextStatus = !employee.isActive;

      const response = await businessApi.updateEmployeeStatus(
        businessId,
        employee.membershipId,
        nextStatus
      );

      setEmployees((current) =>
        current.map((item) =>
          item.membershipId === employee.membershipId
            ? {
                ...item,
                isActive: response.data?.isActive ?? nextStatus,
              }
            : item
        )
      );

      setSuccess(
        nextStatus
          ? "Employee activated successfully."
          : "Employee deactivated successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update employee status."
      );
    } finally {
      setLoading(false);
    }
  };

  const revokeInvitation = async (invitationId) => {
    if (!window.confirm("Revoke this pending invitation?")) return;

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await businessApi.revokeEmployeeInvitation(
        businessId,
        invitationId
      );

      setInvitations((current) =>
        current.filter((item) => item.id !== invitationId)
      );

      setSuccess("Invitation revoked successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to revoke invitation."
      );
    } finally {
      setLoading(false);
    }
  };

  const formatRole = (role) =>
    role.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (char) =>
      char.toUpperCase()
    );

  return (
    <div className="employee-management">
      <div className="module-panel">
        <h3>Invite a Team Member</h3>
        <p>
          Invite employees and assign the responsibilities they need
          to manage your business.
        </p>

        <form onSubmit={inviteEmployee} className="employee-invite-form">
          <label>
            Employee Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Enter full name"
              required
            />
          </label>

          <label>
            Email Address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter email address"
              required
            />
          </label>

          <div className="employee-role-options">
            <strong>Assign Roles</strong>

            {EMPLOYEE_ROLES.map((role) => (
              <label key={role}>
                <input
                  type="checkbox"
                  checked={selectedRoles.includes(role)}
                  onChange={() =>
                    toggleRole(role, selectedRoles, setSelectedRoles)
                  }
                />
                {formatRole(role)}
              </label>
            ))}
          </div>

          <button type="submit" disabled={loading}>
            {loading ? "Sending..." : "Send Invitation"}
          </button>
        </form>

        {invitationLink && (
          <div className="employee-invitation-link">
            <strong>Invitation Link</strong>
            <p>{invitationLink}</p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(invitationLink);
                setSuccess("Invitation link copied.");
              }}
            >
              Copy Invitation Link
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="module-panel employee-message" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="module-panel employee-message" role="status">
          {success}
        </div>
      )}

      <div className="module-panel">
        <h3>Employee Directory</h3>

        {employees.length === 0 ? (
          <p>No employees have joined this business yet.</p>
        ) : (
          <div className="employee-table-wrapper">
            <table className="employee-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Roles</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.membershipId}>
                    <td>
                      <strong>{employee.name}</strong>
                      <br />
                      {employee.email}
                    </td>

                    <td>
                      {editingId === employee.membershipId ? (
                        <div className="employee-role-options">
                          {EMPLOYEE_ROLES.map((role) => (
                            <label key={role}>
                              <input
                                type="checkbox"
                                checked={editingRoles.includes(role)}
                                onChange={() =>
                                  toggleRole(
                                    role,
                                    editingRoles,
                                    setEditingRoles
                                  )
                                }
                              />
                              {formatRole(role)}
                            </label>
                          ))}
                        </div>
                      ) : (
                        (employee.roles || []).map(formatRole).join(", ")
                      )}
                    </td>

                    <td>
                      {employee.isActive ? "Active" : "Inactive"}
                    </td>

                    <td>
                      {editingId === employee.membershipId ? (
                        <>
                          <button
                            type="button"
                            disabled={loading || !editingRoles.length}
                            onClick={() => saveRoles(employee.membershipId)}
                          >
                            Save Roles
                          </button>

                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setEditingId(employee.membershipId);
                              setEditingRoles(employee.roles || []);
                            }}
                          >
                            Edit Roles
                          </button>

                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => toggleEmployeeStatus(employee)}
                          >
                            {employee.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="module-panel">
        <h3>Pending Invitations</h3>

        {invitations.length === 0 ? (
          <p>There are no pending invitations.</p>
        ) : (
          <div className="employee-table-wrapper">
            <table className="employee-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Assigned Roles</th>
                  <th>Expires</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {invitations.map((invitation) => (
                  <tr key={invitation.id}>
                    <td>{invitation.name}</td>
                    <td>{invitation.email}</td>
                    <td>
                      {(invitation.roles || []).map(formatRole).join(", ")}
                    </td>
                    <td>
                      {invitation.expiresAt
                        ? new Date(invitation.expiresAt).toLocaleDateString("en-IN")
                        : "â€”"}
                    </td>
                    <td>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => revokeInvitation(invitation.id)}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
/* --------------------------------------------------
   MAIN MODULE PAGE
-------------------------------------------------- */

const canAccessModule = (page, roles = []) => {
  const assignedRoles = Array.isArray(roles) ? roles : [];

  if (page === "Overview" || page === "My Profile") return true;
  if (assignedRoles.includes("OWNER")) return true;
  if (page === "Employee Management") return false;

  const modulePermissions = {
    "Sales": ["SALES_MANAGER", "BUSINESS_ANALYST"],
    "Products": ["INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Inventory": ["INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Profit Analysis": ["SALES_MANAGER", "BUSINESS_ANALYST"],
    "Forecasting": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Data Management": ["INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Recommendations": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Simulations": ["BUSINESS_ANALYST"],
    "Decision Tracker": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
    "Reports": ["SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"],
  };

  return (modulePermissions[page] || []).some((role) =>
    assignedRoles.includes(role)
  );
};
export default function ModulePage({
  page,
  businessId,
  roles = [],
  onDataImported,
}) {
  const pageAccessAllowed = canAccessModule(page, roles);
  const [search, setSearch] = useState("");
  const [analyticsPeriod, setAnalyticsPeriod] = useState("Last 30 days");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [todayDate] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  });

  const analyticsDateRange = useMemo(() => {
    const [year, month, day] = todayDate.split("-").map(Number);
    const today = new Date(year, month - 1, day);

    const formatDate = (date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    if (analyticsPeriod === "Custom") {
      if (!customStartDate || !customEndDate || customStartDate > customEndDate) {
        return null;
      }

      return { startDate: customStartDate, endDate: customEndDate };
    }

    let start = new Date(today);
    let end = new Date(today);

    if (analyticsPeriod === "This month") {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    } else if (analyticsPeriod === "Last month") {
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 0);
    } else if (analyticsPeriod === "Last 3 months") {
      start = new Date(today.getFullYear(), today.getMonth() - 2, 1);
    } else if (analyticsPeriod === "This year") {
      start = new Date(today.getFullYear(), 0, 1);
    } else if (analyticsPeriod === "All time") {
      start = new Date(1970, 0, 1);
    } else {
      start.setDate(start.getDate() - 29);
    }

    return {
      startDate: formatDate(start),
      endDate: formatDate(end),
    };
  }, [todayDate, analyticsPeriod, customStartDate, customEndDate]);
  const [products, setProducts] = useState([]);
  const [inventorySummary, setInventorySummary] = useState(null);
  const [inventoryMovements, setInventoryMovements] = useState([]);
  const [moduleLoading, setModuleLoading] = useState(false);
  const [moduleError, setModuleError] = useState("");
  const [salesAnalytics, setSalesAnalytics] = useState(null);
  const [profitAnalytics, setProfitAnalytics] = useState(null);
  const [forecastAnalytics, setForecastAnalytics] = useState(null);
const [recommendationAnalytics, setRecommendationAnalytics] = useState(null);
const [decisionAnalytics, setDecisionAnalytics] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [employeeInvitations, setEmployeeInvitations] = useState([]);
  useEffect(() => {
    if (!pageAccessAllowed || !businessId ||
      !["Products", "Inventory", "Sales", "Profit Analysis", "Forecasting", "Recommendations", "Decision Tracker", "Simulations", "Reports", "Employee Management"].includes(page)
    ) {
      return;
    }

    if (["Sales", "Profit Analysis", "Reports"].includes(page) && !analyticsDateRange) {
      return;
    }

    let cancelled = false;

    const loadModuleData = async () => {
      setModuleLoading(true);
      setModuleError("");

      try {
        if (page === "Sales") {
          const response = await businessApi.salesAnalytics(businessId, {
            ...analyticsDateRange,
            groupBy: "month",
          });

          if (!cancelled) {
            setSalesAnalytics(response.data);
          }
        }
        else if (page === "Reports") {
  const [
    salesResponse,
    profitResponse,
    productsResponse,
    inventoryResponse,
    movementsResponse,
  ] = await Promise.all([
    businessApi.salesAnalytics(businessId, {
      ...analyticsDateRange,
      groupBy: "month",
    }),
    businessApi.profitAnalytics(businessId, analyticsDateRange),
    businessApi.products(businessId),
    businessApi.inventorySummary(businessId),
    businessApi.inventoryHistory(businessId),
  ]);

  if (!cancelled) {
    setSalesAnalytics(salesResponse.data);
    setProfitAnalytics(profitResponse.data);
    setProducts(productsResponse.data?.products || []);
    setInventorySummary(inventoryResponse.data?.summary || null);
    setInventoryMovements(
      movementsResponse.data?.movements || []
    );
  }
} else if (page === "Profit Analysis") {
          const response = await businessApi.profitAnalytics(businessId, analyticsDateRange);

          if (!cancelled) {
            setProfitAnalytics(response.data);
          }
        }
        else if (page === "Forecasting") {
  const response = await businessApi.forecast(businessId);

  if (!cancelled) {
    setForecastAnalytics(response.data);
  }
} else if (page === "Recommendations") {
  const response = await businessApi.recommendations(businessId);

  if (!cancelled) {
    setRecommendationAnalytics(response.data);
  }
} else if (page === "Decision Tracker") {
  const [decisionsResponse, recommendationsResponse] =
    await Promise.all([
      businessApi.decisions(businessId),
      businessApi.recommendations(businessId),
    ]);

  if (!cancelled) {
    setDecisionAnalytics(decisionsResponse.data);
    setRecommendationAnalytics(recommendationsResponse.data);
  }
  } else if (page === "Employee Management") {
  const [employeesResponse, invitationsResponse] = await Promise.all([
    businessApi.employees(businessId),
    businessApi.employeeInvitations(businessId),
  ]);

  if (!cancelled) {
    setEmployees(employeesResponse.data?.employees || []);
    setEmployeeInvitations(invitationsResponse.data?.invitations || []);
  }
}
else {
          const productsResponse = await businessApi.products(businessId);
          const productList = productsResponse.data?.products || [];

          let summary = null;

          if (page === "Inventory") {
            const summaryResponse =
              await businessApi.inventorySummary(businessId);

            summary = summaryResponse.data?.summary || null;

            const historyResponse =
              await businessApi.inventoryHistory(businessId);

            if (!cancelled) {
              setInventoryMovements(
                historyResponse.data?.movements || []
              );
            }
          }

          if (!cancelled) {
            setProducts(productList);
            setInventorySummary(summary);
          }
        }
      } catch (error) {
        if (!cancelled) {
          setModuleError(
            error?.response?.data?.message ||
              error?.message ||
              "Unable to load data. Please try again."
          );
        }
      } finally {
        if (!cancelled) {
          setModuleLoading(false);
        }
      }
    };

    loadModuleData();

    return () => {
      cancelled = true;
    };
  }, [page, businessId, pageAccessAllowed, analyticsDateRange]);

  const config = pageData[page] || pageData.Sales;

  // Live Sales graph data, grouped by month.
  const chartData = useMemo(() => {
    if (page !== "Sales") {
      return monthlyData;
    }

    if (!salesAnalytics) {
      return [];
    }

    const trend = salesAnalytics.salesTrend || [];

    const trendMap = new Map(
      trend.map((item) => [
        item.period,
        {
          revenue: Number(item.revenue || 0),
          orders: Number(item.orders || 0),
          unitsSold: Number(item.unitsSold || 0),
        },
      ])
    );

    const startDate = salesAnalytics.filters?.startDate;
    const endDate = salesAnalytics.filters?.endDate;

    if (!startDate || !endDate) {
      return trend.map((item) => ({
        month: item.period,
        ...trendMap.get(item.period),
      }));
    }

    const start = startDate.slice(0, 7);
    const end = endDate.slice(0, 7);

    const result = [];
    const current = new Date(`${start}-01T00:00:00Z`);
    const last = new Date(`${end}-01T00:00:00Z`);

    while (current <= last) {
      const period = current.toISOString().slice(0, 7);

      result.push({
        month: period,
        ...(trendMap.get(period) || {
          revenue: 0,
          orders: 0,
          unitsSold: 0,
        }),
      });

      current.setUTCMonth(current.getUTCMonth() + 1);
    }

    return result;
  }, [page, salesAnalytics]);
    // Live historical and projected revenue data for Forecasting.
  const forecastChartData = useMemo(() => {
    const historical = (forecastAnalytics?.historicalTrend || []).map(
      (item) => ({
        period: item.date,
        date: new Date(`${item.date}T00:00:00`).toLocaleDateString(
          "en-IN",
          {
            day: "numeric",
            month: "short",
          }
        ),
        actualRevenue: Number(item.revenue || 0),
        forecastRevenue: null,
      })
    );

    const projected = (forecastAnalytics?.forecastTrend || []).map(
      (item) => ({
        period: item.date,
        date: new Date(`${item.date}T00:00:00`).toLocaleDateString(
          "en-IN",
          {
            day: "numeric",
            month: "short",
          }
        ),
        actualRevenue: null,
        forecastRevenue: Number(item.expectedRevenue || 0),
      })
    );

    return [...historical, ...projected].sort((a, b) =>
      a.period.localeCompare(b.period)
    );
  }, [forecastAnalytics]);

  // Live daily trend data for Profit Analysis.
  const profitChartData = useMemo(
    () =>
      (profitAnalytics?.profitTrend || []).map((item) => ({
        period: item.period,
        date: new Date(`${item.period}T00:00:00`).toLocaleDateString(
          "en-IN",
          {
            day: "numeric",
            month: "short",
          }
        ),
        revenue: Number(item.revenue || 0),
        cost: item.cost == null ? null : Number(item.cost),
        grossProfit:
          item.grossProfit == null ? null : Number(item.grossProfit),
        profitDataComplete: item.profitDataComplete,
        costCoveragePercent:
          item.costCoverage?.costCoveragePercent ?? 0,
      })),
    [profitAnalytics]
  );
    // Live daily rows for Forecasting.
  const forecastTableRows = useMemo(
    () =>
      (forecastAnalytics?.forecastTrend || []).map((item) => [
        item.date
          ? new Date(`${item.date}T00:00:00`).toLocaleDateString("en-IN")
          : "â€”",
        `₹${Number(item.expectedRevenue || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 2,
        })}`,
        Number(item.expectedOrders || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 2,
        }),
        Number(item.expectedUnits || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 1,
        }),
      ]),
    [forecastAnalytics]
  );

  // Live rows for Sales Detailed Overview.
  const salesTableRows = useMemo(
    () =>
      (salesAnalytics?.bestSellingProducts || []).map((product) => [
        product.productName || "â€”",
        product.sku || "â€”",
        product.category || "â€”",
        Number(product.quantitySold || 0).toLocaleString("en-IN"),
        `₹${Number(product.revenue || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 2,
        })}`,
      ]),
    [salesAnalytics]
  );

  // Live rows for Profit Analysis.
  const profitTableRows = useMemo(
    () =>
      (profitAnalytics?.categoryProfitability || []).map((category) => [
        category.category || "â€”",
        `₹${Number(category.revenue || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 2,
        })}`,
        category.cost == null
          ? "Incomplete data"
          : `₹${Number(category.cost).toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}`,
        category.grossProfit == null
          ? "Incomplete data"
          : `₹${Number(category.grossProfit).toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}`,
        category.profitMargin == null
          ? "Incomplete data"
          : `${Number(category.profitMargin).toFixed(1)}%`,
      ]),
    [profitAnalytics]
  );

  const tableColumns =
    page === "Products"
      ? [
          "SKU",
          "Product",
          "Category",
          "Selling Price",
          "Cost Price",
          "Stock",
          "Reorder Level",
          "Status",
        ]
      : page === "Inventory"
      ? ["SKU", "Product", "Available Stock", "Reorder Level", "Status"]
      : page === "Sales"
      ? ["Product", "SKU", "Category", "Units Sold", "Revenue"]
      : page === "Profit Analysis"
      ? ["Category", "Revenue", "Cost", "Gross Profit", "Profit Margin"]
      : page === "Forecasting"
? ["Forecast Date", "Expected Revenue", "Expected Orders", "Expected Units"]
: page === "Reports"
? ["Product", "SKU", "Category", "Units Sold", "Revenue"]
: config.columns;

  const tableRows =
    page === "Products"
      ? products.map((product) => [
          product.sku || "â€”",
          product.name || "â€”",
          product.category || "â€”",
          `₹${Number(product.sellingPrice || 0).toLocaleString("en-IN")}`,
          `₹${Number(product.costPrice || 0).toLocaleString("en-IN")}`,
          product.stockQuantity ?? 0,
          product.reorderLevel ?? 0,
          product.stockQuantity === 0
            ? "Out of Stock"
            : product.stockQuantity <= product.reorderLevel
            ? "Low Stock"
            : "Healthy",
        ])
      : page === "Inventory"
      ? products.map((product) => [
          product.sku || "â€”",
          product.name || "â€”",
          product.stockQuantity ?? 0,
          product.reorderLevel ?? 0,
          product.stockQuantity === 0
            ? "Out of Stock"
            : product.stockQuantity <= product.reorderLevel
            ? "Low Stock"
            : "Healthy",
        ])
      : page === "Sales"
      ? salesTableRows
      : page === "Profit Analysis"
      ? profitTableRows
      : page === "Forecasting"
? forecastTableRows
: page === "Reports"
? salesTableRows
: config.rows;

  const exportRows = () => {
    downloadCSV(
      `${page.toLowerCase().replaceAll(" ", "-")}-report.csv`,
      tableColumns,
      tableRows
    );
  };

const exportSalesReport = () => {
  downloadCSV(
    "ecomvista-sales-report.csv",
    ["Product", "SKU", "Category", "Units Sold", "Revenue"],
    salesTableRows
  );
};

const exportInventoryReport = () => {
  const headers = [
    "Report Section",
    "Date",
    "Product",
    "SKU",
    "Movement Type",
    "Quantity",
    "Current Stock",
    "Reorder Level",
    "Note",
  ];

  const stockRows = products.map((product) => [
    "Current Stock",
    "",
    product.name || "â€”",
    product.sku || "â€”",
    "",
    "",
    product.stockQuantity ?? 0,
    product.reorderLevel ?? 0,
    "",
  ]);

  const movementRows = inventoryMovements.map((movement) => [
    "Stock Movement",
    movement.movementDate || movement.createdAt || "",
    movement.product?.name || "â€”",
    movement.product?.sku || "â€”",
    movement.type || "â€”",
    movement.quantity ?? 0,
    "",
    "",
    movement.note || "",
  ]);

  downloadCSV(
    "ecomvista-inventory-report.csv",
    headers,
    [...stockRows, ...movementRows]
  );
};

const exportFinancialReport = () => {
  const summary = profitAnalytics?.summary || {};

  const headers = [
    "Report Section",
    "Metric or Category",
    "Revenue",
    "Cost of Goods Sold",
    "Gross Profit",
    "Profit Margin",
  ];

  const summaryRows = [
    ["Summary", "Total Revenue", summary.totalRevenue ?? "â€”", "", "", ""],
    ["Summary", "Cost of Goods Sold", "", summary.costOfGoodsSold ?? "Incomplete data", "", ""],
    ["Summary", "Gross Profit", "", "", summary.grossProfit ?? "Incomplete data", ""],
    ["Summary", "Profit Margin", "", "", "", summary.profitMargin == null ? "Incomplete data" : `${summary.profitMargin}%`],
  ];

  const categoryRows = (profitAnalytics?.categoryProfitability || []).map(
    (category) => [
      "Category",
      category.category || "â€”",
      category.revenue ?? 0,
      category.cost ?? "Incomplete data",
      category.grossProfit ?? "Incomplete data",
      category.profitMargin == null
        ? "Incomplete data"
        : `${category.profitMargin}%`,
    ]
  );

  downloadCSV(
    "ecomvista-financial-report.csv",
    headers,
    [...summaryRows, ...categoryRows]
  );
};

  if (!pageAccessAllowed) {
    return (
      <main className="module-page">
        <div className="container">
          <h1>Access restricted</h1>
          <p>Your assigned role does not have permission to view this module.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="module-page">
      <div className="container">
        <motion.div
          className={`module-hero ${["Sales", "Profit Analysis", "Reports"].includes(page) ? "module-hero-analytics" : ""}`}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div>
            <div className="eyebrow">{config.eyebrow}</div>
            <h1>{config.title}</h1>
            <p>{config.description}</p>

            {["Sales", "Profit Analysis", "Reports"].includes(page) && (
              <div className="analytics-date-filter">
                <label htmlFor="analytics-period">Analysis period</label>
                <select
                  id="analytics-period"
                  className="period-select"
                  value={analyticsPeriod}
                  onChange={(event) => setAnalyticsPeriod(event.target.value)}
                >
                  <option>Last 30 days</option>
                  <option>This month</option>
                  <option>Last month</option>
                  <option>Last 3 months</option>
                  <option>This year</option>
                  <option>All time</option>
                  <option>Custom</option>
                </select>

                {analyticsPeriod === "Custom" && (
                  <>
                    <input
                      className="period-select"
                      type="date"
                      aria-label="Start date"
                      value={customStartDate}
                      max={customEndDate || undefined}
                      onChange={(event) => setCustomStartDate(event.target.value)}
                    />
                    <input
                      className="period-select"
                      type="date"
                      aria-label="End date"
                      value={customEndDate}
                      min={customStartDate || undefined}
                      onChange={(event) => setCustomEndDate(event.target.value)}
                    />
                  </>
                )}
              </div>
            )}
          </div>

          {!["Data Management", "Decision Tracker"].includes(page) && (
            <div className="module-metric-grid">
              {(page === "Products"
                ? [
                    ["Total Products", products.length, "Active products", Package],
                    [
                      "Total Stock Units",
                      products.reduce(
                        (sum, product) =>
                          sum + (product.stockQuantity || 0),
                        0
                      ),
                      "Units available",
                      Package,
                    ],
                    [
                      "Categories",
                      new Set(
                        products.map((product) => product.category).filter(Boolean)
                      ).size,
                      "Product categories",
                      CheckCircle2,
                    ],
                    [
                      "Low Stock",
                      products.filter(
                        (product) =>
                          product.stockQuantity > 0 &&
                          product.stockQuantity <= product.reorderLevel
                      ).length,
                      "Needs replenishment",
                      AlertTriangle,
                    ],
                  ]
                : page === "Inventory"
                ? [
                    ["Total Products", inventorySummary?.totalProducts ?? 0, "Active products", Package],
                    ["Total Stock Units", inventorySummary?.totalUnits ?? 0, "Units available", Package],
                    ["Low Stock", inventorySummary?.lowStockProducts ?? 0, "Needs replenishment", AlertTriangle],
                    ["Out of Stock", inventorySummary?.outOfStockProducts ?? 0, "Immediate attention", AlertTriangle],
                  ]
                : page === "Sales"
                ? [
                    [
                      "Total Revenue",
                      `₹${Number(
                        salesAnalytics?.summary?.totalRevenue ?? 0
                      ).toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}`,
                      salesAnalytics?.summary?.revenueGrowth?.isNew
                        ? "New sales"
                        : salesAnalytics?.summary?.revenueGrowth?.percentage != null
                        ? `${salesAnalytics.summary.revenueGrowth.percentage >= 0 ? "+" : ""}${salesAnalytics.summary.revenueGrowth.percentage.toFixed(1)}%`
                        : "No previous comparison",
                      Wallet,
                    ],
                    [
                      "Total Orders",
                      Number(
                        salesAnalytics?.summary?.totalOrders ?? 0
                      ).toLocaleString("en-IN"),
                      salesAnalytics?.summary?.orderGrowth?.isNew
                        ? "New orders"
                        : salesAnalytics?.summary?.orderGrowth?.percentage != null
                        ? `${salesAnalytics.summary.orderGrowth.percentage >= 0 ? "+" : ""}${salesAnalytics.summary.orderGrowth.percentage.toFixed(1)}%`
                        : "No previous comparison",
                      ShoppingBag,
                    ],
                    [
                      "Average Order Value",
                      `₹${Number(
                        salesAnalytics?.summary?.averageOrderValue ?? 0
                      ).toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}`,
                      "Current period",
                      TrendingUp,
                    ],
                    [
                      "Units Sold",
                      Number(
                        salesAnalytics?.summary?.totalUnitsSold ?? 0
                      ).toLocaleString("en-IN"),
                      "Current period",
                      Package,
                    ],
                  ]
                : page === "Profit Analysis"
                ? [
                    [
                      "Total Revenue",
                      `₹${Number(
                        profitAnalytics?.summary?.totalRevenue ?? 0
                      ).toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}`,
                      "Current period",
                      Wallet,
                    ],
                    [
                      "Cost of Goods Sold",
                      profitAnalytics?.summary?.costOfGoodsSold == null
                        ? "Incomplete data"
                        : `₹${Number(
                            profitAnalytics.summary.costOfGoodsSold
                          ).toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}`,
                      `${profitAnalytics?.summary?.costCoverage?.costCoveragePercent ?? 0}% cost coverage`,
                      ArrowDownRight,
                    ],
                    [
                      "Gross Profit",
                      profitAnalytics?.summary?.grossProfit == null
                        ? "Incomplete data"
                        : `₹${Number(
                            profitAnalytics.summary.grossProfit
                          ).toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}`,
                      profitAnalytics?.summary?.profitGrowth?.percentage == null
                        ? "No previous comparison"
                        : `${profitAnalytics.summary.profitGrowth.percentage >= 0 ? "+" : ""}${profitAnalytics.summary.profitGrowth.percentage.toFixed(1)}%`,
                      TrendingUp,
                    ],
                    [
                      "Profit Margin",
                      profitAnalytics?.summary?.profitMargin == null
                        ? "Incomplete data"
                        : `${Number(
                            profitAnalytics.summary.profitMargin
                          ).toFixed(1)}%`,
                      "Current period",
                      BarChart3,
                    ],
                  ]
                : page === "Forecasting"
                ? [
                    [
                      "Expected Revenue",
                      forecastAnalytics?.forecastSummary?.expectedRevenue == null
                        ? "â€”"
                        : `₹${Number(
                            forecastAnalytics.forecastSummary.expectedRevenue
                          ).toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}`,
                      `${forecastAnalytics?.settings?.forecastDays ?? 7}-day forecast`,
                      Wallet,
                    ],
                    [
                      "Expected Orders",
                      forecastAnalytics?.forecastSummary?.expectedOrders == null
                        ? "â€”"
                        : Number(
                            forecastAnalytics.forecastSummary.expectedOrders
                          ).toLocaleString("en-IN", {
                            maximumFractionDigits: 1,
                          }),
                      "Projected orders",
                      ShoppingBag,
                    ],
                    [
                      "Expected Units",
                      forecastAnalytics?.forecastSummary?.expectedUnits == null
                        ? "â€”"
                        : Number(
                            forecastAnalytics.forecastSummary.expectedUnits
                          ).toLocaleString("en-IN", {
                            maximumFractionDigits: 1,
                          }),
                      "Projected units sold",
                      Package,
                    ],
                    [
                      "Forecast Confidence",
                      forecastAnalytics?.dataQuality?.confidence ||
                        forecastAnalytics?.forecastSummary?.confidence ||
                        "â€”",
                      forecastAnalytics?.effectiveMethod ||
                        forecastAnalytics?.method ||
                        "Forecast method",
                      Activity,
                    ],
                  ]
                                : page === "Reports"
                ? [
                    [
                      "Sales Revenue",
                      `INR ${Number(
                        salesAnalytics?.summary?.totalRevenue ?? 0
                      ).toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}`,
                      "Current sales period",
                      Wallet,
                    ],
                    [
                      "Total Orders",
                      Number(
                        salesAnalytics?.summary?.totalOrders ?? 0
                      ).toLocaleString("en-IN"),
                      "Current sales period",
                      ShoppingBag,
                    ],
                    [
                      "Units Sold",
                      Number(
                        salesAnalytics?.summary?.totalUnitsSold ?? 0
                      ).toLocaleString("en-IN"),
                      "Current sales period",
                      Package,
                    ],
                    [
                      "Products in Report",
                      salesTableRows.length.toLocaleString("en-IN"),
                      "Products with sales",
                      FileSpreadsheet,
                    ],
                  ]
: page === "Recommendations"
                ? [
                    [
                      "Total Recommendations",
                      recommendationAnalytics?.summary?.total ?? "â€”",
                      `${recommendationAnalytics?.totalGenerated ?? 0} generated before filters`,
                      BrainCircuit,
                    ],
                    [
                      "Critical Priority",
                      recommendationAnalytics?.summary?.critical ?? "â€”",
                      "Immediate attention",
                      AlertTriangle,
                    ],
                    [
                      "High Priority",
                      recommendationAnalytics?.summary?.high ?? "â€”",
                      "Review suggested",
                      Lightbulb,
                    ],
                    [
                      "Products Analyzed",
                      recommendationAnalytics?.dataQuality?.productsAnalyzed ?? "â€”",
                      "Products evaluated",
                      CheckCircle2,
                    ],
                  ]
                : config.metrics

                            ).map((item, index) => (
                <Metric key={item[0]} item={item} index={index} />
              ))}
            </div>
          )}
        </motion.div>

                {/* Loading state */}
        {["Products", "Inventory", "Sales", "Profit Analysis", "Forecasting", "Recommendations", "Decision Tracker", "Reports", "Employee Management"].includes(page) &&
          moduleLoading && (
            <div className="module-panel">
              <p>Loading {page.toLowerCase()} data...</p>
            </div>
          )}

        {/* Error state */}
        {["Products", "Inventory", "Sales", "Profit Analysis", "Forecasting", "Recommendations", "Decision Tracker", "Reports", "Employee Management"].includes(page) &&
          moduleError && (
            <div className="module-panel">
              <p role="alert">{moduleError}</p>
            </div>
          )}

        {page === "Simulations" && (
  <SimulationPanel
    businessId={businessId}
    products={products}
  />
)}
{page === "Decision Tracker" && (
  <DecisionPanel
    businessId={businessId}
    analytics={decisionAnalytics}
    recommendations={recommendationAnalytics?.recommendations || []}
  />
)}
{page === "Employee Management" && (
  <EmployeeManagementPanel
    businessId={businessId}
    employees={employees}
    setEmployees={setEmployees}
    invitations={employeeInvitations}
    setInvitations={setEmployeeInvitations}
  />
)}

        {page === "Data Management" && (
          <UploadPanel
  businessId={businessId}
  roles={roles}
  onDataImported={onDataImported}
/>
        )}

        {page === "Recommendations" && (
  <RecommendationPanel analytics={recommendationAnalytics} />
)}

        {/* Profit Analysis chart */}
        {page === "Profit Analysis" &&
          !moduleLoading &&
          !moduleError && (
            <div className="module-panel module-chart-panel">
              <div className="module-panel-heading">
                <div>
                  <h3>Daily Profitability Performance</h3>
                  <p>
                    Actual revenue, cost of goods sold and gross profit from
                    your business records. Profit values are shown only when
                    cost data is complete.
                  </p>
                </div>
                <BarChart3 size={22} />
              </div>

              <div className="module-chart">
                {profitChartData.length === 0 ? (
                  <p>No profit trend data is available for this period.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={profitChartData}>
                      <defs>
                        <linearGradient
                          id="profitRevenueGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#6478F5"
                            stopOpacity={0.25}
                          />
                          <stop
                            offset="100%"
                            stopColor="#6478F5"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        stroke="#eef0f7"
                        vertical={false}
                      />

                      <XAxis
                        dataKey="date"
                        tickLine={false}
                        axisLine={false}
                      />

                      <YAxis
                        width={100}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) =>
                          `₹${Number(value).toLocaleString("en-IN")}`
                        }
                      />

                      <Tooltip
                        labelFormatter={(value) => `Date: ${value}`}
                        formatter={(value, name) => [
                          value == null
                            ? "Incomplete data"
                            : `₹${Number(value).toLocaleString("en-IN", {
                                maximumFractionDigits: 2,
                              })}`,
                          name,
                        ]}
                      />

                      <Area
                        type="monotone"
                        dataKey="revenue"
                        name="Revenue"
                        stroke="#6478F5"
                        strokeWidth={3}
                        fill="url(#profitRevenueGradient)"
                        connectNulls={false}
                      />

                      <Area
                        type="monotone"
                        dataKey="cost"
                        name="Cost of Goods Sold"
                        stroke="#F0A35E"
                        strokeWidth={2}
                        fill="none"
                        connectNulls={false}
                      />

                      <Area
                        type="monotone"
                        dataKey="grossProfit"
                        name="Gross Profit"
                        stroke="#36A987"
                        strokeWidth={2}
                        fill="none"
                        connectNulls={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

        {/* Existing Sales chart */}
        {page === "Sales" &&
          !moduleLoading &&
          !moduleError && (
            <div className="module-panel module-chart-panel">
              <div className="module-panel-heading">
                <div>
                  <h3>Monthly Revenue Performance</h3>
                  <p>
                    Actual monthly revenue from{" "}
                    {salesAnalytics?.filters?.startDate || "the selected period"}{" "}
                    to {salesAnalytics?.filters?.endDate || "today"}.
                  </p>
                </div>
                <BarChart3 size={22} />
              </div>

              <div className="module-chart">
                {chartData.length === 0 ? (
                  <p>No sales trend data is available for this period.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid
                        stroke="#eef0f7"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="month"
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) =>
                          new Date(`${value}-01T00:00:00`).toLocaleDateString(
                            "en-IN",
                            {
                              month: "short",
                              year: "2-digit",
                            }
                          )
                        }
                      />
                      <YAxis
                        width={100}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) =>
                          `₹${value.toLocaleString("en-IN")}`
                        }
                      />
                      <Tooltip
                        labelFormatter={(value) => `Month: ${value}`}
                        formatter={(value, name) => [
                          name === "revenue"
                            ? `₹${Number(value).toLocaleString("en-IN", {
                                maximumFractionDigits: 2,
                              })}`
                            : Number(value).toLocaleString("en-IN"),
                          name === "revenue" ? "Revenue" : name,
                        ]}
                      />
                      <Bar
                        dataKey="revenue"
                        name="Revenue"
                        fill="#6478F5"
                        radius={[7, 7, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

        {/* Existing Forecasting chart */}
        {page === "Forecasting" && (
          <div className="module-panel module-chart-panel">
            <div className="module-panel-heading">
              <div>
                <h3>Revenue Forecast</h3>
                <p>Historical performance and projected daily revenue.</p>
              </div>
              <BarChart3 size={22} />
            </div>

            <div className="module-chart">
              <ResponsiveContainer width="100%" height="100%">
               <AreaChart data={forecastChartData}>
  <CartesianGrid
    strokeDasharray="3 3"
    vertical={false}
    stroke="#e9eaf2"
  />
  <XAxis
    dataKey="date"
    tick={{ fill: "#64708b", fontSize: 12 }}
    axisLine={false}
    tickLine={false}
  />
  <YAxis
    tickFormatter={(value) => `₹${value / 1000}k`}
    tick={{ fill: "#64708b", fontSize: 12 }}
    axisLine={false}
    tickLine={false}
  />
  <Tooltip
    formatter={(value, name) => [
      value == null
        ? "â€”"
        : `₹${Number(value).toLocaleString("en-IN", {
            maximumFractionDigits: 2,
          })}`,
      name === "actualRevenue" ? "Actual Revenue" : "Forecast Revenue",
    ]}
  />
  <Area
    type="monotone"
    dataKey="actualRevenue"
    name="Actual Revenue"
    stroke="#6478f5"
    fill="url(#moduleGradient)"
    strokeWidth={2.5}
    connectNulls={false}
  />
  <Area
    type="monotone"
    dataKey="forecastRevenue"
    name="Forecast Revenue"
    stroke="#b9a2f8"
    fill="none"
    strokeWidth={2.5}
    strokeDasharray="6 4"
    connectNulls={false}
  />
</AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {page === "Inventory" &&
          !moduleLoading &&
          !moduleError &&
          inventorySummary &&
          (inventorySummary.lowStockProducts > 0 ||
            inventorySummary.outOfStockProducts > 0) && (
            <div className="inventory-notice">
              <AlertTriangle size={19} />
              <div>
                <strong>Inventory attention required</strong>
                <p>
                  {inventorySummary.lowStockProducts} low-stock products and{" "}
                  {inventorySummary.outOfStockProducts} out-of-stock products
                  need attention.
                </p>
              </div>
            </div>
          )}


        {page === "Reports" && (
          <div className="module-panel customer-note">
            <FileSpreadsheet size={22} />
            <div>
              <h3>Export your sales performance report</h3>
<p>
  Use the Export CSV button above to download sales performance
  data from your business records.
</p>
            </div>
          </div>
        )}

        {!["Simulations", "Decision Tracker", "Data Management", "Recommendations", "Employee Management"].includes(page) && (
          <>
            {page === "Sales" &&
              !moduleLoading &&
              !moduleError &&
              salesTableRows.length === 0 && (
                <div className="module-panel">
                  No best-selling product records are available for this period.
                </div>
              )}

            {page === "Profit Analysis" &&
              !moduleLoading &&
              !moduleError &&
              profitTableRows.length === 0 && (
                <div className="module-panel">
                  No category profitability records are available for this period.
                </div>
              )}

            <DataTable
              columns={tableColumns}
              rows={tableRows}
              search={search}
              setSearch={setSearch}
            />
          </>
        )}
        {/* Forecasting product demand and reorder watchlist */}
        {page === "Forecasting" && !moduleLoading && !moduleError && (
          <div className="module-panel">
            <div className="module-panel-heading">
              <div>
                <h3>Product Demand & Reorder Watchlist</h3>
                <p>
                  Products requiring stock attention based on available demand
                  and inventory data.
                </p>
              </div>
              <Package size={22} />
            </div>

            {(forecastAnalytics?.reorderRecommendations || []).length === 0 ? (
              <div className="module-empty">
                No products currently require a reorder recommendation.
              </div>
            ) : (
              <div className="module-table-scroll">
                <table className="module-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Current Stock</th>
                      <th>Reorder Level</th>
                      <th>Expected Demand</th>
                      <th>Estimated Stockout</th>
                      <th>Suggested Reorder</th>
                      <th>Status</th>
                      <th>Reason</th>
                    </tr>
                  </thead>

                  <tbody>
                    {forecastAnalytics.reorderRecommendations.map((item) => (
                      <tr key={item.productId}>
                        <td>{item.productName || "â€”"}</td>
                        <td>{item.sku || "â€”"}</td>
                        <td>{item.currentStock ?? "â€”"}</td>
                        <td>{item.reorderLevel ?? "â€”"}</td>
                        <td>
                          {item.expectedDemand == null
                            ? "Insufficient data"
                            : Number(item.expectedDemand).toLocaleString(
                                "en-IN",
                                { maximumFractionDigits: 1 }
                              )}
                        </td>
                        <td>
                          {item.stockoutEstimateStatus === "ESTIMATE_AVAILABLE" &&
                          item.predictedStockoutDate
                            ? new Date(
                                `${item.predictedStockoutDate}T00:00:00`
                              ).toLocaleDateString("en-IN")
                            : "Insufficient history"}
                        </td>
                        <td>
                          {item.recommendedReorderQuantity ?? "â€”"}
                        </td>
                        <td>
                          <span className="module-status">
                            {(item.stockStatus || "UNKNOWN").replaceAll(
                              "_",
                              " "
                            )}
                          </span>
                        </td>
                        <td>{item.recommendationReason || "â€”"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {page === "Inventory" && (
          <div className="module-panel">
            <div className="module-panel-heading">
              <div>
                <h3>Recent Stock Movements</h3>
                <p>Track stock additions, removals, returns and adjustments.</p>
              </div>
            </div>

            {moduleLoading ? (
              <div className="module-empty">Loading stock movements...</div>
            ) : inventoryMovements.length === 0 ? (
              <div className="module-empty">
                No stock movements have been recorded yet.
              </div>
            ) : (
              <div className="module-table-scroll">
                <table className="module-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Movement Type</th>
                      <th>Quantity</th>
                      <th>Note</th>
                    </tr>
                  </thead>

                  <tbody>
                    {inventoryMovements.map((movement) => {
                      const movementDate =
                        movement.movementDate || movement.createdAt;

                      const parsedDate = movementDate
                        ? new Date(movementDate)
                        : null;

                      const quantity = Number(movement.quantity || 0);

                      const displayedQuantity =
                        movement.type === "STOCK_OUT"
                          ? `-${Math.abs(quantity).toLocaleString("en-IN")}`
                          : quantity > 0
                          ? `+${quantity.toLocaleString("en-IN")}`
                          : quantity.toLocaleString("en-IN");

                      return (
                        <tr key={movement.id}>
                          <td>
                            {parsedDate && !Number.isNaN(parsedDate.getTime())
                              ? parsedDate.toLocaleDateString("en-IN")
                              : "â€”"}
                          </td>
                          <td>{movement.product?.name || "â€”"}</td>
                          <td>{movement.product?.sku || "â€”"}</td>
                          <td>
                            <span className="module-status">
                              {movement.type?.replaceAll("_", " ") || "â€”"}
                            </span>
                          </td>
                          <td>{displayedQuantity}</td>
                          <td>{movement.note || "â€”"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="module-table-footer">
              Showing {inventoryMovements.length} of up to 100 movements
            </div>
          </div>
        )}

        {!["Data Management", "Employee Management"].includes(page) && (
          <div className="module-disclaimer">
            <Lightbulb size={15} />
            {page === "Sales"
              ? "Sales figures are retrieved from your business sales records. Cancelled and returned orders are excluded."
              : page === "Profit Analysis"
              ? "Profitability is calculated using the cost snapshots recorded on sales order items. Missing cost data is clearly identified rather than treated as zero."
              : page === "Forecasting"
              ?`Forecasts are estimates based on available business history. Current confidence: ${forecastAnalytics?.dataQuality?.confidence || forecastAnalytics?.forecastSummary?.confidence || "Not yet available"}. ${forecastAnalytics?.dataQuality?.message || "Forecast quality information will appear when forecast data loads."} Some stock alerts are based on configured reorder policies rather than demand-based predictions.`
              : ["Products", "Inventory"].includes(page)
              ? "Product and inventory figures are retrieved from your business records."
             : page === "Recommendations"
  ? "Recommendations are generated from currently recorded business data. Review the supporting evidence, assumptions and confidence before taking action. Development and test records may still be included."
  : page === "Simulations"
  ? "Simulations use current product prices, costs and available sales history. They hold the comparison quantity constant and do not predict demand changes. Results are estimates, not guaranteed outcomes. Development and test records may still be included."
  : "Demonstration workspace â€” figures may include sample values until verified against your business datasets."}
          </div>
        )}


{page === "Reports" ? (
  <div className="module-export-action">
    <button
      type="button"
      className="module-primary-button"
      onClick={exportSalesReport}
      disabled={moduleLoading || !!moduleError}
    >
      <Download size={16} /> Sales CSV
    </button>

    <button
      type="button"
      className="module-primary-button"
      onClick={exportInventoryReport}
      disabled={moduleLoading || !!moduleError}
    >
      <Download size={16} /> Inventory CSV
    </button>

    <button
      type="button"
      className="module-primary-button"
      onClick={exportFinancialReport}
      disabled={moduleLoading || !!moduleError}
    >
      <Download size={16} /> Financial CSV
    </button>
  </div>
) : !["Data Management", "Simulations", "Employee Management"].includes(page) ? (
  <div className="module-export-action">
    <button
      type="button"
      className="module-primary-button"
      onClick={exportRows}
    >
      <Download size={16} /> Export CSV
    </button>
  </div>
) : null}

      </div>
    </main>
  );
}
