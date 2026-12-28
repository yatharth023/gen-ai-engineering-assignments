import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import path from "node:path";
import ChatApp from "../src/components/ChatApp.jsx";
import * as chatApi from "../src/services/chatApi.js";

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("ChatApp — Week 3 Assignment 03 (Persistent History UI)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage?.clear?.();
    window.sessionStorage?.clear?.();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches GET /api/conversations on load and shows empty state when no conversations exist", async () => {
    vi.spyOn(chatApi, "fetchConversations").mockResolvedValue([]);

    render(<ChatApp />);

    expect(chatApi.fetchConversations).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(/no saved conversations in mongodb yet/i)
    ).toBeInTheDocument();
  });

  it("renders saved conversations, reopens one via GET /api/conversations/:id/messages, and lets user continue chatting with same ID", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "fetchConversations").mockResolvedValue([
      {
        id: "chat-closures",
        title: "Explain JavaScript closures.",
        updatedAt: "2026-12-28T10:00:00.000Z",
      },
      {
        id: "chat-hooks",
        title: "Explain React hooks.",
        updatedAt: "2026-12-28T09:00:00.000Z",
      },
    ]);

    vi.spyOn(chatApi, "fetchConversationMessages").mockResolvedValue({
      conversationId: "chat-closures",
      messages: [
        { role: "user", content: "Explain JavaScript closures." },
        {
          role: "assistant",
          content: "A closure captures variables from its lexical scope.",
        },
      ],
    });

    vi.spyOn(chatApi, "sendChatMessage").mockResolvedValue({
      conversationId: "chat-closures",
      response: "Here is a counter closure example.",
    });

    render(<ChatApp />);

    const sidebar = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    const chatTitle = await within(sidebar).findByText(
      "Explain JavaScript closures."
    );
    await user.click(chatTitle.closest("button"));

    expect(chatApi.fetchConversationMessages).toHaveBeenCalledWith(
      "chat-closures",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(
      await screen.findByText(
        "A closure captures variables from its lexical scope."
      )
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/message/i);
    await user.type(input, "Give me an example.");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    await screen.findByText("Here is a counter closure example.");
    expect(chatApi.sendChatMessage).toHaveBeenCalledWith(
      "chat-closures",
      "Give me an example."
    );
    // Refreshes sidebar metadata after a successful turn
    await waitFor(() => {
      expect(chatApi.fetchConversations.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
  });

  it("ignores stale GET /api/conversations/:id/messages responses when switching rapidly", async () => {
    const user = userEvent.setup();
    const firstDeferred = createDeferred();
    const secondDeferred = createDeferred();

    vi.spyOn(chatApi, "fetchConversations").mockResolvedValue([
      {
        id: "chat-1",
        title: "First Saved Chat",
        updatedAt: "2026-12-28T10:00:00.000Z",
      },
      {
        id: "chat-2",
        title: "Second Saved Chat",
        updatedAt: "2026-12-28T09:00:00.000Z",
      },
    ]);

    vi.spyOn(chatApi, "fetchConversationMessages").mockImplementation((id) => {
      if (id === "chat-1") return firstDeferred.promise;
      return secondDeferred.promise;
    });

    render(<ChatApp />);

    const sidebar = screen.getByRole("complementary", {
      name: /conversation list/i,
    });
    const chat1Title = await within(sidebar).findByText("First Saved Chat");
    const chat2Title = await within(sidebar).findByText("Second Saved Chat");

    await user.click(chat1Title.closest("button"));
    await user.click(chat2Title.closest("button"));

    // Second chat resolves first
    secondDeferred.resolve({
      conversationId: "chat-2",
      messages: [{ role: "assistant", content: "Reply from chat 2" }],
    });
    await screen.findByText("Reply from chat 2");

    // Stale first chat resolves later — must NOT overwrite chat 2!
    firstDeferred.resolve({
      conversationId: "chat-1",
      messages: [{ role: "assistant", content: "STALE reply from chat 1" }],
    });

    await waitFor(() => {
      expect(screen.getByText("Reply from chat 2")).toBeInTheDocument();
      expect(
        screen.queryByText("STALE reply from chat 1")
      ).not.toBeInTheDocument();
    });
  });

  it("handles GET /api/conversations failure gracefully with a retry option", async () => {
    const user = userEvent.setup();
    vi.spyOn(chatApi, "fetchConversations")
      .mockRejectedValueOnce(new Error("Backend unavailable"))
      .mockResolvedValueOnce([]);

    render(<ChatApp />);

    expect(await screen.findByText("Backend unavailable")).toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: /retry/i });
    await user.click(retryBtn);

    expect(
      await screen.findByText(/no saved conversations in mongodb yet/i)
    ).toBeInTheDocument();
  });

  it("does not use localStorage, sessionStorage, or indexedDB anywhere in client/src", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const stack = [srcDir];
    const forbidden = ["localStorage", "sessionStorage", "indexedDB"];

    while (stack.length > 0) {
      const current = stack.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const fullPath = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(fullPath);
        } else if (/\.(js|jsx)$/.test(entry.name)) {
          const content = fs.readFileSync(fullPath, "utf8");
          for (const token of forbidden) {
            expect(
              content.includes(token),
              `${fullPath} must not use ${token}`
            ).toBe(false);
          }
        }
      }
    }
  });
});
