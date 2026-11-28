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
      : (isProduction || statusCode === 404) && err.name === "ZodError"
        ? "Invalid request"
        : err.message;

  const requestId = req.id || randomUUID();
  res.setHeader("X-Request-Id", requestId);
  if (!isProduction) console.error(err);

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
