import React from "react";
import { formatTimestamp } from "../utils/conversationHelpers.js";

export default function Sidebar({
  conversations,
  activeConversationId,
  pendingByConversationId,
  errorByConversationId,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  isOpen,
  onClose,
}) {
  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`sidebar${isOpen ? " sidebar-open" : ""}`}
        aria-label="Conversation list"
      >
        <div className="sidebar-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              AI
            </span>
            <div>
              <h1 className="brand-title">AI Study Assistant</h1>
              <p className="brand-subtitle">Week 3 · Assignment 02</p>
            </div>
          </div>
          <button
            type="button"
            className="mobile-close-btn"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </div>

        <button
          type="button"
          className="new-chat-btn"
          onClick={() => {
            onNewChat();
            onClose();
          }}
        >
          <span aria-hidden="true">+</span>
          <span>New Chat</span>
        </button>

        <div className="conversation-list-wrapper">
          <p className="section-label">
            Conversations ({conversations.length})
          </p>
          <ul className="conversation-list">
            {conversations.map((conversation) => {
              const isActive = conversation.id === activeConversationId;
              const isPending = Boolean(
                pendingByConversationId[conversation.id]
              );
              const hasError = Boolean(errorByConversationId[conversation.id]);
              const timeLabel = formatTimestamp(conversation.createdAt);

              return (
                <li
                  key={conversation.id}
                  className={`conversation-item${isActive ? " active" : ""}`}
                >
                  <button
                    type="button"
                    className="conversation-select-btn"
                    onClick={() => {
                      onSelectChat(conversation.id);
                      onClose();
                    }}
                    aria-current={isActive ? "true" : undefined}
                    title={`${conversation.title}\nID: ${conversation.id}`}
                  >
                    <span className="conversation-title-row">
                      <span className="conversation-title">
                        {conversation.title}
                      </span>
                      {isPending && (
                        <span
                          className="status-dot pending"
                          title="Waiting for response"
                          aria-label="Loading response"
                        />
                      )}
                      {!isPending && hasError && (
                        <span
                          className="status-dot error"
                          title="Last request failed"
                          aria-label="Error"
                        />
                      )}
                    </span>
                    <span className="conversation-meta">
                      <span>{timeLabel}</span>
                      <span className="conversation-count">
                        {conversation.messages.length}{" "}
                        {conversation.messages.length === 1 ? "msg" : "msgs"}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="conversation-delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteChat(conversation.id);
                    }}
                    aria-label={`Delete conversation ${conversation.title} locally`}
                    title="Delete from local UI only (does not clear backend Map memory)"
                  >
                    🗑
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="sidebar-footer">
          <p className="memory-badge">
            <span className="memory-dot" aria-hidden="true" />
            In-memory React state only
          </p>
          <p className="memory-note">
            Refreshing clears local chats. Backend Map memory clears on server
            restart.
          </p>
        </div>
      </aside>
    </>
  );
}
