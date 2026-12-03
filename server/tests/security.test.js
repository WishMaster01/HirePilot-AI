import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { getPermissionScore } from "../src/shared/algorithms/securityRisk.algorithm.js";
import {
  safeJsonParse,
  validateStructuredOutput,
} from "../src/ai/aiService.js";
import { verifyRazorpayPaymentSignature } from "../src/services/razorpay.service.js";
import {
  getPlanConfig,
  orderRequestSchema,
  planIdSchema,
} from "../src/modules/billing/plans.js";
import { consumeCreditsWithClient } from "../src/services/credit.service.js";
import { calculateJobMatchScore } from "../src/shared/algorithms/ranking.algorithm.js";
import { calculateCareerScore, calculateProjectResumeValue } from "../src/shared/algorithms/weightedScoring.algorithm.js";
import { calculateApplicationStats, calculateSuccessProbability } from "../src/shared/algorithms/placementAnalytics.algorithm.js";
import {
  hashPassword,
  verifyPassword,
} from "../src/modules/platformCompatibility/platformCompatibility.utils.js";

test("admin permissions are granted only to an admin role", () => {
  assert.equal(getPermissionScore("ADMIN", "ADMIN"), 100);
  assert.equal(getPermissionScore("USER", "ADMIN"), 0);
  assert.equal(getPermissionScore("UNKNOWN", "ADMIN"), 0);
});

test("billing plan configuration keeps price and credits server-owned", () => {
  assert.deepEqual(
    {
      amount: getPlanConfig("pro").amount,
      credits: getPlanConfig("pro").credits,
    },
    { amount: 249900, credits: 650 },
  );
  assert.equal(planIdSchema.safeParse("pro").success, true);
  assert.equal(planIdSchema.safeParse("999").success, false);
  assert.equal(orderRequestSchema.safeParse({ planId: "pro" }).success, true);
  assert.equal(
    orderRequestSchema.safeParse({ planId: "pro", amount: 1, credits: 100000 })
      .success,
    false,
  );
});

test("password hashes use a salt and reject incorrect credentials", () => {
  const encoded = hashPassword("correct horse battery staple");
  assert.notEqual(encoded, "correct horse battery staple");
  assert.equal(verifyPassword("correct horse battery staple", encoded), true);
  assert.equal(verifyPassword("wrong password", encoded), false);
  assert.equal(verifyPassword("anything", "malformed"), false);
});

test("structured AI output must match the registered feature schema", () => {
  const questions = { questions: ["One?", "Two?", "Three?", "Four?", "Five?"] };
  assert.equal(
    validateStructuredOutput(questions, "interviewQuestions").questions.length,
    5,
  );
  assert.throws(() =>
    validateStructuredOutput(
      { questions: ["Only one?"] },
      "interviewQuestions",
    ),
  );
  assert.throws(() =>
    validateStructuredOutput({ unrestricted: true }, "missingFeatureSchema"),
  );
  assert.throws(() =>
    validateStructuredOutput({ score: 101 }, "resumeAnalysis"),
  );
});

test("JSON extraction accepts fenced JSON and rejects invalid responses", () => {
  assert.deepEqual(safeJsonParse('```json\n{"ok":true}\n```'), { ok: true });
  assert.throws(() => safeJsonParse("not JSON"));
});

test("career and project scores withhold results when supporting evidence is absent", () => {
  assert.equal(calculateCareerScore({ techStack: [], projects: [] }), null);
  assert.equal(calculateProjectResumeValue({}), null);
  assert.equal(calculateJobMatchScore({}, { title: "Engineer" }).matchScore, null);
  assert.equal(calculateJobMatchScore({}, { title: "Engineer", skills: ["React"] }).components.skillMatch, null);
});

test("job matching score uses available evidence and reports skill gaps", () => {
  const result = calculateJobMatchScore(
    { skills: ["React", "JavaScript"], interests: ["Frontend Developer"] },
    { title: "Frontend Developer", skills: ["React", "TypeScript"] },
  );
  assert.equal(result.matchScore, 58);
  assert.deepEqual(result.matchedSkills, ["react"]);
  assert.deepEqual(result.missingSkills, ["typescript"]);
  assert.equal(result.source, "ALGORITHMIC");
});

test("placement analytics use observed funnel counts instead of invented probabilities", () => {
  const stats = calculateApplicationStats([
    { status: "APPLIED" }, { status: "ASSESSMENT" }, { status: "TECHNICAL" },
    { status: "HR" }, { status: "OFFER" }, { status: "REJECTED" },
  ]);
  assert.equal(stats.applied, 1);
  assert.equal(stats.assessment, 1);
  assert.equal(stats.technicalInterview, 1);
  assert.equal(stats.hrInterview, 1);
  assert.equal(stats.offer, 1);
  assert.equal(calculateSuccessProbability([{ status: "APPLIED" }, { status: "OFFER" }]), 50);
  assert.equal(calculateSuccessProbability([]), null);
});

test("Razorpay signatures are verified using the server secret and constant-time comparison", () => {
  const previousSecret = process.env.RAZORPAY_KEY_SECRET;
  const secret = "unit-test-server-secret";
  process.env.RAZORPAY_KEY_SECRET = secret;
  const orderId = "order_test_123";
  const paymentId = "pay_test_456";
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  try {
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature }),
      true,
    );
    const changedSignature = `${signature[0] === "0" ? "1" : "0"}${signature.slice(1)}`;
    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: changedSignature,
      }),
      false,
    );
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature: "bad" }),
      false,
    );
  } finally {
    if (previousSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = previousSecret;
  }
});

test("concurrent credit consumption cannot spend the same balance twice", async () => {
  const user = { id: "user-1", isActive: true, credits: 5 };
  const ledger = [];
  const tx = {
    user: {
      updateMany: async ({ where, data }) => {
        if (!user.isActive || user.credits < where.credits.gte)
          return { count: 0 };
        user.credits -= data.credits.decrement;
        return { count: 1 };
      },
      findUnique: async () => ({ ...user }),
    },
    aICreditUsage: {
      create: async ({ data }) => {
        ledger.push(data);
        return data;
      },
    },
  };
  const client = { $transaction: (callback) => callback(tx) };
  const request = {
    userId: user.id,
    featureName: "TEST",
    credits: 4,
    requestId: "request-1",
  };
  const results = await Promise.allSettled([
    consumeCreditsWithClient(client, request),
    consumeCreditsWithClient(client, request),
  ]);

  assert.equal(user.credits, 1);
  assert.equal(
    results.filter(({ status }) => status === "fulfilled").length,
    1,
  );
  assert.equal(
    results.filter(
      ({ status, reason }) =>
        status === "rejected" && reason.statusCode === 402,
    ).length,
    1,
  );
  assert.deepEqual(ledger.map(({ status }) => status).sort(), [
    "BLOCKED",
    "SUCCESS",
  ]);
});
