import { config } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";

async function startServer() {
  try {
    await connectDB();
    console.log("Connected to MongoDB.");

    const app = createApp();
    app.listen(config.port, () => {
      console.log(`Server listening on http://localhost:${config.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
