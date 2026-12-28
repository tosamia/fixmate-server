import type { RequestHandler } from "express";
import { getValidated } from "../middlewares/validate.middleware.js";
import {
  cancelBooking,
  createBooking,
  listAllBookings,
  listCustomerBookings,
  listTechnicianBookings,
  updateBookingStatus,
} from "../services/booking.service.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import type {
  AdminListBookingsQuery,
  BookingIdParams,
  CreateBookingInput,
  ListBookingsQuery,
  UpdateBookingStatusInput,
} from "../validation/booking.validation.js";

export const createBookingHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const input = req.body as CreateBookingInput;
  const booking = await createBooking(req.user, input);

  sendSuccess(res, {
    statusCode: 201,
    message: "Booking request created successfully",
    data: booking,
  });
};

export const getMyBookings: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const query = getValidated<ListBookingsQuery>(res, "query");
  const bookings = await listCustomerBookings(req.user.id, query);

  sendSuccess(res, {
    message: "Your bookings fetched successfully",
    data: bookings,
  });
};

export const getTechnicianBookings: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const query = getValidated<ListBookingsQuery>(res, "query");
  const bookings = await listTechnicianBookings(req.user.id, query);

  sendSuccess(res, {
    message: "Assigned bookings fetched successfully",
    data: bookings,
  });
};

export const updateBookingStatusHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const { id } = getValidated<BookingIdParams>(res, "params");
  const input = req.body as UpdateBookingStatusInput;
  const booking = await updateBookingStatus(id, req.user.id, input);

  sendSuccess(res, {
    message: `Booking status updated to ${booking.status}`,
    data: booking,
  });
};

export const cancelBookingHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const { id } = getValidated<BookingIdParams>(res, "params");
  const booking = await cancelBooking(id, req.user.id);

  sendSuccess(res, {
    message: "Booking cancelled successfully",
    data: booking,
  });
};

export const getAdminBookings: RequestHandler = async (_req, res) => {
  const query = getValidated<AdminListBookingsQuery>(res, "query");
  const bookings = await listAllBookings(query);

  sendSuccess(res, {
    message: "All bookings fetched successfully",
    data: bookings,
  });
};
