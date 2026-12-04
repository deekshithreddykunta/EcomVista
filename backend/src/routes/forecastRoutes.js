
import express from "express";

import { getForecast } from "../controllers/forecastController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect, requireBusinessMembership);

router.get(
  "/",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  getForecast
);

export default router;
