import express, { Router } from "express";
import { issueAccessToken } from "../controllers/auth.controller.js";
import { requireSession } from "../middlewares/auth.middleware.js";

/**
 * JWT issuance endpoint, mounted BEFORE BetterAuth's catch-all /api/auth/*
 * handler so it can be reached. Uses its own JSON body parser so BetterAuth
 * still receives the raw request stream for every other /api/auth/* route.
 */
export const authRouter = Router();

authRouter.post(
  "/auth/token",
  express.json({ limit: "1mb" }),
  requireSession,
  issueAccessToken,
);
