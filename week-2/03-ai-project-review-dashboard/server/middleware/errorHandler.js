export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized Express error handler. Never exposes stack traces or secrets.
 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({
      error: "Malformed JSON in request body.",
    });
  }

  if (err?.name === "ValidationError") {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      error: messages.join(" ") || "Validation failed.",
    });
  }

  if (err?.name === "CastError") {
    return res.status(400).json({
      error: "Invalid identifier format.",
    });
  }

  if (err?.statusCode && Number.isInteger(err.statusCode)) {
    return res.status(err.statusCode).json({
      error: err.message,
    });
  }

  console.error("Unexpected server error:", err?.name || "Error", err?.message);
  return res.status(500).json({
    error: "An unexpected server error occurred.",
  });
}
