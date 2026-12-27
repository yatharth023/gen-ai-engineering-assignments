import express from "express";
import cors from "cors";
import rubricRoutes from "./routes/rubricRoutes.js";
import submissionRoutes from "./routes/submissionRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";

/**
 * Create and configure the Express application.
 * Accepts optional llmClient override for deterministic automated testing.
 */
export function createApp(options = {}) {
  const app = express();

  if (options.llmClient) {
    app.locals.llmClient = options.llmClient;
  }

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use("/api/rubrics", rubricRoutes);
  app.use("/api/submissions", submissionRoutes);
  app.use("/api/reviews", reviewRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
