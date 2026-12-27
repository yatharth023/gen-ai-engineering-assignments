import {
  AIMessage,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import { config } from "../config/env.js";
import { geminiClient } from "../config/llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../prompts/tutorPrompt.js";
import defaultMemoryService from "./memoryService.js";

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
 * Extract only the final plain text from a LangChain / Gemini response object.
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

/**
 * Build LangChain messages in strict chronological order:
 *   1. SystemMessage (instructions kept separate from history)
 *   2. Previous user/assistant turns for the requested conversationId only
 *   3. Current HumanMessage appended exactly once
 */
export function buildTutorMessages(history, currentPrompt) {
  const messages = [new SystemMessage(TUTOR_SYSTEM_PROMPT)];

  for (const entry of history) {
    if (entry.role === "user") {
      messages.push(new HumanMessage(entry.content));
    } else if (entry.role === "assistant") {
      messages.push(new AIMessage(entry.content));
    }
  }

  messages.push(new HumanMessage(currentPrompt));
  return messages;
}

/**
 * Convert a LangChain message instance to a safe role label for trace logs.
 */
function getMessageRole(message) {
  if (message instanceof SystemMessage) return "system";
  if (message instanceof HumanMessage) return "user";
  if (message instanceof AIMessage) return "assistant";

  if (typeof message?._getType === "function") {
    const type = message._getType();
    if (type === "human") return "user";
    if (type === "ai") return "assistant";
    return type;
  }

  return message?.role || "unknown";
}

/**
 * Build a sanitized trace object containing metadata only (never API keys,
 * environment variables, or raw conversation text).
 */
export function buildSanitizedTrace({
  conversationId,
  historyCount,
  messages,
  currentPrompt,
  historyAppended,
}) {
  const nonSystemMessages = messages.slice(1);
  const lastMessage = nonSystemMessages[nonSystemMessages.length - 1];
  const currentTurnAppendedOnce =
    messages.length === historyCount + 2 &&
    getMessageRole(lastMessage) === "user" &&
    lastMessage.content === currentPrompt;
  const repeatedInHistory = nonSystemMessages
    .slice(0, historyCount)
    .some(
      (msg) => getMessageRole(msg) === "user" && msg.content === currentPrompt
    );

  return {
    conversationId,
    historicalMessageCount: historyCount,
    roleSequence: messages.map(getMessageRole),
    currentPromptAppearsOnce: currentTurnAppendedOnce && !repeatedInHistory,
    currentTurnAppendedOnce,
    historyAppended,
  };
}

function emitTrace(trace, logger = console.info) {
  if (typeof logger === "function") {
    logger("[tutor-trace]", JSON.stringify(trace));
  }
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
 * Execute one tutor chat turn for the given conversationId.
 *
 * Guarantees:
 * - Only history matching conversationId is sent to the model.
 * - Current prompt is not yet stored when assembling model input.
 * - Existing history is untouched if the model fails or returns empty text.
 */
export async function chatWithTutor({
  conversationId,
  prompt,
  llmClient,
  memoryService = defaultMemoryService,
  debugTrace = config.debugTrace,
  traceLogger = console.info,
}) {
  const model = llmClient || geminiClient;
  const history = memoryService.getHistory(conversationId);
  const messages = buildTutorMessages(history, prompt);

  let result;
  try {
    result = await invokeWithTimeout(model, messages, config.llmTimeoutMs);
  } catch (error) {
    // Log only non-sensitive metadata; never log keys, prompts, or raw errors.
    console.error(
      "AI tutor invocation failed:",
      error?.name || "ProviderError"
    );

    if (debugTrace) {
      emitTrace(
        buildSanitizedTrace({
          conversationId,
          historyCount: history.length,
          messages,
          currentPrompt: prompt,
          historyAppended: false,
        }),
        traceLogger
      );
    }

    throw new AIServiceError(
      "Failed to generate a response from the AI provider.",
      502
    );
  }

  const responseText = extractTextFromAIResponse(result);
  if (!responseText) {
    if (debugTrace) {
      emitTrace(
        buildSanitizedTrace({
          conversationId,
          historyCount: history.length,
          messages,
          currentPrompt: prompt,
          historyAppended: false,
        }),
        traceLogger
      );
    }

    throw new AIServiceError(
      "AI provider returned an empty response.",
      502
    );
  }

  // Persist the turn only after a successful, non-empty model response.
  memoryService.addTurn(conversationId, prompt, responseText);

  if (debugTrace) {
    emitTrace(
      buildSanitizedTrace({
        conversationId,
        historyCount: history.length,
        messages,
        currentPrompt: prompt,
        historyAppended: true,
      }),
      traceLogger
    );
  }

  return {
    conversationId,
    response: responseText,
  };
}

/**
 * Remove stored history for a single conversation ID (safe and idempotent).
 */
export function clearConversation(
  conversationId,
  memoryService = defaultMemoryService
) {
  return memoryService.clearHistory(conversationId);
}
