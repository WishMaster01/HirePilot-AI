import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

if (process.env.NODE_ENV !== "test" || !process.env.TEST_DATABASE_URL) {
  throw new Error(
    "Integration tests require NODE_ENV=test and a dedicated TEST_DATABASE_URL; the regular DATABASE_URL is never used for destructive test data.",
  );
}
const testDatabaseName = new URL(process.env.TEST_DATABASE_URL).pathname;
if (!/test|e2e/i.test(testDatabaseName)) {
  throw new Error(
    "TEST_DATABASE_URL must point to a database whose name contains 'test' or 'e2e'.",
  );
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

// Raise rate limits for integration suite execution
process.env.RATE_LIMIT_MAX = "1000";
process.env.AUTH_RATE_LIMIT_MAX = "200";
process.env.AI_RATE_LIMIT_MAX = "200";

const { default: app } = await import("../src/app.js");
const { default: prisma } = await import("../src/config/prisma.js");

let server;
let baseUrl;
const createdUserIds = [];

const requestJson = async (
  path,
  { method = "GET", body, cookie, headers = {} } = {},
) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, json, headers: res.headers };
};

const extractCookie = (headers) => {
  const setCookie = headers.get("set-cookie");
  return setCookie ? setCookie.split(";")[0] : "";
};

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await prisma.$disconnect();
});

test("Integration & E2E: auth, ownership (IDOR), admin RBAC, core journey, payment integrity, and failures", async () => {
  const ts = Date.now();
  const userAEmail = `e2e.a.${ts}@example.com`;
  const userBEmail = `e2e.b.${ts}@example.com`;
  const password = "StrongPassword123!";

  // 1. Health check
  const health = await requestJson("/health");
  assert.equal(health.status, 200);
  assert.equal(health.json.status, "ok");

  // 2. Unauthenticated access rejected
  const unauth = await requestJson("/api/users/me");
  assert.equal(unauth.status, 401);

  // 3. Invalid/expired cookie rejected
  const badCookie = await requestJson("/api/users/me", {
    cookie: "token=invalid.jwt.token",
  });
  assert.equal(badCookie.status, 401);

  // 4. Register User A & User B
  const regA = await requestJson("/api/auth/register", {
    method: "POST",
    body: { name: "E2E User A", email: userAEmail, password },
  });
  assert.equal(regA.status, 201);
  createdUserIds.push(regA.json.id);
  let cookieA = extractCookie(regA.headers);
  assert.ok(cookieA.startsWith("token="));

  const regB = await requestJson("/api/auth/register", {
    method: "POST",
    body: { name: "E2E User B", email: userBEmail, password },
  });
  assert.equal(regB.status, 201);
  createdUserIds.push(regB.json.id);
  const cookieB = extractCookie(regB.headers);

  // 5. Logout & Re-login User A
  const logoutRes = await requestJson("/api/auth/logout", {
    method: "POST",
    cookie: cookieA,
  });
  assert.equal(logoutRes.status, 200);

  const badLogin = await requestJson("/api/auth/login", {
    method: "POST",
    body: { email: userAEmail, password: "WrongPassword123!" },
  });
  assert.equal(badLogin.status, 401);

  const loginA = await requestJson("/api/auth/login", {
    method: "POST",
    body: { email: userAEmail, password },
  });
  assert.equal(loginA.status, 200);
  cookieA = extractCookie(loginA.headers);

  // 6. Admin RBAC: normal USER cannot access admin APIs
  const adminDenied = await requestJson("/api/admin/users", {
    cookie: cookieA,
  });
  assert.equal(adminDenied.status, 403);

  // 7. Career Profile -> Resume -> Placement Tracker -> DSA -> Interview
  const cpRes = await requestJson("/api/career-profile", {
    method: "POST",
    cookie: cookieA,
    body: {
      education: "B.Tech CS",
      techStack: ["TypeScript", "Node.js", "PostgreSQL"],
      projects: ["HirePilot AI"],
      experience: "2 years backend",
      interests: ["Distributed Systems"],
    },
  });
  assert.ok([200, 201].includes(cpRes.status));

  // Career DNA projects the profile into owned skills with source-linked evidence.
  const dnaRes = await requestJson("/api/career/dna", { cookie: cookieA });
  assert.equal(dnaRes.status, 200);
  assert.equal(dnaRes.json.data.profile.education, "B.Tech CS");
  assert.ok(
    dnaRes.json.data.targetRoles.some(
      (role) => role.roleTitle === "Distributed Systems",
    ),
  );
  const savedSkill = dnaRes.json.data.skills.find(
    (skill) => skill.name === "TypeScript",
  );
  assert.ok(
    savedSkill?.evidence.some((item) => item.sourceType === "USER_PROFILE"),
  );
  assert.equal(savedSkill.confidenceLevel, "LOW");

  const otherUserSkill = await requestJson(
    `/api/career/skills/${savedSkill.id}`,
    { cookie: cookieB },
  );
  assert.equal(otherUserSkill.status, 404);
  const otherUserEvidence = await requestJson(
    `/api/career/skills/${savedSkill.id}/evidence`,
    { cookie: cookieB },
  );
  assert.equal(otherUserEvidence.status, 404);

  const targetRoleRes = await requestJson("/api/career/target-role", {
    method: "PUT",
    cookie: cookieA,
    body: {
      roleTitle: "Backend Engineer",
      seniority: "Mid-level",
      requiredSkills: ["Node.js", "PostgreSQL"],
      isPrimary: true,
    },
  });
  assert.equal(targetRoleRes.status, 200);
  const targetRoleId = targetRoleRes.json.data.id;
  const targetRoleIdor = await requestJson(
    `/api/career/target-roles/${targetRoleId}`,
    {
      method: "PATCH",
      cookie: cookieB,
      body: { roleTitle: "Attacker role", isPrimary: true },
    },
  );
  assert.equal(targetRoleIdor.status, 404);

  // Roadmap completion belongs to the owner and creates learning evidence,
  // never an automatic proficiency claim.
  const roadmap = await prisma.roadmap.create({
    data: {
      userId: regA.json.id,
      role: "Backend Engineer",
      steps: {
        create: [
          {
            title: "Practice Node.js APIs",
            skills: ["Node.js"],
            technologies: ["Express"],
            order: 1,
          },
        ],
      },
    },
    include: { steps: true },
  });
  const roadmapStepRes = await requestJson(
    `/api/roadmaps/${roadmap.id}/steps/${roadmap.steps[0].id}`,
    {
      method: "PATCH",
      cookie: cookieA,
      body: { completed: true },
    },
  );
  assert.equal(roadmapStepRes.status, 200);
  assert.equal(roadmapStepRes.json.data.roadmap.progress, 100);
  const roadmapStepIdor = await requestJson(
    `/api/roadmaps/${roadmap.id}/steps/${roadmap.steps[0].id}`,
    {
      method: "PATCH",
      cookie: cookieB,
      body: { completed: false },
    },
  );
  assert.equal(roadmapStepIdor.status, 404);

  const goalsRes = await requestJson("/api/career/goals", {
    method: "PUT",
    cookie: cookieA,
    body: {
      goals: [{ goalType: "SHORT_TERM", title: "Prepare for interviews" }],
    },
  });
  assert.equal(goalsRes.status, 200);
  const goalId = goalsRes.json.data[0].id;
  const goalIdor = await requestJson("/api/career/goals", {
    method: "PUT",
    cookie: cookieB,
    body: {
      goals: [
        {
          id: goalId,
          goalType: "SHORT_TERM",
          title: "Read another user's goal",
        },
      ],
    },
  });
  assert.equal(goalIdor.status, 404);

  const readinessRes = await requestJson("/api/career/readiness", {
    cookie: cookieA,
  });
  assert.equal(readinessRes.status, 200);
  const careerEngineRes = await requestJson("/api/career/intelligence", {
    cookie: cookieA,
  });
  assert.equal(careerEngineRes.status, 200);
  assert.equal(careerEngineRes.json.data.source, "HYBRID");
  const gapsRes = await requestJson("/api/career/skill-gaps", {
    cookie: cookieA,
  });
  assert.equal(gapsRes.status, 200);
  const recalcRes = await requestJson("/api/career/recalculate", {
    method: "POST",
    cookie: cookieA,
  });
  assert.equal(recalcRes.status, 200);
  const dnaAfterRoadmap = await requestJson("/api/career/dna", {
    cookie: cookieA,
  });
  assert.equal(
    dnaAfterRoadmap.json.data.sources.roadmaps[0].steps[0].completed,
    true,
  );
  const nodeSkillAfterLearning = dnaAfterRoadmap.json.data.skills.find(
    (skill) => skill.name === "Node.js",
  );
  assert.ok(
    nodeSkillAfterLearning.evidence.some(
      (item) => item.sourceId === roadmap.steps[0].id,
    ),
  );
  assert.notEqual(nodeSkillAfterLearning.level, "ADVANCED");
  const action = recalcRes.json.data.persistedActions[0];
  if (action) {
    const actionsForA = await requestJson("/api/career/actions", {
      cookie: cookieA,
    });
    assert.equal(actionsForA.status, 200);
    const actionIdor = await requestJson(
      `/api/career/actions/${action.id}/complete`,
      {
        method: "POST",
        cookie: cookieB,
      },
    );
    assert.equal(actionIdor.status, 404);
  }
  assert.equal(
    (await requestJson("/api/career/progress", { cookie: cookieA })).status,
    200,
  );
  assert.equal(
    (await requestJson("/api/career/timeline", { cookie: cookieA })).status,
    200,
  );
  assert.equal(
    (await requestJson("/api/career/milestones", { cookie: cookieA })).status,
    200,
  );

  // Reject unsafe executable upload
  const badForm = new FormData();
  badForm.append("title", "Malicious");
  badForm.append(
    "resume",
    new Blob(["MZ"], { type: "application/x-msdownload" }),
    "payload.exe",
  );
  const badUploadRes = await fetch(`${baseUrl}/api/resumes`, {
    method: "POST",
    headers: { Cookie: cookieA },
    body: badForm,
  });
  assert.ok([400, 415, 500].includes(badUploadRes.status));

  // Upload valid text resume
  const resumeForm = new FormData();
  resumeForm.append("title", "Backend Engineer Resume");
  resumeForm.append(
    "resume",
    new Blob(["Experienced Node.js, TypeScript, and PostgreSQL engineer."], {
      type: "text/plain",
    }),
    "resume.txt",
  );
  const uploadRes = await fetch(`${baseUrl}/api/resumes`, {
    method: "POST",
    headers: { Cookie: cookieA },
    body: resumeForm,
  });
  const uploadJson = await uploadRes.json();
  assert.equal(uploadRes.status, 201);
  const resumeId = uploadJson.data?.id || uploadJson.id;
  assert.ok(resumeId);

  // 8. Ownership / IDOR check: User B cannot read or delete User A's resume
  const idorRead = await requestJson(`/api/resumes/${resumeId}`, {
    cookie: cookieB,
  });
  assert.ok([403, 404].includes(idorRead.status));
  const idorDelete = await requestJson(`/api/resumes/${resumeId}`, {
    method: "DELETE",
    cookie: cookieB,
  });
  assert.ok([403, 404].includes(idorDelete.status));

  // 9. Placement Tracker (Phase 2 stages)
  const placementRes = await requestJson("/api/placements", {
    method: "POST",
    cookie: cookieA,
    body: {
      company: "Acme Cloud",
      role: "Backend Engineer",
      status: "ASSESSMENT",
    },
  });
  assert.equal(placementRes.status, 201);
  const placementId = placementRes.json.data?.id || placementRes.json.id;
  assert.ok(placementId);

  const placementList = await requestJson("/api/placements", {
    cookie: cookieA,
  });
  assert.equal(placementList.status, 200);
  await prisma.linkedInAnalysis.create({
    data: {
      userId: regA.json.id,
      headline: "Backend Engineer",
      skills: ["Node.js"],
      keywords: ["Node.js"],
      recruiterVisibilityScore: 73,
    },
  });
  await prisma.projectAnalysis.create({
    data: {
      userId: regA.json.id,
      githubUrl: "https://example.com/e2e-project",
      projectScore: 81,
      interviewQuestions: [],
      architectureReview: { algorithmAnalysis: { architectureScore: 81 } },
    },
  });
  await prisma.placementApplication.createMany({
    data: [
      {
        userId: regA.json.id,
        company: "Example 1",
        role: "Backend Engineer",
        status: "TECHNICAL",
      },
      {
        userId: regA.json.id,
        company: "Example 2",
        role: "Backend Engineer",
        status: "OFFER",
      },
      {
        userId: regA.json.id,
        company: "Example 3",
        role: "Backend Engineer",
        status: "REJECTED",
      },
      {
        userId: regA.json.id,
        company: "Example 4",
        role: "Backend Engineer",
        status: "APPLIED",
      },
    ],
  });
  const integratedCareer = await requestJson("/api/career/intelligence", {
    cookie: cookieA,
  });
  assert.equal(integratedCareer.status, 200);
  assert.equal(integratedCareer.json.data.placementPatterns[0].sampleSize, 5);
  assert.equal(
    integratedCareer.json.data.readiness.dimensions.find(
      (item) => item.key === "linkedIn",
    )?.score,
    73,
  );
  const dnaCrossModule = await requestJson("/api/career/dna", {
    cookie: cookieA,
  });
  assert.equal(dnaCrossModule.json.data.sources.projects.length, 1);
  assert.equal(dnaCrossModule.json.data.sources.linkedIn.length, 1);

  // Invalid placement status rejected (400)
  const badPlacement = await requestJson("/api/placements", {
    method: "POST",
    cookie: cookieA,
    body: { company: "Acme", role: "SWE", status: "INVALID_STAGE" },
  });
  assert.equal(badPlacement.status, 400);

  // 10. DSA Problems list
  const dsaList = await requestJson("/api/dsa/problems", { cookie: cookieA });
  assert.equal(dsaList.status, 200);

  // 11. Payment integrity: tampered client price/credits rejected
  const tamperedOrder = await requestJson("/api/payment/order", {
    method: "POST",
    cookie: cookieA,
    body: { planId: "pro", amount: 1, credits: 999999 },
  });
  assert.equal(tamperedOrder.status, 400);

  // Invalid signature rejected on verification
  const badSig = await requestJson("/api/payment/verify", {
    method: "POST",
    cookie: cookieA,
    body: {
      razorpay_order_id: "order_nonexistent",
      razorpay_payment_id: "pay_nonexistent",
      razorpay_signature: "invalid_sig",
    },
  });
  assert.ok([400, 403, 404].includes(badSig.status));

  // Duplicate payment verification idempotency (with real DB Payment record + valid HMAC)
  if (process.env.RAZORPAY_KEY_SECRET) {
    const orderId = `order_e2e_${ts}`;
    const paymentId = `pay_e2e_${ts}`;
    const { getPlanConfig } = await import("../src/modules/billing/plans.js");
    const basicPlan = getPlanConfig("basic");
    await prisma.payment.create({
      data: {
        userId: regA.json.id,
        provider: "razorpay",
        providerId: orderId,
        plan: "basic",
        amount: basicPlan.amount,
        currency: basicPlan.currency,
        credits: basicPlan.credits,
        status: "CREATED",
      },
    });
    const sig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const beforeUser = await prisma.user.findUnique({
      where: { id: regA.json.id },
    });
    const verify1 = await requestJson("/api/payment/verify", {
      method: "POST",
      cookie: cookieA,
      body: {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig,
      },
    });
    assert.equal(verify1.status, 200);
    const afterFirst = await prisma.user.findUnique({
      where: { id: regA.json.id },
    });
    assert.equal(afterFirst.credits, beforeUser.credits + basicPlan.credits);

    // Duplicate callback must NOT double-credit
    const verify2 = await requestJson("/api/payment/verify", {
      method: "POST",
      cookie: cookieA,
      body: {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig,
      },
    });
    assert.equal(verify2.status, 200);
    const afterSecond = await prisma.user.findUnique({
      where: { id: regA.json.id },
    });
    assert.equal(afterSecond.credits, afterFirst.credits);
  }

  // 12. Razorpay Webhook verification, mismatch rejection, and idempotent settlement
  if (process.env.RAZORPAY_WEBHOOK_SECRET) {
    const whOrderId = `order_wh_${ts}`;
    const whPaymentId = `pay_wh_${ts}`;
    const { getPlanConfig } = await import("../src/modules/billing/plans.js");
    const proPlan = getPlanConfig("pro");
    await prisma.payment.create({
      data: {
        userId: regA.json.id,
        provider: "razorpay",
        providerId: whOrderId,
        plan: "pro",
        amount: proPlan.amount,
        currency: proPlan.currency,
        credits: proPlan.credits,
        status: "CREATED",
      },
    });

    const payloadObj = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: whPaymentId,
            order_id: whOrderId,
            amount: proPlan.amount,
            currency: proPlan.currency,
          },
        },
      },
    };
    const rawPayload = JSON.stringify(payloadObj);
    const whSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawPayload)
      .digest("hex");

    // Invalid webhook signature rejected
    const badWh = await fetch(`${baseUrl}/api/payment/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "00".repeat(32),
      },
      body: rawPayload,
    });
    assert.equal(badWh.status, 400);

    // Valid webhook settles order and credits once
    const beforeWh = await prisma.user.findUnique({
      where: { id: regA.json.id },
    });
    const goodWh1 = await fetch(`${baseUrl}/api/payment/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": whSig,
      },
      body: rawPayload,
    });
    assert.equal(goodWh1.status, 200);
    const afterWh1 = await prisma.user.findUnique({
      where: { id: regA.json.id },
    });
    assert.equal(afterWh1.credits, beforeWh.credits + proPlan.credits);

    // Duplicate webhook is idempotent
    const goodWh2 = await fetch(`${baseUrl}/api/payment/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": whSig,
      },
      body: rawPayload,
    });
    assert.equal(goodWh2.status, 200);
    const afterWh2 = await prisma.user.findUnique({
      where: { id: regA.json.id },
    });
    assert.equal(afterWh2.credits, afterWh1.credits);
  }

  // 13. Durable Video Analysis Job enqueue, fetch, and idempotency key conflict
  const interview = await prisma.interview.create({
    data: {
      userId: regA.json.id,
      role: "Backend Engineer",
      experience: "2 years",
      mode: "Technical",
      difficulty: "Medium",
      status: "COMPLETED",
    },
  });
  const idemKey = `e2e-job-${ts}`;
  const jobRes1 = await requestJson("/api/video-analysis/jobs", {
    method: "POST",
    cookie: cookieA,
    headers: { "Idempotency-Key": idemKey },
    body: {
      interviewId: interview.id,
      transcript: "System design answer.",
      durationSeconds: 30,
    },
  });
  assert.equal(jobRes1.status, 202);
  const jobId = jobRes1.json.data.id;

  const jobGet = await requestJson(`/api/video-analysis/jobs/${jobId}`, {
    cookie: cookieA,
  });
  assert.equal(jobGet.status, 200);

  // Different payload with same idempotency key rejected with 409
  const jobConflict = await requestJson("/api/video-analysis/jobs", {
    method: "POST",
    cookie: cookieA,
    headers: { "Idempotency-Key": idemKey },
    body: {
      interviewId: interview.id,
      transcript: "Different transcript.",
      durationSeconds: 45,
    },
  });
  assert.equal(jobConflict.status, 409);
});
