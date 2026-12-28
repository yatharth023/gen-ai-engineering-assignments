import { CONVERSATION_ID_REGEX } from "../models/Conversation.js";

export { CONVERSATION_ID_REGEX };
export const MAX_PROMPT_LENGTH = 10000;

/**
 * Validate that a conversationId is a string matching /^[A-Za-z0-9_-]{1,100}$/.
 * Note: A conversationId is only a history partitioning key, not authentication.
 */
export function validateConversationId(conversationId) {
  if (conversationId === undefined || conversationId === null) {
    return {
      valid: false,
      error: "conversationId is required.",
    };
  }

  if (typeof conversationId !== "string" || conversationId.length === 0) {
    return {
      valid: false,
      error: "conversationId must be a non-empty string.",
    };
  }

  if (!CONVERSATION_ID_REGEX.test(conversationId)) {
    return {
      valid: false,
      error:
        "Invalid conversationId. Use 1-100 characters containing only letters (A-Z, a-z), numbers (0-9), hyphens (-), and underscores (_).",
    };
  }

  return { valid: true, value: conversationId };
}

/**
 * Validate that prompt is a non-empty string after trimming.
 */
export function validatePrompt(prompt) {
  if (prompt === undefined || prompt === null) {
    return {
      valid: false,
      error: "prompt is required.",
    };
  }

  if (typeof prompt !== "string") {
    return {
      valid: false,
      error: "prompt must be a string.",
    };
  }

  const trimmed = prompt.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      error: "prompt must not be empty or whitespace-only.",
    };
  }

  if (prompt.length > MAX_PROMPT_LENGTH) {
    return {
      valid: false,
      error: `prompt must not exceed ${MAX_PROMPT_LENGTH} characters.`,
    };
  }

  return { valid: true, value: trimmed };
}

/**
 * Validate the POST /api/tutor/chat request payload before querying MongoDB
 * or invoking Gemini.
 */
export function validateChatRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      valid: false,
      error: "Request body must be a valid JSON object.",
    };
  }

  const idResult = validateConversationId(body.conversationId);
  if (!idResult.valid) {
    return idResult;
  }

  const promptResult = validatePrompt(body.prompt);
  if (!promptResult.valid) {
    return promptResult;
  }

  return {
    valid: true,
    value: {
      conversationId: idResult.value,
      prompt: promptResult.value,
    },
  };
}
