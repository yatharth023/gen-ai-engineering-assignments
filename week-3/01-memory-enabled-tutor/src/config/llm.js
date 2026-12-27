import { ChatGoogle } from "@langchain/google";
import { config } from "./env.js";

let cachedModel = null;

/**
 * Return a single cached LangChain ChatGoogle instance configured from
 * environment variables. Initialized lazily so unit tests with mocked clients
 * can import modules without requiring live API credentials.
 */
export function getGeminiModel() {
  if (cachedModel) {
    return cachedModel;
  }

  if (!config.geminiApiKey) {
    throw new Error(
      "Missing GEMINI_API_KEY (or GOOGLE_API_KEY) environment variable."
    );
  }

  cachedModel = new ChatGoogle({
    model: config.geminiModel,
    apiKey: config.geminiApiKey,
    temperature: 0.3,
    maxRetries: 2,
    maxOutputTokens: 2048,
  });

  return cachedModel;
}

export function resetGeminiModelCache() {
  cachedModel = null;
}

/**
 * Reusable Gemini client wrapper used by tutorService and mockable in tests.
 */
export const geminiClient = {
  invoke: (...args) => getGeminiModel().invoke(...args),
};
