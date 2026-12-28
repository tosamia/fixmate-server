import { Router } from "express";
import { getAdminBookings } from "../controllers/booking.controller.js";
import {
  getAdminServices,
  updateServiceApprovalHandler,
} from "../controllers/service.controller.js";
import { verifyAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { adminListBookingsQuerySchema } from "../validation/booking.validation.js";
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
