export const successResponse = (
  res,
  message = "Operation successful",
  data = {},
  statusCode = 200,
  metadata,
) => {
  const response = {
    success: true,
    message,
    data,
  };
  if (metadata !== undefined) response.metadata = metadata;
  return res.status(statusCode).json(response);
};

export const errorResponse = (
  res,
  message = "Something went wrong",
  error = "Safe error message",
  statusCode = 500,
) => {
  return res.status(statusCode).json({
    success: false,
    error: {
      code:
        res.locals?.errorCode ||
        (statusCode === 400
          ? "VALIDATION_ERROR"
          : statusCode === 401
            ? "UNAUTHENTICATED"
            : statusCode === 403
              ? "FORBIDDEN"
              : statusCode === 404
                ? "NOT_FOUND"
                : "REQUEST_FAILED"),
      message: error || message,
    },
    requestId: res.getHeader("X-Request-Id") || undefined,
  });
};
