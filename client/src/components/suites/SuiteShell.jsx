import React from "react";
import { useNavigate } from "react-router-dom";
import { BsArrowLeft, BsArrowRight } from "react-icons/bs";
import { suiteCatalog } from "../../data/suiteCatalog";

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
    <main className="page-shell min-h-screen px-4 py-8 sm:px-6">
      <div className="wide-shell">
        <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <button
              onClick={() => navigate("/dashboard")}
              className="btn-secondary h-11 w-11 min-h-0 rounded-full p-0"
              aria-label="Back to dashboard"
            >
              <BsArrowLeft />
            </button>
            <div>
              <p className="eyebrow mb-3">
                <Icon /> Feature workspace
              </p>
              <h1 className="text-3xl font-black text-slate-950 sm:text-5xl">
                {suite.title}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-500">
                This page lists the feature area. Scores and AI results are only
                displayed when a connected service returns them.
              </p>
            </div>
          </div>
        </header>

        <section className="surface-card p-5 sm:p-7">
          <h2 className="text-xl font-black text-slate-950">Features</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {suite.features.map((feature) => (
              <li
                key={feature}
                className="rounded-lg bg-slate-50 p-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-100"
              >
                {feature}
              </li>
            ))}
          </ul>

          {liveRoute ? (
            <button
              onClick={() => navigate(liveRoute)}
              className="btn-primary mt-6 px-5 py-3"
            >
              Open connected workflow <BsArrowRight />
            </button>
          ) : (
            <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              No live workflow is connected to this catalog page yet. Use the
              feature APIs directly; this page does not simulate results.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

export default SuiteShell;
