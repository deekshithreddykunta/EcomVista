
import express from "express";

import {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct
} from "../controllers/productController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect);
router.use(requireBusinessMembership);

// View products: all authenticated business members
router.get("/", allowRoles("SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"), getProducts);
router.get("/:productId", allowRoles("SALES_MANAGER", "INVENTORY_MANAGER", "BUSINESS_ANALYST"), getProductById);

// Manage products: Owner and Inventory Manager
router.post("/", allowRoles("INVENTORY_MANAGER"), createProduct);
router.patch("/:productId", allowRoles("INVENTORY_MANAGER"), updateProduct);
router.delete("/:productId", allowRoles("INVENTORY_MANAGER"), deleteProduct);

export default router;
