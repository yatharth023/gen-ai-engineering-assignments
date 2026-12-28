import express from "express";
import cors from "cors";
import tutorRoutes from "./routes/tutorRoutes.js";
import conversationRoutes from "./routes/conversationRoutes.js";
import defaultConversationService from "./services/conversationService.js";
import { getDatabaseState } from "./config/db.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";

/**
 * Create and configure the Express application.
 * Accepts optional overrides for deterministic automated testing and restart
 * simulations while using MongoDB-backed persistence by default.
 */
export function createApp(options = {}) {
  const app = express();

  app.locals.conversationService =
    options.conversationService || defaultConversationService;
  if (options.llmClient) {
    app.locals.llmClient = options.llmClient;
  }
  if (typeof options.debugTrace === "boolean") {
    app.locals.debugTrace = options.debugTrace;
  }

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      assignment: "week-3-03-persistent-conversation-history",
      storage: "mongodb-mongoose",
      database: getDatabaseState(),
    });
  });

  app.use("/api/tutor", tutorRoutes);
  app.use("/api/conversations", conversationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
