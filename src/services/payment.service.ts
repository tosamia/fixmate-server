import { ObjectId, type Document } from "mongodb";
import type { PaymentStatus } from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";
import type { AdminListPaymentsQuery } from "../validation/payment.validation.js";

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

function paymentsCollection() {
  return getDb().collection(APP_COLLECTIONS.PAYMENTS);
}

function toIsoString(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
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
