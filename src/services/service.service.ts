import { ObjectId, type Document, type Filter, type Sort } from "mongodb";
import {
  CURRENCY,
  type ServiceApprovalStatus,
  type ServiceCategory,
  type ServiceMode,
} from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";
import type { AuthUser } from "../types/index.js";
import type { PaginationMeta } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import {
  serializeUserDocument,
  type SerializedUser,
} from "../utils/serializeUser.js";
import type {
  AdminListServicesQuery,
  CreateServiceInput,
  ListServicesQuery,
  ServiceSort,
  UpdateServiceInput,
} from "../validation/service.validation.js";

export interface SerializedService {
  id: string;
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
  createdAt: string;
  updatedAt?: string;
}

export interface ServiceWithTechnician extends SerializedService {
  technician: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    area: string;
    bio: string;
  } | null;
  technicianImage: string | null;
  technicianArea: string;
  technicianBio: string;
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

export function serializeServiceDocument(doc: Document): SerializedService {
  const id =
    doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id);

  return {
    id,
    title: String(doc.title ?? ""),
    category: doc.category as ServiceCategory,
    description: String(doc.description ?? ""),
    image: String(doc.image ?? ""),
    basePrice: Number(doc.basePrice ?? 0),
    estimatedDuration:
      typeof doc.estimatedDuration === "number"
        ? doc.estimatedDuration
        : String(doc.estimatedDuration ?? ""),
    serviceMode: doc.serviceMode as ServiceMode,
    serviceArea: String(doc.serviceArea ?? ""),
    technicianId: String(doc.technicianId ?? ""),
    technicianName: String(doc.technicianName ?? ""),
    technicianEmail: String(doc.technicianEmail ?? ""),
    approvalStatus: (doc.approvalStatus ?? "pending") as ServiceApprovalStatus,
    isAvailable: Boolean(doc.isAvailable),
    currency: CURRENCY,
    createdAt: toIsoString(doc.createdAt),
    updatedAt:
      doc.updatedAt !== undefined ? toIsoString(doc.updatedAt) : undefined,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchFilter(search: string): Filter<Document> {
  const regex = { $regex: escapeRegex(search), $options: "i" };
  return { $or: [{ title: regex }, { category: regex }] };
}

function resolveSort(sort: ServiceSort): Sort {
  switch (sort) {
    case "oldest":
      return { createdAt: 1, _id: 1 };
    case "price_asc":
      return { basePrice: 1, createdAt: -1 };
    case "price_desc":
      return { basePrice: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1, _id: -1 };
  }
}

interface QueryFilters {
  page: number;
  limit: number;
  search?: string;
  category?: ServiceCategory;
  mode?: ServiceMode;
  sort: ServiceSort;
}

function buildListPipeline(
  filters: QueryFilters,
  baseFilter: Filter<Document>,
): Filter<Document> {
  const filter: Filter<Document> = { ...baseFilter };

  if (filters.category) filter.category = filters.category;
  if (filters.mode) filter.serviceMode = filters.mode;
  if (filters.search) {
    Object.assign(filter, buildSearchFilter(filters.search));
  }

  return filter;
}

async function runListQuery(
  filters: QueryFilters,
  baseFilter: Filter<Document>,
): Promise<{ services: SerializedService[]; meta: PaginationMeta }> {
  const filter = buildListPipeline(filters, baseFilter);
  const skip = (filters.page - 1) * filters.limit;

  const [docs, total] = await Promise.all([
    servicesCollection()
      .find(filter)
      .sort(resolveSort(filters.sort))
      .skip(skip)
      .limit(filters.limit)
      .toArray(),
    servicesCollection().countDocuments(filter),
  ]);

  return {
    services: docs.map(serializeServiceDocument),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

function normalizeQuery(query: ListServicesQuery | AdminListServicesQuery): QueryFilters {
  return {
    page: query.page,
    limit: query.limit,
    search: query.search,
    category: query.category,
    mode: query.mode ?? query.serviceMode,
    sort: query.sort,
  };
}

/** Public listing: approved AND available services only. */
export async function listPublicServices(
  query: ListServicesQuery,
): Promise<{ services: SerializedService[]; meta: PaginationMeta }> {
  return runListQuery(normalizeQuery(query), {
    approvalStatus: "approved",
    isAvailable: true,
  });
}

/** Admin listing: every service regardless of approval/availability. */
export async function listAllServices(
  query: AdminListServicesQuery,
): Promise<{ services: SerializedService[]; meta: PaginationMeta }> {
  const baseFilter: Filter<Document> = {};
  if (query.approvalStatus) {
    baseFilter.approvalStatus = query.approvalStatus;
  }
  return runListQuery(normalizeQuery(query), baseFilter);
}

/** Technician listing: only services owned by the authenticated technician. */
export async function listTechnicianServices(
  technicianId: string,
  query: ListServicesQuery,
): Promise<{ services: SerializedService[]; meta: PaginationMeta }> {
  return runListQuery(normalizeQuery(query), { technicianId });
}

async function findTechnicianUser(
  technicianId: string,
): Promise<SerializedUser | null> {
  const objectId = toObjectId(technicianId);
  if (!objectId) return null;
  const doc = await getDb()
    .collection(APP_COLLECTIONS.USER)
    .findOne({ _id: objectId });
  return doc ? serializeUserDocument(doc) : null;
}

/** Public service details: approved AND available, enriched with technician profile. */
export async function getPublicServiceById(
  id: string,
): Promise<ServiceWithTechnician> {
  const objectId = toObjectId(id);
  if (!objectId) {
    throw ApiError.badRequest("Invalid service id");
  }

  const doc = await servicesCollection().findOne({
    _id: objectId,
    approvalStatus: "approved",
    isAvailable: true,
  });

  if (!doc) {
    throw ApiError.notFound("Service not found");
  }

  const service = serializeServiceDocument(doc);
  const tech = await findTechnicianUser(service.technicianId);

  return {
    ...service,
    technicianName: tech?.name || service.technicianName,
    technician: tech
      ? {
          id: tech.id,
          name: tech.name,
          email: tech.email,
          image: tech.image ?? null,
          area: tech.area ?? "",
          bio: tech.bio ?? "",
        }
      : null,
    technicianImage: tech?.image ?? null,
    technicianArea: tech?.area ?? "",
    technicianBio: tech?.bio ?? "",
  };
}

async function findOwnedService(
  id: string,
  technicianId: string,
): Promise<Document> {
  const objectId = toObjectId(id);
  if (!objectId) {
    throw ApiError.badRequest("Invalid service id");
  }

  const doc = await servicesCollection().findOne({ _id: objectId });
  if (!doc) {
    throw ApiError.notFound("Service not found");
  }

  if (String(doc.technicianId) !== technicianId) {
    throw ApiError.forbidden("You can only manage your own services");
  }

  return doc;
}

export async function createService(
  technician: AuthUser,
  input: CreateServiceInput,
): Promise<SerializedService> {
  const now = new Date();
  const doc = {
    title: input.title,
    category: input.category,
    description: input.description,
    image: input.image,
    basePrice: input.basePrice,
    estimatedDuration: input.estimatedDuration,
    serviceMode: input.serviceMode,
    serviceArea: input.serviceArea,
    technicianId: technician.id,
    technicianName: input.technicianName ?? technician.name,
    technicianEmail: input.technicianEmail ?? technician.email,
    approvalStatus: "pending" as const,
    isAvailable: true,
    currency: CURRENCY,
    createdAt: now,
    updatedAt: now,
  };

  const result = await servicesCollection().insertOne(doc);
  return serializeServiceDocument({ ...doc, _id: result.insertedId });
}

export async function updateService(
  id: string,
  technicianId: string,
  input: UpdateServiceInput,
): Promise<SerializedService> {
  const existing = await findOwnedService(id, technicianId);
  const now = new Date();

  const updated = await servicesCollection().findOneAndUpdate(
    { _id: existing._id, technicianId },
    {
      $set: {
        ...input,
        // Any content edit requires admin re-approval.
        approvalStatus: "pending",
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.notFound("Service not found");
  }

  return serializeServiceDocument(updated);
}

export async function deleteService(
  id: string,
  technicianId: string,
): Promise<{ id: string }> {
  const existing = await findOwnedService(id, technicianId);
  await servicesCollection().deleteOne({
    _id: existing._id,
    technicianId,
  });
  return { id: String(existing._id) };
}

export async function setServiceAvailability(
  id: string,
  technicianId: string,
  isAvailable: boolean,
): Promise<SerializedService> {
  const existing = await findOwnedService(id, technicianId);

  const updated = await servicesCollection().findOneAndUpdate(
    { _id: existing._id, technicianId },
    { $set: { isAvailable, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.notFound("Service not found");
  }

  return serializeServiceDocument(updated);
}

export async function setServiceApproval(
  id: string,
  approvalStatus: "approved" | "rejected",
): Promise<SerializedService> {
  const objectId = toObjectId(id);
  if (!objectId) {
    throw ApiError.badRequest("Invalid service id");
  }

  const updated = await servicesCollection().findOneAndUpdate(
    { _id: objectId },
    { $set: { approvalStatus, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.notFound("Service not found");
  }

  return serializeServiceDocument(updated);
}
