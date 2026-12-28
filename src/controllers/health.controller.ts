import type { RequestHandler } from "express";
import { getHealthStatus } from "../services/health.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const getHealth: RequestHandler = async (_req, res) => {
  const health = await getHealthStatus();
  sendSuccess(res, {
    message: "FixMate API is healthy",
    data: health,
  });
};
