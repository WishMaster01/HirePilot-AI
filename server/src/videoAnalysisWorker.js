import dotenv from "dotenv";
dotenv.config();

import prisma from "./config/prisma.js";
import { runVideoAnalysisWorker } from "./modules/videoAnalysis/videoAnalysis.worker.js";

const abortController = new AbortController();
const workerPromise = runVideoAnalysisWorker({
  signal: abortController.signal,
});
const stop = async (signal) => {
  console.info(JSON.stringify({ type: "worker_shutdown_signal", signal }));
  abortController.abort();
  await workerPromise;
  await prisma.$disconnect();
};
process.once("SIGTERM", () => stop("SIGTERM"));
process.once("SIGINT", () => stop("SIGINT"));

await workerPromise;
await prisma.$disconnect();
