import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

let cachedModel = null;

function resolveApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function resolveModelName() {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}

/**
 * Return a single cached LangChain ChatGoogleGenerativeAI instance configured
 * from environment variables. Initialized lazily so tests without live keys
 * can import modules safely.
 */
export function getGeminiModel() {
  if (cachedModel) {
    return cachedModel;
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable");
  }

  cachedModel = new ChatGoogleGenerativeAI({
    model: resolveModelName(),
    apiKey,
    temperature: 0.5,
    maxRetries: 2,
    maxOutputTokens: 4096,
  });

  return cachedModel;
}

export function resetGeminiModelCache() {
  cachedModel = null;
}

/**
 * Reusable Gemini client wrapper used by AI services and mockable in tests.
 */
export const geminiClient = {
  invoke: (...args) => getGeminiModel().invoke(...args),
};
