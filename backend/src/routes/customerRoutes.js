
import express from "express";
import {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deactivateCustomer
} from "../controllers/customerController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

// All customer routes require authentication and business membership.
router.use(protect);
router.use(requireBusinessMembership);

// Owner, Sales Manager and Analyst can view customers.
router.get(
  "/",
  allowRoles("SALES_MANAGER", "BUSINESS_ANALYST"),
  getCustomers
);

router.get(
  "/:customerId",
  allowRoles("SALES_MANAGER", "BUSINESS_ANALYST"),
  getCustomerById
);

// Only Owner and Sales Manager can manage customers.
router.post(
  "/",
  allowRoles("SALES_MANAGER"),
  createCustomer
);

router.patch(
  "/:customerId",
  allowRoles("SALES_MANAGER"),
  updateCustomer
);

router.delete(
  "/:customerId",
  allowRoles("SALES_MANAGER"),
  deactivateCustomer
);

export default router;
