import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import path from "node:path";
import ChatApp from "../src/components/ChatApp.jsx";
import * as chatApi from "../src/services/chatApi.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function getActiveUuid() {
  return screen.getByTestId("active-conversation-id").textContent.trim();
}

describe("ChatApp — Week 3 Assignment 02", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage?.clear?.();
    window.sessionStorage?.clear?.();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. initial load creates exactly one empty conversation with a valid UUID", () => {
    render(<ChatApp />);

    const uuid = getActiveUuid();
    expect(uuid).toMatch(UUID_REGEX);

    const sidebar = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    const items = within(sidebar).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(screen.getByText(/start a focused study conversation/i)).toBeInTheDocument();
  });

  it("2 & 4. clicking New Chat generates a different UUID and starts with an empty transcript", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "sendChatMessage").mockImplementation(
      async (conversationId) => ({
        conversationId,
        response: "Closures retain outer scope variables.",
      })
    );

    render(<ChatApp />);
    const firstId = getActiveUuid();

    const input = screen.getByLabelText(/message/i);
    await user.type(input, "Explain closures");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Closures retain outer scope variables.");

    await user.click(screen.getByRole("button", { name: /new chat/i }));
    const secondId = getActiveUuid();

    expect(secondId).toMatch(UUID_REGEX);
    expect(secondId).not.toBe(firstId);
    expect(screen.getByText(/start a focused study conversation/i)).toBeInTheDocument();
    expect(
      screen.queryByText("Closures retain outer scope variables.")
    ).not.toBeInTheDocument();
  });

  it("3 & 7. two messages in the same conversation reuse the exact same UUID and keep title from first message", async () => {
    const user = userEvent.setup();
    const sendSpy = vi
      .spyOn(chatApi, "sendChatMessage")
      .mockImplementation(async (conversationId, prompt) => ({
        conversationId,
        response: `Reply to: ${prompt}`,
      }));

    render(<ChatApp />);
    const chatId = getActiveUuid();
    const input = screen.getByLabelText(/message/i);

    await user.type(input, "Explain JavaScript closures");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Reply to: Explain JavaScript closures");

    await user.type(input, "Can you simplify that?");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Reply to: Can you simplify that?");

    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy).toHaveBeenNthCalledWith(
      1,
      chatId,
      "Explain JavaScript closures"
    );
    expect(sendSpy).toHaveBeenNthCalledWith(
      2,
      chatId,
      "Can you simplify that?"
    );

    // Title must remain derived from the first message, not overwritten.
    expect(
      screen.getByRole("heading", { name: "Explain JavaScript closures" })
    ).toBeInTheDocument();
  });

  it("5 & 6. switching conversations restores the correct transcript without mixing messages or calling the backend", async () => {
    const user = userEvent.setup();
    const sendSpy = vi
      .spyOn(chatApi, "sendChatMessage")
      .mockImplementation(async (conversationId, prompt) => ({
        conversationId,
        response: `Answer for ${prompt}`,
      }));

    render(<ChatApp />);
    const chatAId = getActiveUuid();

    // Chat A
    await user.type(
      screen.getByLabelText(/message/i),
      "JavaScript closures topic"
    );
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Answer for JavaScript closures topic");

    // Chat B
    await user.click(screen.getByRole("button", { name: /new chat/i }));
    const chatBId = getActiveUuid();
    expect(chatBId).not.toBe(chatAId);

    await user.type(screen.getByLabelText(/message/i), "React components topic");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Answer for React components topic");

    // Chat B does not contain Chat A's messages.
    expect(
      screen.queryByText("Answer for JavaScript closures topic")
    ).not.toBeInTheDocument();

    // Switch back to Chat A: must NOT call backend.
    const callsBeforeSwitch = sendSpy.mock.calls.length;
    const sidebar = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    await user.click(
      within(sidebar).getByRole("button", {
        name: /^javascript closures topic\b/i,
      })
    );

    expect(sendSpy).toHaveBeenCalledTimes(callsBeforeSwitch);
    expect(getActiveUuid()).toBe(chatAId);
    expect(
      screen.getByText("Answer for JavaScript closures topic")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Answer for React components topic")
    ).not.toBeInTheDocument();
  });

  it("8. routes a delayed response strictly to the originating conversation after switching chats", async () => {
    const user = userEvent.setup();
    const deferredA = createDeferred();

    vi.spyOn(chatApi, "sendChatMessage").mockImplementationOnce(
      () => deferredA.promise
    );

    render(<ChatApp />);
    const chatAId = getActiveUuid();

    await user.type(
      screen.getByLabelText(/message/i),
      "Prompt from Chat A"
    );
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    // While Chat A is pending, send button is disabled in Chat A.
    expect(screen.getByRole("button", { name: /sending/i })).toBeDisabled();

    // Create/switch to Chat B while Chat A's request is still in flight.
    await user.click(screen.getByRole("button", { name: /new chat/i }));
    const chatBId = getActiveUuid();
    expect(chatBId).not.toBe(chatAId);

    // Chat B is NOT blocked or showing Chat A's loading indicator.
    expect(screen.queryByText(/thinking/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/message/i)).not.toBeDisabled();

    // Now resolve Chat A's delayed response while Chat B is active.
    deferredA.resolve({
      conversationId: chatAId,
      response: "Delayed reply meant ONLY for Chat A",
    });

    // Must NOT appear in Chat B.
    await waitFor(() => {
      expect(
        screen.queryByText("Delayed reply meant ONLY for Chat A")
      ).not.toBeInTheDocument();
    });

    // Switch back to Chat A — delayed reply MUST be present there and loading cleared.
    const sidebar = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    await user.click(
      within(sidebar).getByRole("button", { name: /^prompt from chat a\b/i })
    );

    expect(
      await screen.findByText("Delayed reply meant ONLY for Chat A")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^send$/i })).toBeInTheDocument();
  });

  it("9. empty or whitespace-only prompt does not call the backend or add messages", async () => {
    const user = userEvent.setup();
    const sendSpy = vi.spyOn(chatApi, "sendChatMessage");

    render(<ChatApp />);
    const input = screen.getByLabelText(/message/i);
    await user.type(input, "     ");

    expect(screen.getByRole("button", { name: /^send$/i })).toBeDisabled();
    await user.keyboard("{Enter}");

    expect(sendSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/start a focused study conversation/i)).toBeInTheDocument();
    expect(input).toHaveValue("     ");
  });

  it("10 & 13. HTTP 502 displays error scoped to originating chat, creates no fake assistant reply, keeps user message, and clears loading", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "sendChatMessage").mockRejectedValueOnce(
      new chatApi.ChatApiError(
        "Failed to generate a response from the AI provider.",
        { status: 502, code: "HTTP_ERROR" }
      )
    );

    render(<ChatApp />);
    const input = screen.getByLabelText(/message/i);

    await user.type(input, "Explain recursion");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /failed to generate a response/i
    );

    // User message preserved; zero assistant messages created.
    const log = screen.getByRole("log");
    expect(within(log).getByText("Explain recursion")).toBeInTheDocument();
    expect(log.querySelectorAll('[data-role="assistant"]')).toHaveLength(0);

    // Loading state cleared so user can retry.
    expect(screen.getByLabelText(/message/i)).not.toBeDisabled();

    // Error stays isolated to the originating chat when switching to a new chat.
    await user.click(screen.getByRole("button", { name: /new chat/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("11. network failure displays a useful error without breaking prior messages", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "sendChatMessage")
      .mockImplementationOnce(async (conversationId) => ({
        conversationId,
        response: "Previous successful reply.",
      }))
      .mockRejectedValueOnce(
        new chatApi.ChatApiError(
          "Network error: unable to reach the AI tutor backend.",
          { code: "NETWORK_ERROR" }
        )
      );

    render(<ChatApp />);
    const input = screen.getByLabelText(/message/i);

    await user.type(input, "First message");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Previous successful reply.");

    await user.type(input, "Second message that fails");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/network error/i);
    expect(screen.getByText("Previous successful reply.")).toBeInTheDocument();
    expect(screen.getByText("Second message that fails")).toBeInTheDocument();
    const log = screen.getByRole("log");
    expect(log.querySelectorAll('[data-role="assistant"]')).toHaveLength(1);
  });

  it("12. mismatched conversationId in response is rejected and never inserted", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "sendChatMessage").mockResolvedValueOnce({
      conversationId: "99999999-9999-4999-8999-999999999999",
      response: "Leaked reply from another chat",
    });

    render(<ChatApp />);
    await user.type(screen.getByLabelText(/message/i), "Test mismatch");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /mismatched conversation/i
    );
    expect(
      screen.queryByText("Leaked reply from another chat")
    ).not.toBeInTheDocument();
  });

  it("14. refreshing (unmounting and remounting) clears local chat history and generates a fresh UUID", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "sendChatMessage").mockImplementation(
      async (conversationId) => ({
        conversationId,
        response: "Ephemeral answer",
      })
    );

    const { unmount } = render(<ChatApp />);
    const idBeforeRefresh = getActiveUuid();

    await user.type(screen.getByLabelText(/message/i), "Remember me?");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Ephemeral answer");

    await user.click(screen.getByRole("button", { name: /new chat/i }));
    const sidebarBefore = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    expect(within(sidebarBefore).getAllByRole("listitem")).toHaveLength(2);

    // Simulate page refresh.
    unmount();
    render(<ChatApp />);

    const idAfterRefresh = getActiveUuid();
    expect(idAfterRefresh).toMatch(UUID_REGEX);
    expect(idAfterRefresh).not.toBe(idBeforeRefresh);
    expect(screen.queryByText("Remember me?")).not.toBeInTheDocument();
    expect(screen.queryByText("Ephemeral answer")).not.toBeInTheDocument();
    const sidebarAfter = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    expect(within(sidebarAfter).getAllByRole("listitem")).toHaveLength(1);
  });

  it("15. does not use browser storage or MongoDB persistence", async () => {
    const localSetSpy =
      typeof Storage !== "undefined"
        ? vi.spyOn(Storage.prototype, "setItem")
        : null;
    render(<ChatApp />);
    if (localSetSpy) {
      expect(localSetSpy).not.toHaveBeenCalled();
    }
    if (window.localStorage) {
      expect(window.localStorage.length).toBe(0);
    }
    if (window.sessionStorage) {
      expect(window.sessionStorage.length).toBe(0);
    }

    // Verify source files contain no persistence APIs.
    const srcDir = path.resolve(import.meta.dirname, "../src");
    const files = [];
    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|jsx)$/.test(entry.name)) files.push(full);
      }
    }
    walk(srcDir);

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/\blocalStorage\b/);
      expect(content).not.toMatch(/\bsessionStorage\b/);
      expect(content).not.toMatch(/\bindexedDB\b/i);
      expect(content).not.toMatch(/\bmongodb\b/i);
      expect(content).not.toMatch(/\bmongoose\b/i);
    }
  });

  it("bonus: local-only deletion removes only the target conversation and handles deleting the last chat", async () => {
    const user = userEvent.setup();
    const clearSpy = vi.spyOn(chatApi, "clearConversationOnServer");
    vi.spyOn(chatApi, "sendChatMessage").mockImplementation(
      async (conversationId, prompt) => ({
        conversationId,
        response: `Reply: ${prompt}`,
      })
    );

    render(<ChatApp />);
    await user.type(screen.getByLabelText(/message/i), "Keep me");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Reply: Keep me");

    await user.click(screen.getByRole("button", { name: /new chat/i }));
    await user.type(screen.getByLabelText(/message/i), "Delete me");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Reply: Delete me");

    await user.click(
      screen.getByRole("button", { name: /delete conversation delete me/i })
    );

    // Local-only delete does NOT call the server.
    expect(clearSpy).not.toHaveBeenCalled();
    expect(screen.queryByText("Reply: Delete me")).not.toBeInTheDocument();
    expect(screen.getByText("Reply: Keep me")).toBeInTheDocument();

    // Deleting the remaining conversation creates a fresh empty one.
    await user.click(
      screen.getByRole("button", { name: /delete conversation keep me/i })
    );
    expect(getActiveUuid()).toMatch(UUID_REGEX);
    expect(screen.getByText(/start a focused study conversation/i)).toBeInTheDocument();
  });

  it("bonus: Clear server memory calls DELETE endpoint and keeps local messages if server deletion fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "sendChatMessage").mockImplementation(
      async (conversationId) => ({
        conversationId,
        response: "Saved on server",
      })
    );
    const clearSpy = vi
      .spyOn(chatApi, "clearConversationOnServer")
      .mockRejectedValueOnce(
        new chatApi.ChatApiError("Server failed to clear memory.", { status: 500 })
      )
      .mockResolvedValueOnce({ cleared: true });

    render(<ChatApp />);
    const chatId = getActiveUuid();

    await user.type(screen.getByLabelText(/message/i), "Hello tutor");
    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await screen.findByText("Saved on server");

    // First attempt fails -> local messages preserved, error shown.
    await user.click(
      screen.getByRole("button", { name: /clear server memory/i })
    );
    expect(clearSpy).toHaveBeenCalledWith(chatId);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /server failed to clear memory/i
    );
    expect(screen.getByText("Saved on server")).toBeInTheDocument();

    // Second attempt succeeds -> local transcript cleared and notice displayed.
    await user.click(
      screen.getByRole("button", { name: /clear server memory/i })
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /cleared server-side map memory/i
    );
    expect(screen.queryByText("Saved on server")).not.toBeInTheDocument();
  });
});
