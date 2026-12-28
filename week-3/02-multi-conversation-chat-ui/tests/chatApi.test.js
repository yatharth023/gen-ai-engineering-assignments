import { describe, it, expect, vi } from "vitest";
import {
  sendChatMessage,
  clearConversationOnServer,
  ChatApiError,
} from "../src/services/chatApi.js";
import { formatConversationTitle } from "../src/utils/conversationHelpers.js";

describe("chatApi service", () => {
  it("sends POST /api/tutor/chat with exact JSON payload and returns validated data", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        conversationId: id,
        response: "A closure captures variables from its outer scope.",
      }),
    });

    const result = await sendChatMessage(id, "Explain closures", {
      baseUrl: "http://localhost:5002",
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5002/api/tutor/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: id,
          prompt: "Explain closures",
        }),
      }
    );
    expect(result).toEqual({
      conversationId: id,
      response: "A closure captures variables from its outer scope.",
    });
  });

  it("rejects HTTP 502 responses with a clear ChatApiError", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({
        error: "Failed to generate a response from the AI provider.",
      }),
    });

    await expect(
      sendChatMessage(id, "Hello", {
        baseUrl: "http://localhost:5002",
        fetchImpl: fetchMock,
      })
    ).rejects.toMatchObject({
      name: "ChatApiError",
      status: 502,
      message: "Failed to generate a response from the AI provider.",
    });
  });

  it("propagates network failures cleanly", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(
      sendChatMessage(id, "Hello", {
        baseUrl: "http://localhost:5002",
        fetchImpl: fetchMock,
      })
    ).rejects.toMatchObject({
      name: "ChatApiError",
      code: "NETWORK_ERROR",
    });
  });

  it("rejects a response with a mismatched conversationId", async () => {
    const originatingId = "11111111-1111-4111-8111-111111111111";
    const wrongId = "22222222-2222-4222-8222-222222222222";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        conversationId: wrongId,
        response: "Wrong chat reply",
      }),
    });

    await expect(
      sendChatMessage(originatingId, "Hello", {
        baseUrl: "http://localhost:5002",
        fetchImpl: fetchMock,
      })
    ).rejects.toMatchObject({
      name: "ChatApiError",
      code: "CONVERSATION_ID_MISMATCH",
    });
  });

  it("rejects an empty or whitespace-only assistant response", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        conversationId: id,
        response: "   ",
      }),
    });

    await expect(
      sendChatMessage(id, "Hello", {
        baseUrl: "http://localhost:5002",
        fetchImpl: fetchMock,
      })
    ).rejects.toMatchObject({
      name: "ChatApiError",
      code: "EMPTY_RESPONSE",
    });
  });

  it("calls DELETE /api/tutor/conversations/:id on server clear", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      json: async () => {
        throw new Error("No body");
      },
    });

    const result = await clearConversationOnServer(id, {
      baseUrl: "http://localhost:5002",
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:5002/api/tutor/conversations/${id}`,
      { method: "DELETE" }
    );
    expect(result).toEqual({ cleared: true, conversationId: id });
  });

  it("throws ChatApiError when server clear fails", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: "Server error clearing memory" }),
    });

    await expect(
      clearConversationOnServer(id, {
        baseUrl: "http://localhost:5002",
        fetchImpl: fetchMock,
      })
    ).rejects.toBeInstanceOf(ChatApiError);
  });
});

describe("formatConversationTitle", () => {
  it("trims whitespace and collapses inner spaces", () => {
    expect(formatConversationTitle("   Explain   JS   closures  ")).toBe(
      "Explain JS closures"
    );
  });

  it("truncates long titles to 40 characters including ellipsis", () => {
    const longPrompt =
      "I am preparing for senior JavaScript interviews and want to master closures and prototypes";
    const title = formatConversationTitle(longPrompt);
    expect(title.length).toBeLessThanOrEqual(40);
    expect(title.endsWith("…")).toBe(true);
  });

  it("falls back to New Chat for empty strings", () => {
    expect(formatConversationTitle("   ")).toBe("New Chat");
    expect(formatConversationTitle(null)).toBe("New Chat");
  });
});
