import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

let cachedModel = null;

function resolveApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function resolveModelName() {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}

export function getLlm() {
  if (cachedModel) return cachedModel;

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in .env");
  }

  cachedModel = new ChatGoogleGenerativeAI({
    model: resolveModelName(),
    apiKey,
    temperature: 0.7,
    maxRetries: 2,
    maxOutputTokens: 5000,
  });

  return cachedModel;
}

export function resetLlmCache() {
  cachedModel = null;
}

// Keep existing `llm.invoke(...)` interface without crashing at import time
// when tests run without live credentials configured.
export const llm = {
  invoke: (...args) => getLlm().invoke(...args),
};
