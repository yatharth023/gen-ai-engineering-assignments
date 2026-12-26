/**
 * Handle unmatched API routes with HTTP 404.
 */
export function notFoundHandler(req, res) {
  return res.status(404).json({ error: "Route not found" });
}

/**
 * Centralized Express error handler.
 * Never exposes API keys, credentials, raw provider metadata, or stack traces.
 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON request body" });
  }

  if (err?.type === "entity.too.large") {
    return res.status(400).json({ error: "Request body exceeds allowed size limit" });
  }

  if (err?.name === "AppError" || err?.name === "AIServiceError") {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }

  if (err?.name === "ValidationError") {
    const messages = Object.values(err.errors || {})
      .map((item) => item.message)
      .filter(Boolean);
    return res.status(400).json({
      error: messages.length > 0 ? messages.join("; ") : "Validation failed",
    });
  }

  if (err?.name === "CastError") {
    return res.status(400).json({ error: "Malformed identifier in request" });
  }

  console.error("Unhandled server error:", err?.name || "UnknownError");
  return res.status(500).json({
    error: "An unexpected database or server error occurred.",
  });
}
