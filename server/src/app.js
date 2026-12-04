import express from "express";
import cookieParser from "cookie-parser";
import { registerRoutes } from "./routes.js";
import {
  apiLimiter,
  corsMiddleware,
  helmetMiddleware,
} from "./middlewares/security.middleware.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middlewares/error.middleware.js";
import { validateEnv } from "./config/env.js";
import { randomUUID } from "node:crypto";
import prisma from "./config/prisma.js";

validateEnv();

const app = express();

app.use((req, res, next) => {
  req.id = randomUUID();
  const startedAt = process.hrtime.bigint();
  res.setHeader("X-Request-Id", req.id);
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    if (process.env.NODE_ENV !== "test") {
      console.info(
        JSON.stringify({
          type: "http_request",
          requestId: req.id,
          method: req.method,
          path:
            req.route?.path ||
            (req.path === "/health" ? "/health" : "unmatched"),
          status: res.statusCode,
          durationMs: Math.round(durationMs * 100) / 100,
        }),
      );
    }
  });
  next();
});
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(
  "/api/payment/webhook",
  express.raw({ type: "application/json", limit: "1mb" }),
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());
app.use(apiLimiter);

app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res
      .status(200)
      .json({ success: true, status: "ok", requestId: req.id });
  } catch {
    return res
      .status(503)
      .json({ success: false, status: "unavailable", requestId: req.id });
  }
});

registerRoutes(app);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
