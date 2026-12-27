import mongoose from "mongoose";
import { config } from "./env.js";

/**
 * Connect to MongoDB using the configured URI.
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
