import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
  withCredentials: true,
});

api.interceptors.request.use((config) => config);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const payload = error?.response?.data;
    const status = error?.response?.status;
    const messages = {
      401: "Your session may have expired. Sign in again and retry.",
      403: "You do not have access to this action. Check your account permissions.",
      404: "The requested item was not found. Refresh the page and try again.",
      408: "The request took too long. Check your connection and retry.",
      429: "There are too many requests right now. Wait briefly, then retry.",
    };
    const serverMessage = payload?.error?.message || payload?.message;
    const normalized = {
      success: false,
      error: {
        code: payload?.error?.code || payload?.code || "REQUEST_FAILED",
        message:
          messages[status] ||
          (status >= 500
            ? "The service is temporarily unavailable. Please retry shortly."
            : error?.response
              ? serverMessage ||
                "The request could not be completed. Review the details and retry."
              : "Cannot reach the service. Check your connection, then retry."),
      },
      requestId: payload?.requestId,
      status,
    };
    return Promise.reject(normalized);
  },
);

export default api;
