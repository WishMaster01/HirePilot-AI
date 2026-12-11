import { errorResponse } from "../shared/apiResponse.js";
import { randomUUID } from "node:crypto";

export const notFoundHandler = (req, res) => {
  return errorResponse(
    res,
    "Route not found",
    "The requested endpoint does not exist.",
    404,
  );
};

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode =
    err.name === "ZodError"
      ? 400
      : err.code === "P2002"
        ? 409
        : err.code === "P2025"
          ? 404
          : err.statusCode || err.status || 500;
  const isProduction = process.env.NODE_ENV === "production";
  const safeError =
    statusCode >= 500
      ? "Internal server error"
      : isProduction
        ? err.name === "ZodError"
          ? "Invalid request"
          : statusCode === 404
            ? "The requested resource was not found."
            : statusCode === 403
              ? "You do not have permission to perform this action."
              : statusCode === 401
                ? "Authentication is required."
                : statusCode === 409
                  ? "This request conflicts with the current resource state."
                  : statusCode === 429
                    ? "Too many requests. Please retry later."
                    : "The request could not be completed."
        : err.message;

  const requestId = req.id || randomUUID();
  res.setHeader("X-Request-Id", requestId);
  if (statusCode >= 500) {
    const errorEvent = {
      type: "unhandled_error",
      requestId,
      statusCode,
      method: req.method,
      path: req.originalUrl || req.path,
      message: err.message,
      timestamp: new Date().toISOString(),
    };
    console.error(JSON.stringify(errorEvent));
    if (process.env.ERROR_WEBHOOK_URL && process.env.NODE_ENV !== "test") {
      fetch(process.env.ERROR_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(errorEvent),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }
  } else if (!isProduction) {
    console.error(err);
  }

  const code =
    err.name === "ZodError"
      ? "VALIDATION_ERROR"
      : err.code === "P2002"
        ? "CONFLICT"
        : err.code === "P2025"
          ? "NOT_FOUND"
          : statusCode >= 500
            ? "INTERNAL_ERROR"
            : statusCode === 401
              ? "UNAUTHENTICATED"
              : statusCode === 403
                ? "FORBIDDEN"
                : "REQUEST_FAILED";
  res.locals.errorCode = code;
  return errorResponse(res, "Something went wrong", safeError, statusCode);
};
