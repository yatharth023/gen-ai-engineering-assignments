import "dotenv/config";
import express from "express";
import shoppingRouter from "./routes/shopping.js";

export function createApp({ router = shoppingRouter } = {}) {
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", service: "ai-shopping-advisor" });
  });

  app.use("/shopping", router);

  // Handle malformed JSON bodies cleanly without leaking stack traces
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({
        error: "Invalid JSON request body.",
      });
    }
    return res.status(500).json({
      error: "Internal server error.",
    });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, (err) => {
    if (err) {
      if (err.code === "EADDRINUSE") {
        console.error(
          `Error: Port ${port} is already in use. Stop the process using port ${port} or set a different PORT in .env.`
        );
      } else {
        console.error(`Error starting server on port ${port}: ${err.message}`);
      }
      process.exit(1);
    }

    console.log(`AI Shopping Advisor server running on http://localhost:${port}`);
    console.log(`POST http://localhost:${port}/shopping/chat`);
  });
}
