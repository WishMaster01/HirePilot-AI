import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: [
      { emit: "event", level: "query" },
      ...(process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"]),
    ],
  });

const slowQueryThresholdMs = Math.max(
  1,
  Number(process.env.SLOW_QUERY_THRESHOLD_MS) || 200,
);
if (!globalForPrisma.prismaQueryListenerRegistered) {
  prisma.$on("query", ({ duration, target }) => {
    if (duration < slowQueryThresholdMs) return;
    console.warn(
      JSON.stringify({
        type: "slow_database_query",
        durationMs: duration,
        target,
      }),
    );
  });
  globalForPrisma.prismaQueryListenerRegistered = true;
}

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
