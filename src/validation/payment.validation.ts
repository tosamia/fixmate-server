import { z } from "zod";
import { PAYMENT_STATUS_VALUES } from "../constants/business.constants.js";
import { objectIdSchema } from "./common.validation.js";

export const paymentStatusSchema = z.enum(PAYMENT_STATUS_VALUES);

export const paymentCurrencySchema = z.literal("usd");

export const adminListPaymentsQuerySchema = z.object({
  paymentStatus: paymentStatusSchema.optional(),
});

export type AdminListPaymentsQuery = z.infer<
  typeof adminListPaymentsQuerySchema
>;

/**
 * Only the booking id is accepted. Amounts always come from the booking's
 * finalAmount in MongoDB; any extra client-supplied fields are rejected.
 */
export const createCheckoutSessionSchema = z
  .object({
    bookingId: objectIdSchema,
  })
  .strict();

export type CreateCheckoutSessionInput = z.infer<
  typeof createCheckoutSessionSchema
>;

export const verifyCheckoutSessionQuerySchema = z.object({
  session_id: z
    .string()
    .trim()
    .min(1, "session_id is required")
    .max(255, "session_id is too long"),
});

export type VerifyCheckoutSessionQuery = z.infer<
  typeof verifyCheckoutSessionQuerySchema
>;
