import { ObjectId, type Document, type Filter, type UpdateFilter } from "mongodb";
import {
  JOB_STATUS,
  PAYMENT_STATUS,
  canTransitionJobStatus,
  isTerminalJobStatus,
  type JobStatus,
  type PaymentStatus,
  type ServiceCategory,
} from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";
import type { AuthUser } from "../types/index.js";
import { ApiError } from "../utils/ApiError.js";
import type {
  AdminListBookingsQuery,
  CreateBookingInput,
  ListBookingsQuery,
  UpdateBookingStatusInput,
} from "../validation/booking.validation.js";

export interface SerializedBooking {
  id: string;
  serviceId: string;
  serviceTitle: string;
  serviceImage: string;
  category: ServiceCategory;
  basePrice: number;
  technicianId: string;
  technicianName: string;
  technicianEmail: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  address: string;
  preferredDate: string;
  problemDescription: string;
  status: JobStatus;
  finalAmount: number;
  paymentStatus: PaymentStatus;
  currency: "USD";
  createdAt: string;
  updatedAt?: string;
}

const TECHNICIAN_STATUS_UPDATES: readonly JobStatus[] = [
  JOB_STATUS.ACCEPTED,
  JOB_STATUS.REJECTED,
  JOB_STATUS.IN_PROGRESS,
  JOB_STATUS.COMPLETED,
];

function bookingsCollection() {
  return getDb().collection(APP_COLLECTIONS.BOOKINGS);
}

function servicesCollection() {
  return getDb().collection(APP_COLLECTIONS.SERVICES);
}

function toObjectId(id: string): ObjectId | null {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return new Date(0).toISOString();
}

export function serializeBookingDocument(doc: Document): SerializedBooking {
  const id =
    doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id);

  return {
    id,
    serviceId: String(doc.serviceId ?? ""),
    serviceTitle: String(doc.serviceTitle ?? ""),
    serviceImage: String(doc.serviceImage ?? ""),
    category: doc.category as ServiceCategory,
    basePrice: Number(doc.basePrice ?? 0),
    technicianId: String(doc.technicianId ?? ""),
    technicianName: String(doc.technicianName ?? ""),
    technicianEmail: String(doc.technicianEmail ?? ""),
    customerId: String(doc.customerId ?? ""),
    customerName: String(doc.customerName ?? ""),
    customerEmail: String(doc.customerEmail ?? ""),
    customerPhone: String(doc.customerPhone ?? ""),
    address: String(doc.address ?? ""),
    preferredDate: String(doc.preferredDate ?? ""),
    problemDescription: String(doc.problemDescription ?? ""),
    status: (doc.status ?? JOB_STATUS.REQUESTED) as JobStatus,
    finalAmount: Number(doc.finalAmount ?? 0),
    paymentStatus: (doc.paymentStatus ??
      PAYMENT_STATUS.UNPAID) as PaymentStatus,
    currency: "USD",
    createdAt: toIsoString(doc.createdAt),
    updatedAt:
      doc.updatedAt !== undefined ? toIsoString(doc.updatedAt) : undefined,
  };
}

let bookingIndexPromise: Promise<string> | null = null;

/**
 * Unique partial index that atomically guarantees at most one active booking
 * (requested / accepted / in-progress) per customer and service.
 * Terminal transitions unset `activeKey`, freeing the slot for future bookings.
 */
export async function ensureBookingIndexes(): Promise<void> {
  if (!bookingIndexPromise) {
    bookingIndexPromise = bookingsCollection()
      .createIndex(
        { customerId: 1, serviceId: 1, activeKey: 1 },
        {
          name: "unique_active_booking_per_customer_service",
          unique: true,
          partialFilterExpression: { activeKey: { $exists: true } },
        },
      )
      .catch((error: unknown) => {
        bookingIndexPromise = null;
        throw error;
      });
  }
  await bookingIndexPromise;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export async function createBooking(
  customer: AuthUser,
  input: CreateBookingInput,
): Promise<SerializedBooking> {
  await ensureBookingIndexes();

  const serviceObjectId = toObjectId(input.serviceId);
  if (!serviceObjectId) {
    throw ApiError.badRequest("Invalid service id");
  }

  const service = await servicesCollection().findOne({ _id: serviceObjectId });
  if (!service) {
    throw ApiError.notFound("Service not found");
  }

  if (service.approvalStatus !== "approved" || service.isAvailable !== true) {
    throw new ApiError(400, "Service is not approved and available for booking", {
      code: "SERVICE_UNAVAILABLE",
    });
  }

  const now = new Date();
  const basePrice = Number(service.basePrice);

  const doc = {
    serviceId: serviceObjectId.toHexString(),
    serviceTitle: String(service.title),
    serviceImage: String(service.image),
    category: service.category as ServiceCategory,
    basePrice,
    technicianId: String(service.technicianId),
    technicianName: String(service.technicianName),
    technicianEmail: String(service.technicianEmail),
    customerId: customer.id,
    customerName: customer.name,
    customerEmail: customer.email,
    customerPhone: input.customerPhone,
    address: input.address,
    preferredDate: input.preferredDate,
    problemDescription: input.problemDescription,
    status: JOB_STATUS.REQUESTED,
    finalAmount: basePrice,
    paymentStatus: PAYMENT_STATUS.UNPAID,
    activeKey: "active" as const,
    currency: "USD" as const,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await bookingsCollection().insertOne(doc);
    return serializeBookingDocument({ ...doc, _id: result.insertedId });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw ApiError.conflict(
        "You already have an active booking for this service",
      );
    }
    throw error;
  }
}

async function findBookingDoc(id: string): Promise<Document> {
  const objectId = toObjectId(id);
  if (!objectId) {
    throw ApiError.badRequest("Invalid booking id");
  }

  const booking = await bookingsCollection().findOne({ _id: objectId });
  if (!booking) {
    throw ApiError.notFound("Booking not found");
  }
  return booking;
}

function buildListFilter(
  base: Filter<Document>,
  status?: JobStatus,
): Filter<Document> {
  const filter: Filter<Document> = { ...base };
  if (status) filter.status = status;
  return filter;
}

async function listBookings(
  filter: Filter<Document>,
): Promise<SerializedBooking[]> {
  const docs = await bookingsCollection()
    .find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return docs.map(serializeBookingDocument);
}

export async function listCustomerBookings(
  customerId: string,
  query: ListBookingsQuery,
): Promise<SerializedBooking[]> {
  return listBookings(buildListFilter({ customerId }, query.status));
}

export async function listTechnicianBookings(
  technicianId: string,
  query: ListBookingsQuery,
): Promise<SerializedBooking[]> {
  return listBookings(buildListFilter({ technicianId }, query.status));
}

export async function listAllBookings(
  query: AdminListBookingsQuery,
): Promise<SerializedBooking[]> {
  return listBookings(buildListFilter({}, query.status));
}

/**
 * Assigned-technician status transition. Enforced atomically by matching the
 * expected current status in the update filter; `paymentStatus` is never
 * touched by this operation.
 */
export async function updateBookingStatus(
  id: string,
  technicianId: string,
  input: UpdateBookingStatusInput,
): Promise<SerializedBooking> {
  const booking = await findBookingDoc(id);

  if (String(booking.technicianId) !== technicianId) {
    throw ApiError.forbidden(
      "Only the assigned technician can update this booking",
    );
  }

  const current = booking.status as JobStatus;
  const next = input.status as JobStatus;

  if (
    !TECHNICIAN_STATUS_UPDATES.includes(next) ||
    !canTransitionJobStatus(current, next)
  ) {
    throw new ApiError(
      400,
      `Invalid status transition from "${current}" to "${next}"`,
      { code: "INVALID_STATUS_TRANSITION" },
    );
  }

  const now = new Date();
  const setFields: Record<string, unknown> = {
    status: next,
    updatedAt: now,
  };

  if (next === JOB_STATUS.COMPLETED) {
    if (
      typeof input.finalAmount !== "number" ||
      !Number.isFinite(input.finalAmount) ||
      input.finalAmount <= 0
    ) {
      throw new ApiError(
        400,
        "A positive final amount is required to complete a booking",
        { code: "INVALID_FINAL_AMOUNT" },
      );
    }
    setFields.finalAmount = input.finalAmount;
  }

  const update: UpdateFilter<Document> = { $set: setFields };

  if (isTerminalJobStatus(next)) {
    update.$unset = { activeKey: "" };
  } else {
    setFields.activeKey = "active";
  }

  const updated = await bookingsCollection().findOneAndUpdate(
    { _id: booking._id, status: current, technicianId },
    update,
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.conflict(
      "Booking status changed concurrently. Please refresh and try again.",
    );
  }

  return serializeBookingDocument(updated);
}

/**
 * Owning customer cancels a booking that is still in "requested".
 * Enforced atomically on status "requested".
 */
export async function cancelBooking(
  id: string,
  customerId: string,
): Promise<SerializedBooking> {
  const booking = await findBookingDoc(id);

  if (String(booking.customerId) !== customerId) {
    throw ApiError.forbidden("You can only cancel your own bookings");
  }

  const current = booking.status as JobStatus;
  if (
    current !== JOB_STATUS.REQUESTED ||
    !canTransitionJobStatus(current, JOB_STATUS.CANCELLED)
  ) {
    throw new ApiError(
      400,
      `Only requested bookings can be cancelled (current status: "${current}")`,
      { code: "INVALID_STATUS_TRANSITION" },
    );
  }

  const updated = await bookingsCollection().findOneAndUpdate(
    { _id: booking._id, status: JOB_STATUS.REQUESTED, customerId },
    {
      $set: { status: JOB_STATUS.CANCELLED, updatedAt: new Date() },
      $unset: { activeKey: "" },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.conflict(
      "Booking status changed concurrently. Please refresh and try again.",
    );
  }

  return serializeBookingDocument(updated);
}
