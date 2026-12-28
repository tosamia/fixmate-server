import { Router } from "express";
import {
  cancelBookingHandler,
  createBookingHandler,
  getMyBookings,
  getTechnicianBookings,
  updateBookingStatusHandler,
} from "../controllers/booking.controller.js";
import {
  verifyCustomer,
  verifyTechnician,
} from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  bookingIdParamsSchema,
  createBookingSchema,
  listBookingsQuerySchema,
  updateBookingStatusSchema,
} from "../validation/booking.validation.js";

export const bookingRouter = Router();

// Static routes are registered before dynamic "/:id" routes.
bookingRouter.post(
  "/bookings",
  verifyCustomer,
  validate(createBookingSchema, "body"),
  createBookingHandler,
);

bookingRouter.get(
  "/bookings/my",
  verifyCustomer,
  validate(listBookingsQuerySchema, "query"),
  getMyBookings,
);

bookingRouter.get(
  "/bookings/technician",
  verifyTechnician,
  validate(listBookingsQuerySchema, "query"),
  getTechnicianBookings,
);

bookingRouter.patch(
  "/bookings/:id/status",
  verifyTechnician,
  validate(bookingIdParamsSchema, "params"),
  validate(updateBookingStatusSchema, "body"),
  updateBookingStatusHandler,
);

bookingRouter.patch(
  "/bookings/:id/cancel",
  verifyCustomer,
  validate(bookingIdParamsSchema, "params"),
  cancelBookingHandler,
);
