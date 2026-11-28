import { PLAN_CONFIG as BILLING_PLANS } from "../billing/plans.js";

const descriptions = {
  free: {
    name: "Free",
    features: ["Mock interviews", "Basic resume analysis"],
  },
  basic: { name: "Basic", features: ["Resume AI", "Job matching", "Roadmaps"] },
  pro: {
    name: "Pro",
    features: ["Video analysis", "Project analyzer", "AI mentor"],
  },
  premium: {
    name: "Premium",
    features: ["Advanced analytics", "Higher limits", "Priority workflows"],
  },
};

export const PLAN_CONFIG = [
  {
    key: "free",
    ...descriptions.free,
    price: 0,
    currency: "INR",
    credits: 100,
  },
  ...Object.entries(BILLING_PLANS).map(([key, plan]) => ({
    key,
    ...descriptions[key],
    price: plan.amount,
    currency: plan.currency,
    credits: plan.credits,
  })),
];
