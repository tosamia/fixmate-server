import type { RequestHandler } from "express";
import { getValidated } from "../middlewares/validate.middleware.js";
import {
  createCheckoutSession,
  handleStripeWebhook,
  listAllPayments,
  listCustomerPayments,
  verifyCheckoutSession,
} from "../services/payment.service.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import type {
  AdminListPaymentsQuery,
  CreateCheckoutSessionInput,
  VerifyCheckoutSessionQuery,
} from "../validation/payment.validation.js";

export const getMyPayments: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const payments = await listCustomerPayments(req.user.id);

  sendSuccess(res, {
    message: "Your payments fetched successfully",
    data: payments,
  });
};

export const getAdminPayments: RequestHandler = async (_req, res) => {
  const query = getValidated<AdminListPaymentsQuery>(res, "query");
  const result = await listAllPayments(query);

  sendSuccess(res, {
    message: "All payments fetched successfully",
    data: result,
  });
};

export const createCheckoutSessionHandler: RequestHandler = async (
  req,
  res,
) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const { bookingId } = req.body as CreateCheckoutSessionInput;
  const result = await createCheckoutSession(req.user, bookingId);

  sendSuccess(res, {
    statusCode: 201,
    message: result.reused
      ? "Existing Stripe Checkout session reused"
      : "Stripe Checkout session created",
    data: result,
  });
};

export const verifyCheckoutSessionHandler: RequestHandler = async (
  req,
  res,
) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const { session_id } = getValidated<VerifyCheckoutSessionQuery>(
    res,
    "query",
  );
  const result = await verifyCheckoutSession(req.user, session_id);

  sendSuccess(res, {
    message: result.paid
      ? "Payment verified successfully"
      : "Payment has not been completed yet",
    data: result,
  });
};

export const stripeWebhookHandler: RequestHandler = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) {
    throw ApiError.badRequest(
      "Webhook request body must be raw JSON (Content-Type: application/json)",
    );
  }

  const signatureHeader = req.headers["stripe-signature"];
  const signature = Array.isArray(signatureHeader)
    ? signatureHeader[0]
    : signatureHeader;

  const result = await handleStripeWebhook(req.body, signature);

  sendSuccess(res, {
    message: "Stripe webhook received",
    data: result,
  });
};
