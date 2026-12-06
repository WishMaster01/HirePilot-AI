import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  completeCareerAction,
  getCareerMilestones,
  getCareerProgress,
  getCareerTimeline,
  recalculateCareerIntelligence,
} from "../careerIntelligenceApi";

const scoreText = (score) =>
  Number.isFinite(score) ? `${score}/100` : "Not enough data";
const dateText = (value) => (value ? new Date(value).toLocaleDateString() : "");

export default function CareerIntelligenceDashboard() {
  const [intelligence, setIntelligence] = useState(null);
  const [progress, setProgress] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingAction, setSavingAction] = useState("");
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState(null);
  const [selectedSkill, setSelectedSkill] = useState(null);

  useEffect(() => {
    if (!selectedSkill) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSelectedSkill(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedSkill]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const engineResponse = await recalculateCareerIntelligence();
      const [progressResponse, timelineResponse, milestoneResponse] =
        await Promise.all([
          getCareerProgress(),
          getCareerTimeline(),
          getCareerMilestones(),
        ]);
      const engine = engineResponse.data.data;
      setIntelligence({
        ...engine,
        actions: engine.persistedActions || engine.actions || [],
      });
      setProgress(progressResponse.data.data);
      setTimeline(timelineResponse.data.data || []);
      setMilestones(milestoneResponse.data.data || []);
    } catch (requestError) {
      setError(
        requestError.error?.message ||
          "Career intelligence could not be refreshed from your saved activity. Retry to try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const markComplete = async (actionId) => {
    setSavingAction(actionId);
    setError("");
    try {
      const response = await completeCareerAction(actionId);
      setOutcome(response.data.data.outcome);
      await refresh();
    } catch (requestError) {
      setError(
        requestError.error?.message ||
          "This action could not be recorded. Refresh and retry.",
      );
    } finally {
      setSavingAction("");
    }
  };

  if (loading && !intelligence)
    return (
      <section className="page-shell py-6" aria-busy="true" role="status">
        <div className="surface-card animate-pulse p-6">
          <span className="sr-only">
            Calculating evidence-backed career readiness
          </span>
          <div className="h-7 w-1/3 rounded bg-slate-200" />
          <div className="mt-4 h-24 rounded bg-slate-100" />
        </div>
      </section>
    );

  const readiness = intelligence?.readiness;
  const nextAction = intelligence?.actions?.[0];
  const modulePath = (module) =>
    ({
      dsa: "/coding-dsa",
      interviews: "/interview-preparation",
      resume: "/resume-intelligence",
      projects: "/project-analyzer",
      jobs: "/job-matching",
      placements: "/placement-tracker",
      roadmap: "/roadmap-generator",
      linkedin: "/linkedin-optimizer",
      career: "/career-intelligence",
    })[module] || "/career-intelligence";

  return (
    <section
      className="page-shell grid gap-5 pb-8"
      aria-labelledby="career-engine-title"
    >
      <header className="surface-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
            Calculated from saved evidence
          </p>
          <h1
            id="career-engine-title"
            className="mt-1 text-2xl font-black text-slate-950"
          >
            Career Intelligence
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Readiness, role gaps, and suggested actions update from your saved
            profile and activity. Completing an action alone never raises a
            score.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="btn-secondary px-4 py-2"
        >
          {loading ? "Recalculating…" : "Recalculate from evidence"}
        </button>
      </header>

      {error && (
        <div
          className="surface-card flex flex-wrap items-center justify-between gap-3 p-4"
          role="alert"
        >
          <p className="text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="btn-secondary px-3 py-2"
          >
            Retry
          </button>
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
        <article
          className="surface-card p-5 sm:p-7"
          aria-labelledby="readiness-title"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="readiness-title" className="text-lg font-bold">
                Career readiness
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {readiness?.explanation}
              </p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-black">
                {scoreText(readiness?.score)}
              </p>
              <p className="text-sm text-slate-500">
                Confidence: {readiness?.confidence || "UNKNOWN"}
              </p>
            </div>
          </div>
          {readiness?.score === null && (
            <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              Not enough data yet. Complete your profile and add at least one
              scored activity to establish readiness.
            </p>
          )}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {(readiness?.dimensions || []).map((item) => (
              <div
                key={item.key}
                className="rounded-lg border border-slate-200 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{item.title}</h3>
                  <span className="text-sm font-bold">
                    {scoreText(item.score)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Confidence: {item.confidence} · Weight:{" "}
                  {readiness.weightingMethod?.[item.key]}%
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {item.explanation}
                </p>
                {item.evidence?.length > 0 && (
                  <ul className="mt-2 list-inside list-disc text-xs text-slate-500">
                    {item.evidence.slice(0, 3).map((evidence) => (
                      <li key={evidence}>{evidence}</li>
                    ))}
                  </ul>
                )}
                {item.contributionPoints !== null && (
                  <p className="mt-2 text-xs text-slate-500">
                    Weighted score component:{" "}
                    {item.weightedContribution.toFixed(1)} points · contribution
                    vs overall score: {item.contributionPoints > 0 ? "+" : ""}
                    {item.contributionPoints.toFixed(1)} points
                  </p>
                )}
              </div>
            ))}
          </div>
          {(readiness?.strengths?.length > 0 ||
            readiness?.weaknesses?.length > 0) && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="font-semibold">Strengths</h3>
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {(readiness.strengths || []).map((item) => (
                    <li key={item.dimension}>
                      {item.dimension}: {item.explanation}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold">Improvement factors</h3>
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {(readiness.weaknesses || []).map((item) => (
                    <li key={item.dimension}>
                      {item.dimension}: {item.explanation}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </article>

        <article
          className="surface-card p-5 sm:p-7"
          aria-labelledby="next-action-title"
        >
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
            Next best action
          </p>
          <h2 id="next-action-title" className="mt-2 text-xl font-black">
            {nextAction?.title || "Add career evidence"}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {nextAction?.reason ||
              "Save a target role, resume analysis, project, or interview result to generate a relevant action."}
          </p>
          {nextAction && (
            <div className="mt-4 grid gap-2 text-sm text-slate-600">
              <p>
                Impact: <strong>{nextAction.impact}</strong>
              </p>
              <p>
                Effort: <strong>{nextAction.effort}</strong>
              </p>
              <p>
                Priority: <strong>{nextAction.priority}/100</strong>
              </p>
              <Link
                className="btn-primary mt-2 w-fit px-4 py-2"
                to={modulePath(nextAction.targetModule)}
              >
                Open {nextAction.targetModule}
              </Link>
              {nextAction.id && (
                <button
                  type="button"
                  onClick={() => markComplete(nextAction.id)}
                  disabled={Boolean(savingAction)}
                  className="btn-secondary w-fit px-4 py-2"
                >
                  {savingAction === nextAction.id
                    ? "Saving…"
                    : "Mark action complete"}
                </button>
              )}
            </div>
          )}
          {outcome && (
            <p
              className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-900"
              role="status"
            >
              {outcome.newEvidenceAvailable
                ? "Completed; new saved evidence was detected. Readiness is recalculated from that evidence."
                : "Completion recorded. No new evidence was detected, so readiness did not change."}
            </p>
          )}
          {intelligence?.actions?.length > 1 && (
            <section
              className="mt-6 border-t border-slate-200 pt-4"
              aria-labelledby="action-center-title"
            >
              <h3 id="action-center-title" className="font-semibold">
                Action Center
              </h3>
              <ol className="mt-3 space-y-3">
                {intelligence.actions.slice(1, 5).map((action, index) => (
                  <li
                    key={action.id || action.actionKey}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {index + 2}. {action.impact} impact · {action.effort}
                        </p>
                        <p className="mt-1 font-semibold">{action.title}</p>
                        <p className="mt-1 text-sm text-slate-600">
                          {action.reason}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Source: {action.source} · Priority: {action.priority}
                          /100
                        </p>
                      </div>
                      <Link
                        className="btn-secondary shrink-0 px-3 py-2 text-sm"
                        to={modulePath(action.targetModule)}
                      >
                        Open
                      </Link>
                    </div>
                    {action.id && (
                      <button
                        type="button"
                        onClick={() => markComplete(action.id)}
                        disabled={Boolean(savingAction)}
                        className="mt-3 text-sm font-semibold text-blue-700 underline disabled:opacity-50"
                      >
                        {savingAction === action.id
                          ? "Saving…"
                          : "Record completion"}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article
          className="surface-card p-5 sm:p-7"
          aria-labelledby="gaps-title"
        >
          <h2 id="gaps-title" className="text-lg font-bold">
            Target role skill gaps
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {intelligence?.targetRoleAnalysis?.targetRole?.roleTitle ||
              "No target role selected"}{" "}
            · {intelligence?.targetRoleAnalysis?.explanation}
          </p>
          {intelligence?.targetRoleAnalysis?.coverageScore !== null && (
            <p className="mt-3 text-sm font-semibold">
              Evidence coverage: {intelligence.targetRoleAnalysis.coverageScore}
              % · Confidence: {intelligence.targetRoleAnalysis.confidence}
            </p>
          )}
          <div className="mt-4 space-y-3">
            {(intelligence?.targetRoleAnalysis?.gaps || []).map((gap) => (
              <div
                key={gap.skill}
                className="rounded-lg border border-slate-200 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSkill(gap)}
                    className="text-left font-semibold text-teal-800 underline-offset-2 hover:underline"
                  >
                    {gap.skill}
                  </button>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-xs">
                    {gap.status} → {gap.targetLevel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Importance: {gap.importance} · Impact: {gap.impact} · Effort:{" "}
                  {gap.effort}
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {gap.recommendation}
                </p>
                {gap.evidence.map((item, index) => (
                  <p
                    key={`${item.sourceType}-${item.sourceId}-${index}`}
                    className="mt-1 text-xs text-slate-500"
                  >
                    Evidence: {item.sourceType} · {item.claim}
                  </p>
                ))}
              </div>
            ))}
            {!intelligence?.targetRoleAnalysis?.gaps?.length && (
              <p className="text-sm text-slate-600">
                Add requirements to a target role or save job matches to
                calculate skill gaps.
              </p>
            )}
          </div>
        </article>

        <article className="surface-card grid content-start gap-5 p-5 sm:p-7">
          <section aria-labelledby="risks-title">
            <h2 id="risks-title" className="text-lg font-bold">
              Risks and opportunities
            </h2>
            <ul className="mt-3 space-y-2">
              {(intelligence?.risks || []).map((item) => (
                <li
                  key={item.code}
                  className="rounded-lg border border-amber-200 bg-amber-50 p-3"
                >
                  <strong>{item.title}</strong>
                  <p className="mt-1 text-sm text-slate-600">
                    {item.explanation}
                  </p>
                </li>
              ))}
              {(intelligence?.opportunities || []).map((item) => (
                <li
                  key={item.code}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"
                >
                  <strong>{item.title}</strong>
                  <p className="mt-1 text-sm text-slate-600">
                    {item.explanation}
                  </p>
                  <span className="text-xs text-slate-500">
                    {item.classification}
                  </span>
                </li>
              ))}
              {!intelligence?.risks?.length &&
                !intelligence?.opportunities?.length && (
                  <li className="text-sm text-slate-600">
                    No evidence-based risks or opportunities identified yet.
                  </li>
                )}
            </ul>
          </section>
          <section aria-labelledby="interview-signals-title">
            <h2 id="interview-signals-title" className="text-lg font-bold">
              Interview coaching signals
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              AI hypotheses from saved interview feedback. Repeated signals help
              personalize practice; they do not overwrite skill proficiency.
            </p>
            <ul className="mt-2 space-y-2 text-sm text-slate-600">
              {(intelligence?.interviewWeaknessSignals || []).map((item) => (
                <li key={item.weakness} className="rounded-lg bg-slate-50 p-3">
                  <strong>{item.weakness}</strong>
                  <p>
                    {item.occurrences} interview
                    {item.occurrences === 1 ? "" : "s"} · Confidence:{" "}
                    {item.confidence} · {item.roles.join(", ")}
                  </p>
                </li>
              ))}
              {!intelligence?.interviewWeaknessSignals?.length && (
                <li>No structured interview weakness has been saved yet.</li>
              )}
            </ul>
          </section>
          <section aria-labelledby="milestones-title">
            <h2 id="milestones-title" className="text-lg font-bold">
              Career milestones
            </h2>
            <ul className="mt-2 space-y-2 text-sm text-slate-600">
              {milestones.map((item) => (
                <li key={item.id} className="rounded-lg bg-slate-50 p-3">
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                  <span className="text-xs">{dateText(item.achievedAt)}</span>
                </li>
              ))}
              {!milestones.length && (
                <li>No evidence-backed milestones yet.</li>
              )}
            </ul>
          </section>
          <section aria-labelledby="progress-title">
            <h2 id="progress-title" className="text-lg font-bold">
              Readiness progress
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {progress?.change === null || progress?.change === undefined
                ? progress?.explanation
                : `Change since the previous evidence snapshot: ${progress.change > 0 ? "+" : ""}${progress.change} points`}
            </p>
            <ol className="mt-2 flex flex-wrap gap-2">
              {(progress?.snapshots || []).slice(-6).map((snapshot) => (
                <li
                  key={snapshot.id}
                  className="rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  {dateText(snapshot.createdAt)} ·{" "}
                  {scoreText(snapshot.readinessScore)}
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="timeline-title">
            <h2 id="timeline-title" className="text-lg font-bold">
              Recent career events
            </h2>
            <ul className="mt-2 space-y-2 text-sm text-slate-600">
              {timeline.slice(0, 5).map((item) => (
                <li key={item.id} className="flex justify-between gap-3">
                  <span>
                    {item.eventType.replaceAll("_", " ").toLowerCase()}
                  </span>
                  <time>{dateText(item.createdAt)}</time>
                </li>
              ))}
              {!timeline.length && (
                <li>
                  No source events recorded yet. Recalculation records events
                  from saved activity.
                </li>
              )}
            </ul>
          </section>
          <section aria-labelledby="placement-patterns-title">
            <h2 id="placement-patterns-title" className="text-lg font-bold">
              Application patterns
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Role groups appear only after five tracked applications. Current
              stages are used; rejected applications do not reveal their earlier
              stages.
            </p>
            <ul className="mt-2 space-y-2 text-sm text-slate-600">
              {(intelligence?.placementPatterns || []).map((item) => (
                <li key={item.role} className="rounded-lg bg-slate-50 p-3">
                  <strong>{item.role}</strong>
                  <p>
                    {item.interviews}/{item.applications} currently at advanced
                    stages ({item.interviewConversion}%) · {item.offers} offers
                    · {item.rejections} rejections
                  </p>
                </li>
              ))}
              {!intelligence?.placementPatterns?.length && (
                <li>
                  Track at least five applications for a role to see a pattern.
                </li>
              )}
            </ul>
          </section>
        </article>
      </section>

      {selectedSkill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setSelectedSkill(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="skill-detail-title"
            className="surface-card max-h-[85vh] w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow mb-1">Skill detail</p>
                <h2
                  id="skill-detail-title"
                  className="text-2xl font-black text-slate-950"
                >
                  {selectedSkill.skill}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSkill(null)}
                className="btn-secondary px-3 py-1.5 text-xs"
                aria-label="Close skill detail"
              >
                Close
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-sm">
              <div>
                <dt className="text-xs font-bold uppercase text-slate-500">
                  Current status
                </dt>
                <dd className="font-semibold text-slate-900">
                  {selectedSkill.status}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-slate-500">
                  Target level
                </dt>
                <dd className="font-semibold text-slate-900">
                  {selectedSkill.targetLevel}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-slate-500">
                  Importance
                </dt>
                <dd className="font-semibold text-slate-900">
                  {selectedSkill.importance}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-slate-500">
                  Impact / Effort
                </dt>
                <dd className="font-semibold text-slate-900">
                  {selectedSkill.impact} · {selectedSkill.effort}
                </dd>
              </div>
            </dl>
            <div className="mt-4">
              <h3 className="text-sm font-bold text-slate-900">
                Recommended action
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {selectedSkill.recommendation}
              </p>
            </div>
            <div className="mt-4">
              <h3 className="text-sm font-bold text-slate-900">
                Supporting evidence ({selectedSkill.evidence?.length || 0})
              </h3>
              {selectedSkill.evidence?.length ? (
                <ul className="mt-2 space-y-2 text-xs text-slate-600">
                  {selectedSkill.evidence.map((item, idx) => (
                    <li
                      key={`${item.sourceType}-${item.sourceId}-${idx}`}
                      className="rounded border border-slate-200 p-2.5"
                    >
                      <span className="font-bold text-slate-800">
                        {item.sourceType}
                      </span>
                      {item.origin ? ` (${item.origin})` : ""}: {item.claim}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  No verified evidence recorded for this skill yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
