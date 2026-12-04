import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  createHash,
  randomBytes,
  randomInt,
} from "node:crypto";

import prisma from "../config/prisma.js";
import { sendPasswordResetOtpEmail } from "../services/emailService.js";

const OTP_EXPIRY_MINUTES = 10;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TOKEN_EXPIRY_MINUTES = 15;

const generateToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
};

const normalizeEmail = (email) => email.trim().toLowerCase();

const hashResetToken = (token) =>
  createHash("sha256").update(token).digest("hex");

const passwordResetGenericMessage =
  "If an account exists for that email, a reset code will be sent shortly.";

const invalidOtpMessage =
  "The code is invalid or has expired. Please request a new code.";

const validEmail = (email) =>
  typeof email === "string" &&
  email.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

// REGISTER BUSINESS OWNER
export const register = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      businessName,
      category,
      currency = "INR",
    } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !validEmail(email) ||
      typeof password !== "string" ||
      !password ||
      typeof businessName !== "string" ||
      !businessName.trim() ||
      typeof category !== "string" ||
      !category.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        memberships: {
          create: {
            roles: ["OWNER"],
            business: {
              create: {
                name: businessName.trim(),
                category: category.trim(),
                currency,
              },
            },
          },
        },
      },
      include: {
        memberships: {
          include: {
            business: true,
          },
        },
      },
    });

    const membership = user.memberships[0];
    const token = generateToken(user.id);

    return res.status(201).json({
      success: true,
      message: "Business account registered successfully.",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roles: membership.roles,
        business: {
          id: membership.business.id,
          name: membership.business.name,
          category: membership.business.category,
          currency: membership.business.currency,
        },
      },
    });
  } catch (error) {
    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to register account.",
    });
  }
};

// LOGIN
export const login = async (req, res) => {
  try {
    const body =
      req.body && typeof req.body === "object" ? req.body : {};

    const { email, password } = body;

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        email: normalizeEmail(email),
      },
      include: {
        memberships: {
          where: {
            isActive: true,
          },
          include: {
            business: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (user.memberships.length === 0) {
      return res.status(403).json({
        success: false,
        message: "No active business membership is assigned to this account.",
      });
    }

    const token = generateToken(user.id);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        memberships: user.memberships.map((membership) => ({
          roles: membership.roles,
          business: {
            id: membership.business.id,
            name: membership.business.name,
            category: membership.business.category,
            currency: membership.business.currency,
          },
        })),
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log in.",
    });
  }
};

// REQUEST PASSWORD RESET OTP
export const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!validEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        name: true,
      },
    });

    // Always return the same response for unknown email addresses.
    if (!user) {
      return res.status(200).json({
        success: true,
        message: passwordResetGenericMessage,
      });
    }

    const now = new Date();

    const existingChallenge =
      await prisma.passwordResetChallenge.findUnique({
        where: { userId: user.id },
      });

    if (
      existingChallenge &&
      existingChallenge.resendAfter > now
    ) {
      return res.status(200).json({
        success: true,
        message: passwordResetGenericMessage,
      });
    }

    if (
      existingChallenge?.verifiedAt &&
      existingChallenge.resetTokenExpiresAt > now
    ) {
      return res.status(200).json({
        success: true,
        message: passwordResetGenericMessage,
      });
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 12);

    const expiresAt = new Date(
      now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000
    );

    const resendAfter = new Date(
      now.getTime() + OTP_RESEND_SECONDS * 1000
    );

    await prisma.passwordResetChallenge.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        otpHash,
        expiresAt,
        resendAfter,
      },
      update: {
        otpHash,
        expiresAt,
        resendAfter,
        attempts: 0,
        verifiedAt: null,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });

    try {
      await sendPasswordResetOtpEmail({
        to: normalizedEmail,
        name: user.name,
        otp,
      });
    } catch (emailError) {
      // Invalidate the code if email delivery fails.
      await prisma.passwordResetChallenge.deleteMany({
        where: {
          userId: user.id,
          otpHash,
        },
      });

      const safeMessage =
        emailError instanceof Error
          ? emailError.message
          : "Unknown email delivery error";

      console.error("Password reset email delivery failed:", safeMessage);
    }

    return res.status(200).json({
      success: true,
      message: passwordResetGenericMessage,
    });
  } catch (error) {
    console.error("Password reset request failed.");

    return res.status(500).json({
      success: false,
      message: "Unable to process the password reset request.",
    });
  }
};

// VERIFY PASSWORD RESET OTP
export const verifyPasswordResetOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};

    if (!validEmail(email) || typeof otp !== "string" || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: invalidOtpMessage,
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        email: normalizeEmail(email),
      },
      select: { id: true },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: invalidOtpMessage,
      });
    }

    const challenge =
      await prisma.passwordResetChallenge.findUnique({
        where: { userId: user.id },
      });

    const now = new Date();

    if (
      !challenge ||
      challenge.expiresAt <= now ||
      challenge.attempts >= OTP_MAX_ATTEMPTS ||
      challenge.verifiedAt
    ) {
      return res.status(400).json({
        success: false,
        message: invalidOtpMessage,
      });
    }

    // Increment attempts atomically to prevent parallel attempts
    // from bypassing the attempt limit.
    const attemptUpdate =
      await prisma.passwordResetChallenge.updateMany({
        where: {
          id: challenge.id,
          attempts: challenge.attempts,
          verifiedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          attempts: { increment: 1 },
        },
      });

    if (attemptUpdate.count !== 1) {
      return res.status(400).json({
        success: false,
        message: invalidOtpMessage,
      });
    }

    const otpMatches = await bcrypt.compare(
      otp,
      challenge.otpHash
    );

    if (!otpMatches) {
      return res.status(400).json({
        success: false,
        message: invalidOtpMessage,
      });
    }

    const resetToken = randomBytes(32).toString("hex");
    const resetTokenHash = hashResetToken(resetToken);

    const resetTokenExpiresAt = new Date(
      Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000
    );

    const verified = await prisma.passwordResetChallenge.updateMany({
      where: {
        id: challenge.id,
        attempts: challenge.attempts + 1,
        verifiedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        verifiedAt: new Date(),
        resetTokenHash,
        resetTokenExpiresAt,
      },
    });

    if (verified.count !== 1) {
      return res.status(400).json({
        success: false,
        message: invalidOtpMessage,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Code verified successfully.",
      resetToken,
    });
  } catch (error) {
    console.error("Password reset code verification failed.");

    return res.status(500).json({
      success: false,
      message: "Unable to verify the reset code.",
    });
  }
};

// RESET PASSWORD USING THE VERIFIED RESET TOKEN
export const resetPassword = async (req, res) => {
  try {
    const { resetToken, password } = req.body || {};

    if (
      typeof resetToken !== "string" ||
      resetToken.length !== 64 ||
      !/^[a-f0-9]{64}$/i.test(resetToken)
    ) {
      return res.status(400).json({
        success: false,
        message: "The reset session is invalid or has expired.",
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    if (password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must not exceed 128 characters.",
      });
    }

    const resetTokenHash = hashResetToken(resetToken);
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const challenge =
        await tx.passwordResetChallenge.findFirst({
          where: {
            resetTokenHash,
            verifiedAt: { not: null },
            resetTokenExpiresAt: { gt: now },
          },
          select: {
            id: true,
            userId: true,
          },
        });

      if (!challenge) {
        return false;
      }

      await tx.user.update({
        where: { id: challenge.userId },
        data: { passwordHash },
      });

      await tx.passwordResetChallenge.delete({
        where: { id: challenge.id },
      });

      return true;
    });

    if (!result) {
      return res.status(400).json({
        success: false,
        message: "The reset session is invalid or has expired.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. Please sign in with your new password.",
    });
  } catch (error) {
    console.error("Password reset failed.");

    return res.status(500).json({
      success: false,
      message: "Unable to reset the password.",
    });
  }
};

// GET CURRENT USER
export const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        name: true,
        email: true,
        memberships: {
          include: {
            business: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Get user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve user.",
    });
  }
};

// UPDATE OWNER ACCOUNT EMAIL
export const updateOwnerEmail = async (req, res) => {
  try {
    const { currentPassword, newEmail } = req.body || {};

    if (
      typeof currentPassword !== "string" ||
      !currentPassword ||
      !validEmail(newEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide your current password and a valid new email address.",
      });
    }

    const normalizedEmail = normalizeEmail(newEmail);

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: {
        memberships: {
          where: { isActive: true },
          select: { roles: true },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Account not found.",
      });
    }

    const isOwner = user.memberships.some(
      (membership) => membership.roles.includes("OWNER")
    );

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "Only an account owner can change this email address.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Your current password is incorrect.",
      });
    }

    if (normalizedEmail === user.email.toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: "The new email address is the same as your current email.",
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: user.id },
        data: { email: normalizedEmail },
        select: {
          id: true,
          name: true,
          email: true,
        },
      });

      await tx.passwordResetChallenge.deleteMany({
        where: { userId: user.id },
      });

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Owner account email updated successfully.",
      user: updatedUser,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "This email address is already registered.",
      });
    }

    console.error("Owner email update failed.");

    return res.status(500).json({
      success: false,
      message: "Unable to update the account email.",
    });
  }
};
