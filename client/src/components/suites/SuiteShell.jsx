import React from "react";
import { useNavigate } from "react-router-dom";
import { BsArrowRight } from "react-icons/bs";
import { suiteCatalog } from "../../data/suiteCatalog";
import AppShell from "../layout/AppShell";

const liveRoutes = {
  "career-intelligence": "/career-intelligence",
  "resume-intelligence": "/resume-ai",
  "job-placement": "/job-matching",
  "interview-preparation": "/mock-interview",
  "coding-dsa": "/dsa-coach",
  "portfolio-branding": "/project-analyzer",
  "ai-mentor": "/mentor-chat",
  community: "/community",
  gamification: "/gamification",
  "billing-subscription": "/pricing",
  administration: "/admin",
};

function SuiteShell({ suiteKey }) {
  const navigate = useNavigate();
  const suite = suiteCatalog.find((item) => item.key === suiteKey);

  if (!suite) return null;
  const Icon = suite.icon;
  const liveRoute = liveRoutes[suite.key];

  return (
    <AppShell>
      <header className="mb-6">
        <p className="eyebrow mb-3">
          <Icon /> Feature workspace
        </p>
        <h1 className="font-display text-2xl font-extrabold text-[#0B2536] sm:text-4xl">
          {suite.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#4B6475]">
          This page lists the feature area. Scores and AI results are only
          displayed when a connected service returns them.
        </p>
      </header>

      <section className="surface-card p-5 sm:p-7">
        <h2 className="font-display text-xl font-extrabold text-[#0B2536]">
          Features
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {suite.features.map((feature) => (
            <li
              key={feature}
              className="surface-card-muted p-4 text-sm font-semibold text-[#0B2536]"
            >
              {feature}
            </li>
          ))}
        </ul>

        {liveRoute ? (
          <button
            onClick={() => navigate(liveRoute)}
            className="btn-primary mt-6 px-5 py-3 text-sm"
          >
            Open connected workflow <BsArrowRight />
          </button>
        ) : (
          <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            No live workflow is connected to this catalog page yet. Use the
            feature APIs directly; this page does not simulate results.
          </p>
        )}
      </section>
    </AppShell>
  );
}

export default SuiteShell;
