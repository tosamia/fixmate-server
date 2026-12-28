import { Router } from "express";
import {
  createServiceHandler,
  deleteServiceHandler,
  getMyServices,
  getServiceById,
  getServices,
  updateServiceAvailabilityHandler,
  updateServiceHandler,
} from "../controllers/service.controller.js";
import { verifyTechnician } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createServiceSchema,
  listServicesQuerySchema,
  serviceIdParamsSchema,
  updateAvailabilitySchema,
  updateServiceSchema,
} from "../validation/service.validation.js";

export const serviceRouter = Router();

// Static routes are registered before dynamic "/:id" routes.
serviceRouter.get(
  "/services",
  validate(listServicesQuerySchema, "query"),
  getServices,
);

serviceRouter.get(
  "/services/my",
  verifyTechnician,
  validate(listServicesQuerySchema, "query"),
  getMyServices,
);

serviceRouter.post(
  "/services",
  verifyTechnician,
  validate(createServiceSchema, "body"),
  createServiceHandler,
);

serviceRouter.get(
  "/services/:id",
  validate(serviceIdParamsSchema, "params"),
  getServiceById,
);

serviceRouter.patch(
  "/services/:id/availability",
  verifyTechnician,
  validate(serviceIdParamsSchema, "params"),
  validate(updateAvailabilitySchema, "body"),
  updateServiceAvailabilityHandler,
);

serviceRouter.patch(
  "/services/:id",
  verifyTechnician,
  validate(serviceIdParamsSchema, "params"),
  validate(updateServiceSchema, "body"),
  updateServiceHandler,
);

serviceRouter.delete(
  "/services/:id",
  verifyTechnician,
  validate(serviceIdParamsSchema, "params"),
  deleteServiceHandler,
);
