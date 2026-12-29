import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { env } from "../config/env.js";
import {
  SELF_ASSIGNABLE_ROLES,
  type UserRole,
} from "../constants/business.constants.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb, getMongoClient } from "../database/mongodb.js";

/**
 * Normalizes a role requested during self-registration.
 * Only "customer" and "technician" can be chosen by the user; "admin" can never
 * be self-assigned through the public sign-up endpoint.
 */
export function normalizeSelfAssignableRole(value: unknown): UserRole {
  return typeof value === "string" &&
    (SELF_ASSIGNABLE_ROLES as readonly string[]).includes(value)
    ? (value as UserRole)
    : "customer";
}

/**
 * BetterAuth server instance.
 *
 * - Uses the MongoDB adapter on the shared native MongoClient instance so
 *   application queries and BetterAuth share one driver and one database.
 * - Uses BetterAuth's default "user" collection (modelName: APP_COLLECTIONS.USER).
 * - Adds a `role` additional field on the user model ("customer" by default).
 *   `databaseHooks.user.create.before` enforces that public sign-up may only
 *   request "customer" or "technician"; admin elevation happens via admin-only
 *   user management endpoints.
 */
// HTTPS deployments (Render + Vercel) are cross-site origins, so the browser
// only sends the BetterAuth session cookie on credentialed API requests when
// it is SameSite=None; Secure. Local HTTP development keeps SameSite=Lax.
const useSecureCrossSiteCookies = env.BETTER_AUTH_URL.startsWith("https://");

export const auth = betterAuth({
  appName: "FixMate",
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: mongodbAdapter(getDb(), {
    client: getMongoClient(),
    // Local/standalone MongoDB deployments do not support multi-document
    // transactions; BetterAuth defaults this to true when a client is provided.
    transaction: false,
  }),
  user: {
    modelName: APP_COLLECTIONS.USER,
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "customer",
        input: true,
      },
      phone: {
        type: "string",
        required: false,
        defaultValue: "",
        input: true,
      },
      area: {
        type: "string",
        required: false,
        defaultValue: "",
        input: true,
      },
      bio: {
        type: "string",
        required: false,
        defaultValue: "",
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const role = normalizeSelfAssignableRole(user.role);
          return { data: { ...user, role } };
        },
      },
      update: {
        before: async (user) => {
          // Privilege escalation guard: BetterAuth's generic update endpoints
          // must never be able to change the `role` field. Role changes are
          // only possible via the admin-only API after self-role checks.
          const data = { ...(user as Record<string, unknown>) };
          const requestedRole = data.role;
          delete data.role;
          if (requestedRole !== undefined) {
            throw new APIError("FORBIDDEN", {
              message: "Role cannot be changed through the profile endpoint",
              code: "ROLE_CHANGE_FORBIDDEN",
            });
          }
          return { data };
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
  },
  trustedOrigins: [env.CLIENT_URL],
  advanced: {
    useSecureCookies: useSecureCrossSiteCookies,
    defaultCookieAttributes: {
      httpOnly: true,
      secure: useSecureCrossSiteCookies,
      sameSite: useSecureCrossSiteCookies ? "none" : "lax",
      path: "/",
    },
  },
  session: {
    cookieCache: {
      enabled: false,
    },
  },
});

export type Auth = typeof auth;
