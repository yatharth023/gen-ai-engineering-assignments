import React from "react";

export default function StatusBanner({ type = "info", message, onDismiss }) {
  if (!message) {
    return null;
  }

  return (
    <div
      className={`status-banner status-${type}`}
      role={type === "error" ? "alert" : "status"}
    >
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          className="banner-close"
          onClick={onDismiss}
          aria-label="Dismiss message"
        >
          ×
        </button>
      )}
    </div>
  );
}
