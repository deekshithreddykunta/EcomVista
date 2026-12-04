
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { sendEmployeeInvitationEmail } from "../services/emailService.js";
const EMPLOYEE_ROLES = [
  "SALES_MANAGER",
  "INVENTORY_MANAGER",
  "BUSINESS_ANALYST"
];

const normalizeEmail = email =>
  String(email || "").trim().toLowerCase();

const hashToken = token =>
  crypto.createHash("sha256").update(token).digest("hex");

const validateRoles = roles => {
  return (
    Array.isArray(roles) &&
    roles.length > 0 &&
    roles.every(role => EMPLOYEE_ROLES.includes(role)) &&
    new Set(roles).size === roles.length
  );
};

const createAccessToken = userId => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
};

export const createInvitation = async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object"
      ? req.body
      : {};

    const { name, email, roles } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100 ||
      typeof email !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid employee name and email."
      });
    }

    const normalizedEmail = normalizeEmail(email);

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid employee name and email."
      });
    }

    if (!validateRoles(roles)) {
      return res.status(400).json({
        success: false,
        message: "Select one or more valid employee roles."
      });
    }
const business = await prisma.business.findUnique({
  where: { id: req.businessId },
  select: { name: true }
});

if (!business) {
  return res.status(404).json({
    success: false,
    message: "Business not found."
  });
}
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        memberships: {
          where: { businessId: req.businessId }
        }
      }
    });

    if (
      existingUser?.memberships.some(
        membership => membership.isActive
      )
    ) {
      return res.status(409).json({
        success: false,
        message: "This user is already an active member of your business."
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const now = new Date();

    const expiresAt = new Date(
      now.getTime() + 7 * 24 * 60 * 60 * 1000
    );

    // Revoke older invitations, create the new invitation,
    // and write the audit record as one atomic operation.
    const invitation = await prisma.$transaction(async tx => {

      await tx.invitation.updateMany({
        where: {
          businessId: req.businessId,
          email: normalizedEmail,
          acceptedAt: null,
          revokedAt: null
        },
        data: {
          revokedAt: now
        }
      });

      const created = await tx.invitation.create({
        data: {
          businessId: req.businessId,
          invitedByUserId: req.user.userId,
          name: name.trim(),
          email: normalizedEmail,
          roles,
          tokenHash,
          expiresAt
        }
      });

      await tx.auditLog.create({
        data: {
          businessId: req.businessId,
          actorUserId: req.user.userId,
          action: "EMPLOYEE_INVITED",
          entityType: "Invitation",
          entityId: created.id,
          metadata: {
            email: normalizedEmail,
            roles
          }
        }
      });

      return created;
    });

    const frontendUrl = (
      process.env.FRONTEND_URL || "http://localhost:5173"
    ).replace(/\/$/, "");

    const invitationLink =
      `${frontendUrl}/accept-invitation?token=${rawToken}`;

try {
  await sendEmployeeInvitationEmail({
    to: normalizedEmail,
    name: name.trim(),
    businessName: business.name,
    roles,
    invitationLink,
    expiresAt
  });
} catch (emailError) {
  console.error("Employee invitation email failed:", emailError);

  // Invalidate the invitation if email delivery fails.
  await prisma.invitation.updateMany({
    where: {
      id: invitation.id,
      acceptedAt: null,
      revokedAt: null
    },
    data: {
      revokedAt: new Date()
    }
  });

  return res.status(502).json({
    success: false,
    message: "Invitation was created but the email could not be sent. Please try again."
  });
}

    return res.status(201).json({
      success: true,
      message: "Employee invitation created successfully.",
      invitation: {
        id: invitation.id,
        name: invitation.name,
        email: invitation.email,
        roles: invitation.roles,
        expiresAt: invitation.expiresAt
      },
      ...(process.env.NODE_ENV !== "production"
        ? { invitationLink }
        : {})
    });

  } catch (error) {
    console.error("Create invitation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create employee invitation."
    });
  }
};
// OWNER: View employees belonging to this business.
export const getEmployees = async (req, res) => {
  try {
    const employees = await prisma.membership.findMany({
      where: {
        businessId: req.businessId,
        roles: {
          hasSome: EMPLOYEE_ROLES
        }
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    return res.json({
      success: true,
      employees: employees.map(membership => ({
        membershipId: membership.id,
        userId: membership.user.id,
        name: membership.user.name,
        email: membership.user.email,
        roles: membership.roles,
        isActive: membership.isActive,
        joinedAt: membership.createdAt
      }))
    });
  } catch (error) {
    console.error("Get employees error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve employees."
    });
  }
};

// OWNER: Change one employee's roles.
export const updateEmployeeRoles = async (req, res) => {
  try {
    const { membershipId } = req.params;
    const roles = req.body && req.body.roles;

    if (!validateRoles(roles)) {
      return res.status(400).json({
        success: false,
        message: "Select one or more valid employee roles."
      });
    }

    const membership = await prisma.membership.findFirst({
      where: {
        id: membershipId,
        businessId: req.businessId
      },
      include: {
        user: true
      }
    });

    if (!membership || membership.roles.includes("OWNER")) {
      return res.status(404).json({
        success: false,
        message: "Employee membership not found."
      });
    }

    if (!membership.isActive) {
      return res.status(400).json({
        success: false,
        message: "Reactivate this employee before changing roles."
      });
    }

    const updated = await prisma.$transaction(async tx => {
      const updateResult = await tx.membership.updateMany({
        where: {
          id: membershipId,
          businessId: req.businessId,
          isActive: true,
          roles: {
            equals: membership.roles
          }
        },
        data: {
          roles
        }
      });

      if (updateResult.count !== 1) {
        throw new Error("EMPLOYEE_UPDATE_CONFLICT");
      }

      await tx.auditLog.create({
        data: {
          businessId: req.businessId,
          actorUserId: req.user.userId,
          action: "EMPLOYEE_ROLES_UPDATED",
          entityType: "Membership",
          entityId: membershipId,
          metadata: {
            employeeEmail: membership.user.email,
            previousRoles: membership.roles,
            newRoles: roles
          }
        }
      });

      return tx.membership.findFirst({
        where: {
          id: membershipId,
          businessId: req.businessId
        }
      });
    });

    return res.json({
      success: true,
      message: "Employee roles updated successfully.",
      roles: updated.roles
    });
  } catch (error) {
    if (error.message === "EMPLOYEE_UPDATE_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Employee membership changed during this update. Refresh and try again."
      });
    }

    console.error("Update employee roles error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update employee roles."
    });
  }
};
// OWNER: Activate or deactivate an employee.
export const updateEmployeeStatus = async (req, res) => {
  try {
    const { membershipId } = req.params;
    const isActive = req.body && req.body.isActive;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false."
      });
    }

    const membership = await prisma.membership.findFirst({
      where: {
        id: membershipId,
        businessId: req.businessId
      },
      include: {
        user: true
      }
    });

    if (!membership || membership.roles.includes("OWNER")) {
      return res.status(404).json({
        success: false,
        message: "Employee membership not found."
      });
    }

    if (membership.userId === req.user.userId) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own employee membership status here."
      });
    }

    if (membership.isActive === isActive) {
      return res.json({
        success: true,
        message: isActive
          ? "Employee is already active."
          : "Employee is already inactive.",
        isActive: membership.isActive
      });
    }

    const updated = await prisma.$transaction(async tx => {
      const updateResult = await tx.membership.updateMany({
        where: {
          id: membershipId,
          businessId: req.businessId,
          isActive: membership.isActive,
          roles: {
            equals: membership.roles
          }
        },
        data: {
          isActive
        }
      });

      if (updateResult.count !== 1) {
        throw new Error("EMPLOYEE_UPDATE_CONFLICT");
      }

      await tx.auditLog.create({
        data: {
          businessId: req.businessId,
          actorUserId: req.user.userId,
          action: isActive
            ? "EMPLOYEE_REACTIVATED"
            : "EMPLOYEE_DEACTIVATED",
          entityType: "Membership",
          entityId: membershipId,
          metadata: {
            employeeEmail: membership.user.email
          }
        }
      });

      return tx.membership.findFirst({
        where: {
          id: membershipId,
          businessId: req.businessId
        }
      });
    });

    return res.json({
      success: true,
      message: isActive
        ? "Employee reactivated successfully."
        : "Employee deactivated successfully.",
      isActive: updated.isActive
    });
  } catch (error) {
    if (error.message === "EMPLOYEE_UPDATE_CONFLICT") {
      return res.status(409).json({
        success: false,
        message: "Employee membership changed during this update. Refresh and try again."
      });
    }

    console.error("Update employee status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update employee status."
    });
  }
};
export const getInvitations = async (req, res) => {
  try {
    const invitations = await prisma.invitation.findMany({
      where: {
        businessId: req.businessId,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: new Date()
        }
      },
      select: {
        id: true,
        name: true,
        email: true,
        roles: true,
        expiresAt: true,
        createdAt: true
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    return res.json({
      success: true,
      invitations
    });

  } catch (error) {
    console.error("Get invitations error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve invitations."
    });
  }
};

export const revokeInvitation = async (req, res) => {
  try {
    const { invitationId } = req.params;

    const invitation = await prisma.invitation.findFirst({
      where: {
        id: invitationId,
        businessId: req.businessId,
        acceptedAt: null,
        revokedAt: null
      }
    });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Pending invitation not found."
      });
    }

    const revoked = await prisma.$transaction(async tx => {

      const result = await tx.invitation.updateMany({
        where: {
          id: invitationId,
          businessId: req.businessId,
          acceptedAt: null,
          revokedAt: null
        },
        data: {
          revokedAt: new Date()
        }
      });

      if (result.count !== 1) {
        throw new Error("INVITATION_NOT_REVOCABLE");
      }

      await tx.auditLog.create({
        data: {
          businessId: req.businessId,
          actorUserId: req.user.userId,
          action: "INVITATION_REVOKED",
          entityType: "Invitation",
          entityId: invitationId,
          metadata: {
            email: invitation.email
          }
        }
      });

      return true;
    });

    return res.json({
      success: true,
      message: "Invitation revoked successfully."
    });

  } catch (error) {
    if (error.message === "INVITATION_NOT_REVOCABLE") {
      return res.status(409).json({
        success: false,
        message: "This invitation has already been accepted or revoked."
      });
    }

    console.error("Revoke invitation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to revoke invitation."
    });
  }
};

export const acceptInvitation = async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object"
      ? req.body
      : {};

    const { token, password } = body;

    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid invitation token is required."
      });
    }

    const tokenHash = hashToken(token);

    const invitation = await prisma.invitation.findUnique({
      where: { tokenHash }
    });

    const now = new Date();

    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt <= now
    ) {
      return res.status(400).json({
        success: false,
        message: "This invitation is invalid, expired or already used."
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: invitation.email }
    });

    // Existing accounts keep their existing password.
    if (
      !existingUser &&
      (typeof password !== "string" || password.length < 8)
    ) {
      return res.status(400).json({
        success: false,
        message: "Create a password with at least 8 characters."
      });
    }

    const passwordHash = existingUser
      ? undefined
      : await bcrypt.hash(password, 12);

    const result = await prisma.$transaction(async tx => {

      // Atomically claim this invitation. Only one request can
      // change an unaccepted, unrevoked, unexpired invitation.
      const claim = await tx.invitation.updateMany({
        where: {
          id: invitation.id,
          tokenHash,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: {
            gt: new Date()
          }
        },
        data: {
          acceptedAt: new Date()
        }
      });

      if (claim.count !== 1) {
        throw new Error("INVITATION_UNAVAILABLE");
      }

      let user = await tx.user.findUnique({
        where: { email: invitation.email }
      });

      if (!user) {
        if (!passwordHash) {
          throw new Error("INVITATION_PASSWORD_REQUIRED");
        }

        user = await tx.user.create({
          data: {
            name: invitation.name,
            email: invitation.email,
            passwordHash
          }
        });
      }

      const existingMembership = await tx.membership.findUnique({
        where: {
          userId_businessId: {
            userId: user.id,
            businessId: invitation.businessId
          }
        }
      });

      let membership;

      if (existingMembership) {
        if (existingMembership.isActive) {
          throw new Error("ALREADY_ACTIVE_MEMBER");
        }

        membership = await tx.membership.update({
          where: { id: existingMembership.id },
          data: {
            roles: invitation.roles,
            isActive: true
          }
        });

      } else {
        membership = await tx.membership.create({
          data: {
            userId: user.id,
            businessId: invitation.businessId,
            roles: invitation.roles,
            isActive: true
          }
        });
      }

      await tx.auditLog.create({
        data: {
          businessId: invitation.businessId,
          actorUserId: user.id,
          action: "INVITATION_ACCEPTED",
          entityType: "Membership",
          entityId: membership.id,
          metadata: {
            email: user.email,
            roles: invitation.roles
          }
        }
      });

      return { user, membership };
    });

    const authToken = createAccessToken(result.user.id);

    return res.status(200).json({
      success: true,
      message: "Invitation accepted successfully.",
      token: authToken,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email
      },
      membership: {
        businessId: result.membership.businessId,
        roles: result.membership.roles
      }
    });

  } catch (error) {
    if (
      error.message === "INVITATION_UNAVAILABLE" ||
      error.message === "ALREADY_ACTIVE_MEMBER" ||
      error.message === "INVITATION_PASSWORD_REQUIRED"
    ) {
      return res.status(400).json({
        success: false,
        message:
          error.message === "ALREADY_ACTIVE_MEMBER"
            ? "You are already an active member of this business."
            : error.message === "INVITATION_PASSWORD_REQUIRED"
              ? "A password with at least 8 characters is required."
              : "This invitation is no longer available."
      });
    }

    console.error("Accept invitation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to accept invitation."
    });
  }

};
export const getInvitationPreview = async (req, res) => {
  try {
    const { token } = req.params;

    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation link."
      });
    }

    const tokenHash = hashToken(token);

    const invitation = await prisma.invitation.findUnique({
      where: { tokenHash },
      include: {
        business: {
          select: { name: true }
        }
      }
    });

    const now = new Date();

    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt <= now
    ) {
      return res.status(400).json({
        success: false,
        message: "This invitation is invalid, expired or already used."
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: invitation.email },
      select: { id: true }
    });

    return res.status(200).json({
      success: true,
      invitation: {
        name: invitation.name,
        email: invitation.email,
        roles: invitation.roles,
        businessName: invitation.business.name,
        expiresAt: invitation.expiresAt,
        requiresPassword: !existingUser
      }
    });

  } catch (error) {
    console.error("Invitation preview error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load invitation details."
    });
  }
};
