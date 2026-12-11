import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import connectDb from "./config/db.js";
import prisma from "./config/prisma.js";

const PORT = process.env.PORT || 8000;

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  connectDb();
});

let shuttingDown = false;
const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(JSON.stringify({ type: "http_shutdown_signal", signal }));

  const forceTimer = setTimeout(() => {
    console.error(JSON.stringify({ type: "http_shutdown_timeout", signal }));
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  server.close(async () => {
    try {
      await prisma.$disconnect();
      clearTimeout(forceTimer);
      process.exit(0);
    } catch (error) {
      console.error(JSON.stringify({ type: "http_shutdown_error", message: error.message }));
      process.exit(1);
    }
  });
};

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
