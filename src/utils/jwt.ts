import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { isUserRole, type UserRole } from "../constants/business.constants.js";
import type { AuthUser } from "../types/index.js";

export const ACCESS_TOKEN_TTL = "7d";
export const JWT_ISSUER = "fixmate-server";
export const JWT_AUDIENCE = "fixmate-client";

export interface AccessTokenPayload extends jwt.JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
}

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    {
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: ACCESS_TOKEN_TTL,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    },
  );
}

/**
 * Verifies signature, expiry, issuer and audience, then validates the payload
 * shape. Throws jsonwebtoken errors (handled by errorMiddleware as 401).
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.email !== "string" ||
    typeof decoded.name !== "string" ||
    !isUserRole(decoded.role)
  ) {
    throw new jwt.JsonWebTokenError("Invalid token payload");
  }

  return decoded as AccessTokenPayload;
}
