import React from "react";

export default function MessageInput({
  value,
  onChange,
  onSubmit,
  isPending,
  isLoadingHistory,
}) {
  const isTrimmedEmpty = value.trim().length === 0;
  const isDisabled = isPending || isLoadingHistory;

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isDisabled && !isTrimmedEmpty) {
        onSubmit();
      }
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    if (!isDisabled && !isTrimmedEmpty) {
      onSubmit();
    }
  }

  return (
    <form className="input-area" onSubmit={handleFormSubmit} noValidate>
      <div className="input-box">
        <label htmlFor="chat-prompt-input" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-prompt-input"
          className="chat-textarea"
          rows={2}
          placeholder={
            isLoadingHistory
              ? "Loading conversation history from MongoDB…"
              : isPending
                ? "Waiting for reply in this conversation… (you can switch chats)"
                : "Ask a programming or study question… (Enter to send, Shift+Enter for new line)"
          }
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isDisabled}
          aria-busy={isPending}
        />
        <button
          type="submit"
          className="send-btn"
          disabled={isDisabled || isTrimmedEmpty}
        >
          {isPending ? "Sending…" : "Send"}
        </button>
      </div>
      <p className="input-hint">
        Enter to send · Shift+Enter for newline · Conversations persist in
        MongoDB across refreshes
      </p>
    </form>
  );
}
