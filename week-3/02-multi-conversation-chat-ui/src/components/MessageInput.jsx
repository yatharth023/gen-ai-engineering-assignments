import React from "react";

export default function MessageInput({
  value,
  onChange,
  onSubmit,
  isPending,
}) {
  const isTrimmedEmpty = value.trim().length === 0;

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isPending && !isTrimmedEmpty) {
        onSubmit();
      }
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    onSubmit();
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
            isPending
              ? "Waiting for reply in this conversation… (you can switch chats)"
              : "Ask a programming or study question… (Enter to send, Shift+Enter for new line)"
          }
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isPending}
          aria-busy={isPending}
        />
        <button
          type="submit"
          className="send-btn"
          disabled={isPending || isTrimmedEmpty}
        >
          {isPending ? "Sending…" : "Send"}
        </button>
      </div>
      <p className="input-hint">
        Enter to send · Shift+Enter for newline · Switching chats does not cancel
        pending replies
      </p>
    </form>
  );
}
