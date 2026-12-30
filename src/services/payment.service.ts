import Stripe from "stripe";
import { ObjectId, type Document } from "mongodb";
import { env } from "../config/env.js";
import { getStripe, getStripeWebhookSecret } from "../config/stripe.js";
import {
  JOB_STATUS,
  PAYMENT_STATUS,
  type JobStatus,
  type PaymentStatus,
} from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";
import type { AuthUser } from "../types/index.js";
import { ApiError } from "../utils/ApiError.js";
import type { AdminListPaymentsQuery } from "../validation/payment.validation.js";
import {
  serializeBookingDocument,
  type SerializedBooking,
} from "./booking.service.js";

export interface SerializedPayment {
  id: string;
  bookingId: string;
  serviceTitle: string;
  customerName: string;
  customerEmail: string;
  technicianName: string;
  technicianEmail: string;
  amount: number;
  currency: "usd";
  transactionId: string;
  stripeSessionId: string;
  paymentStatus: PaymentStatus;
  paidAt: string | null;
  createdAt: string;
}

export interface CheckoutSessionResult {
  url: string;
  sessionId: string;
  bookingId: string;
  amount: number;
  currency: "usd";
  reused: boolean;
}

export interface VerifySessionResult {
  sessionId: string;
  bookingId: string;
  paid: boolean;
  paymentStatus: PaymentStatus;
  bookingStatus: JobStatus;
  payment: SerializedPayment | null;
  booking: SerializedBooking;
}

export interface FulfillmentResult {
  payment: SerializedPayment;
  booking: SerializedBooking;
  created: boolean;
}

export interface WebhookResult {
  received: true;
  type: string;
  processed: boolean;
  alreadyProcessed?: boolean;
  bookingId?: string;
  paymentId?: string;
}

const CHECKOUT_LOCK_MS = 60_000;

function paymentsCollection() {
  return getDb().collection(APP_COLLECTIONS.PAYMENTS);
}

function bookingsCollection() {
  return getDb().collection(APP_COLLECTIONS.BOOKINGS);
}

function toIsoString(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

function toObjectId(id: string): ObjectId | null {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function mapStripeError(error: unknown, fallbackMessage: string): ApiError {
  if (error instanceof ApiError) return error;
  console.error("[stripe]", fallbackMessage);
  return new ApiError(502, `${fallbackMessage}. Please try again shortly.`, {
    code: "STRIPE_ERROR",
  });
}

export function serializePaymentDocument(doc: Document): SerializedPayment {
  const id =
    doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id);

  return {
    id,
    bookingId: String(doc.bookingId ?? ""),
    serviceTitle: String(doc.serviceTitle ?? ""),
    customerName: String(doc.customerName ?? ""),
    customerEmail: String(doc.customerEmail ?? ""),
    technicianName: String(doc.technicianName ?? ""),
    technicianEmail: String(doc.technicianEmail ?? ""),
    amount: Number(doc.amount ?? 0),
    currency: "usd",
    transactionId: String(doc.transactionId ?? ""),
    stripeSessionId: String(doc.stripeSessionId ?? ""),
    paymentStatus: (doc.paymentStatus ?? "paid") as PaymentStatus,
    paidAt: toIsoString(doc.paidAt),
    createdAt: toIsoString(doc.createdAt) ?? new Date(0).toISOString(),
  };
}

let paymentIndexPromise: Promise<string[]> | null = null;

/**
 * Unique indexes for payments:
 * - one payment per booking
 * - one payment per Stripe session (only when a session id is present)
 */
export async function ensurePaymentIndexes(): Promise<void> {
  if (!paymentIndexPromise) {
    paymentIndexPromise = Promise.all([
      paymentsCollection().createIndex(
        { bookingId: 1 },
        { name: "unique_payment_per_booking", unique: true },
      ),
      paymentsCollection().createIndex(
        { stripeSessionId: 1 },
        {
          name: "unique_payment_per_stripe_session",
          unique: true,
          partialFilterExpression: { stripeSessionId: { $type: "string" } },
        },
      ),
    ]).catch((error: unknown) => {
      paymentIndexPromise = null;
      throw error;
    });
  }
  await paymentIndexPromise;
}

export async function listCustomerPayments(
  customerId: string,
): Promise<SerializedPayment[]> {
  await ensurePaymentIndexes();
  const docs = await paymentsCollection()
    .find({ customerId })
    .sort({ paidAt: -1, createdAt: -1, _id: -1 })
    .toArray();
  return docs.map(serializePaymentDocument);
}

export interface AdminPaymentsResult {
  payments: SerializedPayment[];
  totalPayments: number;
  totalRevenue: number;
  currency: "usd";
}

export async function listAllPayments(
  query: AdminListPaymentsQuery,
): Promise<AdminPaymentsResult> {
  await ensurePaymentIndexes();
  const filter: Record<string, unknown> = {};
  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }

  const [docs, revenueAgg] = await Promise.all([
    paymentsCollection()
      .find(filter)
      .sort({ paidAt: -1, createdAt: -1, _id: -1 })
      .toArray(),
    paymentsCollection()
      .aggregate<{ total: number }>([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
  ]);

  const totalRevenue = Math.round((revenueAgg[0]?.total ?? 0) * 100) / 100;

  return {
    payments: docs.map(serializePaymentDocument),
    totalPayments: docs.length,
    totalRevenue,
    currency: "usd",
  };
}

async function clearCheckoutLock(
  bookingObjectId: ObjectId,
  lockUntil: Date,
): Promise<void> {
  await bookingsCollection().updateOne(
    { _id: bookingObjectId, checkoutLockedUntil: lockUntil },
    { $unset: { checkoutLockedUntil: "" } },
  );
}

async function markBookingPaid(bookingObjectId: ObjectId): Promise<Document> {
  const now = new Date();
  const updated = await bookingsCollection().findOneAndUpdate(
    { _id: bookingObjectId },
    {
      $set: { paymentStatus: PAYMENT_STATUS.PAID, updatedAt: now },
      $unset: {
        checkoutLockedUntil: "",
        stripeCheckoutSessionId: "",
        checkoutRetryAfterSession: "",
        stripeCheckoutUrl: "",
        stripeCheckoutExpiresAt: "",
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.notFound("Booking not found");
  }
  return updated;
}

function requireSandboxPayment(session: Stripe.Checkout.Session): void {
  if (session.livemode !== false || session.mode !== "payment") {
    throw new ApiError(400, "Expected a test-mode one-time Checkout session", {
      code: "INVALID_CHECKOUT_MODE",
    });
  }
}

function validateSessionAgainstBooking(
  session: Stripe.Checkout.Session,
  booking: Document,
): { bookingId: string; finalAmount: number } {
  requireSandboxPayment(session);
  const bookingId = String(booking._id);
  const metadataBookingId = session.metadata?.bookingId;
  const metadataEmail = session.metadata?.customerEmail;

  if (!metadataBookingId || !metadataEmail) {
    throw new ApiError(
      400,
      "Checkout session is missing required booking metadata",
      { code: "INVALID_CHECKOUT_SESSION" },
    );
  }

  // Older sessions predate userId. Their booking and email must still match.
  if (session.metadata?.userId !== undefined && session.metadata.userId !== String(booking.customerId)) {
    throw ApiError.forbidden("Checkout customer does not match this booking");
  }

  if (metadataBookingId !== bookingId) {
    throw new ApiError(
      400,
      "Checkout session does not match this booking",
      { code: "CHECKOUT_SESSION_MISMATCH" },
    );
  }

  if (
    session.client_reference_id &&
    session.client_reference_id !== bookingId
  ) {
    throw new ApiError(
      400,
      "Checkout session reference does not match this booking",
      { code: "CHECKOUT_SESSION_MISMATCH" },
    );
  }

  if (
    normalizeEmail(metadataEmail) !==
    normalizeEmail(String(booking.customerEmail ?? ""))
  ) {
    throw new ApiError(
      403,
      "Checkout session does not belong to this customer",
      { code: "CHECKOUT_SESSION_MISMATCH" },
    );
  }

  if (booking.status !== JOB_STATUS.COMPLETED) {
    throw new ApiError(400, "Only completed bookings can be paid", {
      code: "BOOKING_NOT_COMPLETED",
    });
  }

  const finalAmount = Number(booking.finalAmount);
  if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
    throw new ApiError(400, "Booking does not have a valid final amount", {
      code: "INVALID_FINAL_AMOUNT",
    });
  }

  const expectedCents = Math.round(finalAmount * 100);
  if (
    session.currency?.toLowerCase() !== "usd" ||
    session.amount_total !== expectedCents
  ) {
    throw new ApiError(
      400,
      "Checkout session amount or currency does not match the booking",
      { code: "CHECKOUT_AMOUNT_MISMATCH" },
    );
  }

  return { bookingId, finalAmount };
}

/**
 * Idempotently fulfills a paid Stripe Checkout Session:
 * 1. Validates metadata, ownership identity, amount/currency and booking status.
 * 2. Inserts a unique payment record (unique per booking and per session).
 * 3. Marks the booking paid, clearing stored checkout fields.
 *
 * If a step fails partway, re-running fulfillment repairs the remaining state
 * without creating a duplicate payment document.
 */
export async function fulfillCheckoutSession(
  session: Stripe.Checkout.Session,
): Promise<FulfillmentResult> {
  if (session.status !== "complete" || session.payment_status !== "paid") {
    throw new ApiError(400, "Checkout session is not paid", {
      code: "PAYMENT_NOT_COMPLETED",
    });
  }

  if (!session.id) {
    throw new ApiError(400, "Checkout session id is missing", {
      code: "INVALID_CHECKOUT_SESSION",
    });
  }

  const metadataBookingId = session.metadata?.bookingId;
  if (!metadataBookingId) {
    throw new ApiError(400, "Checkout session is missing booking metadata", {
      code: "INVALID_CHECKOUT_SESSION",
    });
  }

  const bookingObjectId = toObjectId(metadataBookingId);
  if (!bookingObjectId) {
    throw new ApiError(400, "Checkout session booking id is invalid", {
      code: "INVALID_CHECKOUT_SESSION",
    });
  }

  const booking = await bookingsCollection().findOne({
    _id: bookingObjectId,
  });
  if (!booking) {
    throw ApiError.notFound("Booking not found for this checkout session");
  }

  const { bookingId, finalAmount } = validateSessionAgainstBooking(
    session,
    booking,
  );

  await ensurePaymentIndexes();

  const existing = await paymentsCollection().findOne({
    $or: [{ bookingId }, { stripeSessionId: session.id }],
  });

  if (existing) {
    if (String(existing.bookingId) !== bookingId) {
      throw ApiError.conflict(
        "This checkout session is already linked to another booking",
      );
    }
    const updatedBooking = await markBookingPaid(bookingObjectId);
    return {
      payment: serializePaymentDocument(existing),
      booking: serializeBookingDocument(updatedBooking),
      created: false,
    };
  }

  const now = new Date();
  const transactionId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? session.id;

  const paymentDoc = {
    bookingId,
    customerId: String(booking.customerId),
    technicianId: String(booking.technicianId),
    serviceTitle: String(booking.serviceTitle ?? ""),
    customerName: String(booking.customerName ?? ""),
    customerEmail: String(booking.customerEmail ?? ""),
    technicianName: String(booking.technicianName ?? ""),
    technicianEmail: String(booking.technicianEmail ?? ""),
    amount: roundMoney(finalAmount),
    currency: "usd" as const,
    transactionId,
    stripeSessionId: session.id,
    paymentStatus: PAYMENT_STATUS.PAID,
    paidAt: now,
    createdAt: now,
  };

  let insertedId: ObjectId;
  try {
    const result = await paymentsCollection().insertOne(paymentDoc);
    insertedId = result.insertedId;
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    // Another fulfillment won the race. Re-read and repair booking state.
    const raced = await paymentsCollection().findOne({
      $or: [{ bookingId }, { stripeSessionId: session.id }],
    });
    if (!raced) {
      throw error;
    }
    if (String(raced.bookingId) !== bookingId) {
      throw ApiError.conflict(
        "This checkout session is already linked to another booking",
      );
    }
    const updatedBooking = await markBookingPaid(bookingObjectId);
    return {
      payment: serializePaymentDocument(raced),
      booking: serializeBookingDocument(updatedBooking),
      created: false,
    };
  }

  const updatedBooking = await markBookingPaid(bookingObjectId);

  return {
    payment: serializePaymentDocument({ ...paymentDoc, _id: insertedId }),
    booking: serializeBookingDocument(updatedBooking),
    created: true,
  };
}

/**
 * Creates (or reuses) a Stripe Checkout Session for a completed, unpaid
 * booking owned by the authenticated customer. The amount always comes from
 * `booking.finalAmount` in MongoDB.
 */
export async function createCheckoutSession(
  customer: AuthUser,
  bookingId: string,
  stripeClient: Stripe = getStripe(),
): Promise<CheckoutSessionResult> {
  await ensurePaymentIndexes();

  const bookingObjectId = toObjectId(bookingId);
  if (!bookingObjectId) {
    throw ApiError.badRequest("Invalid booking id");
  }

  const booking = await bookingsCollection().findOne({
    _id: bookingObjectId,
  });
  if (!booking) {
    throw ApiError.notFound("Booking not found");
  }

  if (String(booking.customerId) !== customer.id) {
    throw ApiError.forbidden("You can only pay for your own bookings");
  }

  if (booking.status !== JOB_STATUS.COMPLETED) {
    throw new ApiError(400, "Only completed bookings can be paid", {
      code: "BOOKING_NOT_COMPLETED",
    });
  }

  if (booking.paymentStatus === PAYMENT_STATUS.PAID) {
    throw new ApiError(409, "This booking has already been paid", {
      code: "BOOKING_ALREADY_PAID",
    });
  }

  const existingPayment = await paymentsCollection().findOne({
    bookingId: bookingObjectId.toHexString(),
  });
  if (existingPayment) {
    await markBookingPaid(bookingObjectId);
    throw new ApiError(409, "This booking has already been paid", {
      code: "BOOKING_ALREADY_PAID",
    });
  }

  const finalAmount = Number(booking.finalAmount);
  if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
    throw new ApiError(400, "Booking does not have a valid final amount", {
      code: "INVALID_FINAL_AMOUNT",
    });
  }

  const now = new Date();
  const lockUntil = new Date(now.getTime() + CHECKOUT_LOCK_MS);

  const locked = await bookingsCollection().findOneAndUpdate(
    {
      _id: bookingObjectId,
      customerId: customer.id,
      status: JOB_STATUS.COMPLETED,
      paymentStatus: PAYMENT_STATUS.UNPAID,
      $or: [
        { checkoutLockedUntil: { $exists: false } },
        { checkoutLockedUntil: { $lte: now } },
      ],
    },
    { $set: { checkoutLockedUntil: lockUntil } },
    { returnDocument: "after" },
  );

  if (!locked) {
    const fresh = await bookingsCollection().findOne({
      _id: bookingObjectId,
    });
    if (!fresh) throw ApiError.notFound("Booking not found");
    if (String(fresh.customerId) !== customer.id) {
      throw ApiError.forbidden("You can only pay for your own bookings");
    }
    if (fresh.paymentStatus === PAYMENT_STATUS.PAID) {
      throw new ApiError(409, "This booking has already been paid", {
        code: "BOOKING_ALREADY_PAID",
      });
    }
    if (fresh.status !== JOB_STATUS.COMPLETED) {
      throw new ApiError(400, "Only completed bookings can be paid", {
        code: "BOOKING_NOT_COMPLETED",
      });
    }
    throw new ApiError(
      409,
      "A checkout session is already being prepared for this booking. Please try again in a moment.",
      { code: "CHECKOUT_IN_PROGRESS" },
    );
  }

  try {
    const paymentNow = await paymentsCollection().findOne({
      bookingId: bookingObjectId.toHexString(),
    });
    if (paymentNow) {
      await markBookingPaid(bookingObjectId);
      throw new ApiError(409, "This booking has already been paid", {
        code: "BOOKING_ALREADY_PAID",
      });
    }

    // Reuse an existing open Stripe Checkout Session to avoid duplicate charges.
    const storedSessionId =
      typeof locked.stripeCheckoutSessionId === "string"
        ? locked.stripeCheckoutSessionId
        : null;
    // Keep a stable key across network/DB retries. Only a terminal failure
    // or expiry permits a new attempt, even after the local expiry time.
    const previous = storedSessionId ?? locked.checkoutRetryAfterSession ?? "initial";
    if (storedSessionId) {
      let existingSession: Stripe.Checkout.Session | null = null;
      try {
        existingSession =
          await stripeClient.checkout.sessions.retrieve(storedSessionId);
      } catch (error) {
        throw mapStripeError(
          error,
          "Unable to verify the existing Stripe Checkout session",
        );
      }

      validateSessionAgainstBooking(existingSession, locked);
      if (
        existingSession.status === "open" &&
        existingSession.payment_status === "unpaid" &&
        existingSession.url &&
        existingSession.metadata?.bookingId === bookingObjectId.toHexString()
      ) {
        await bookingsCollection().updateOne(
          { _id: bookingObjectId },
          { $unset: { checkoutLockedUntil: "" } },
        );
        return {
          url: existingSession.url,
          sessionId: existingSession.id,
          bookingId,
          amount: roundMoney(finalAmount),
          currency: "usd",
          reused: true,
        };
      }

      if (existingSession.payment_status === "paid") {
        await fulfillCheckoutSession(existingSession);
        throw new ApiError(409, "This booking has already been paid", {
          code: "BOOKING_ALREADY_PAID",
        });
      }
      if (existingSession.status !== "expired") {
        throw new ApiError(409, "Payment is still processing. Check your booking before retrying.", {
          code: "PAYMENT_PROCESSING",
        });
      }
    }

    const clientBaseUrl = env.CLIENT_URL.replace(/\/+$/, "");
    let session: Stripe.Checkout.Session;

    try {
      session = await stripeClient.checkout.sessions.create({
        mode: "payment",
        integration_identifier: "ph0011",
        customer_email: String(booking.customerEmail),
        client_reference_id: bookingObjectId.toHexString(),
        metadata: {
          userId: customer.id,
          bookingId: bookingObjectId.toHexString(),
          customerEmail: String(booking.customerEmail),
        },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: Math.round(finalAmount * 100),
              product_data: {
                name: `FixMate repair: ${String(booking.serviceTitle ?? "Service")}`,
                description: `Payment for completed booking ${bookingId}`,
              },
            },
          },
        ],
        success_url: `${clientBaseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientBaseUrl}/payment/cancel?session_id={CHECKOUT_SESSION_ID}&booking_id=${bookingObjectId.toHexString()}`,
      }, { idempotencyKey: `fixmate:${bookingObjectId.toHexString()}:${previous}` });
    } catch (error) {
      throw mapStripeError(error, "Unable to create Stripe Checkout session");
    }

    requireSandboxPayment(session);
    if (!session.id || !session.url) {
      throw new ApiError(
        502,
        "Stripe did not return a checkout URL. Please try again shortly.",
        { code: "STRIPE_ERROR" },
      );
    }

    const sessionExpiry = new Date(
      (session.expires_at ?? Math.floor(Date.now() / 1000) + 1800) * 1000,
    );

    const saved = await bookingsCollection().updateOne(
      { _id: bookingObjectId, paymentStatus: PAYMENT_STATUS.UNPAID },
      {
        $set: {
          stripeCheckoutSessionId: session.id,
          stripeCheckoutUrl: session.url,
          stripeCheckoutExpiresAt: sessionExpiry,
          updatedAt: new Date(),
        },
        $unset: { checkoutLockedUntil: "" },
      },
    );

    if (saved.matchedCount === 0) {
      // Booking was paid or changed concurrently; expire the unused session.
      try {
        await stripeClient.checkout.sessions.expire?.(session.id);
      } catch {
        console.error("[stripe] Failed to expire unused session");
      }
      throw new ApiError(
        409,
        "This booking was updated while creating checkout. Please refresh.",
        { code: "CHECKOUT_IN_PROGRESS" },
      );
    }

    return {
      url: session.url,
      sessionId: session.id,
      bookingId,
      amount: roundMoney(finalAmount),
      currency: "usd",
      reused: false,
    };
  } catch (error) {
    await clearCheckoutLock(bookingObjectId, lockUntil).catch(() => {});
    throw error;
  }
}

/**
 * Verifies a Checkout Session server-side for the authenticated customer.
 * Ownership is enforced on both the booking and the session metadata, and
 * fulfillment only happens when Stripe reports the session as actually paid.
 */
export async function verifyCheckoutSession(
  customer: AuthUser,
  sessionId: string,
  stripeClient: Stripe = getStripe(),
): Promise<VerifySessionResult> {
  let session: Stripe.Checkout.Session;
  try {
    session = await stripeClient.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    throw mapStripeError(error, "Unable to verify Stripe Checkout session");
  }

  if (!session?.id) {
    throw new ApiError(404, "Stripe Checkout session not found", {
      code: "CHECKOUT_SESSION_NOT_FOUND",
    });
  }

  const metadataBookingId = session.metadata?.bookingId;
  if (!metadataBookingId) {
    throw new ApiError(
      400,
      "Checkout session is missing booking metadata",
      { code: "INVALID_CHECKOUT_SESSION" },
    );
  }

  const bookingObjectId = toObjectId(metadataBookingId);
  if (!bookingObjectId) {
    throw new ApiError(400, "Checkout session booking id is invalid", {
      code: "INVALID_CHECKOUT_SESSION",
    });
  }

  const booking = await bookingsCollection().findOne({
    _id: bookingObjectId,
  });
  if (!booking) {
    throw ApiError.notFound("Booking not found for this checkout session");
  }

  if (String(booking.customerId) !== customer.id) {
    throw ApiError.forbidden(
      "You can only verify payments for your own bookings",
    );
  }

  validateSessionAgainstBooking(session, booking);

  if (session.status !== "complete" || session.payment_status !== "paid") {
    return {
      sessionId: session.id,
      bookingId: bookingObjectId.toHexString(),
      paid: false,
      paymentStatus: (booking.paymentStatus ??
        PAYMENT_STATUS.UNPAID) as PaymentStatus,
      bookingStatus: (booking.status ?? JOB_STATUS.REQUESTED) as JobStatus,
      payment: null,
      booking: serializeBookingDocument(booking),
    };
  }

  const fulfilled = await fulfillCheckoutSession(session);

  return {
    sessionId: session.id,
    bookingId: fulfilled.booking.id,
    paid: true,
    paymentStatus: fulfilled.payment.paymentStatus,
    bookingStatus: fulfilled.booking.status,
    payment: fulfilled.payment,
    booking: fulfilled.booking,
  };
}

/**
 * Verifies the Stripe webhook signature against the raw request body and
 * processes checkout events. Fulfillment is idempotent and concurrency-safe.
 */
export async function handleStripeWebhook(
  rawBody: Buffer,
  signature: string | undefined,
): Promise<WebhookResult> {
  const webhookSecret = getStripeWebhookSecret();

  if (!signature) {
    throw new ApiError(400, "Missing Stripe signature header", {
      code: "MISSING_WEBHOOK_SIGNATURE",
    });
  }

  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret,
    );
  } catch {
    console.error("[stripe] Webhook signature verification failed");
    throw new ApiError(400, "Invalid Stripe webhook signature", {
      code: "INVALID_WEBHOOK_SIGNATURE",
    });
  }

  if (event.livemode !== false) {
    throw new ApiError(400, "Expected a test-mode webhook", {
      code: "INVALID_WEBHOOK_MODE",
    });
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.status !== "complete" || session.payment_status !== "paid") {
      return {
        received: true,
        type: event.type,
        processed: false,
      };
    }

    const fulfilled = await fulfillCheckoutSession(session);
    return {
      received: true,
      type: event.type,
      processed: true,
      alreadyProcessed: !fulfilled.created,
      bookingId: fulfilled.booking.id,
      paymentId: fulfilled.payment.id,
    };
  }

  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object as Stripe.Checkout.Session;
    requireSandboxPayment(session);
    if (session.id && session.metadata?.bookingId) {
      const bookingObjectId = toObjectId(session.metadata.bookingId);
      if (bookingObjectId) {
        await bookingsCollection().updateOne(
          {
            _id: bookingObjectId,
            paymentStatus: PAYMENT_STATUS.UNPAID,
            stripeCheckoutSessionId: session.id,
          },
          {
            $set: { checkoutRetryAfterSession: session.id },
            $unset: {
              stripeCheckoutSessionId: "",
              stripeCheckoutUrl: "",
              stripeCheckoutExpiresAt: "",
              checkoutLockedUntil: "",
            },
          },
        );
      }
    }
    return {
      received: true,
      type: event.type,
      processed: true,
    };
  }

  return {
    received: true,
    type: event.type,
    processed: false,
  };
}
