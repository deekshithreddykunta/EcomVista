
import express from "express";

import {
  uploadAndValidateDataset,
  getDatasetHistory,
  getDatasetById
} from "../controllers/datasetController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

import {
  uploadDataset
} from "../middleware/uploadMiddleware.js";

import {
  importProductsDataset,
  importSalesDataset,
  importInventoryDataset
} from "../controllers/datasetImportController.js";

const router = express.Router({
  mergeParams: true
});

// Authentication and business membership.
router.use(
  protect,
  requireBusinessMembership
);

// Upload and validate datasets.
router.post(
  "/upload",
  allowRoles("BUSINESS_ANALYST"),
  uploadDataset,
  uploadAndValidateDataset
);

router.post(
  "/:datasetId/import-inventory",
  allowRoles("INVENTORY_MANAGER"),
  importInventoryDataset
);
// Import validated PRODUCTS dataset.
router.post(
  "/:datasetId/import",
  allowRoles("INVENTORY_MANAGER"),
  importProductsDataset
);

// Import validated SALES dataset.
router.post(
  "/:datasetId/import-sales",
  allowRoles("BUSINESS_ANALYST"),
  importSalesDataset
);

// Retrieve dataset history.
router.get("/", allowRoles("INVENTORY_MANAGER", "BUSINESS_ANALYST"), getDatasetHistory);

// Retrieve one dataset and its validation issues.
router.get("/:datasetId", allowRoles("INVENTORY_MANAGER", "BUSINESS_ANALYST"), getDatasetById);

export default router;
