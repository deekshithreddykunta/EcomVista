
import express from "express";

import {
  stockIn,
  stockOut,
  adjustStock,
  getInventoryHistory,
  getLowStockProducts,
  getInventorySummary
} from "../controllers/inventoryController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect);
router.use(requireBusinessMembership);

// Inventory viewing
router.get("/summary", allowRoles("SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"), getInventorySummary);
router.get("/low-stock", allowRoles("SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"), getLowStockProducts);
router.get("/history", allowRoles("SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"), getInventoryHistory);

// Inventory modifications
router.post("/stock-in", allowRoles("INVENTORY_MANAGER"), stockIn);
router.post("/stock-out", allowRoles("INVENTORY_MANAGER"), stockOut);
router.post("/adjust", allowRoles("INVENTORY_MANAGER"), adjustStock);

export default router;
