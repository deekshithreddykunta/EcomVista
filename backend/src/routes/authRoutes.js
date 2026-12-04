import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  register,
  login,
  getMe,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
  updateOwnerEmail,
} from "../controllers/authController.js";

import {
  acceptInvitation,
  getInvitationPreview,
} from "../controllers/employeeController.js";
import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many password reset requests. Please try again later.",
  },
});

const passwordResetVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many code verification attempts. Please try again later.",
  },
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many password reset attempts. Please try again later.",
  },
});

// Existing authentication routes
router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);
router.post("/accept-invitation", acceptInvitation);
router.get("/invitation-preview/:token", getInvitationPreview);
// Email OTP password reset routes
router.post(
  "/forgot-password",
  passwordResetRequestLimiter,
  requestPasswordReset
);

router.post(
  "/verify-reset-otp",
  passwordResetVerifyLimiter,
  verifyPasswordResetOtp
);

router.post(
  "/reset-password",
  passwordResetLimiter,
  resetPassword
);


// Update the existing owner account email
const ownerEmailUpdateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many email update attempts. Please try again later.",
  },
});

router.put(
  "/update-owner-email",
  protect,
  ownerEmailUpdateLimiter,
  updateOwnerEmail
);
export default router;
