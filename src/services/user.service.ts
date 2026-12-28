import { ObjectId, type Filter, type Document } from "mongodb";
import { isUserRole, type UserRole } from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";
import type { PaginationMeta } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import {
  serializeUserDocument,
  type SerializedUser,
} from "../utils/serializeUser.js";

function usersCollection() {
  return getDb().collection(APP_COLLECTIONS.USER);
}

function toObjectId(id: string): ObjectId | null {
  if (!ObjectId.isValid(id)) return null;
  return new ObjectId(id);
}

export async function findUserById(id: string): Promise<SerializedUser | null> {
  const objectId = toObjectId(id);
  if (!objectId) return null;

  const doc = await usersCollection().findOne({ _id: objectId });
  return doc ? serializeUserDocument(doc) : null;
}

export interface ListUsersParams {
  page: number;
  limit: number;
  role?: UserRole;
  search?: string;
}

export async function listUsers(params: ListUsersParams): Promise<{
  users: SerializedUser[];
  meta: PaginationMeta;
}> {
  const filter: Filter<Document> = {};

  if (params.role) {
    filter.role = params.role;
  }

  if (params.search) {
    const escaped = params.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = { $regex: escaped, $options: "i" };
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const skip = (params.page - 1) * params.limit;
  const [docs, total] = await Promise.all([
    usersCollection()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .toArray(),
    usersCollection().countDocuments(filter),
  ]);

  return {
    users: docs.map(serializeUserDocument),
    meta: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export interface UpdateUserProfileInput {
  name?: string;
  phone?: string;
  area?: string;
  bio?: string;
  image?: string;
}

/**
 * Updates only self-editable profile fields. Email and role are intentionally
 * never accepted here (prevents privilege escalation).
 */
export async function updateUserProfile(
  id: string,
  input: UpdateUserProfileInput,
): Promise<SerializedUser> {
  const objectId = toObjectId(id);
  if (!objectId) {
    throw ApiError.badRequest("Invalid user id");
  }

  const setFields: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) setFields.name = input.name;
  if (input.phone !== undefined) setFields.phone = input.phone;
  if (input.area !== undefined) setFields.area = input.area;
  if (input.bio !== undefined) setFields.bio = input.bio;
  if (input.image !== undefined) setFields.image = input.image || null;

  const updated = await usersCollection().findOneAndUpdate(
    { _id: objectId },
    { $set: setFields },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.notFound("User not found");
  }

  return serializeUserDocument(updated);
}

export async function updateUserRole(
  id: string,
  role: UserRole,
): Promise<SerializedUser> {
  if (!isUserRole(role)) {
    throw ApiError.badRequest("Invalid role");
  }

  const objectId = toObjectId(id);
  if (!objectId) {
    throw ApiError.badRequest("Invalid user id");
  }

  const updated = await usersCollection().findOneAndUpdate(
    { _id: objectId },
    { $set: { role, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw ApiError.notFound("User not found");
  }

  return serializeUserDocument(updated);
}
