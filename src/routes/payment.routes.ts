import { Router } from "express";
import { getMyPayments } from "../controllers/payment.controller.js";
import { verifyCustomer } from "../middlewares/auth.middleware.js";

export const paymentRouter = Router();

// Customer payment history: strictly scoped to the authenticated customer.
paymentRouter.get("/payments/my", verifyCustomer, getMyPayments);
