import { useNavigate } from "react-router-dom";
import { BsArrowRight, BsMic, BsStars } from "react-icons/bs";
import { suiteCatalog } from "../data/suiteCatalog";
import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import AppShell from "../components/layout/AppShell";

function Dashboard() {
  const navigate = useNavigate();
  const [career, setCareer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadCareer = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/api/career-intelligence");
      setCareer(response.data.data);
    } catch (requestError) {
      setError(
        requestError?.error?.message ||
          "Career progress could not be loaded. Check your connection and retry.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    loadCareer();
  }, [loadCareer]);

  const nextAction =
    career?.readiness?.score === null || !career
      ? "Complete your career profile or upload a resume to establish your first evidence."
      : Object.entries(career.dimensions || {})
          .filter(([, metric]) => metric.score !== null && metric.score < 70)
          .sort((a, b) => a[1].score - b[1].score)[0]?.[1]?.nextAction ||
        "Keep your career evidence current and continue practicing.";

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow mb-3">Career Co-Pilot Hub</p>
          <h1 className="font-display text-2xl font-extrabold text-[#0B2536] sm:text-4xl">
            HirePilot AI Career Platform
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#4B6475]">
            Choose a workspace to open its available career tools. Account,
            usage, and analysis details are shown by the connected feature pages.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 lg:justify-end">
          <button
            onClick={() => navigate("/mock-interview")}
            className="btn-primary w-fit px-5 py-2.5 text-sm"
          >
            <BsMic /> Start AI Mock Interview
          </button>
          <button
            onClick={() => navigate("/career-intelligence")}
            className="btn-secondary w-fit px-5 py-2.5 text-sm"
          >
            <BsStars className="text-[#0E8A98]" /> Career Intelligence
          </button>
        </div>
      </div>

        <section className="surface-card mb-8 p-5 sm:p-6" aria-live="polite">
          {loading ? (
            <div className="animate-pulse space-y-3" role="status">
              <span className="sr-only">Loading career progress</span>
              <div className="h-7 w-1/3 rounded bg-slate-200" />
              <div className="h-16 rounded bg-slate-100" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((item) => (
                  <div key={item} className="h-24 rounded bg-slate-100" />
                ))}
              </div>
            </div>
          ) : error ? (
            <div role="alert">
              <h2 className="text-xl font-black">
                Career progress is unavailable
              </h2>
              <p className="mt-2 text-sm text-slate-600">{error}</p>
              <button
                onClick={loadCareer}
                className="btn-primary mt-4 px-4 py-2"
              >
                Retry
              </button>
            </div>
          ) : (
            career && (
              <>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="eyebrow mb-2">
                      Career progress · algorithmic from saved evidence
                    </p>
                    <h2 className="text-2xl font-black">
                      {career.readiness.score === null
                        ? "Build your career evidence"
                        : `Readiness ${career.readiness.score}%`}
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm text-slate-600">
                      {career.readiness.score === null
                        ? "Save your profile, resume, or first interview to begin. Scores stay hidden until there is evidence."
                        : career.readiness.explanation}
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("/career-intelligence")}
                    className="btn-primary px-4 py-2"
                  >
                    View evidence
                  </button>
                </div>
                <div className="mt-5 rounded-xl border border-cyan-200 bg-cyan-50/70 p-4">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#074F60]">
                    Next best action
                  </p>
                  <p className="mt-1 font-semibold text-[#0B2536]">
                    {nextAction}
                  </p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {Object.entries(career.dimensions).map(([name, metric]) => (
                    <div key={name} className="surface-card-muted p-3.5">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#5A7587]">
                        {name.replace(/[A-Z]/g, " $&")}
                      </p>
                      <p className="mt-1 font-display text-xl font-extrabold text-[#0B2536]">
                        {metric.score === null
                          ? "Add evidence"
                          : `${metric.score}%`}
                      </p>
                      <p className="mt-1 text-xs text-[#4B6475]">
                        {metric.nextAction}
                      </p>
                      <p className="mt-1 text-[10px] font-bold text-[#6C8494]">
                        WHAT IS THIS? {metric.explanation}
                      </p>
                    </div>
                  ))}
                </div>
                {Boolean(career.targetRoleAnalysis?.gaps?.length) && (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black uppercase tracking-wide text-slate-600">
                        Priority skill gaps
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate("/career-intelligence")}
                        className="text-xs font-bold text-teal-800 hover:underline"
                      >
                        Open Skill Details
                      </button>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      {career.targetRoleAnalysis.gaps.slice(0, 3).map((gap) => (
                        <div
                          key={gap.skill}
                          className="rounded border border-slate-200 bg-white p-2.5 text-xs"
                        >
                          <p className="font-bold text-slate-900">
                            {gap.skill}
                          </p>
                          <p className="text-slate-600">
                            {gap.status} → {gap.targetLevel} · Impact:{" "}
                            {gap.impact}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          )}
          {!loading && !error && !career && (
            <div>
              <h2 className="text-xl font-black">
                Start building your career evidence
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Complete your career profile or upload a resume to see progress
                and personalized next steps.
              </p>
              <button
                onClick={() => navigate("/career-intelligence")}
                className="btn-primary mt-4 px-4 py-2"
              >
                Complete career profile
              </button>
            </div>
          )}
        </section>

        <div className="mt-8 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-3">Interactive suites</p>
            <h2 className="text-2xl font-black text-slate-950 sm:text-3xl">
              Choose a workspace
            </h2>
          </div>
          <p className="hidden max-w-md text-right text-sm leading-relaxed text-slate-500 md:block">
            Workspace cards describe available feature areas. Scores and
            activity are only shown when returned by a connected service.
          </p>
        </div>

        <section className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {suiteCatalog.map((suite) => {
            const Icon = suite.icon;
            return (
              <button
                key={suite.key}
                onClick={() => navigate(suite.path)}
                className="surface-card lift-card group overflow-hidden text-left"
              >
                <div className="h-1.5 bg-gradient-to-r from-[#043946] via-[#0E8A98] to-[#38BDF8]" />
                <div className="p-5">
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#064D5D] to-[#14A3B5] text-white shadow-md shadow-cyan-900/15">
                      <Icon />
                    </div>
                  </div>
                  <h2 className="font-display text-lg font-extrabold text-[#0B2536]">
                    {suite.title}
                  </h2>
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {suite.features.slice(0, 3).map((feature) => (
                      <span
                        key={feature}
                        className="rounded-lg bg-cyan-50/90 px-2.5 py-1 text-xs font-bold text-[#074F60] ring-1 ring-cyan-100"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-cyan-100 pt-4">
                    <p className="text-sm font-bold text-[#0B2536]">
                      Open tools
                    </p>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-50 text-[#0E8A98] transition group-hover:bg-[#0E8A98] group-hover:text-white">
                      <BsArrowRight />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>
    </AppShell>
  );
}

export default Dashboard;
