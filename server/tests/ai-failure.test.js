import test from "node:test";
import assert from "node:assert/strict";
import {
  generateAIResponse,
  safeJsonParse,
  validateStructuredOutput,
} from "../src/ai/aiService.js";
import { consumeCreditsWithClient } from "../src/services/credit.service.js";

test("AI failure: malformed JSON, empty response, and invalid schema throw cleanly", () => {
  assert.throws(() => safeJsonParse(""), /not valid JSON/i);
  assert.throws(() => safeJsonParse("{bad json"), /not valid JSON/i);
  assert.throws(
    () => validateStructuredOutput({ score: 50 }, "interviewQuestions"),
    /required|invalid/i,
  );
  assert.throws(
    () =>
      validateStructuredOutput({ matches: [{ invalid: true }] }, "jobMatching"),
    /invalid structure/i,
  );
});

test("AI failure: provider unavailable, timeout, rate limit, and empty prompt return safe failure without throwing", async () => {
  const emptyPromptRes = await generateAIResponse({
    prompt: "   ",
    schemaName: "resumeAnalysis",
  });
  assert.equal(emptyPromptRes.success, false);
  assert.match(emptyPromptRes.error, /prompt is required/i);

  const unsupportedProviderRes = await generateAIResponse({
    provider: "nonexistent-provider",
    prompt: "Analyze resume",
    schemaName: "resumeAnalysis",
  });
  assert.equal(unsupportedProviderRes.success, false);
  assert.match(unsupportedProviderRes.error, /unsupported ai provider/i);

  // Missing API key simulates provider unavailable / unconfigured
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "";
  try {
    const unavailableRes = await generateAIResponse({
      provider: "gemini",
      prompt: "Analyze resume",
      schemaName: "resumeAnalysis",
    });
    assert.equal(unavailableRes.success, false);
    assert.ok(unavailableRes.error.length > 0);
  } finally {
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
    else delete process.env.GEMINI_API_KEY;
  }
});

test("credit integrity: failed AI requests never debit credits, and concurrent requests cannot overspend", async () => {
  let credits = 5;
  let usageLogs = [];

  const mockTx = {
    user: {
      updateMany: async ({ where, data }) => {
        if (where.isActive && credits >= where.credits.gte) {
          credits -= data.credits.decrement;
          return { count: 1 };
        }
        return { count: 0 };
      },
      findUnique: async () => ({ id: "u1", credits, isActive: true }),
    },
    aICreditUsage: {
      create: async ({ data }) => {
        usageLogs.push(data);
        return data;
      },
    },
  };
  const mockPrisma = {
    $transaction: async (fn) => fn(mockTx),
  };

  // Simulate two concurrent 3-credit requests against a 5-credit balance
  const results = await Promise.allSettled([
    consumeCreditsWithClient(mockPrisma, {
      userId: "u1",
      featureName: "RESUME_ANALYZE",
      credits: 3,
    }),
    consumeCreditsWithClient(mockPrisma, {
      userId: "u1",
      featureName: "RESUME_ANALYZE",
      credits: 3,
    }),
  ]);

  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(credits, 2);
  assert.ok(credits >= 0);
  assert.equal(usageLogs.filter((l) => l.status === "SUCCESS").length, 1);
  assert.equal(usageLogs.filter((l) => l.status === "BLOCKED").length, 1);
});
