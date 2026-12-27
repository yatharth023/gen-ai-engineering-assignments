import { config } from "../config/env.js";
import { geminiClient } from "../config/gemini.js";
import {
  REVIEWER_SYSTEM_PROMPT,
  buildReviewerUserPrompt,
} from "../prompts/reviewerPrompt.js";

/**
 * Error thrown when the AI provider fails, times out, or returns empty output.
 */
export class AIServiceError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "AIServiceError";
    this.statusCode = statusCode;
  }
}

/**
 * Extract only the final plain text from a LangChain response object.
 */
export function extractTextFromAIResponse(result) {
  if (!result) {
    return "";
  }

  if (typeof result === "string") {
    return result.trim();
  }

  if (typeof result.text === "string" && result.text.trim()) {
    return result.text.trim();
  }

  if (typeof result.content === "string") {
    return result.content.trim();
  }

  if (Array.isArray(result.content)) {
    return result.content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (part && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join("")
      .trim();
  }

  return "";
}

function invokeWithTimeout(model, messages, timeoutMs) {
  if (!timeoutMs || timeoutMs <= 0) {
    return model.invoke(messages);
  }

  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error("AI provider request timed out."));
    }, timeoutMs);
  });

  return Promise.race([model.invoke(messages), timeoutPromise]).finally(() => {
    clearTimeout(timerId);
  });
}

/**
 * Generate a criterion-by-criterion plain-text draft review from a verified
 * Rubric and Submission. Never persists or approves reviews itself.
 */
export async function generateDraftReview({ rubric, submission, llmClient }) {
  const model = llmClient || geminiClient;

  const messages = [
    {
      role: "system",
      content: REVIEWER_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: buildReviewerUserPrompt({ rubric, submission }),
    },
  ];

  let result;
  try {
    result = await invokeWithTimeout(model, messages, config.llmTimeoutMs);
  } catch (error) {
    // Log only non-sensitive error metadata; never log API keys or secrets.
    console.error(
      "AI draft review generation failed:",
      error?.name || "ProviderError"
    );
    throw new AIServiceError(
      "Failed to generate draft review from the AI provider.",
      502
    );
  }

  const draftFeedback = extractTextFromAIResponse(result);
  if (!draftFeedback) {
    throw new AIServiceError(
      "AI provider returned empty output while generating draft review.",
      502
    );
  }

  return draftFeedback;
}
