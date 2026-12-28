const RAW_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL !== undefined
    ? import.meta.env.VITE_API_BASE_URL
    : "http://localhost:5002";

/**
 * Normalized backend base URL (no trailing slash).
 * Empty string means relative requests (useful with the Vite dev proxy).
 */
export const API_BASE_URL = String(RAW_BASE_URL).trim().replace(/\/+$/, "");

/**
 * Custom error class preserving HTTP status and optional metadata.
 */
export class ChatApiError extends Error {
  constructor(message, { status = null, code = "API_ERROR" } = {}) {
    super(message);
    this.name = "ChatApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Build an absolute or relative endpoint URL from API_BASE_URL.
 */
function buildUrl(path, baseUrl = API_BASE_URL) {
  const normalizedBase = String(baseUrl || "").trim().replace(/\/+$/, "");
  return `${normalizedBase}${path}`;
}

/**
 * Safely parse JSON response body without throwing on malformed/non-JSON bodies.
 */
async function safeParseJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Send a chat message to the Week 3 Assignment 01 backend:
 *   POST /api/tutor/chat
 *
 * Request payload:
 *   { conversationId, prompt }
 *
 * Expected response (HTTP 200):
 *   { conversationId, response }
 *
 * Validates that:
 * - HTTP status is OK
 * - Returned conversationId strictly matches the originating conversationId
 * - Returned response is a non-empty string
 */
export async function sendChatMessage(
  conversationId,
  prompt,
  options = {}
) {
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
      "Network error: unable to reach the AI tutor backend. Confirm the Assignment 01 server is running and try again.",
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
 * Bonus helper: clear a single conversation's server-side Map memory via
 * Assignment 01's DELETE /api/tutor/conversations/:id endpoint.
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
      "Network error: unable to clear server-side conversation memory.",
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
      : `Failed to clear server memory (HTTP ${response.status}).`;

  throw new ChatApiError(serverMessage, {
    status: response.status,
    code: "HTTP_ERROR",
  });
}
