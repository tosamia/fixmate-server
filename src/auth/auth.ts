import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { env } from "../config/env.js";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb, getMongoClient } from "../database/mongodb.js";

/**
 * Phase 1 BetterAuth foundation.
 *
 * - Uses the MongoDB adapter on the shared native MongoClient instance so
 *   application queries and BetterAuth share one driver and one database.
 * - Uses BetterAuth's default "user" collection (modelName: APP_COLLECTIONS.USER).
 * - Full authentication endpoints mounting (/api/auth/*), role additionalFields,
 *   JWT/bearer integration, and route guards are intentionally deferred to the
 *   authentication phase.
 */
export const auth = betterAuth({
  appName: "FixMate",
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: mongodbAdapter(getDb(), {
    client: getMongoClient(),
  }),
  user: {
    modelName: APP_COLLECTIONS.USER,
  },
  emailAndPassword: {
    enabled: true,
  },
  trustedOrigins: [env.CLIENT_URL],
  session: {
    cookieCache: {
      enabled: false,
    },
  },
});

export type Auth = typeof auth;
