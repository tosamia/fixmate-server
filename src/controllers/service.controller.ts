import type { RequestHandler } from "express";
import { getValidated } from "../middlewares/validate.middleware.js";
import {
  createService,
  deleteService,
  getPublicServiceById,
  listAllServices,
  listPublicServices,
  listTechnicianServices,
  setServiceApproval,
  setServiceAvailability,
  updateService,
} from "../services/service.service.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import type {
  AdminListServicesQuery,
  CreateServiceInput,
  ListServicesQuery,
  ServiceIdParams,
  UpdateServiceInput,
} from "../validation/service.validation.js";

export const getServices: RequestHandler = async (_req, res) => {
  const query = getValidated<ListServicesQuery>(res, "query");
  const { services, meta } = await listPublicServices(query);

  sendSuccess(res, {
    message: "Services fetched successfully",
    data: services,
    meta,
  });
};

export const getMyServices: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const query = getValidated<ListServicesQuery>(res, "query");
  const { services, meta } = await listTechnicianServices(req.user.id, query);

  sendSuccess(res, {
    message: "Your services fetched successfully",
    data: services,
    meta,
  });
};

export const getServiceById: RequestHandler = async (_req, res) => {
  const { id } = getValidated<ServiceIdParams>(res, "params");
  const service = await getPublicServiceById(id);

  sendSuccess(res, {
    message: "Service fetched successfully",
    data: service,
  });
};

export const createServiceHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const input = req.body as CreateServiceInput;
  const service = await createService(req.user, input);

  sendSuccess(res, {
    statusCode: 201,
    message: "Service created successfully and submitted for approval",
    data: service,
  });
};

export const updateServiceHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const { id } = getValidated<ServiceIdParams>(res, "params");
  const input = req.body as UpdateServiceInput;
  const service = await updateService(id, req.user.id, input);

  sendSuccess(res, {
    message: "Service updated successfully and reset to pending approval",
    data: service,
  });
};

export const deleteServiceHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const { id } = getValidated<ServiceIdParams>(res, "params");
  const deleted = await deleteService(id, req.user.id);

  sendSuccess(res, {
    message: "Service deleted successfully",
    data: deleted,
  });
};

export const updateServiceAvailabilityHandler: RequestHandler = async (
  req,
  res,
) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const { id } = getValidated<ServiceIdParams>(res, "params");
  const { isAvailable } = req.body as { isAvailable: boolean };
  const service = await setServiceAvailability(id, req.user.id, isAvailable);

  sendSuccess(res, {
    message: "Service availability updated successfully",
    data: service,
  });
};

export const getAdminServices: RequestHandler = async (_req, res) => {
  const query = getValidated<AdminListServicesQuery>(res, "query");
  const { services, meta } = await listAllServices(query);

  sendSuccess(res, {
    message: "All services fetched successfully",
    data: services,
    meta,
  });
};

export const updateServiceApprovalHandler: RequestHandler = async (
  req,
  res,
) => {
  const { id } = getValidated<ServiceIdParams>(res, "params");
  const { approvalStatus } = req.body as {
    approvalStatus: "approved" | "rejected";
  };
  const service = await setServiceApproval(id, approvalStatus);

  sendSuccess(res, {
    message: `Service ${approvalStatus} successfully`,
    data: service,
  });
};
