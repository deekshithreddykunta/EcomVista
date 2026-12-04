
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./src/routes/authRoutes.js";
import employeeRoutes from "./src/routes/employeeRoutes.js";
import productRoutes from "./src/routes/productRoutes.js";
import inventoryRoutes from "./src/routes/inventoryRoutes.js";
import customerRoutes from "./src/routes/customerRoutes.js";
import orderRoutes from "./src/routes/orderRoutes.js";
import analyticsRoutes from "./src/routes/analyticsRoutes.js";
import profitRoutes from "./src/routes/profitRoutes.js";
import forecastRoutes from "./src/routes/forecastRoutes.js";
import decisionRoutes from "./src/routes/decisionRoutes.js";
import pricingSimulationRoutes from "./src/routes/pricingSimulationRoutes.js";
import discountSimulationRoutes from "./src/routes/discountSimulationRoutes.js";
import datasetRoutes from "./src/routes/datasetRoutes.js";
import simulationScenarioRoutes from "./src/routes/simulationScenarioRoutes.js";
dotenv.config();

const app = express();
app.set("trust proxy", 1);

const allowedOrigins = new Set([
  process.env.FRONTEND_URL || "http://localhost:5173",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174"
]);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked origin: ${origin}`));
  }
}));

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Welcome to EcomVista API");
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    message: "EcomVista backend is running successfully"
  });
});

app.use("/api/auth", authRoutes);

app.use(
  "/api/businesses/:businessId/employees",
  employeeRoutes
);
app.use("/api/businesses/:businessId/products", productRoutes);
app.use("/api/businesses/:businessId/inventory", inventoryRoutes);
app.use("/api/businesses/:businessId/customers", customerRoutes);
app.use("/api/businesses/:businessId/orders", orderRoutes);
app.use("/api/businesses/:businessId/analytics", analyticsRoutes);
app.use("/api/businesses/:businessId/analytics/profit", profitRoutes);
app.use(
  "/api/businesses/:businessId/analytics/forecast",
  forecastRoutes
);
app.use("/api/businesses/:businessId/decisions", decisionRoutes);
app.use(
  "/api/businesses/:businessId/simulations",
  pricingSimulationRoutes
);
app.use(
  "/api/businesses/:businessId/simulations",
  discountSimulationRoutes
);
app.use(
  "/api/businesses/:businessId/simulations",
  simulationScenarioRoutes
);
app.use(
  "/api/businesses/:businessId/datasets",
  datasetRoutes
);
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found."
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`EcomVista backend running on port ${PORT}`);
});
