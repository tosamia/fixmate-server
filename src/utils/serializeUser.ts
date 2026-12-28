import { ObjectId, type Document } from "mongodb";
import { isUserRole, type UserRole } from "../constants/business.constants.js";
import type { AuthUser } from "../types/index.js";

export interface SerializedUser extends AuthUser {
  emailVerified: boolean;
  createdAt?: string;
  updatedAt?: string;
}

function toIsoString(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return undefined;
}

/**
 * Maps a raw BetterAuth "user" document from MongoDB into a safe API shape.
 * Falls back to "customer" for legacy documents created before the role field.
 */
export function serializeUserDocument(doc: Document): SerializedUser {
  const rawRole = doc.role;
  const role: UserRole = isUserRole(rawRole) ? rawRole : "customer";
  const id =
    doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id);

  return {
    id,
    name: typeof doc.name === "string" ? doc.name : "",
    email: typeof doc.email === "string" ? doc.email : "",
    role,
    image: typeof doc.image === "string" ? doc.image : null,
    phone: typeof doc.phone === "string" ? doc.phone : "",
    area: typeof doc.area === "string" ? doc.area : "",
    bio: typeof doc.bio === "string" ? doc.bio : "",
    emailVerified: Boolean(doc.emailVerified),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function toAuthUser(user: {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image?: string | null;
}): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
  };
}
