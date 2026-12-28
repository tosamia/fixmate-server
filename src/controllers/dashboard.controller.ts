import type { RequestHandler } from "express";
import {
  getAdminStats,
  getCustomerStats,
  getTechnicianStats,
} from "../services/dashboard.service.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const getCustomerStatsHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const stats = await getCustomerStats(req.user.id);

  sendSuccess(res, {
    message: "Customer dashboard statistics fetched successfully",
    data: stats,
  });
};

export const getTechnicianStatsHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const stats = await getTechnicianStats(req.user.id);

  sendSuccess(res, {
    message: "Technician dashboard statistics fetched successfully",
    data: stats,
  });
};

export const getAdminStatsHandler: RequestHandler = async (_req, res) => {
  const stats = await getAdminStats();

  sendSuccess(res, {
    message: "Admin dashboard statistics fetched successfully",
    data: stats,
  });
};
