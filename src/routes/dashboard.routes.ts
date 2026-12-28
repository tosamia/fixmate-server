import { Router } from "express";
import {
  getAdminStatsHandler,
  getCustomerStatsHandler,
  getTechnicianStatsHandler,
} from "../controllers/dashboard.controller.js";
import {
  verifyAdmin,
  verifyCustomer,
  verifyTechnician,
} from "../middlewares/auth.middleware.js";

export const dashboardRouter = Router();

dashboardRouter.get(
  "/dashboard/customer/stats",
  verifyCustomer,
  getCustomerStatsHandler,
);
dashboardRouter.get(
  "/dashboard/technician/stats",
  verifyTechnician,
  getTechnicianStatsHandler,
);
dashboardRouter.get(
  "/dashboard/admin/stats",
  verifyAdmin,
  getAdminStatsHandler,
);
