import React, { useEffect, useRef } from "react";
import MessageBubble from "./MessageBubble.jsx";

const SUGGESTED_TOPICS = [
  "I am learning JavaScript. Explain closures.",
  "I am learning React. Explain components.",
  "Explain Big O notation with simple examples.",
  "How does an Express middleware chain work?",
];

export default function MessageList({
  conversationId,
  messages,
  isPending,
  error,
  notice,
  onDismissError,
  onDismissNotice,
  onSelectSuggestion,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [conversationId, messages.length, isPending, error]);

  return (
    <div
      className="messages-container"
      role="log"
      aria-live="polite"
      aria-label="Conversation transcript"
    >
      {messages.length === 0 && !isPending && !error ? (
        <div className="empty-state">
          <div className="empty-state-badge">New Isolated Session</div>
          <h3>Start a focused study conversation</h3>
          <p>
            Every conversation uses its own UUID and isolated memory on the
            Assignment 01 backend. Ask a question below or pick a starter topic.
          </p>
          <div className="suggestion-grid">
            {SUGGESTED_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                className="suggestion-chip"
                onClick={() => onSelectSuggestion(topic)}
              >
                {topic}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="messages-inner">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}

          {isPending && (
            <div
              className="message-row message-assistant"
              role="status"
              aria-label="Assistant is thinking"
            >
              <div className="message-avatar" aria-hidden="true">
                AI
              </div>
              <div className="message-content-wrap">
                <div className="message-meta">
                  <span className="message-author">Study Tutor</span>
                </div>
                <div className="message-bubble typing-bubble">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-text">Thinking…</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {notice && (
        <div className="status-banner notice-banner" role="status">
          <span>{notice}</span>
          <button
            type="button"
            className="banner-dismiss-btn"
            onClick={onDismissNotice}
            aria-label="Dismiss notice"
          >
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="status-banner error-banner" role="alert">
          <div>
            <strong>Request failed</strong>
            <p>{error}</p>
          </div>
          <button
            type="button"
            className="banner-dismiss-btn"
            onClick={onDismissError}
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
