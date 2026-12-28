import type { RequestHandler } from "express";
import { getValidated } from "../middlewares/validate.middleware.js";
import {
  listAllPayments,
  listCustomerPayments,
} from "../services/payment.service.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import type { AdminListPaymentsQuery } from "../validation/payment.validation.js";

export const getMyPayments: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const payments = await listCustomerPayments(req.user.id);

  sendSuccess(res, {
    message: "Your payments fetched successfully",
    data: payments,
  });
};

export const getAdminPayments: RequestHandler = async (_req, res) => {
  const query = getValidated<AdminListPaymentsQuery>(res, "query");
  const result = await listAllPayments(query);

  sendSuccess(res, {
    message: "All payments fetched successfully",
    data: result,
  });
};
