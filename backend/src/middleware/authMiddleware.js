
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = {
      userId: decoded.userId
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token."
    });
  }
};

// Checks membership in the specific business being accessed.
export const requireBusinessMembership = async (req, res, next) => {
  try {
    const businessId =
      req.params.businessId ||
      req.body.businessId ||
      req.headers["x-business-id"];

    if (!businessId) {
      return res.status(400).json({
        success: false,
        message: "Business ID is required."
      });
    }

    const membership = await prisma.membership.findFirst({
      where: {
        userId: req.user.userId,
        businessId,
        isActive: true
      },
      include: {
        business: true
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this business."
      });
    }

    req.membership = membership;
    req.businessId = businessId;

    next();
  } catch (error) {
    console.error("Business authorization error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify business access."
    });
  }
};

// OWNER has full access within their own business.
export const allowRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.membership || !req.membership.isActive) {
      return res.status(403).json({
        success: false,
        message: "Business membership is required."
      });
    }

    const userRoles = req.membership.roles || [];

    if (
      userRoles.includes("OWNER") ||
      allowedRoles.some(role => userRoles.includes(role))
    ) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: "You do not have permission to perform this action."
    });
  };
};
