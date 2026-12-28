import { config } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { createApp } from "./app.js";

let server;

async function startServer() {
  try {
    await connectDB(config.mongodbUri);
    console.log("Connected to MongoDB via Mongoose.");

    const app = createApp();

    server = app.listen(config.port, () => {
      console.log(
        `Persistent AI Tutor API listening on http://localhost:${config.port}`
      );
      console.log(
        "Memory mode: MongoDB + Mongoose (collections: conversations, messages)"
      );
      console.log(
        `Debug trace logging: ${config.debugTrace ? "enabled" : "disabled"}`
      );
      if (!config.geminiApiKey) {
        console.warn(
          "Warning: GEMINI_API_KEY is not set. Requests to /api/tutor/chat will return HTTP 502 until a valid key is configured."
        );
      }
    });
  } catch (error) {
    console.error("Failed to start server:", error?.message || "StartupError");
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
