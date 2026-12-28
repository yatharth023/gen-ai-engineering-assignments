import React, { useRef, useState } from "react";
import {
  clearConversationOnServer,
  sendChatMessage,
} from "../services/chatApi.js";
import {
  createConversation,
  createMessage,
  formatConversationTitle,
} from "../utils/conversationHelpers.js";
import Sidebar from "./Sidebar.jsx";
import ChatHeader from "./ChatHeader.jsx";
import MessageList from "./MessageList.jsx";
import MessageInput from "./MessageInput.jsx";

function createInitialChatState() {
  const initialConversation = createConversation();
  return {
    conversations: [initialConversation],
    activeConversationId: initialConversation.id,
  };
}

function omitKey(record, key) {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

export default function ChatApp() {
  // Single lazy initializer guarantees activeConversationId matches the initial
  // conversation's UUID even under React StrictMode double-invocation.
  const [chatState, setChatState] = useState(createInitialChatState);
  const [input, setInput] = useState("");
  const [pendingByConversationId, setPendingByConversationId] = useState({});
  const [errorByConversationId, setErrorByConversationId] = useState({});
  const [noticeByConversationId, setNoticeByConversationId] = useState({});
  const [clearingByConversationId, setClearingByConversationId] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Synchronous guards preventing duplicate submissions and zombie state
  // updates if a conversation is locally deleted while a request is pending.
  const pendingIdsRef = useRef(new Set());
  const deletedIdsRef = useRef(new Set());

  const { conversations, activeConversationId } = chatState;

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ||
    conversations[0];

  // Visible transcript and status are always derived from the active chat ID.
  const activeMessages = activeConversation?.messages || [];
  const isActivePending = Boolean(
    activeConversation && pendingByConversationId[activeConversation.id]
  );
  const activeError = activeConversation
    ? errorByConversationId[activeConversation.id] || ""
    : "";
  const activeNotice = activeConversation
    ? noticeByConversationId[activeConversation.id] || ""
    : "";
  const isActiveClearingServer = Boolean(
    activeConversation && clearingByConversationId[activeConversation.id]
  );

  function handleNewChat() {
    const newConversation = createConversation();
    setChatState((prev) => ({
      conversations: [newConversation, ...prev.conversations],
      activeConversationId: newConversation.id,
    }));
    setInput("");
  }

  function handleSelectChat(conversationId) {
    setChatState((prev) => {
      if (
        prev.activeConversationId === conversationId ||
        !prev.conversations.some((c) => c.id === conversationId)
      ) {
        return prev;
      }
      return {
        ...prev,
        activeConversationId: conversationId,
      };
    });
  }

  /**
   * Local-only delete: removes the selected conversation from React state
   * without calling the backend (backend Map memory is untouched).
   */
  function handleDeleteChat(targetId) {
    pendingIdsRef.current.delete(targetId);
    deletedIdsRef.current.add(targetId);

    setChatState((prev) => {
      const remaining = prev.conversations.filter((c) => c.id !== targetId);

      if (remaining.length === 0) {
        const replacement = createConversation();
        return {
          conversations: [replacement],
          activeConversationId: replacement.id,
        };
      }

      const nextActiveId =
        prev.activeConversationId === targetId
          ? remaining[0].id
          : prev.activeConversationId;

      return {
        conversations: remaining,
        activeConversationId: nextActiveId,
      };
    });

    setPendingByConversationId((prev) => omitKey(prev, targetId));
    setErrorByConversationId((prev) => omitKey(prev, targetId));
    setNoticeByConversationId((prev) => omitKey(prev, targetId));
    setClearingByConversationId((prev) => omitKey(prev, targetId));
  }

  /**
   * Bonus: calls Assignment 01's DELETE /api/tutor/conversations/:id endpoint.
   * Local transcript clearing only happens after the server confirms success,
   * so server failures are reported clearly without hiding them.
   */
  async function handleClearServerMemory() {
    if (!activeConversation) return;
    const targetId = activeConversation.id;

    if (
      pendingIdsRef.current.has(targetId) ||
      clearingByConversationId[targetId]
    ) {
      return;
    }

    setClearingByConversationId((prev) => ({ ...prev, [targetId]: true }));
    setErrorByConversationId((prev) => omitKey(prev, targetId));
    setNoticeByConversationId((prev) => omitKey(prev, targetId));

    try {
      await clearConversationOnServer(targetId);

      setChatState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conversation) =>
          conversation.id === targetId
            ? { ...conversation, messages: [] }
            : conversation
        ),
      }));

      setNoticeByConversationId((prev) => ({
        ...prev,
        [targetId]:
          "Cleared server-side Map memory and local transcript for this conversation.",
      }));
    } catch (err) {
      setErrorByConversationId((prev) => ({
        ...prev,
        [targetId]:
          err?.message ||
          "Failed to clear server-side memory. Local messages were kept.",
      }));
    } finally {
      setClearingByConversationId((prev) => omitKey(prev, targetId));
    }
  }

  async function handleSendMessage(overridePrompt) {
    if (!activeConversation) return;

    const rawText =
      typeof overridePrompt === "string" ? overridePrompt : input;
    const trimmedPrompt = rawText.trim();

    if (!trimmedPrompt) {
      return;
    }

    // Capture the originating conversation ID before any async work.
    const originatingId = activeConversation.id;

    if (
      pendingIdsRef.current.has(originatingId) ||
      pendingByConversationId[originatingId]
    ) {
      return;
    }

    pendingIdsRef.current.add(originatingId);

    const userMessage = createMessage("user", trimmedPrompt);

    setInput("");
    setPendingByConversationId((prev) => ({ ...prev, [originatingId]: true }));
    setErrorByConversationId((prev) => omitKey(prev, originatingId));
    setNoticeByConversationId((prev) => omitKey(prev, originatingId));

    // Append user message and set title once on first user message.
    setChatState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((conversation) => {
        if (conversation.id !== originatingId) {
          return conversation;
        }
        const shouldSetTitle = !conversation.hasGeneratedTitle;
        return {
          ...conversation,
          title: shouldSetTitle
            ? formatConversationTitle(trimmedPrompt)
            : conversation.title,
          hasGeneratedTitle: true,
          messages: [...conversation.messages, userMessage],
        };
      }),
    }));

    try {
      const result = await sendChatMessage(originatingId, trimmedPrompt);

      // Defense-in-depth validation against mocked or unexpected responses.
      if (
        !result ||
        typeof result !== "object" ||
        result.conversationId !== originatingId ||
        typeof result.response !== "string" ||
        result.response.trim().length === 0
      ) {
        throw new Error(
          "Response rejected: received an empty or mismatched conversation response."
        );
      }

      const assistantMessage = createMessage("assistant", result.response);

      // Route reply strictly to the originating conversation ID.
      setChatState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conversation) => {
          if (conversation.id !== originatingId) {
            return conversation;
          }
          return {
            ...conversation,
            title: conversation.hasGeneratedTitle
              ? conversation.title
              : formatConversationTitle(trimmedPrompt),
            hasGeneratedTitle: true,
            messages: [...conversation.messages, assistantMessage],
          };
        }),
      }));
    } catch (err) {
      const message =
        err?.message ||
        "An unexpected error occurred while contacting the AI tutor backend.";

      setErrorByConversationId((prev) => {
        if (deletedIdsRef.current.has(originatingId)) {
          return prev;
        }
        return { ...prev, [originatingId]: message };
      });
    } finally {
      pendingIdsRef.current.delete(originatingId);
      setPendingByConversationId((prev) => omitKey(prev, originatingId));
    }
  }

  function handleDismissError() {
    if (!activeConversation) return;
    setErrorByConversationId((prev) => omitKey(prev, activeConversation.id));
  }

  function handleDismissNotice() {
    if (!activeConversation) return;
    setNoticeByConversationId((prev) => omitKey(prev, activeConversation.id));
  }

  function handleSelectSuggestion(topic) {
    setInput(topic);
  }

  return (
    <div className="app-shell">
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversation.id}
        pendingByConversationId={pendingByConversationId}
        errorByConversationId={errorByConversationId}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="chat-main">
        <ChatHeader
          conversation={activeConversation}
          isPending={isActivePending}
          isClearingServer={isActiveClearingServer}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
          onClearServerMemory={handleClearServerMemory}
        />

        <MessageList
          conversationId={activeConversation.id}
          messages={activeMessages}
          isPending={isActivePending}
          error={activeError}
          notice={activeNotice}
          onDismissError={handleDismissError}
          onDismissNotice={handleDismissNotice}
          onSelectSuggestion={handleSelectSuggestion}
        />

        <MessageInput
          value={input}
          onChange={setInput}
          onSubmit={handleSendMessage}
          isPending={isActivePending}
        />
      </main>
    </div>
  );
}
