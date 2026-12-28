import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  clearConversationOnServer,
  fetchConversationMessages,
  fetchConversations,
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

/**
 * Merge server-returned MongoDB conversation metadata with existing client
 * state:
 * - Preserves already-loaded message arrays and any unsaved local draft tabs.
 * - Keeps server ordering (most recently updated first) for saved chats.
 * - Never overwrites an already-generated original title.
 */
function mergeServerConversations(prevConversations, serverItems) {
  const prevById = new Map(prevConversations.map((c) => [c.id, c]));
  const serverIds = new Set(serverItems.map((item) => item.id));

  const mergedPersisted = serverItems.map((item) => {
    const existing = prevById.get(item.id);
    if (existing) {
      return {
        ...existing,
        title: item.title,
        hasGeneratedTitle: true,
        isPersisted: true,
        updatedAt: item.updatedAt,
      };
    }

    return {
      id: item.id,
      title: item.title,
      hasGeneratedTitle: true,
      isPersisted: true,
      hasLoadedMessages: false,
      messages: [],
      updatedAt: item.updatedAt,
    };
  });

  // Preserve unsaved local drafts so clicking "New Chat" doesn't vanish on refresh.
  const localDrafts = prevConversations.filter(
    (c) => !c.isPersisted && !serverIds.has(c.id)
  );

  return [...localDrafts, ...mergedPersisted];
}

export default function ChatApp() {
  const [chatState, setChatState] = useState(createInitialChatState);
  const [input, setInput] = useState("");
  const [pendingByConversationId, setPendingByConversationId] = useState({});
  const [errorByConversationId, setErrorByConversationId] = useState({});
  const [noticeByConversationId, setNoticeByConversationId] = useState({});
  const [clearingByConversationId, setClearingByConversationId] = useState({});
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState("");
  const [loadingHistoryId, setLoadingHistoryId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pendingIdsRef = useRef(new Set());
  const deletedIdsRef = useRef(new Set());
  // Prevents stale GET /api/conversations/:id/messages responses from
  // overwriting whichever conversation the user selected most recently.
  const activeHistoryRequestRef = useRef(0);
  const historyAbortRef = useRef(null);

  const { conversations, activeConversationId } = chatState;
  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ||
    conversations[0];

  const activeMessages = activeConversation?.messages || [];
  const isActivePending = Boolean(
    activeConversation && pendingByConversationId[activeConversation.id]
  );
  const isActiveLoadingHistory = Boolean(
    activeConversation && loadingHistoryId === activeConversation.id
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

  const loadConversations = useCallback(async ({ signal } = {}) => {
    setIsLoadingList(true);
    setListError("");
    try {
      const serverConversations = await fetchConversations({ signal });
      if (signal?.aborted) return;

      setChatState((prev) => {
        const merged = mergeServerConversations(
          prev.conversations,
          serverConversations
        );
        const activeExists = merged.some(
          (c) => c.id === prev.activeConversationId
        );
        return {
          conversations: merged,
          activeConversationId: activeExists
            ? prev.activeConversationId
            : merged[0]?.id || prev.activeConversationId,
        };
      });
    } catch (err) {
      if (err?.name === "AbortError") return;
      setListError(
        err?.message || "Failed to load saved conversations from MongoDB."
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoadingList(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadConversations({ signal: controller.signal });
    return () => {
      controller.abort();
      historyAbortRef.current?.abort();
    };
  }, [loadConversations]);

  async function refreshSidebarMetadata() {
    try {
      const serverConversations = await fetchConversations();
      setListError("");
      setChatState((prev) => ({
        ...prev,
        conversations: mergeServerConversations(
          prev.conversations,
          serverConversations
        ),
      }));
    } catch {
      // Do not fail an already-persisted chat turn just because sidebar refresh failed.
    }
  }

  async function loadConversationMessages(conversationId) {
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;
    const requestToken = activeHistoryRequestRef.current + 1;
    activeHistoryRequestRef.current = requestToken;

    setLoadingHistoryId(conversationId);
    setErrorByConversationId((prev) => omitKey(prev, conversationId));

    try {
      const result = await fetchConversationMessages(conversationId, {
        signal: controller.signal,
      });

      // Ignore stale responses if the user switched to another chat.
      if (
        controller.signal.aborted ||
        activeHistoryRequestRef.current !== requestToken
      ) {
        return;
      }

      const mappedMessages = result.messages.map((msg, index) =>
        createMessage(msg.role, msg.content, `${conversationId}-msg-${index}`)
      );

      setChatState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                isPersisted: true,
                hasLoadedMessages: true,
                messages: mappedMessages,
              }
            : conversation
        ),
      }));
    } catch (err) {
      if (
        err?.name === "AbortError" ||
        activeHistoryRequestRef.current !== requestToken
      ) {
        return;
      }

      setErrorByConversationId((prev) => ({
        ...prev,
        [conversationId]:
          err?.message || "Failed to load messages for this conversation.",
      }));
    } finally {
      if (activeHistoryRequestRef.current === requestToken) {
        setLoadingHistoryId(null);
      }
    }
  }

  function handleNewChat() {
    historyAbortRef.current?.abort();
    activeHistoryRequestRef.current += 1;
    setLoadingHistoryId(null);

    const newConversation = createConversation();
    setChatState((prev) => ({
      conversations: [newConversation, ...prev.conversations],
      activeConversationId: newConversation.id,
    }));
    setInput("");
  }

  function handleSelectChat(conversationId) {
    const target = conversations.find((c) => c.id === conversationId);
    if (!target || conversationId === activeConversationId) {
      return;
    }

    historyAbortRef.current?.abort();
    activeHistoryRequestRef.current += 1;
    setLoadingHistoryId(null);

    setChatState((prev) => ({
      ...prev,
      activeConversationId: conversationId,
    }));

    // Always reload persisted conversations from MongoDB when reopening them
    // so history stays accurate and never leaks across conversations.
    if (target.isPersisted && !pendingIdsRef.current.has(conversationId)) {
      loadConversationMessages(conversationId);
    }
  }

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

  async function handleClearServerMemory() {
    if (!activeConversation || !activeConversation.isPersisted) return;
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

      setChatState((prev) => {
        const remaining = prev.conversations.filter((c) => c.id !== targetId);
        if (remaining.length === 0) {
          const replacement = createConversation();
          return {
            conversations: [replacement],
            activeConversationId: replacement.id,
          };
        }
        return {
          conversations: remaining,
          activeConversationId:
            prev.activeConversationId === targetId
              ? remaining[0].id
              : prev.activeConversationId,
        };
      });

      await refreshSidebarMetadata();
    } catch (err) {
      setErrorByConversationId((prev) => ({
        ...prev,
        [targetId]:
          err?.message ||
          "Failed to delete conversation from MongoDB. Local messages were kept.",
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

    const originatingId = activeConversation.id;

    if (
      pendingIdsRef.current.has(originatingId) ||
      pendingByConversationId[originatingId] ||
      loadingHistoryId === originatingId
    ) {
      return;
    }

    pendingIdsRef.current.add(originatingId);

    const userMessage = createMessage("user", trimmedPrompt);

    setInput("");
    setPendingByConversationId((prev) => ({ ...prev, [originatingId]: true }));
    setErrorByConversationId((prev) => omitKey(prev, originatingId));
    setNoticeByConversationId((prev) => omitKey(prev, originatingId));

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

      setChatState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conversation) => {
          if (conversation.id !== originatingId) {
            return conversation;
          }
          return {
            ...conversation,
            isPersisted: true,
            hasLoadedMessages: true,
            title: conversation.hasGeneratedTitle
              ? conversation.title
              : formatConversationTitle(trimmedPrompt),
            hasGeneratedTitle: true,
            updatedAt: new Date().toISOString(),
            messages: [...conversation.messages, assistantMessage],
          };
        }),
      }));

      // Refresh sidebar metadata from MongoDB so updatedAt ordering matches DB.
      await refreshSidebarMetadata();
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
        isLoadingList={isLoadingList}
        listError={listError}
        onRetryLoadList={() => loadConversations()}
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
          isLoadingHistory={isActiveLoadingHistory}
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
          isLoadingHistory={isActiveLoadingHistory}
        />
      </main>
    </div>
  );
}
