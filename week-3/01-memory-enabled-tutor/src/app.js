import express from "express";
import cors from "cors";
import tutorRoutes from "./routes/tutorRoutes.js";
import defaultMemoryService from "./services/memoryService.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";

/**
 * Create and configure the Express application.
 * Accepts optional overrides for deterministic automated testing and restart
 * simulations (no database required).
 */
export function createApp(options = {}) {
  const app = express();

  app.locals.memoryService = options.memoryService || defaultMemoryService;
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
      assignment: "week-3-01-memory-enabled-tutor",
      storage: "in-memory-map",
    });
  });

  app.use("/api/tutor", tutorRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
