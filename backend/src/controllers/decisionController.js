
import prisma from "../config/prisma.js";
import { getRecommendations } from "./recommendationController.js";

const ALLOWED_STATUSES = [
  "PROPOSED",
  "APPROVED",
  "REJECTED",
  "IMPLEMENTED",
  "COMPLETED"
];

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value);

const writeAuditLog = async (
  tx,
  req,
  action,
  entityId,
  metadata = {}
) => {
  await tx.auditLog.create({
    data: {
      businessId: req.businessId,
      actorUserId: req.user.userId,
      action,
      entityType: "DECISION",
      entityId,
      metadata
    }
  });
};

// --------------------------------------------------
// GET ALL DECISIONS
// GET /api/businesses/:businessId/decisions
// --------------------------------------------------

export const getDecisions = async (req, res) => {
  try {
    const { status, category } = req.query;

    if (
      status !== undefined &&
      (typeof status !== "string" ||
        !ALLOWED_STATUSES.includes(status.trim().toUpperCase()))
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(", ")}.`
      });
    }

    if (
      category !== undefined &&
      (typeof category !== "string" || !category.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Category must be a valid single value."
      });
    }

    const where = {
      businessId: req.businessId
    };

    if (status) {
      where.status = status.trim().toUpperCase();
    }

    if (category) {
      where.category = category.trim().toUpperCase();
    }

    const decisions = await prisma.decision.findMany({
      where,
      orderBy: {
        updatedAt: "desc"
      },
      take: 100
    });

    const summary = {
      total: decisions.length,
      proposed: decisions.filter((d) => d.status === "PROPOSED").length,
      approved: decisions.filter((d) => d.status === "APPROVED").length,
      rejected: decisions.filter((d) => d.status === "REJECTED").length,
      implemented: decisions.filter((d) => d.status === "IMPLEMENTED").length,
      completed: decisions.filter((d) => d.status === "COMPLETED").length
    };

    return res.status(200).json({
      success: true,
      businessId: req.businessId,
      summary,
      returnedCount: decisions.length,
      decisions
    });
  } catch (error) {
    console.error("Get decisions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve decisions."
    });
  }
};

// --------------------------------------------------
// GET ONE DECISION
// GET /api/businesses/:businessId/decisions/:decisionId
// --------------------------------------------------

export const getDecisionById = async (req, res) => {
  try {
    const { decisionId } = req.params;

    const decision = await prisma.decision.findFirst({
      where: {
        id: decisionId,
        businessId: req.businessId
      }
    });

    if (!decision) {
      return res.status(404).json({
        success: false,
        message: "Decision not found."
      });
    }

    return res.status(200).json({
      success: true,
      decision
    });
  } catch (error) {
    console.error("Get decision error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve decision."
    });
  }
};

// --------------------------------------------------
// SAVE A GENERATED RECOMMENDATION AS A DECISION
// POST /api/businesses/:businessId/decisions/from-recommendation
// Body: { recommendationId: "..." }
// --------------------------------------------------

export const createDecisionFromRecommendation = async (req, res) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "A valid request body is required."
      });
    }

    const { recommendationId } = req.body;

    if (
      typeof recommendationId !== "string" ||
      !recommendationId.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid recommendationId is required."
      });
    }

    // Regenerate recommendations on the server.
    // The submitted recommendation details are never trusted.

    const mockResponse = {
      statusCode: 200,
      body: null,

      status(code) {
        this.statusCode = code;
        return this;
      },

      json(payload) {
        this.body = payload;
        return this;
      }
    };

    await getRecommendations(
      {
        businessId: req.businessId,
        query: {}
      },
      mockResponse
    );

    if (
      mockResponse.statusCode !== 200 ||
      !mockResponse.body?.success
    ) {
      return res.status(500).json({
        success: false,
        message: "Unable to verify the current recommendation."
      });
    }

    const recommendation =
      mockResponse.body.recommendations.find(
        (item) => item.id === recommendationId.trim()
      );

    if (!recommendation) {
      return res.status(404).json({
        success: false,
        message:
          "Recommendation not found. It may no longer be active or valid."
      });
    }

    const decision = await prisma.$transaction(async (tx) => {
      const created = await tx.decision.create({
        data: {
          businessId: req.businessId,
          recommendationId: recommendation.id,

          title: recommendation.title,
          description: recommendation.description,
          category: recommendation.category,

          recommendationReason:
            recommendation.recommendationReason,

          suggestedAction:
            recommendation.suggestedAction,

          assumptions: JSON.stringify({
            items: recommendation.assumptions || [],
            dataLimitations: recommendation.dataLimitations || []
          }),

          evidence: recommendation.evidence,
          confidence: recommendation.confidence,
          priority: recommendation.priority,

          expectedImpact: recommendation.expectedImpact,

          status: "PROPOSED"
        }
      });

      await writeAuditLog(
        tx,
        req,
        "DECISION_CREATED_FROM_RECOMMENDATION",
        created.id,
        {
          recommendationId: recommendation.id,
          title: recommendation.title
        }
      );

      return created;
    });

    return res.status(201).json({
      success: true,
      message: "Recommendation saved as a proposed decision.",
      decision
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message:
          "This recommendation has already been saved as a decision."
      });
    }

    console.error("Create decision error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create decision."
    });
  }
};

// --------------------------------------------------
// UPDATE DECISION STATUS
// PATCH /api/businesses/:businessId/decisions/:decisionId/status
// Body: { status: "APPROVED" }
// --------------------------------------------------

export const updateDecisionStatus = async (req, res) => {
  try {
    const { decisionId } = req.params;
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "A valid request body is required."
      });
    }

    const { status } = req.body;

    if (
      typeof status !== "string" ||
      !ALLOWED_STATUSES.includes(status.trim().toUpperCase())
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(", ")}.`
      });
    }

    const newStatus = status.trim().toUpperCase();

    const decision = await prisma.decision.findFirst({
      where: {
        id: decisionId,
        businessId: req.businessId
      }
    });

    if (!decision) {
      return res.status(404).json({
        success: false,
        message: "Decision not found."
      });
    }

    const allowedTransitions = {
      PROPOSED: ["APPROVED", "REJECTED"],
      APPROVED: ["IMPLEMENTED"],
      IMPLEMENTED: ["COMPLETED"],
      REJECTED: [],
      COMPLETED: []
    };

    if (!allowedTransitions[decision.status]?.includes(newStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change decision status from ${decision.status} to ${newStatus}.`,
        currentStatus: decision.status,
        allowedNextStatuses: allowedTransitions[decision.status] || []
      });
    }

    const now = new Date();

    const updatedDecision = await prisma.$transaction(async (tx) => {
      const claim = await tx.decision.updateMany({
        where: {
          id: decision.id,
          businessId: req.businessId,
          status: decision.status
        },
        data: {
          status: newStatus,

          ...(newStatus === "IMPLEMENTED"
            ? { implementedAt: now }
            : {}),

          ...(newStatus === "COMPLETED"
            ? { completedAt: now }
            : {})
        }
      });

      if (claim.count !== 1) {
        const conflict = new Error("Decision status changed concurrently.");
        conflict.code = "DECISION_STATUS_CONFLICT";
        throw conflict;
      }

      const updated = await tx.decision.findFirst({
        where: {
          id: decision.id,
          businessId: req.businessId
        }
      });

      await writeAuditLog(
        tx,
        req,
        "DECISION_STATUS_UPDATED",
        decision.id,
        {
          previousStatus: decision.status,
          newStatus
        }
      );

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: `Decision status updated to ${newStatus}.`,
      decision: updatedDecision
    });
  } catch (error) {
    if (error.code === "DECISION_STATUS_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "The decision status was changed by another request. Refresh and try again."
      });
    }

    console.error("Update decision status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update decision status."
    });
  }
};

// --------------------------------------------------
// RECORD ACTUAL BUSINESS IMPACT
// PATCH /api/businesses/:businessId/decisions/:decisionId/actual-impact
// Body: { actualImpact: { ... } }
// --------------------------------------------------

export const recordActualImpact = async (req, res) => {
  try {
    const { decisionId } = req.params;
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "A valid request body is required."
      });
    }

    const { actualImpact } = req.body;

    if (!isPlainObject(actualImpact) ||
        Object.keys(actualImpact).length === 0) {
      return res.status(400).json({
        success: false,
        message: "A non-empty actualImpact object is required."
      });
    }

    const decision = await prisma.decision.findFirst({
      where: {
        id: decisionId,
        businessId: req.businessId
      }
    });

    if (!decision) {
      return res.status(404).json({
        success: false,
        message: "Decision not found."
      });
    }

    if (!["IMPLEMENTED", "COMPLETED"].includes(decision.status)) {
      return res.status(400).json({
        success: false,
        message:
          "Actual impact can only be recorded after a decision has been implemented."
      });
    }

    const updatedDecision = await prisma.$transaction(async (tx) => {
      const claim = await tx.decision.updateMany({
        where: {
          id: decision.id,
          businessId: req.businessId,
          status: {
            in: ["IMPLEMENTED", "COMPLETED"]
          }
        },
        data: {
          actualImpact
        }
      });

      if (claim.count !== 1) {
        const conflict = new Error("Decision is no longer eligible for impact recording.");
        conflict.code = "DECISION_IMPACT_CONFLICT";
        throw conflict;
      }

      const updated = await tx.decision.findFirst({
        where: {
          id: decision.id,
          businessId: req.businessId
        }
      });

      await writeAuditLog(
        tx,
        req,
        "DECISION_ACTUAL_IMPACT_RECORDED",
        decision.id,
        {
          actualImpact
        }
      );

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Actual business impact recorded successfully.",
      decision: updatedDecision
    });
  } catch (error) {
    if (error.code === "DECISION_IMPACT_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "The decision changed while recording actual impact. Refresh and try again."
      });
    }

    console.error("Record actual impact error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to record actual business impact."
    });
  }
};
