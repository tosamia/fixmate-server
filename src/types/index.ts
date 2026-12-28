import type { ObjectId } from "mongodb";
import type { JobStatus, UserRole } from "../constants/business.constants.js";

export type { JobStatus, UserRole };

/**
 * Shape exposed to API handlers for the authenticated user.
 * Backed by BetterAuth's "user" collection (never a separate "users" collection).
 */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image?: string | null;
}

/**
 * The shape stored in BetterAuth's "user" collection.
 * We never define or query a separate "users" collection.
 * `role` is configured as a BetterAuth additional field (default "customer").
 */
export interface AppUser {
  _id: ObjectId | string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Proposed document shapes below are implementation placeholders for planning
 * only and will be reconciled with the official assignment rubric before Phase 2.
 */

/** Proposed — services collection (approval status naming pending official rubric). */
export interface ServiceDocument {
  _id?: ObjectId;
  title: string;
  description: string;
  category: string;
  estimatedPrice: number;
  images: string[];
  technicianId: string;
  approvalStatus: "pending" | "approved" | "rejected";
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Proposed — bookings collection. */
export interface BookingDocument {
  _id?: ObjectId;
  serviceId: ObjectId | string;
  customerId: string;
  technicianId: string;
  status: JobStatus;
  problemDescription: string;
  scheduledAt?: Date;
  finalAmount?: number | null;
  isPaid: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Proposed — payments collection (Stripe fields populated in payments phase). */
export interface PaymentDocument {
  _id?: ObjectId;
  bookingId: ObjectId | string;
  customerId: string;
  technicianId: string;
  amount: number;
  currency: string;
  stripeSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  status: "pending" | "succeeded" | "failed";
  createdAt: Date;
}
