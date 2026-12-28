import { z } from "zod";
import { objectIdSchema } from "./common.validation.js";

export const bookingStatusSchema = z.enum([
  "requested",
  "accepted",
  "in-progress",
  "completed",
  "rejected",
  "cancelled",
]);

/** Statuses a technician may set through PATCH /api/bookings/:id/status. */
export const technicianStatusUpdateSchema = z.enum([
  "accepted",
  "rejected",
  "in-progress",
  "completed",
]);

const phoneSchema = z
  .string()
  .trim()
  .min(7, "Phone number must be at least 7 characters")
  .max(20, "Phone number must be at most 20 characters")
  .regex(
    /^\+?[0-9()\-\s]+$/,
    "Phone number may only contain digits, spaces, +, -, parentheses",
  )
  .refine(
    (value) => {
      const digits = value.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 15;
    },
    "Phone number must contain between 7 and 15 digits",
  );

function isTodayOrLater(value: string): boolean {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  return parsed.getTime() >= startOfToday.getTime();
}

export const createBookingSchema = z.object({
  serviceId: objectIdSchema,
  customerPhone: phoneSchema,
  address: z
    .string()
    .trim()
    .min(10, "Address must be at least 10 characters")
    .max(300, "Address must be under 300 characters"),
  preferredDate: z
    .string()
    .trim()
    .min(1, "Preferred date is required")
    .refine(
      (value) => !Number.isNaN(new Date(value).getTime()),
      "Preferred date must be a valid date",
    )
    .refine(isTodayOrLater, "Preferred date must be today or later"),
  problemDescription: z
    .string()
    .trim()
    .min(20, "Problem description must be at least 20 characters")
    .max(2000, "Problem description must be under 2000 characters"),
});

export const updateBookingStatusSchema = z.object({
  status: technicianStatusUpdateSchema,
  finalAmount: z
    .number({ message: "Final amount must be a number" })
    .finite("Final amount must be a valid number")
    .positive("Final amount must be greater than 0")
    .max(10_000_000, "Final amount is too large")
    .optional(),
});

export const bookingIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const listBookingsQuerySchema = z.object({
  status: bookingStatusSchema.optional(),
});

export const adminListBookingsQuerySchema = z.object({
  status: bookingStatusSchema.optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingStatusInput = z.infer<
  typeof updateBookingStatusSchema
>;
export type BookingIdParams = z.infer<typeof bookingIdParamsSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type AdminListBookingsQuery = z.infer<
  typeof adminListBookingsQuerySchema
>;
