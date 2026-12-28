import type { ErrorRequestHandler } from "express";
import jwt from "jsonwebtoken";
import { MongoServerError } from "mongodb";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import type { ErrorResponseBody } from "../utils/apiResponse.js";

function isProduction(): boolean {
  return env.NODE_ENV === "production";
}

export const errorMiddleware: ErrorRequestHandler = (
  err: unknown,
  _req,
  res,
  _next,
): void => {
  void _req;
  void _next;

  if (err instanceof ZodError) {
    const issues = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    const body: ErrorResponseBody = {
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      details: issues,
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof jwt.TokenExpiredError || err instanceof jwt.JsonWebTokenError) {
    const body: ErrorResponseBody = {
      success: false,
      message:
        err instanceof jwt.TokenExpiredError
          ? "Token has expired"
          : "Invalid token",
      code: "UNAUTHORIZED",
    };
    res.status(401).json(body);
    return;
  }

  // Body-parser payload/size errors (e.g. oversized image upload).
  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: unknown }).type === "entity.too.large"
  ) {
    const body: ErrorResponseBody = {
      success: false,
      message: "Request payload is too large",
      code: "PAYLOAD_TOO_LARGE",
    };
    res.status(413).json(body);
    return;
  }

  if (err instanceof MongoServerError && err.code === 11000) {
    const body: ErrorResponseBody = {
      success: false,
      message: "Duplicate value violates a unique constraint",
      code: "DUPLICATE_KEY",
    };
    res.status(409).json(body);
    return;
  }

  if (err instanceof ApiError) {
    if (!err.isOperational || err.statusCode >= 500) {
      console.error("[api-error]", err);
    }
    const body: ErrorResponseBody = {
      success: false,
      message:
        isProduction() && err.statusCode >= 500 && !err.isOperational
          ? "Internal server error"
          : err.message,
      code: err.code,
    };
    if (err.details !== undefined && (!isProduction() || err.statusCode < 500)) {
      body.details = err.details;
    }
    res.status(err.statusCode).json(body);
    return;
  }

  console.error("[unhandled-error]", err);
  const body: ErrorResponseBody = {
    success: false,
    message: isProduction()
      ? "Internal server error"
      : err instanceof Error
        ? err.message
        : "Unexpected error",
    code: "INTERNAL_ERROR",
  };
  res.status(500).json(body);
};
