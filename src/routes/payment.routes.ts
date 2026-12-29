import express, { Router } from "express";
import {
  createCheckoutSessionHandler,
  getMyPayments,
  stripeWebhookHandler,
  verifyCheckoutSessionHandler,
} from "../controllers/payment.controller.js";
import { verifyCustomer } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createCheckoutSessionSchema,
  verifyCheckoutSessionQuerySchema,
} from "../validation/payment.validation.js";

export const paymentRouter = Router();

// Customer payment history: strictly scoped to the authenticated customer.
paymentRouter.get("/payments/my", verifyCustomer, getMyPayments);

// Stripe Checkout (test mode): authenticated customers paying for own bookings.
paymentRouter.post(
  "/payments/create-checkout-session",
  verifyCustomer,
  validate(createCheckoutSessionSchema, "body"),
  createCheckoutSessionHandler,
);

// Server-side verification of a returned Checkout Session.
paymentRouter.get(
  "/payments/verify-session",
  verifyCustomer,
  validate(verifyCheckoutSessionQuerySchema, "query"),
  verifyCheckoutSessionHandler,
);

/**
 * Stripe webhook router. Mounted in app.ts BEFORE express.json() because
 * Stripe signature verification requires the exact raw request body.
 */
export const paymentWebhookRouter = Router();

paymentWebhookRouter.post(
  "/payments/webhook",
  express.raw({ type: "application/json", limit: "1mb" }),
  stripeWebhookHandler,
);
