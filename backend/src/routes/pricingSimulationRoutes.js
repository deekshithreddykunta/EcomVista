import express from "express";

import {
  simulatePricing
} from "../controllers/pricingSimulationController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect, requireBusinessMembership);

router.post(
  "/pricing",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  simulatePricing
);

export default router;