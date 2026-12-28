import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { ACCESS_TOKEN_TTL, signAccessToken } from "../utils/jwt.js";

/**
 * Issues a signed JWT access token for the currently authenticated BetterAuth
 * session (cookie). Clients can then send `Authorization: Bearer <token>` to
 * protected API routes.
 */
export const issueAccessToken: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized("A valid session is required");
  }

  const token = signAccessToken(req.user);

  sendSuccess(res, {
    statusCode: 201,
    message: "Access token issued successfully",
    data: {
      token,
      tokenType: "Bearer",
      expiresIn: ACCESS_TOKEN_TTL,
      user: req.user,
    },
  });
};
