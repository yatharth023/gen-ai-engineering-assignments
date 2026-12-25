import { ChatGoogle } from "@langchain/google";
import { TavilySearch } from "@langchain/tavily";

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

/**
 * Create a reusable Gemini chat model instance from environment variables.
 * Never hardcode API keys.
 */
export function createGeminiModel() {
  return new ChatGoogle({
    model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    apiKey: process.env.GOOGLE_API_KEY,
    temperature: 0,
  });
}

/**
 * Create a reusable Tavily web search tool instance from environment variables.
 * Used exclusively for external market research, online prices, and comparisons.
 */
export function createTavilySearchTool() {
  return new TavilySearch({
    maxResults: 5,
    tavilyApiKey: process.env.TAVILY_API_KEY,
    topic: "general",
    searchDepth: "basic",
    includeAnswer: false,
    description:
      "Search the web using Tavily for current external market prices, specifications, and online comparisons. " +
      "Do NOT use this tool for internal store catalogue lookups, store prices, or store stock availability.",
  });
}

// Cached singleton instances reused across requests
let geminiInstance = null;
let tavilyInstance = null;

/**
 * Return the reusable Gemini chat model singleton, initializing it on first use.
 */
export function getGeminiModel() {
  if (!geminiInstance) {
    geminiInstance = createGeminiModel();
  }
  return geminiInstance;
}

/**
 * Return the reusable Tavily search tool singleton, initializing it on first use.
 */
export function getTavilySearchTool() {
  if (!tavilyInstance) {
    tavilyInstance = createTavilySearchTool();
  }
  return tavilyInstance;
}
