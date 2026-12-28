export const DEFAULT_CONVERSATION_TITLE = "New Chat";
export const MAX_TITLE_LENGTH = 100;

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
 * Create a new unsaved empty conversation draft with a fresh UUID.
 * It becomes persisted in MongoDB only after its first successful turn.
 */
export function createConversation() {
  return {
    id: generateUUID(),
    title: DEFAULT_CONVERSATION_TITLE,
    hasGeneratedTitle: false,
    isPersisted: false,
    hasLoadedMessages: true,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Create a message entry for UI rendering.
 */
export function createMessage(role, content, id) {
  return {
    id: id || generateUUID(),
    role,
    content,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Derive a conversation title from the first user prompt (trimmed, max 100 chars)
 * matching the backend Conversation model rule.
 */
export function formatConversationTitle(prompt) {
  if (typeof prompt !== "string") {
    return DEFAULT_CONVERSATION_TITLE;
  }

  const trimmed = prompt.trim();
  if (!trimmed) {
    return DEFAULT_CONVERSATION_TITLE;
  }

  return trimmed.slice(0, MAX_TITLE_LENGTH);
}

/**
 * Format an ISO timestamp into a concise readable label.
 */
export function formatTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}
