import React, { useState } from "react";

export default function ChatHeader({
  conversation,
  isPending,
  isClearingServer,
  onToggleSidebar,
  onClearServerMemory,
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(conversation.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <header className="chat-header">
      <div className="chat-header-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label="Open conversations"
        >
          ☰
        </button>
        <div className="chat-header-info">
          <h2 className="chat-header-title">{conversation.title}</h2>
          <div className="uuid-row">
            <span className="uuid-label">ID:</span>
            <code
              className="uuid-value"
              data-testid="active-conversation-id"
              title={conversation.id}
            >
              {conversation.id}
            </code>
            <button
              type="button"
              className="copy-id-btn"
              onClick={handleCopyId}
              aria-label="Copy conversation ID"
              title="Copy full conversation ID"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>

      <div className="chat-header-actions">
        <button
          type="button"
          className="clear-server-btn"
          onClick={onClearServerMemory}
          disabled={isPending || isClearingServer || !conversation.isPersisted}
          title="Deletes this conversation and its messages from MongoDB"
        >
          {isClearingServer ? "Deleting…" : "Delete from DB"}
        </button>
      </div>
    </header>
  );
}
