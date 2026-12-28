import type { RequestHandler } from "express";
import type { ErrorResponseBody } from "../utils/apiResponse.js";

export const notFoundMiddleware: RequestHandler = (req, res) => {
  const body: ErrorResponseBody = {
    success: false,
    message: `Cannot ${req.method} ${req.originalUrl}`,
    code: "ROUTE_NOT_FOUND",
  };
  res.status(404).json(body);
};
