import mongoose from "mongoose";
import { config } from "./env.js";

mongoose.set("strictQuery", true);

/**
 * Connect to MongoDB using Mongoose and the configured MONGODB_URI.
 * Reuses the active connection if already connected.
 */
export async function connectDB(uri = config.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  await mongoose.connect(uri);
  return mongoose.connection;
}

/**
 * Disconnect cleanly from MongoDB.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Return a safe human-readable MongoDB connection state string.
 */
export function getDatabaseState() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return states[mongoose.connection.readyState] || "unknown";
}
