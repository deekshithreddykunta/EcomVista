
import express from "express";

import {
  saveSimulationScenario,
  getSimulationScenarios,
  deleteSimulationScenario
} from "../controllers/simulationScenarioController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect, requireBusinessMembership);

const simulationRoles = [
  "SALES_MANAGER",
  "INVENTORY_MANAGER",
  "BUSINESS_ANALYST"
];

router.get(
  "/scenarios",
  allowRoles(...simulationRoles),
  getSimulationScenarios
);

router.post(
  "/scenarios",
  allowRoles(...simulationRoles),
  saveSimulationScenario
);

router.delete(
  "/scenarios/:scenarioId",
  allowRoles(...simulationRoles),
  deleteSimulationScenario
);

export default router;
