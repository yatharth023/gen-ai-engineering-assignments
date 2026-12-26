import "dotenv/config";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { seedDefaultProfiles } from "./utils/seed.js";

const app = createApp();
const port = process.env.PORT || 8007;

try {
  await connectDB();
  await seedDefaultProfiles();
  app.listen(port, () => {
    console.log(`API server listening on http://localhost:${port}`);
  });
} catch (error) {
  console.error("Server startup failed:", error?.name || "StartupError");
  process.exit(1);
}
