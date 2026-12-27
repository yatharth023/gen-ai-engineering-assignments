import "dotenv/config";

export const config = {
  port: Number(process.env.PORT) || 5002,
  geminiApiKey:
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    "",
  geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
  llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 45000,
  debugTrace: process.env.DEBUG_TRACE?.trim().toLowerCase() === "true",
};
