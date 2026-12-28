import type { ObjectId } from "mongodb";
import type {
  JobStatus,
  ServiceApprovalStatus,
  ServiceCategory,
  ServiceMode,
  UserRole,
} from "../constants/business.constants.js";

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
  phone?: string;
  area?: string;
  bio?: string;
}

export type { ServiceApprovalStatus, ServiceCategory, ServiceMode };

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
  phone?: string;
  area?: string;
  bio?: string;
  createdAt: Date;
  updatedAt: Date;
}

/** services collection document (rubric-aligned fields). */
export interface ServiceDocument {
  _id?: ObjectId;
  title: string;
  category: ServiceCategory;
  description: string;
  image: string;
  basePrice: number;
  estimatedDuration: string | number;
  serviceMode: ServiceMode;
  serviceArea: string;
  technicianId: string;
  technicianName: string;
  technicianEmail: string;
  approvalStatus: ServiceApprovalStatus;
  isAvailable: boolean;
  currency: "USD";
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Bookings and payments document shapes remain implementation placeholders for
 * later phases.
 */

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
