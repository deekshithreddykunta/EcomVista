
import express from "express";

import {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus
} from "../controllers/orderController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect);
router.use(requireBusinessMembership);

// View orders: Owner, Sales Manager, Inventory Manager, Analyst.
router.get(
  "/",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  getOrders
);

router.get(
  "/:orderId",
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  ),
  getOrderById
);

// Create and update orders: Owner and Sales Manager.
router.post(
  "/",
  allowRoles("SALES_MANAGER"),
  createOrder
);

router.patch(
  "/:orderId/status",
  allowRoles("SALES_MANAGER"),
  updateOrderStatus
);

export default router;
