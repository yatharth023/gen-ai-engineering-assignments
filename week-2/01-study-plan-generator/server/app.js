import express from "express";
import cors from "cors";
import goals from "./routes/goals.js";
import plans from "./routes/plans.js";
import ai from "./routes/ai.js";

export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
  // Allow payloads slightly above the 50,000-character generatedPlan limit so
  // validation rejects oversized plans cleanly with HTTP 400 instead of 413.
  app.use(express.json({ limit: "250kb" }));

  app.get("/", (req, res) => res.json({ message: "StudyPilot API is running" }));
  app.use("/api/goals", goals);
  app.use("/api/plans", plans);
  app.use("/api/ai", ai);

  app.use((req, res) => res.status(404).json({ error: "Route not found" }));

  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Malformed JSON request body" });
    }
    if (err.type === "entity.too.large") {
      return res.status(400).json({ error: "Request body exceeds allowed size limit" });
    }
    if (
      err.name === "ValidationError" ||
      err.name === "CastError" ||
      err.status === 400
    ) {
      return res.status(400).json({ error: err.message });
    }
    console.error("Unhandled Error:", err?.name || "UnknownError");
    return res.status(500).json({ error: "Server error" });
  });

  return app;
}
