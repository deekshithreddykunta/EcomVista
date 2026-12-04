
import express from "express";

import {
  simulateDiscount
} from "../controllers/discountSimulationController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect, requireBusinessMembership);

router.post(
  "/discount",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  simulateDiscount
);

export default router;
