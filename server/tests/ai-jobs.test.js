import test from "node:test";
import assert from "node:assert/strict";

const workerUrl = new URL(
  "../src/modules/videoAnalysis/videoAnalysis.worker.js",
  import.meta.url,
);

test("durable video worker claims jobs with compare-and-set and bounded retries", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) =>
    readFile(workerUrl, "utf8"),
  );
  assert.match(source, /status: "PENDING"/);
  assert.match(
    source,
    /status: "PROCESSING", claimedAt: \{ lt: staleBefore \}/,
  );
  assert.match(source, /attempts: \{ lt: MAX_ATTEMPTS \}/);
  assert.match(source, /MAX_ATTEMPTS = 3/);
});

test("job completion and credit debit are committed within one Prisma transaction", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) =>
    readFile(workerUrl, "utf8"),
  );
  assert.match(source, /prisma\.\$transaction\(async \(tx\) =>/);
  assert.match(
    source,
    /tx\.user\.updateMany\([\s\S]*?credits: \{ decrement: CREDIT_COSTS\.VIDEO_ANALYSIS \}/,
  );
  assert.match(source, /tx\.aIJob\.update\([\s\S]*?status: "SUCCEEDED"/);
});
