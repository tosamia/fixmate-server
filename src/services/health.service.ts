import { env } from "../config/env.js";
import { checkDatabaseHealth } from "../database/mongodb.js";

export interface HealthStatus {
  status: "ok";
  service: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: "connected" | "disconnected";
}

export async function getHealthStatus(): Promise<HealthStatus> {
  const database = await checkDatabaseHealth(1500);

  return {
    status: "ok",
    service: "fixmate-server",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database,
  };
}
