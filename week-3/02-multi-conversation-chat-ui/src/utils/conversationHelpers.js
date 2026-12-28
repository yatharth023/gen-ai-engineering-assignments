export const DEFAULT_CONVERSATION_TITLE = "New Chat";
export const MAX_TITLE_LENGTH = 40;

/**
 * Generate a unique identifier using the browser's native crypto.randomUUID().
 * Must only be invoked inside lazy state initializers or event handlers,
 * never during render.
 */
export function generateUUID() {
  if (
    typeof crypto === "undefined" ||
    typeof crypto.randomUUID !== "function"
  ) {
    throw new Error(
      "crypto.randomUUID() is not available in this browser environment."
    );
  }
  return crypto.randomUUID();
}

/**
 * Create a new empty conversation record with a fresh UUID and timestamp.
 */
export function createConversation() {
  return {
    id: generateUUID(),
    title: DEFAULT_CONVERSATION_TITLE,
    hasGeneratedTitle: false,
    messages: [],
    createdAt: new Date().toISOString(),
  };
}

/**
 * Create a message entry with a unique ID, role, content, and timestamp.
 */
export function createMessage(role, content) {
  return {
    id: generateUUID(),
    role,
    content,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Derive a concise conversation title from the first user message.
 * Collapses whitespace, trims, limits to MAX_TITLE_LENGTH characters,
 * and falls back to DEFAULT_CONVERSATION_TITLE if empty.
 */
export function formatConversationTitle(prompt) {
  if (typeof prompt !== "string") {
    return DEFAULT_CONVERSATION_TITLE;
  }

  const normalized = prompt.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return DEFAULT_CONVERSATION_TITLE;
  }

  if (normalized.length <= MAX_TITLE_LENGTH) {
    return normalized;
  }

  return `${normalized.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

/**
 * Format an ISO timestamp into a short local time string for display.
 */
export function formatTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
