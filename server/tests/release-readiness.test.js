import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateATSScore,
  calculateDSAScore,
  classifyComplexity,
  detectWeakTopics,
} from "../src/shared/algorithms/index.js";
import {
  calculateNotificationPriority,
  rankNotifications,
} from "../src/shared/algorithms/notificationPriority.algorithm.js";
import {
  calculateXP,
  calculateUserLevel,
  unlockBadges,
} from "../src/shared/algorithms/gamification.algorithm.js";
import { isAllowedBrowserOrigin } from "../src/middlewares/auth.middleware.js";
import { activatePaidOrderWithClient } from "../src/modules/billing/billing.controller.js";
import { getPlanConfig } from "../src/modules/billing/plans.js";
import { errorHandler } from "../src/middlewares/error.middleware.js";

test("ATS scoring handles meaningful, empty, and malformed inputs", () => {
  const result = calculateATSScore(
    "React JavaScript built dashboards",
    "React developer using React and JavaScript",
  );
  assert.ok(result.atsScore >= 0 && result.atsScore <= 100);
  assert.ok(result.matchedKeywords.includes("react"));
  assert.ok(result.missingKeywords.includes("developer"));
  assert.equal(calculateATSScore("", "").atsScore, 0);
  assert.equal(calculateATSScore(null, { bad: true }).atsScore, 0);
});

test("DSA analysis bounds invalid scores and detects weak topics", () => {
  assert.equal(calculateDSAScore([{ score: 60 }, { score: 80 }]), 70);
  assert.equal(calculateDSAScore([]), 0);
  assert.equal(calculateDSAScore("invalid"), 0);
  assert.deepEqual(
    detectWeakTopics({ arrays: { score: 40 }, graphs: { score: 80 } }),
    ["arrays"],
  );
  assert.equal(
    classifyComplexity(
      "for (let i=0; i<n; i++) { for (let j=0; j<n; j++) {} }",
    ),
    "O(n^2)",
  );
  assert.equal(classifyComplexity("const x = 1"), "O(1)");
});

test("notification and gamification rules handle unknown and edge inputs", () => {
  assert.ok(
    calculateNotificationPriority({ type: "payment_failure" }) >
      calculateNotificationPriority({ type: "unknown", read: true }),
  );
  assert.equal(rankNotifications(null).length, 0);
  assert.equal(calculateXP({ type: "interview" }), 80);
  assert.equal(calculateUserLevel(-5), 1);
  assert.deepEqual(unlockBadges({ interviews: 5, dsaSolved: 0 }), [
    "interview-starter",
  ]);
});

test("browser mutation origins must match the configured allowlist", () => {
  const previous = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS =
    "https://app.example.com, https://admin.example.com";
  try {
    assert.equal(isAllowedBrowserOrigin("https://app.example.com"), true);
    assert.equal(isAllowedBrowserOrigin("https://evil.example.com"), false);
    assert.equal(isAllowedBrowserOrigin("null"), false);
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = previous;
  }
});

test("production errors hide exception details and retain a request identifier", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const headers = {};
  let response;
  const res = {
    headersSent: false,
    locals: {},
    setHeader: (name, value) => {
      headers[name] = value;
    },
    getHeader: (name) => headers[name],
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      response = body;
      return this;
    },
  };
  try {
    errorHandler(
      new Error("database password leaked"),
      { id: "req-safe-1" },
      res,
      () => {},
    );
    assert.equal(res.statusCode, 500);
    assert.equal(response.error.message, "Internal server error");
    assert.equal(JSON.stringify(response).includes("database password"), false);
    assert.equal(headers["X-Request-Id"], "req-safe-1");
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

const makePaymentClient = () => {
  const payment = {
    id: "payment-db-1",
    userId: "user-1",
    plan: "pro",
    status: "CREATED",
    providerId: "order-1",
    providerPaymentId: null,
    metadata: {},
    amount: getPlanConfig("pro").amount,
    currency: "INR",
  };
  const user = { id: "user-1", credits: 0 };
  const subscriptions = [];
  const tx = {
    payment: {
      updateMany: async ({ where, data }) => {
        if (payment.id !== where.id || payment.status !== where.status)
          return { count: 0 };
        Object.assign(payment, data);
        return { count: 1 };
      },
      findUnique: async () => ({ ...payment }),
    },
    user: {
      update: async ({ data }) => {
        user.credits += data.credits.increment;
        return user;
      },
    },
    subscription: {
      create: async ({ data }) => {
        subscriptions.push(data);
        return data;
      },
    },
  };
  return {
    payment,
    user,
    subscriptions,
    client: {
      payment: { findFirst: async () => ({ ...payment }) },
      $transaction: async (callback) => callback(tx),
    },
  };
};

test("payment activation is idempotent under duplicate callbacks", async () => {
  const state = makePaymentClient();
  const results = await Promise.all([
    activatePaidOrderWithClient(state.client, {
      orderId: "order-1",
      paymentId: "pay-1",
      signature: "sig",
    }),
    activatePaidOrderWithClient(state.client, {
      orderId: "order-1",
      paymentId: "pay-1",
      verifiedBy: "webhook",
    }),
  ]);
  assert.equal(state.user.credits, getPlanConfig("pro").credits);
  assert.equal(state.subscriptions.length, 1);
  assert.ok(results.every((result) => result.status === "PAID"));
});

test("a second payment identifier cannot settle or re-credit an already paid order", async () => {
  const state = makePaymentClient();
  await activatePaidOrderWithClient(state.client, {
    orderId: "order-1",
    paymentId: "pay-1",
  });
  await assert.rejects(
    activatePaidOrderWithClient(state.client, {
      orderId: "order-1",
      paymentId: "pay-2",
      verifiedBy: "webhook",
    }),
    { statusCode: 409 },
  );
  assert.equal(state.user.credits, getPlanConfig("pro").credits);
  assert.equal(state.subscriptions.length, 1);
});
