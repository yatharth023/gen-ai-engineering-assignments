import "dotenv/config";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";

const app = createApp();
const port = process.env.PORT || 8006;

try {
  await connectDB();
  app.listen(port, () => console.log("API listening on", port));
} catch (err) {
  console.error("Database startup failed:", err.name);
  process.exit(1);
}
