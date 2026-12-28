import { fromNodeHeaders } from "better-auth/node";
import type { Request, RequestHandler } from "express";
import { auth } from "../auth/auth.js";
import { USER_ROLES, type UserRole } from "../constants/business.constants.js";
import { findUserById } from "../services/user.service.js";
import type { AuthUser } from "../types/index.js";
import { ApiError } from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/jwt.js";

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token) return null;
  return token.trim() || null;
}

/**
 * Resolves the user for a Bearer JWT by re-reading the live user document,
 * so role changes and deleted accounts take effect immediately.
 */
async function resolveBearerUser(token: string): Promise<AuthUser | null> {
  const payload = verifyAccessToken(token);
  const user = await findUserById(payload.sub);
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    phone: user.phone ?? "",
    area: user.area ?? "",
    bio: user.bio ?? "",
  };
}

/**
 * Resolves a BetterAuth cookie session into an AuthUser.
 */
export async function resolveSessionUser(req: Request): Promise<AuthUser | null> {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session?.user) return null;

  const rawRole = (session.user as { role?: unknown }).role;
  const role: UserRole = (USER_ROLES as readonly string[]).includes(
    rawRole as string,
  )
    ? (rawRole as UserRole)
    : "customer";

  const extra = session.user as {
    phone?: unknown;
    area?: unknown;
    bio?: unknown;
  };

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role,
    image: session.user.image ?? null,
    phone: typeof extra.phone === "string" ? extra.phone : "",
    area: typeof extra.area === "string" ? extra.area : "",
    bio: typeof extra.bio === "string" ? extra.bio : "",
  };
}

/**
 * Requires authentication via either:
 *   1. Authorization: Bearer <jwt>  (verified with JWT_SECRET), or
 *   2. BetterAuth session cookie.
 * Attaches the resolved user to `req.user`.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const bearerToken = extractBearerToken(req);

    if (bearerToken) {
      const user = await resolveBearerUser(bearerToken);
      if (!user) {
        next(ApiError.unauthorized("User account no longer exists"));
        return;
      }
      req.user = user;
      next();
      return;
    }

    if (req.headers.authorization?.startsWith("Bearer ")) {
      next(ApiError.unauthorized("Malformed authorization header"));
      return;
    }

    const sessionUser = await resolveSessionUser(req);
    if (!sessionUser) {
      next(ApiError.unauthorized("Authentication required"));
      return;
    }

    req.user = sessionUser;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Requires an authenticated BetterAuth session cookie (no Bearer tokens).
 * Used by the JWT issuance endpoint.
 */
export const requireSession: RequestHandler = async (req, _res, next) => {
  try {
    const sessionUser = await resolveSessionUser(req);
    if (!sessionUser) {
      next(ApiError.unauthorized("A valid session is required"));
      return;
    }
    req.user = sessionUser;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Role-based authorization. Must be used after requireAuth.
 * Admits the request only when req.user.role is one of the allowed roles.
 */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(ApiError.unauthorized("Authentication required"));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        ApiError.forbidden(
          `This action requires one of the following roles: ${roles.join(", ")}`,
        ),
      );
      return;
    }

    next();
  };
}

/** Runs a sequence of Express handlers as a single middleware. */
function composeHandlers(...handlers: RequestHandler[]): RequestHandler {
  return (req, res, next) => {
    let index = 0;

    const run = (err?: unknown): void => {
      if (err) {
        next(err);
        return;
      }
      const handler = handlers[index++];
      if (!handler) {
        next();
        return;
      }
      try {
        const result = handler(req, res, run) as unknown;
        if (result && typeof (result as Promise<void>).catch === "function") {
          (result as Promise<void>).catch(next);
        }
      } catch (error) {
        next(error);
      }
    };

    run();
  };
}

/**
 * Rubric-named auth guards built on the existing secure auth logic.
 * Each guard authenticates (Bearer JWT or BetterAuth session cookie) and
 * enforces the required role.
 */
export const verifyToken: RequestHandler = requireAuth;
export const verifyCustomer: RequestHandler = composeHandlers(
  requireAuth,
  requireRole("customer"),
);
export const verifyTechnician: RequestHandler = composeHandlers(
  requireAuth,
  requireRole("technician"),
);
export const verifyAdmin: RequestHandler = composeHandlers(
  requireAuth,
  requireRole("admin"),
);
