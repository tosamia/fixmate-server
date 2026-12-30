import type { ObjectId } from "mongodb";
import type {
  JobStatus,
  PaymentStatus,
  ServiceApprovalStatus,
  ServiceCategory,
  ServiceMode,
  UserRole,
} from "../constants/business.constants.js";

export type { JobStatus, PaymentStatus, UserRole };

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

/** bookings collection document (rubric-aligned fields). */
export interface BookingDocument {
  _id?: ObjectId;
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
  /** Present only while status is active; backs the unique active-booking index. */
  activeKey?: "active";
  /** Stripe Checkout fields stored while a checkout session is reusable. */
  stripeCheckoutSessionId?: string;
  stripeCheckoutUrl?: string;
  stripeCheckoutExpiresAt?: Date;
  checkoutLockedUntil?: Date;
  checkoutRetryAfterSession?: string;
  currency: "USD";
  createdAt: Date;
  updatedAt: Date;
}

/** payments collection document (currency "usd", successful payments only). */
export interface PaymentDocument {
  _id?: ObjectId;
  bookingId: string;
  customerId: string;
  technicianId: string;
  serviceTitle: string;
  customerName: string;
  customerEmail: string;
  technicianName: string;
  technicianEmail: string;
  amount: number;
  currency: "usd";
  transactionId: string;
  stripeSessionId: string;
  paymentStatus: "paid";
  paidAt: Date;
  createdAt: Date;
}
