
import express from "express";

import {
  getDecisions,
  getDecisionById,
  createDecisionFromRecommendation,
  updateDecisionStatus,
  recordActualImpact
} from "../controllers/decisionController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect, requireBusinessMembership);

// Owner and authorized business team members can access decisions.
router.use(
  allowRoles(
    "SALES_MANAGER",
    "INVENTORY_MANAGER",
    "BUSINESS_ANALYST"
  )
);

// Save a current recommendation as a proposed decision.
router.post(
  "/from-recommendation",
  createDecisionFromRecommendation
);

// List all decisions.
router.get("/", getDecisions);

// Get one decision.
router.get("/:decisionId", getDecisionById);

// Update decision lifecycle status.
router.patch("/:decisionId/status", updateDecisionStatus);

// Record actual business impact.
router.patch("/:decisionId/actual-impact", recordActualImpact);

export default router;
