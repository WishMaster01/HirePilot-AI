import api from "../../services/api";

export const createVideoAnalysisJob = (
  payload,
  idempotencyKey = globalThis.crypto?.randomUUID?.(),
) =>
  api.post("/api/video-analysis/jobs", payload, {
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
  });
export const getVideoAnalysisJob = (jobId, config) =>
  api.get(`/api/video-analysis/jobs/${encodeURIComponent(jobId)}`, config);
export const listVideoAnalysisJobs = (params, config) =>
  api.get("/api/video-analysis/jobs", { ...config, params });
export const waitForVideoAnalysisJob = async (
  jobId,
  { intervalMs = 1500, timeoutMs = 10 * 60 * 1000, signal, onStatus } = {},
) => {
  const deadline = Date.now() + timeoutMs;
  const abortError = () =>
    typeof DOMException === "function"
      ? new DOMException("Analysis cancelled", "AbortError")
      : Object.assign(new Error("Analysis cancelled"), { name: "AbortError" });
  const pause = (milliseconds) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(abortError());
      const onAbort = () => {
        clearTimeout(timer);
        reject(abortError());
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, milliseconds);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  while (Date.now() < deadline) {
    if (signal?.aborted) throw abortError();
    const response = await getVideoAnalysisJob(jobId, { signal });
    const job = response.data.data;
    onStatus?.(job);
    if (["SUCCEEDED", "FAILED", "BLOCKED"].includes(job.status)) return job;
    if (job.status !== "PENDING" && job.status !== "PROCESSING")
      throw new Error(
        "The analysis returned an unknown status. Check the job again later.",
      );
    await pause(intervalMs);
  }
  throw Object.assign(
    new Error(
      "Video analysis is still processing. You can check its status again shortly.",
    ),
    { code: "AI_JOB_TIMEOUT" },
  );
};
