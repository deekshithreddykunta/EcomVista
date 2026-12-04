
import express from "express";

import {
  getSalesAnalytics
} from "../controllers/analyticsController.js";

import {
  getRecommendations
} from "../controllers/recommendationController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect, requireBusinessMembership);

// Sales analytics
router.get(
  "/sales",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  getSalesAnalytics
);

// Explainable business recommendations
router.get(
  "/recommendations",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  getRecommendations
);

export default router;
