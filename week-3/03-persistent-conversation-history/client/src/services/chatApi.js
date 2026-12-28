const RAW_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL !== undefined
    ? import.meta.env.VITE_API_BASE_URL
    : "http://localhost:5002";

export const API_BASE_URL = String(RAW_BASE_URL).trim().replace(/\/+$/, "");

export class ChatApiError extends Error {
  constructor(message, { status = null, code = "API_ERROR" } = {}) {
    super(message);
    this.name = "ChatApiError";
    this.status = status;
    this.code = code;
  }
}

function buildUrl(path, baseUrl = API_BASE_URL) {
  const normalizedBase = String(baseUrl || "").trim().replace(/\/+$/, "");
  return `${normalizedBase}${path}`;
}

async function safeParseJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Fetch saved conversation metadata from MongoDB:
 *   GET /api/conversations
 * Returns [{ id, title, updatedAt }, ...] ordered newest-first.
 */
export async function fetchConversations(options = {}) {
  const { baseUrl = API_BASE_URL, fetchImpl = fetch, signal } = options;

  let response;
  try {
    response = await fetchImpl(buildUrl("/api/conversations", baseUrl), {
      method: "GET",
      signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw err;
    }
    throw new ChatApiError(
      "Unable to load saved conversations. Confirm the Assignment 03 backend and MongoDB are running.",
      { code: "NETWORK_ERROR" }
    );
  }

  const data = await safeParseJson(response);

  if (!response.ok) {
    const serverMessage =
      data && typeof data.error === "string" && data.error.trim()
        ? data.error.trim()
        : `Failed to load conversations (HTTP ${response.status}).`;

    throw new ChatApiError(serverMessage, {
      status: response.status,
      code: "HTTP_ERROR",
    });
  }

  if (!Array.isArray(data)) {
    throw new ChatApiError("Received invalid conversation list format.", {
      status: response.status,
      code: "INVALID_RESPONSE",
    });
  }

  return data.map((item) => ({
    id: item.id,
    title: item.title,
    updatedAt: item.updatedAt,
  }));
}

/**
 * Fetch persisted messages for one conversation from MongoDB:
 *   GET /api/conversations/:id/messages
 * Returns { conversationId, messages: [{ role, content }, ...] }.
 */
export async function fetchConversationMessages(conversationId, options = {}) {
  const { baseUrl = API_BASE_URL, fetchImpl = fetch, signal } = options;

  if (typeof conversationId !== "string" || !conversationId.trim()) {
    throw new ChatApiError("A valid conversation ID is required.", {
      code: "INVALID_REQUEST",
    });
  }

  let response;
  try {
    response = await fetchImpl(
      buildUrl(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
        baseUrl
      ),
      {
        method: "GET",
        signal,
      }
    );
  } catch (err) {
    if (err?.name === "AbortError") {
      throw err;
    }
    throw new ChatApiError(
      "Unable to load conversation messages. Please check your connection and try again.",
      { code: "NETWORK_ERROR" }
    );
  }

  const data = await safeParseJson(response);

  if (!response.ok) {
    const serverMessage =
      data && typeof data.error === "string" && data.error.trim()
        ? data.error.trim()
        : `Failed to load conversation messages (HTTP ${response.status}).`;

    throw new ChatApiError(serverMessage, {
      status: response.status,
      code: "HTTP_ERROR",
    });
  }

  if (
    !data ||
    typeof data !== "object" ||
    data.conversationId !== conversationId ||
    !Array.isArray(data.messages)
  ) {
    throw new ChatApiError(
      "Received invalid conversation history format from the backend.",
      { status: response.status, code: "INVALID_RESPONSE" }
    );
  }

  return {
    conversationId: data.conversationId,
    messages: data.messages.map((message) => ({
      role: message.role,
      content: message.content,
    })),
  };
}

/**
 * Send a chat turn to POST /api/tutor/chat.
 */
export async function sendChatMessage(conversationId, prompt, options = {}) {
  const { baseUrl = API_BASE_URL, fetchImpl = fetch } = options;

  if (typeof conversationId !== "string" || !conversationId.trim()) {
    throw new ChatApiError("A valid conversation ID is required.", {
      code: "INVALID_REQUEST",
    });
  }

  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new ChatApiError("Please enter a non-empty message.", {
      code: "INVALID_REQUEST",
    });
  }

  let response;
  try {
    response = await fetchImpl(buildUrl("/api/tutor/chat", baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        conversationId,
        prompt,
      }),
    });
  } catch {
    throw new ChatApiError(
      "Network error: unable to reach the AI tutor backend. Confirm the Assignment 03 server is running and try again.",
      { code: "NETWORK_ERROR" }
    );
  }

  const data = await safeParseJson(response);

  if (!response.ok) {
    const serverMessage =
      data && typeof data.error === "string" && data.error.trim()
        ? data.error.trim()
        : null;

    const fallback =
      response.status === 502
        ? "The AI tutor service failed to generate a response (HTTP 502). Please try again."
        : response.status === 500
          ? "Database error: failed to persist conversation history (HTTP 500)."
          : `Request failed with HTTP ${response.status}.`;

    throw new ChatApiError(serverMessage || fallback, {
      status: response.status,
      code: "HTTP_ERROR",
    });
  }

  if (!data || typeof data !== "object") {
    throw new ChatApiError(
      "Received an invalid response format from the backend.",
      { status: response.status, code: "INVALID_RESPONSE" }
    );
  }

  if (
    typeof data.conversationId !== "string" ||
    data.conversationId !== conversationId
  ) {
    throw new ChatApiError(
      "Response rejected: backend returned a mismatched conversation ID.",
      { status: response.status, code: "CONVERSATION_ID_MISMATCH" }
    );
  }

  if (typeof data.response !== "string" || data.response.trim().length === 0) {
    throw new ChatApiError(
      "Response rejected: backend returned an empty assistant reply.",
      { status: response.status, code: "EMPTY_RESPONSE" }
    );
  }

  return {
    conversationId: data.conversationId,
    response: data.response,
  };
}

/**
 * Delete a persisted conversation and its messages from MongoDB:
 *   DELETE /api/tutor/conversations/:id
 */
export async function clearConversationOnServer(conversationId, options = {}) {
  const { baseUrl = API_BASE_URL, fetchImpl = fetch } = options;

  if (typeof conversationId !== "string" || !conversationId.trim()) {
    throw new ChatApiError("A valid conversation ID is required.", {
      code: "INVALID_REQUEST",
    });
  }

  let response;
  try {
    response = await fetchImpl(
      buildUrl(
        `/api/tutor/conversations/${encodeURIComponent(conversationId)}`,
        baseUrl
      ),
      {
        method: "DELETE",
      }
    );
  } catch {
    throw new ChatApiError(
      "Network error: unable to delete conversation from MongoDB.",
      { code: "NETWORK_ERROR" }
    );
  }

  if (response.status === 204 || response.ok) {
    return { cleared: true, conversationId };
  }

  const data = await safeParseJson(response);
  const serverMessage =
    data && typeof data.error === "string" && data.error.trim()
      ? data.error.trim()
      : `Failed to delete conversation (HTTP ${response.status}).`;

  throw new ChatApiError(serverMessage, {
    status: response.status,
    code: "HTTP_ERROR",
  });
}
