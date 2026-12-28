import { MongoClient, type Db } from "mongodb";
import { env } from "../config/env.js";

let client: MongoClient | null = null;
let database: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export function getMongoClient(): MongoClient {
  if (!client) {
    client = new MongoClient(env.MONGODB_URI, {
      maxPoolSize: 20,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
  }
  return client;
}

export function getDb(): Db {
  if (!database) {
    database = getMongoClient().db(env.DB_NAME);
  }
  return database;
}

export async function connectDatabase(): Promise<Db> {
  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    try {
      const mongoClient = getMongoClient();
      await mongoClient.connect();
      const db = getDb();
      await db.command({ ping: 1 });
      return db;
    } catch (error) {
      connectPromise = null;
      throw error;
    }
  })();

  return connectPromise;
}

export async function checkDatabaseHealth(
  timeoutMs = 2000,
): Promise<"connected" | "disconnected"> {
  let timer: NodeJS.Timeout | undefined;

  try {
    const timeout = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), timeoutMs);
    });

    const ping = getDb()
      .command({ ping: 1 })
      .then(() => "ok" as const)
      .catch(() => "error" as const);

    const result = await Promise.race([ping, timeout]);
    return result === "ok" ? "connected" : "disconnected";
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function closeDatabase(): Promise<void> {
  try {
    if (client) {
      await client.close();
    }
  } finally {
    client = null;
    database = null;
    connectPromise = null;
  }
}
