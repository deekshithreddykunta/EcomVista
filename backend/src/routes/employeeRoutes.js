
import express from "express";

import {
  createInvitation,
  getEmployees,
  updateEmployeeRoles,
  updateEmployeeStatus,
  getInvitations,
  revokeInvitation
} from "../controllers/employeeController.js";

import {
  protect,
  requireBusinessMembership,
  allowRoles
} from "../middleware/authMiddleware.js";

const router = express.Router({ mergeParams: true });

router.use(protect);
router.use(requireBusinessMembership);
router.use(allowRoles("OWNER"));

router.post("/invitations", createInvitation);
router.get("/invitations", getInvitations);
router.patch("/invitations/:invitationId/revoke", revokeInvitation);

router.get("/", getEmployees);
router.patch("/:membershipId/roles", updateEmployeeRoles);
router.patch("/:membershipId/status", updateEmployeeStatus);

export default router;
