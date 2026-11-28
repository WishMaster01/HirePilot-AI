import { z } from "zod";

export const PLAN_CONFIG = Object.freeze({
  basic: Object.freeze({
    plan: "BASIC",
    amount: 79900,
    currency: "INR",
    credits: 150,
    monthlyCreditLimit: 150,
    interviewLimit: 5,
    resumeAnalysisLimit: 5,
    roadmapLimit: 2,
  }),
  pro: Object.freeze({
    plan: "PRO",
    amount: 249900,
    currency: "INR",
    credits: 650,
    monthlyCreditLimit: 650,
    interviewLimit: 25,
    resumeAnalysisLimit: 25,
    roadmapLimit: 10,
    videoAnalysisEnabled: true,
    projectAnalyzerEnabled: true,
  }),
  premium: Object.freeze({
    plan: "PREMIUM",
    amount: 499900,
    currency: "INR",
    credits: 1500,
    monthlyCreditLimit: 1500,
    interviewLimit: 100,
    resumeAnalysisLimit: 100,
    roadmapLimit: 25,
    videoAnalysisEnabled: true,
    projectAnalyzerEnabled: true,
  }),
});

export const planIdSchema = z.enum(["basic", "pro", "premium"]);
export const orderRequestSchema = z.object({ planId: planIdSchema }).strict();

export const resolvePlanId = (value) =>
  planIdSchema.parse(String(value).toLowerCase());

export const getPlanConfig = (planId) => PLAN_CONFIG[resolvePlanId(planId)];
