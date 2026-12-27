/**
 * Native JavaScript Map-based conversation memory service.
 *
 * Structure:
 *   Map {
 *     "chat-1" => [
 *       { role: "user", content: "..." },
 *       { role: "assistant", content: "..." }
 *     ],
 *     "chat-2" => [ ... ]
 *   }
 *
 * Important constraints:
 * - No LangChain memory abstractions or external memory libraries.
 * - No database or filesystem persistence; memory clears on process restart.
 * - Callers receive defensive copies so internal Map state cannot be mutated.
 * - conversationId is strictly a partitioning key, not authentication.
 */

export function createMemoryService() {
  const conversations = new Map();

  function getHistory(conversationId) {
    if (!conversations.has(conversationId)) {
      return [];
    }

    const stored = conversations.get(conversationId);
    return stored.map((message) => ({
      role: message.role,
      content: message.content,
    }));
  }

  function addTurn(conversationId, userMessage, assistantMessage) {
    if (
      typeof userMessage !== "string" ||
      userMessage.trim().length === 0 ||
      typeof assistantMessage !== "string" ||
      assistantMessage.trim().length === 0
    ) {
      throw new Error(
        "Both userMessage and assistantMessage must be non-empty strings."
      );
    }

    const existing = conversations.get(conversationId);
    const updatedTurn = [
      { role: "user", content: userMessage },
      { role: "assistant", content: assistantMessage },
    ];

    if (existing) {
      existing.push(...updatedTurn);
    } else {
      conversations.set(conversationId, updatedTurn);
    }
  }

  function clearHistory(conversationId) {
    return conversations.delete(conversationId);
  }

  function hasConversation(conversationId) {
    return conversations.has(conversationId);
  }

  return {
    getHistory,
    addTurn,
    clearHistory,
    hasConversation,
  };
}

const defaultMemoryService = createMemoryService();

export const getHistory = (conversationId) =>
  defaultMemoryService.getHistory(conversationId);

export const addTurn = (conversationId, userMessage, assistantMessage) =>
  defaultMemoryService.addTurn(conversationId, userMessage, assistantMessage);

export const clearHistory = (conversationId) =>
  defaultMemoryService.clearHistory(conversationId);

export const hasConversation = (conversationId) =>
  defaultMemoryService.hasConversation(conversationId);

export default defaultMemoryService;
