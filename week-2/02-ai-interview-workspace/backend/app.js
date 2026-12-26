import express from "express";
import cors from "cors";
import profileRoutes from "./routes/profileRoutes.js";
import practiceRoutes from "./routes/practiceRoutes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

function getAllowedOrigins() {
  const raw = process.env.CLIENT_ORIGIN || "http://localhost:5173";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        if (
          process.env.NODE_ENV !== "production" &&
          /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
    })
  );
  app.use(express.json({ limit: "200kb" }));

  app.get("/", (req, res) => {
    res.json({
      message: "AI Interview Preparation Workspace API is running",
    });
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/profiles", profileRoutes);
  app.use("/api/practice", practiceRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
