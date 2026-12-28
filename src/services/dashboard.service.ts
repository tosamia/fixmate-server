import {
  ACTIVE_JOB_STATUSES,
  JOB_STATUS,
  JOB_STATUS_VALUES,
  SERVICE_APPROVAL_STATUSES,
  USER_ROLES,
  type JobStatus,
  type ServiceApprovalStatus,
  type UserRole,
} from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";

export interface StatusChartPoint {
  status: string;
  count: number;
}

export interface RoleChartPoint {
  role: string;
  count: number;
}

export interface CustomerStats {
  totalRequests: number;
  activeJobs: number;
  completedJobs: number;
  bookingStatusChart: StatusChartPoint[];
}

export interface TechnicianStats {
  totalServices: number;
  approvedServices: number;
  pendingRequests: number;
  serviceApprovalChart: StatusChartPoint[];
  bookingStatusChart: StatusChartPoint[];
}

export interface AdminStats {
  totalUsers: number;
  totalTechnicians: number;
  pendingServices: number;
  totalRevenue: number;
  currency: "usd";
  userRoleChart: RoleChartPoint[];
  bookingStatusChart: StatusChartPoint[];
}

function bookingsCollection() {
  return getDb().collection(APP_COLLECTIONS.BOOKINGS);
}
function servicesCollection() {
  return getDb().collection(APP_COLLECTIONS.SERVICES);
}
function usersCollection() {
  return getDb().collection(APP_COLLECTIONS.USER);
}
function paymentsCollection() {
  return getDb().collection(APP_COLLECTIONS.PAYMENTS);
}

type GroupRow = { _id: string | null; count: number };

async function aggregateStatusChart(
  pipeline: Record<string, unknown>[],
): Promise<StatusChartPoint[]> {
  const rows = await bookingsCollection()
    .aggregate<GroupRow>([
      ...pipeline,
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])
    .toArray();
  const counts = new Map(rows.map((row) => [String(row._id), row.count]));
  return JOB_STATUS_VALUES.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
  }));
}

export async function getCustomerStats(customerId: string): Promise<CustomerStats> {
  const [bookingStatusChart, totalRequests, activeJobs, completedJobs] =
    await Promise.all([
      aggregateStatusChart([{ $match: { customerId } }]),
      bookingsCollection().countDocuments({ customerId }),
      bookingsCollection().countDocuments({
        customerId,
        status: { $in: [...ACTIVE_JOB_STATUSES] },
      }),
      bookingsCollection().countDocuments({
        customerId,
        status: JOB_STATUS.COMPLETED,
      }),
    ]);

  return { totalRequests, activeJobs, completedJobs, bookingStatusChart };
}

export async function getTechnicianStats(
  technicianId: string,
): Promise<TechnicianStats> {
  const [serviceRows, bookingStatusChart, totalServices, approvedServices, pendingRequests] =
    await Promise.all([
      servicesCollection()
        .aggregate<GroupRow>([
          { $match: { technicianId } },
          { $group: { _id: "$approvalStatus", count: { $sum: 1 } } },
        ])
        .toArray(),
      aggregateStatusChart([{ $match: { technicianId } }]),
      servicesCollection().countDocuments({ technicianId }),
      servicesCollection().countDocuments({
        technicianId,
        approvalStatus: "approved",
      }),
      bookingsCollection().countDocuments({
        technicianId,
        status: JOB_STATUS.REQUESTED,
      }),
    ]);

  const serviceCounts = new Map(serviceRows.map((row) => [String(row._id), row.count]));
  const serviceApprovalChart: StatusChartPoint[] = SERVICE_APPROVAL_STATUSES.map(
    (status: ServiceApprovalStatus) => ({
      status,
      count: serviceCounts.get(status) ?? 0,
    }),
  );

  return {
    totalServices,
    approvedServices,
    pendingRequests,
    serviceApprovalChart,
    bookingStatusChart,
  };
}

export async function getAdminStats(): Promise<AdminStats> {
  const [
    userRoleRows,
    bookingStatusChart,
    revenueAgg,
    totalUsers,
    totalTechnicians,
    pendingServices,
  ] = await Promise.all([
    usersCollection()
      .aggregate<GroupRow>([
        { $group: { _id: { $ifNull: ["$role", "customer"] }, count: { $sum: 1 } } },
      ])
      .toArray(),
    aggregateStatusChart([]),
    paymentsCollection()
      .aggregate<{ total: number }>([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
    usersCollection().countDocuments({}),
    usersCollection().countDocuments({ role: "technician" }),
    servicesCollection().countDocuments({ approvalStatus: "pending" }),
  ]);

  const roleCounts = new Map(
    userRoleRows.map((row) => [String(row._id), row.count]),
  );
  const userRoleChart: RoleChartPoint[] = USER_ROLES.map((role: UserRole) => ({
    role,
    count: roleCounts.get(role) ?? 0,
  }));

  const totalRevenue = Math.round((revenueAgg[0]?.total ?? 0) * 100) / 100;

  return {
    totalUsers,
    totalTechnicians,
    pendingServices,
    totalRevenue,
    currency: "usd",
    userRoleChart,
    bookingStatusChart,
  };
}

export type { JobStatus };
