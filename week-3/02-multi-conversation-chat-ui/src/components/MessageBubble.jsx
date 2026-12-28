import React from "react";
import { formatTimestamp } from "../utils/conversationHelpers.js";

export default function MessageBubble({ message }) {
  const isUser = message.role === "user";
  const timeLabel = formatTimestamp(message.createdAt);

  return (
    <article
      className={`message-row ${isUser ? "message-user" : "message-assistant"}`}
      data-role={message.role}
    >
      <div className="message-avatar" aria-hidden="true">
        {isUser ? "You" : "AI"}
      </div>
      <div className="message-content-wrap">
        <div className="message-meta">
          <span className="message-author">
            {isUser ? "You" : "Study Tutor"}
          </span>
          {timeLabel && <span className="message-time">{timeLabel}</span>}
        </div>
        <div className="message-bubble">
          <p className="message-text">{message.content}</p>
        </div>
      </div>
    </article>
  );
}
