import { Router } from "express";
import { getAdminBookings } from "../controllers/booking.controller.js";
import { getAdminPayments } from "../controllers/payment.controller.js";
import {
  getAdminServices,
  updateServiceApprovalHandler,
} from "../controllers/service.controller.js";
import { getUsers, updateRole } from "../controllers/user.controller.js";
import { verifyAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { adminListBookingsQuerySchema } from "../validation/booking.validation.js";
import { adminListPaymentsQuerySchema } from "../validation/payment.validation.js";
import {
  listUsersQuerySchema,
  updateUserRoleSchema,
  userIdParamsSchema,
} from "../validation/user.validation.js";
import {
  adminListServicesQuerySchema,
  serviceIdParamsSchema,
  updateApprovalSchema,
} from "../validation/service.validation.js";

export const adminRouter = Router();

adminRouter.get(
  "/admin/services",
  verifyAdmin,
  validate(adminListServicesQuerySchema, "query"),
  getAdminServices,
);

adminRouter.patch(
  "/admin/services/:id/approval",
  verifyAdmin,
  validate(serviceIdParamsSchema, "params"),
  validate(updateApprovalSchema, "body"),
  updateServiceApprovalHandler,
);

// Admin bookings view is read-only (status filter supported).
adminRouter.get(
  "/admin/bookings",
  verifyAdmin,
  validate(adminListBookingsQuerySchema, "query"),
  getAdminBookings,
);

// Rubric-aligned admin user management paths (same logic as /users routes).
adminRouter.get(
  "/admin/users",
  verifyAdmin,
  validate(listUsersQuerySchema, "query"),
  getUsers,
);

adminRouter.patch(
  "/admin/users/:id/role",
  verifyAdmin,
  validate(userIdParamsSchema, "params"),
  validate(updateUserRoleSchema, "body"),
  updateRole,
);

// Admin payments: all payments + total revenue from paid transactions.
adminRouter.get(
  "/admin/payments",
  verifyAdmin,
  validate(adminListPaymentsQuerySchema, "query"),
  getAdminPayments,
);
