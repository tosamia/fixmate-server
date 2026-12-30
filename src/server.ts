import type { Server } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { closeDatabase, connectDatabase } from "./database/mongodb.js";
import { ensurePaymentIndexes } from "./services/payment.service.js";

async function bootstrap(): Promise<void> {
  if (process.env.SEED_ON_STARTUP === "true") {
    if (env.NODE_ENV !== "production" || process.env.SEED_ALLOW_PRODUCTION !== "true") {
      console.error("[seed] Startup requires production mode and SEED_ALLOW_PRODUCTION=true.");
      process.exit(1);
    }
    const target = new URL(env.MONGODB_URI);
    if (
      target.protocol !== "mongodb+srv:" ||
      target.hostname !== "socialservenew.66dxqld.mongodb.net" ||
      !["", "/", "/fixmate"].includes(target.pathname)
    ) {
      console.error("[seed] Expected the FixMate Atlas SRV URI with an empty or /fixmate path.");
      process.exit(1);
    }
    const { runSeed, reportSeedError } = await import("./scripts/seed.js");
    try {
      await runSeed();
    } catch (error) {
      reportSeedError(error);
      throw error;
    }
  } else {
    await initializeDatabase();
  }

  const app = createApp();
  // Bind to HOST (0.0.0.0 by default) so Render and other container platforms
  // can reach the process through their injected PORT.
  const server: Server = app.listen(env.PORT, env.HOST, () => {
    console.log(
      `[server] FixMate API listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`,
    );
  });

  const shutdown = (signal: string): void => {
    console.log(`[server] Received ${signal}. Shutting down gracefully...`);

    const forceExit = setTimeout(() => {
      console.error("[server] Graceful shutdown timed out. Forcing exit.");
      process.exit(1);
    }, 10000);
    forceExit.unref();

    server.close(async () => {
      try {
        await closeDatabase();
      } finally {
        clearTimeout(forceExit);
        process.exit(0);
      }
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  process.on("unhandledRejection", (reason) => {
    console.error("[unhandledRejection]", reason);
  });

  process.on("uncaughtException", (error) => {
    console.error("[uncaughtException]", error);
    shutdown("uncaughtException");
  });
}

async function initializeDatabase(): Promise<void> {
  try {
    await connectDatabase();
    console.log(`[database] Connected to MongoDB database "${env.DB_NAME}"`);
    try {
      await ensurePaymentIndexes();
    } catch (indexError) {
      console.warn(
        "[database] Could not ensure payment indexes at startup:",
        indexError instanceof Error ? indexError.message : indexError,
      );
    }
  } catch (error) {
    if (env.NODE_ENV === "production") {
      throw error;
    }
    console.warn(
      "[database] Initial MongoDB connection failed. Starting server in degraded mode; /api/health will report database: disconnected.",
      error instanceof Error ? error.message : error,
    );
  }
}

bootstrap().catch((error) => {
  if (process.env.SEED_ON_STARTUP === "true") {
    console.error("[server] Startup seeding failed. API not started.");
  } else {
    console.error("[server] Fatal startup error:", error);
  }
  process.exit(1);
});
