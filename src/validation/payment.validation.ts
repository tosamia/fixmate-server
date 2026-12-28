import { z } from "zod";
import { PAYMENT_STATUS_VALUES } from "../constants/business.constants.js";

export const paymentStatusSchema = z.enum(PAYMENT_STATUS_VALUES);

export const paymentCurrencySchema = z.literal("usd");

export const adminListPaymentsQuerySchema = z.object({
  paymentStatus: paymentStatusSchema.optional(),
});

export type AdminListPaymentsQuery = z.infer<
  typeof adminListPaymentsQuerySchema
>;
