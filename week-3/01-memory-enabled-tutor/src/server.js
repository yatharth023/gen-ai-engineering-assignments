import { config } from "./config/env.js";
import { createApp } from "./app.js";

const app = createApp();

app.listen(config.port, () => {
  console.log(
    `Memory-Enabled Coding Tutor listening on http://localhost:${config.port}`
  );
  console.log(
    `Memory mode: native JavaScript Map (in-memory only; clears on restart)`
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
