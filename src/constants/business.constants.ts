/**
 * Confirmed roles from business overview.
 */
export const USER_ROLES = ["customer", "technician", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Roles a visitor may pick during self-registration (admin is never self-assigned). */
export const SELF_ASSIGNABLE_ROLES = ["customer", "technician"] as const;

export function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

export const CURRENCY = "USD" as const;

export const SERVICE_CATEGORIES = [
  "Smartphone",
  "Laptop & PC",
  "AC",
  "Refrigerator",
  "TV",
  "Washing Machine",
  "Electrical",
] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const SERVICE_MODES = ["Home Visit", "Shop Drop-off"] as const;
export type ServiceMode = (typeof SERVICE_MODES)[number];

export const SERVICE_APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export type ServiceApprovalStatus =
  (typeof SERVICE_APPROVAL_STATUSES)[number];

/**
 * Confirmed job status values and pipeline:
 * requested -> accepted -> in-progress -> completed
 * Alternatives: requested -> rejected, requested -> cancelled.
 */
export const JOB_STATUS = {
  REQUESTED: "requested",
  ACCEPTED: "accepted",
  IN_PROGRESS: "in-progress",
  COMPLETED: "completed",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
} as const;

export type JobStatus = (typeof JOB_STATUS)[keyof typeof JOB_STATUS];

export const JOB_STATUS_VALUES: readonly JobStatus[] = Object.values(JOB_STATUS);

/** Statuses that occupy the per-customer/per-service active booking slot. */
export const ACTIVE_JOB_STATUSES: readonly JobStatus[] = [
  JOB_STATUS.REQUESTED,
  JOB_STATUS.ACCEPTED,
  JOB_STATUS.IN_PROGRESS,
];

export const TERMINAL_JOB_STATUSES: readonly JobStatus[] = [
  JOB_STATUS.COMPLETED,
  JOB_STATUS.REJECTED,
  JOB_STATUS.CANCELLED,
];

export function isActiveJobStatus(status: JobStatus): boolean {
  return ACTIVE_JOB_STATUSES.includes(status);
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return TERMINAL_JOB_STATUSES.includes(status);
}

export const PAYMENT_STATUS = {
  UNPAID: "unpaid",
  PAID: "paid",
} as const;
export type PaymentStatus =
  (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];
export const PAYMENT_STATUS_VALUES: readonly PaymentStatus[] =
  Object.values(PAYMENT_STATUS);

export const ALLOWED_JOB_STATUS_TRANSITIONS: Readonly<
  Record<JobStatus, readonly JobStatus[]>
> = {
  [JOB_STATUS.REQUESTED]: [
    JOB_STATUS.ACCEPTED,
    JOB_STATUS.REJECTED,
    JOB_STATUS.CANCELLED,
  ],
  [JOB_STATUS.ACCEPTED]: [JOB_STATUS.IN_PROGRESS],
  [JOB_STATUS.IN_PROGRESS]: [JOB_STATUS.COMPLETED],
  [JOB_STATUS.COMPLETED]: [],
  [JOB_STATUS.REJECTED]: [],
  [JOB_STATUS.CANCELLED]: [],
};

export function isJobStatus(value: unknown): value is JobStatus {
  return (
    typeof value === "string" &&
    (JOB_STATUS_VALUES as readonly string[]).includes(value)
  );
}

export function canTransitionJobStatus(
  current: JobStatus,
  next: JobStatus,
): boolean {
  return ALLOWED_JOB_STATUS_TRANSITIONS[current].includes(next);
}

/**
 * Confirmed payment rule: payment is allowed only for completed and unpaid bookings.
 */
export function isBookingPayable(input: {
  status: JobStatus;
  isPaid: boolean;
}): boolean {
  return input.status === JOB_STATUS.COMPLETED && input.isPaid === false;
}
