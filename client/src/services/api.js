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
    const normalized = {
      success: false,
      error: {
        code: payload?.error?.code || payload?.code || "REQUEST_FAILED",
        message:
          payload?.error?.message || payload?.message || "Request failed",
      },
      requestId: payload?.requestId,
      status: error?.response?.status,
    };
    return Promise.reject(normalized);
  },
);

export default api;
