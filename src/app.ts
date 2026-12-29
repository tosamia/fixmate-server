import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth/auth.js";
import { env } from "./config/env.js";
import {
  errorMiddleware,
  notFoundMiddleware,
} from "./middlewares/index.js";
import { authRouter } from "./routes/auth.routes.js";
import { apiRouter } from "./routes/index.js";
import { paymentWebhookRouter } from "./routes/payment.routes.js";
import { uploadRouter } from "./routes/upload.routes.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );

  // JWT issuance (own JSON parser) must be registered before BetterAuth's
  // catch-all handler at /api/auth/*.
  app.use("/api", authRouter);

  // BetterAuth handler MUST be mounted before express.json() so BetterAuth
  // reads the unparsed request body stream.
  app.all("/api/auth/{*splat}", toNodeHandler(auth));

  app.use(cookieParser());

  // Image uploads consume raw binary bodies (parsed only on that route) and
  // must be mounted before the JSON parser.
  app.use("/api", uploadRouter);

  // Stripe webhook signature verification requires the raw JSON body, so the
  // route-scoped raw parser is mounted before express.json().
  app.use("/api", paymentWebhookRouter);

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.use("/api", apiRouter);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
