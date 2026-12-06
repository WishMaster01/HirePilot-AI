import { useNavigate } from "react-router-dom";
import { BsArrowRight, BsHouseDoor, BsMic, BsStars } from "react-icons/bs";
import { suiteCatalog } from "../data/suiteCatalog";
import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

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
    <div className="page-shell min-h-screen">
      <main id="main-content" tabIndex={-1} className="wide-shell py-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow mb-3">Suite dashboard</p>
            <h1 className="text-3xl font-black text-slate-950 sm:text-5xl">
              HirePilot AI Career Platform
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-500 sm:text-base">
              Choose a workspace to open its available career tools. Account,
              usage, and analysis details are shown by the connected feature
              pages.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
            <button
              onClick={() => navigate("/")}
              className="btn-secondary w-fit px-5 py-3"
            >
              <BsHouseDoor /> Home
            </button>
            <button
              onClick={() => navigate("/mock-interview")}
              className="btn-primary w-fit px-5 py-3"
            >
              <BsMic /> Start AI Mock Interview
            </button>
            <button
              onClick={() => navigate("/career-intelligence")}
              className="btn-secondary w-fit px-5 py-3"
            >
              <BsStars /> Career Intelligence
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
                <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-black uppercase tracking-wide text-emerald-800">
                    Next best action
                  </p>
                  <p className="mt-1 font-semibold text-emerald-950">
                    {nextAction}
                  </p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {Object.entries(career.dimensions).map(([name, metric]) => (
                    <div key={name} className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        {name.replace(/[A-Z]/g, " $&")}
                      </p>
                      <p className="mt-1 text-xl font-black">
                        {metric.score === null
                          ? "Add evidence"
                          : `${metric.score}%`}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {metric.nextAction}
                      </p>
                      <p className="mt-1 text-[10px] font-bold text-slate-400">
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
                className="group overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-950/10"
              >
                <div className="h-1.5 bg-linear-to-r from-emerald-500 via-cyan-500 to-blue-500" />
                <div className="p-5">
                  <div className="mb-5 flex items-start justify-between gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-950 text-white shadow-md shadow-slate-950/15">
                      <Icon />
                    </div>
                  </div>
                  <h2 className="text-lg font-black text-slate-950">
                    {suite.title}
                  </h2>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {suite.features.slice(0, 3).map((feature) => (
                      <span
                        key={feature}
                        className="rounded-md bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600 ring-1 ring-slate-100"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <p className="text-sm font-black text-slate-700">
                      Open tools
                    </p>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-600 group-hover:text-white">
                      <BsArrowRight />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
