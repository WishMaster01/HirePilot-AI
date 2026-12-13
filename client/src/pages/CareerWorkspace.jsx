import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import VideoAnalysisPanel from "../features/videoAnalysis/VideoAnalysisPanel";
import AppShell from "../components/layout/AppShell";

const actions = {
  career: {
    title: "Career Intelligence",
    submit: "Save Career DNA",
    endpoint: "/api/career-profile",
    method: "patch",
  },
  resume: {
    title: "Resume Intelligence",
    submit: "Analyze resume",
    endpoint: "/api/resume/analyze",
    method: "post",
  },
  jobs: {
    title: "Job Matching",
    submit: "Analyze match",
    endpoint: "/api/job-matches/analyze",
    method: "post",
  },
  placement: {
    title: "Placement Tracker",
    submit: "Add application",
    endpoint: "/api/placements",
    method: "post",
  },
  interview: {
    title: "Interview Practice",
    submit: "Create interview",
    endpoint: "/api/interviews",
    method: "post",
  },
  dsa: {
    title: "DSA Coach",
    submit: "Save assessment",
    endpoint: "/api/dsa/assessment",
    method: "post",
  },
  project: {
    title: "Project Analyzer",
    submit: "Analyze project",
    endpoint: "/api/projects/analyze",
    method: "post",
  },
  linkedin: {
    title: "LinkedIn Optimizer",
    submit: "Analyze profile",
    endpoint: "/api/linkedin/analyze",
    method: "post",
  },
  mentor: {
    title: "AI Career Mentor",
    submit: "Ask mentor",
    endpoint: "/api/mentor/chat",
    method: "post",
  },
  roadmap: {
    title: "Personalized Learning Roadmap",
    submit: "Generate roadmap",
    endpoint: "/api/roadmaps/generate",
    method: "post",
  },
};

const fields = {
  career: [
    ["education", "Education", "text"],
    ["degree", "Degree", "text"],
    ["graduationYear", "Graduation year", "year"],
    ["experienceLevel", "Experience level", "text"],
    ["experience", "Experience", "textarea"],
    ["location", "Current location", "text"],
    ["preferredLocations", "Preferred locations (comma separated)", "list"],
    ["workPreference", "Work preference", "text"],
    ["techStack", "Skills (comma separated)", "list"],
    ["projects", "Projects (comma separated)", "list"],
    ["interests", "Target roles and interests (comma separated)", "list"],
  ],
  resume: [
    [
      "content",
      "Resume text (or upload a text based PDF/TXT below)",
      "textarea",
    ],
    ["jobDescription", "Target job description (optional)", "textarea"],
  ],
  jobs: [
    ["resumeText", "Resume or career summary", "textarea"],
    ["targetRoles", "Target roles (comma separated)", "list"],
    ["jobSkills", "Required job skills (comma separated)", "list"],
    ["jobDescription", "Job description", "textarea"],
  ],
  placement: [
    ["company", "Company", "text"],
    ["role", "Role", "text"],
    ["status", "Stage", "status"],
    ["notes", "Notes", "textarea"],
  ],
  interview: [
    ["role", "Target role", "text"],
    ["company", "Company (optional)", "text"],
    ["experience", "Experience level", "text"],
    ["mode", "Interview type", "text"],
    ["difficulty", "Difficulty", "difficulty"],
  ],
  dsa: [
    ["topic", "Topic", "text"],
    ["answers", "Practice reflection (or where are you stuck?)", "textarea"],
    ["code", "Code to review (optional)", "textarea"],
    ["language", "Programming language", "text"],
    ["timeSpentSeconds", "Time spent in seconds (optional)", "number"],
    ["mistakes", "Mistakes or patterns (comma separated)", "list"],
  ],
  project: [
    ["githubUrl", "Repository URL", "text"],
    ["readme", "README or project summary", "textarea"],
    ["filePaths", "Important file paths (comma separated)", "list"],
  ],
  linkedin: [
    ["profileUrl", "Profile URL (optional)", "text"],
    ["headline", "Headline", "text"],
    ["about", "About section", "textarea"],
    ["targetRoleKeywords", "Target role keywords (comma separated)", "list"],
  ],
  mentor: [["message", "What do you want help with?", "textarea"]],
  roadmap: [
    ["role", "Target role", "text"],
    ["timeline", "Available timeline", "text"],
  ],
};

const emptyForms = Object.fromEntries(
  Object.keys(actions).map((key) => [key, {}]),
);
const historyEndpoints = {
  resume: "/api/resumes",
  jobs: "/api/job-matches",
  placement: "/api/placements",
  interview: "/api/interviews",
  project: "/api/projects/analyses",
  linkedin: "/api/linkedin/analyses",
  mentor: "/api/mentor/sessions",
  roadmap: "/api/roadmaps",
};
const intelligenceWorkspaces = new Set(["career", "dsa", "placement"]);
const arrayFields = new Set([
  "techStack",
  "projects",
  "interests",
  "targetRoles",
  "strengths",
  "weaknesses",
  "targetRoleKeywords",
  "preferredLocations",
  "mistakes",
]);
const humanize = (value) =>
  String(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .replace(/^./, (letter) => letter.toUpperCase());
function ResultValue({ value }) {
  if (value === null || value === undefined || value === "")
    return <span className="text-slate-400">Not provided</span>;
  if (Array.isArray(value))
    return value.length ? (
      <ul className="grid list-disc gap-1 pl-5">
        {value.slice(0, 30).map((item, index) => (
          <li key={index}>
            <ResultValue value={item} />
          </li>
        ))}
      </ul>
    ) : (
      <span className="text-slate-400">None</span>
    );
  if (typeof value === "object") {
    const entries = Object.entries(value).slice(0, 30);
    return entries.length ? (
      <dl className="grid gap-3 sm:grid-cols-2">
        {entries.map(([key, item]) => (
          <div key={key} className="min-w-0">
            <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {humanize(key)}
            </dt>
            <dd className="mt-1 wrap-break-word text-sm text-slate-800">
              <ResultValue value={item} />
            </dd>
          </div>
        ))}
      </dl>
    ) : (
      <span className="text-slate-400">None</span>
    );
  }
  return (
    <span className="whitespace-pre-wrap wrap-break-word">{String(value)}</span>
  );
}
const isRequired = (workspace, key, resumeFile) => {
  if (workspace === "resume") return key === "content" && !resumeFile;
  if (workspace === "career" || workspace === "linkedin") return false;
  if (workspace === "jobs") return key === "targetRoles";
  if (workspace === "placement") return ["company", "role"].includes(key);
  if (workspace === "interview")
    return ["role", "experience", "mode"].includes(key);
  if (workspace === "dsa") return key === "topic";
  if (workspace === "project") return key === "githubUrl";
  if (workspace === "mentor") return key === "message";
  if (workspace === "roadmap") return false;
  return false;
};

export default function CareerWorkspace({ workspace = "career", embedded = false }) {
  const config = actions[workspace] || actions.career;
  const [form, setForm] = useState(emptyForms[workspace] || {});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [intelligence, setIntelligence] = useState(null);
  const [intelligenceLoading, setIntelligenceLoading] = useState(true);
  const [intelligenceError, setIntelligenceError] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [mentorSessionId, setMentorSessionId] = useState(null);
  const [resumeMode, setResumeMode] = useState("analyze");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(
    Boolean(historyEndpoints[workspace]),
  );
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const historyPageRef = useRef(1);
  const [historyError, setHistoryError] = useState("");
  const [progress, setProgress] = useState("");
  const [stageSaving, setStageSaving] = useState(null);
  const loadIntelligence = useCallback(async () => {
    setIntelligenceLoading(true);
    setIntelligenceError("");
    try {
      const response = await api.get("/api/career-intelligence");
      const value = response.data.data;
      setIntelligence(value);
      if (workspace === "dsa")
        setHistory([
          ...(value.data.dsa || []),
          ...(value.data.submissions || []),
        ]);
    } catch (requestError) {
      setIntelligenceError(
        requestError.error?.message ||
          "Career evidence could not be loaded. Retry to refresh it.",
      );
    } finally {
      setIntelligenceLoading(false);
    }
  }, [workspace]);
  const loadHistory = useCallback(
    async (append = false) => {
      if (!historyEndpoints[workspace]) {
        setHistoryLoading(false);
        return;
      }
      const page = append ? historyPageRef.current + 1 : 1;
      if (append) setHistoryLoadingMore(true);
      else setHistoryLoading(true);
      setHistoryError("");
      try {
        const response = await api.get(historyEndpoints[workspace], {
          params: { page, pageSize: 15 },
        });
        const rows = Array.isArray(response.data.data)
          ? response.data.data
          : [];
        setHistory((current) => (append ? [...current, ...rows] : rows));
        historyPageRef.current = page;
        setHistoryHasMore(Boolean(response.data.pagination?.hasMore));
      } catch (requestError) {
        setHistoryError(
          requestError.error?.message ||
            "Saved history could not be loaded. Retry to try again.",
        );
      } finally {
        setHistoryLoading(false);
        setHistoryLoadingMore(false);
      }
    },
    [workspace],
  );
  useEffect(() => {
    if (intelligenceWorkspaces.has(workspace)) loadIntelligence();
    loadHistory();
  }, [loadIntelligence, loadHistory, workspace]);
  const updatePlacementStage = async (id, status) => {
    setStageSaving(id);
    try {
      await api.patch(`/api/placements/${id}`, { status });
      await Promise.all([loadHistory(), loadIntelligence()]);
    } catch (requestError) {
      setError(
        requestError.error?.message || "Unable to update application stage.",
      );
    } finally {
      setStageSaving(null);
    }
  };
  const updateRoadmapStep = async (roadmapId, stepId, completed) => {
    const busyKey = `${roadmapId}:${stepId}`;
    setStageSaving(busyKey);
    setError("");
    try {
      await api.patch(`/api/roadmaps/${roadmapId}/steps/${stepId}`, {
        completed,
      });
      await api.post("/api/career/recalculate");
      await Promise.all([loadHistory(), loadIntelligence()]);
    } catch (requestError) {
      setError(
        requestError.error?.message ||
          "Roadmap progress could not be saved. Retry.",
      );
    } finally {
      setStageSaving(null);
    }
  };
  const onChange = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setProgress("Preparing your requestâ€¦");
    if (workspace === "dsa" && !form.answers?.trim() && !form.code?.trim()) {
      setError("Add a practice reflection or code sample before submitting.");
      setLoading(false);
      setProgress("");
      return;
    }
    const payload = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [
        key,
        arrayFields.has(key)
          ? String(value || "")
              .split(",")
              .map((part) => part.trim())
              .filter(Boolean)
          : value,
      ]),
    );
    if (workspace === "mentor" && mentorSessionId)
      payload.sessionId = mentorSessionId;
    if (workspace === "jobs") {
      if (payload.jobDescription || payload.jobSkills?.length)
        payload.jobs = [
          {
            title: payload.targetRoles?.[0] || "Target role",
            description: payload.jobDescription,
            skills: payload.jobSkills || [],
          },
        ];
      delete payload.jobDescription;
      delete payload.jobSkills;
    }
    if (workspace === "dsa" && payload.answers)
      payload.answers = payload.answers
        .split(/\r?\n/)
        .map((answer) => answer.trim())
        .filter(Boolean);
    if (workspace === "dsa" && payload.timeSpentSeconds)
      payload.timeSpentSeconds = Number(payload.timeSpentSeconds);
    if (workspace === "career" && payload.graduationYear === "")
      delete payload.graduationYear;
    else if (workspace === "career" && payload.graduationYear !== undefined)
      payload.graduationYear = Number(payload.graduationYear);
    try {
      let response;
      if (workspace === "interview") {
        response = await api.post(config.endpoint, payload);
      } else if (workspace === "resume" && resumeFile) {
        setProgress("Uploading resumeâ€¦");
        const data = new FormData();
        data.append("resume", resumeFile);
        data.append("title", resumeFile.name);
        const uploaded = await api.post("/api/resumes", data);
        setProgress("Analyzing and validating resume evidenceâ€¦");
        response = await api.post(
          `/api/resumes/${uploaded.data.data.id}/${resumeMode}`,
          { jobDescription: payload.jobDescription },
        );
      } else if (workspace === "resume") {
        setProgress("Analyzing and validating resume evidenceâ€¦");
        response = await api.post(`/api/resume/${resumeMode}`, payload);
      } else if (workspace === "dsa" && payload.code) {
        setProgress("Saving your attemptâ€¦");
        const saved = await api.post("/api/dsa/submissions", {
          code: payload.code,
          language: payload.language || "javascript",
          topic: payload.topic,
          timeSpentSeconds: payload.timeSpentSeconds,
          mistakes: payload.mistakes || [],
        });
        setProgress("Reviewing your solutionâ€¦");
        response = await api.post(
          `/api/dsa/submissions/${saved.data.data.id}/review`,
        );
      } else if (workspace === "dsa") {
        setProgress("Evaluating your practice reflectionâ€¦");
        response = await api.post("/api/dsa/assessment", {
          topic: payload.topic,
          answers: payload.answers,
        });
      } else {
        setProgress(
          workspace === "mentor"
            ? "Preparing career context and generating guidanceâ€¦"
            : "Processing and validating your requestâ€¦",
        );
        response = await api[config.method](config.endpoint, payload);
      }
      setResult(response.data.data ?? response.data);
      if (workspace === "mentor" && response.data.data?.sessionId)
        setMentorSessionId(response.data.data.sessionId);
      setProgress("Refreshing saved career evidenceâ€¦");
      const refreshes = [loadHistory()];
      if (workspace !== "mentor") {
        try {
          await api.post("/api/career/recalculate");
          refreshes.push(loadIntelligence());
        } catch {
          setIntelligenceError(
            "Your work was saved, but Career Intelligence could not be refreshed. Retry from the Career Intelligence page.",
          );
        }
      }
      await Promise.all(refreshes);
    } catch (requestError) {
      setError(
        requestError.error?.message ||
          requestError.message ||
          "Request failed. Please try again.",
      );
    } finally {
      setLoading(false);
      setProgress("");
    }
  };
  const inner = (
    <div className="space-y-6">
      <header className="mb-2">
        <p className="eyebrow mb-2">Evidence based career workspace</p>
        <h1 className="font-display text-2xl font-extrabold text-[#0B2536] sm:text-3xl">
          {config.title}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-[#4B6475]">
          Saved inputs and analysis come from your account. AI generated
          guidance and algorithmic measurements are identified separately.
        </p>
      </header>
        {workspace === "career" && intelligenceLoading && (
          <section
            className="surface-card mb-6 animate-pulse p-5"
            role="status"
            aria-live="polite"
          >
            <span className="sr-only">Loading career evidence</span>
            <div className="h-6 w-1/3 rounded bg-slate-200" />
            <div className="mt-4 h-32 rounded bg-slate-100" />
          </section>
        )}
        {workspace === "career" && intelligenceError && (
          <section className="surface-card mb-6 p-5" role="alert">
            <p className="font-bold">Career evidence could not be loaded</p>
            <p className="mt-1 text-sm text-slate-600">{intelligenceError}</p>
            <button
              type="button"
              className="btn-secondary mt-3 px-4 py-2"
              onClick={loadIntelligence}
            >
              Retry
            </button>
          </section>
        )}
        {workspace === "career" && intelligence && (
          <>
            <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(intelligence.dimensions).map(([name, item]) => (
                <article className="surface-card p-4" key={name}>
                  <p className="text-sm font-bold capitalize text-slate-600">
                    {name.replace(/[A-Z]/g, (letter) => ` ${letter}`)}
                  </p>
                  <p className="mt-1 text-2xl font-black">
                    {item.score === null ? "â€”" : `${item.score}%`}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {item.explanation}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-emerald-800">
                    Next: {item.nextAction}
                  </p>
                  <span className="mt-2 inline-block text-[10px] font-bold tracking-wide text-slate-400">
                    {item.source}
                  </span>
                </article>
              ))}
            </section>
          </>
        )}
        {workspace === "dsa" && intelligenceLoading && (
          <section
            className="surface-card mb-6 animate-pulse p-5"
            role="status"
            aria-live="polite"
          >
            <span className="sr-only">Loading practice history</span>
            <div className="h-6 w-1/3 rounded bg-slate-200" />
            <div className="mt-4 h-24 rounded bg-slate-100" />
          </section>
        )}
        {workspace === "dsa" && intelligenceError && (
          <section className="surface-card mb-6 p-5" role="alert">
            <p className="text-sm text-red-700">{intelligenceError}</p>
            <button
              type="button"
              className="btn-secondary mt-3 px-4 py-2"
              onClick={loadIntelligence}
            >
              Retry
            </button>
          </section>
        )}
        {workspace === "placement" && intelligenceLoading && (
          <section
            className="surface-card mb-6 animate-pulse p-5"
            role="status"
            aria-live="polite"
          >
            <span className="sr-only">Loading application metrics</span>
            <div className="h-24 rounded bg-slate-100" />
          </section>
        )}
        {workspace === "placement" && intelligenceError && (
          <section className="surface-card mb-6 p-5" role="alert">
            <p className="text-sm text-red-700">{intelligenceError}</p>
            <button
              type="button"
              className="btn-secondary mt-3 px-4 py-2"
              onClick={loadIntelligence}
            >
              Retry
            </button>
          </section>
        )}
        {workspace === "placement" && intelligence && (
          <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(intelligence.data.placementMetrics)
              .filter(([key]) => key !== "source")
              .map(([key, value]) => (
                <article className="surface-card p-4" key={key}>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {key.replace(/[A-Z]/g, (letter) => ` ${letter}`)}
                  </p>
                  <p className="mt-2 text-2xl font-black">
                    {value === null
                      ? "â€”"
                      : key === "applications"
                        ? value
                        : `${value}%`}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Calculated from your saved application stages.
                  </p>
                </article>
              ))}
          </section>
        )}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <form
            onSubmit={submit}
            aria-busy={loading}
            className="surface-card grid content-start gap-4 p-5 sm:p-7"
          >
            {workspace === "resume" && (
              <label className="grid gap-1.5 text-sm font-semibold">
                Analysis workflow
                <select
                  value={resumeMode}
                  onChange={(event) => setResumeMode(event.target.value)}
                  className="rounded-lg border border-slate-300 bg-white p-3"
                >
                  <option value="analyze">Resume and skill analysis</option>
                  <option value="ats-check">Job specific ATS check</option>
                  <option value="rewrite">
                    AI rewrite (saves a prior version)
                  </option>
                  <option value="keyword-optimize">Keyword optimization</option>
                </select>
              </label>
            )}
            {(fields[workspace] || fields.career).map(([key, label, kind]) => (
              <label
                key={key}
                className="grid gap-1.5 text-sm font-semibold text-slate-700"
              >
                {label}
                {kind === "select" ? (
                  <select
                    value={form[key] || "text"}
                    onChange={(e) => onChange(key, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white p-3"
                  >
                    <option value="text">Transcript analysis</option>
                    <option value="video">Queued video analysis</option>
                  </select>
                ) : kind === "textarea" ? (
                  <textarea
                    required={isRequired(workspace, key, resumeFile)}
                    rows={5}
                    value={form[key] || ""}
                    onChange={(e) => onChange(key, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white p-3"
                  />
                ) : kind === "status" ? (
                  <select
                    value={form[key] || "APPLIED"}
                    onChange={(e) => onChange(key, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white p-3"
                  >
                    <option>APPLIED</option>
                    <option>ASSESSMENT</option>
                    <option>OA_SCHEDULED</option>
                    <option>OA_CLEARED</option>
                    <option>TECHNICAL</option>
                    <option>HR</option>
                    <option>INTERVIEW</option>
                    <option>OFFER</option>
                    <option>REJECTED</option>
                  </select>
                ) : kind === "difficulty" ? (
                  <select
                    value={form[key] || "MEDIUM"}
                    onChange={(e) => onChange(key, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white p-3"
                  >
                    <option>EASY</option>
                    <option>MEDIUM</option>
                    <option>HARD</option>
                  </select>
                ) : (
                  <input
                    required={
                      workspace === "roadmap"
                        ? false
                        : ![
                            "company",
                            "profileUrl",
                            "graduationYear",
                            "degree",
                            "experienceLevel",
                            "location",
                            "preferredLocations",
                            "workPreference",
                          ].includes(key)
                    }
                    type={kind === "number" ? "number" : "text"}
                    min={kind === "number" ? 0 : undefined}
                    max={kind === "number" ? 100 : undefined}
                    value={form[key] || ""}
                    onChange={(e) => onChange(key, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white p-3"
                  />
                )}
              </label>
            ))}
            {workspace === "resume" && (
              <label className="grid gap-2 text-sm font-semibold">
                Upload text based PDF or TXT
                <input
                  type="file"
                  accept="application/pdf,text/plain"
                  onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                  className="rounded-lg border border-slate-300 p-3"
                />
              </label>
            )}
            <button disabled={loading} className="btn-primary px-5 py-3">
              {loading ? "Workingâ€¦" : config.submit}
            </button>
            {loading && (
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-slate-600"
              >
                {progress}
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
          </form>
          <aside className="surface-card h-fit p-5">
            <h2 className="font-black">Connected workspaces</h2>
            <nav className="mt-3 grid gap-2 text-sm">
              {[
                ["Career Intelligence", "/career-intelligence"],
                ["Resume", "/resume-ai"],
                ["Job Matching", "/job-matching"],
                ["Interview Practice", "/mock-interview"],
                ["DSA Coach", "/dsa-coach"],
                ["Projects", "/project-analyzer"],
                ["LinkedIn", "/linkedin-optimizer"],
                ["Placement Tracker", "/placement-tracker"],
                ["AI Mentor", "/mentor-chat"],
                ["Learning Roadmap", "/roadmap-generator"],
              ].map(([label, href]) => (
                <Link
                  className="rounded-md bg-slate-50 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-50"
                  to={href}
                  key={href}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </aside>
        </div>
        {result && (
          <section className="surface-card mt-6 p-5 sm:p-7" aria-live="polite">
            <h2 className="mb-4 text-xl font-black">Analysis result</h2>
            <ResultValue value={result} />
          </section>
        )}
        {workspace === "interview" && <VideoAnalysisPanel />}
        {workspace === "interview" && <VideoAnalysisPanel />}
        {historyLoading && historyEndpoints[workspace] && (
          <section
            className="surface-card mt-6 p-5"
            role="status"
            aria-live="polite"
          >
            <span className="animate-pulse text-sm text-slate-500">
              Loading saved historyâ€¦
            </span>
          </section>
        )}
        {historyError && (
          <section className="surface-card mt-6 p-5" role="alert">
            <p className="text-sm text-red-700">{historyError}</p>
            <button
              type="button"
              onClick={loadHistory}
              className="btn-secondary mt-3 px-4 py-2"
            >
              Retry history
            </button>
          </section>
        )}
        {!historyLoading &&
          !historyError &&
          historyEndpoints[workspace] &&
          history.length === 0 && (
            <section className="surface-card mt-6 p-5">
              <h2 className="font-black">Saved {config.title} history</h2>
              <p className="mt-2 text-sm text-slate-600">
                No saved activity yet. Your results will appear here after your
                first submission.
              </p>
            </section>
          )}
        {workspace === "dsa" &&
          !intelligenceLoading &&
          !intelligenceError &&
          history.length === 0 && (
            <section className="surface-card mt-6 p-5">
              <h2 className="font-black">Practice history</h2>
              <p className="mt-2 text-sm text-slate-600">
                No saved practice yet. Complete an assessment or submit code for
                review to start your history.
              </p>
            </section>
          )}
        {history.length > 0 && (
          <section className="surface-card mt-6 p-5">
            <h2 className="font-black">Saved {config.title} history</h2>
            <div className="mt-3 grid gap-3">
              {history.map((item, index) => (
                <article
                  key={item.id || item.sessionId || index}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold">
                        {item.title ||
                          item.role ||
                          item.topic ||
                          item.company ||
                          item.githubUrl ||
                          item.featureName ||
                          item.plan ||
                          item.id}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.status ||
                          item.type ||
                          (item.createdAt &&
                            new Date(item.createdAt).toLocaleString())}
                        {workspace === "resume"
                          ? ` Â· ${item._count?.versions || item.versions?.length || 0} saved versions`
                          : ""}
                      </p>
                    </div>
                    {workspace === "placement" && (
                      <select
                        disabled={stageSaving === item.id}
                        aria-label={`Update stage for ${item.company}`}
                        value={item.status}
                        onChange={(event) =>
                          updatePlacementStage(item.id, event.target.value)
                        }
                        className="rounded-md border border-slate-300 p-2 text-sm"
                      >
                        <option>APPLIED</option>
                        <option>ASSESSMENT</option>
                        <option>OA_SCHEDULED</option>
                        <option>OA_CLEARED</option>
                        <option>TECHNICAL</option>
                        <option>HR</option>
                        <option>OFFER</option>
                        <option>REJECTED</option>
                      </select>
                    )}
                    {workspace === "roadmap" && item.steps?.length > 0 && (
                      <div className="mt-3 w-full space-y-2">
                        <p className="text-sm font-semibold">
                          Learning steps · {item.progress || 0}% complete
                        </p>
                        {item.steps.map((step) => (
                          <label
                            key={step.id}
                            className="flex items-start gap-2 rounded-md bg-slate-50 p-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(step.completed)}
                              disabled={stageSaving === `${item.id}:${step.id}`}
                              onChange={(event) =>
                                updateRoadmapStep(
                                  item.id,
                                  step.id,
                                  event.target.checked,
                                )
                              }
                            />
                            <span>{step.title}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {workspace === "resume" && item._count?.versions > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const response = await api.get(
                              `/api/resumes/${item.id}`,
                            );
                            setResult(response.data.data);
                          } catch (requestError) {
                            setError(
                              requestError.error?.message ||
                                "Unable to load resume versions. Retry.",
                            );
                          }
                        }}
                        className="text-xs font-bold text-emerald-800"
                      >
                        Open version history
                      </button>
                    )}
                  </div>
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer font-bold text-emerald-800">
                      View saved evidence
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap wrap-break-word rounded bg-slate-50 p-3">
                      {JSON.stringify(item, null, 2)}
                    </pre>
                  </details>
                </article>
              ))}
            </div>
            {historyHasMore && (
              <button
                type="button"
                onClick={() => loadHistory(true)}
                disabled={historyLoadingMore}
                className="btn-secondary mt-5 px-4 py-2"
              >
                {historyLoadingMore ? "Loading moreâ€¦" : "Load more history"}
              </button>
            )}
          </section>
        )}
    </div>
  );

  return embedded ? inner : <AppShell>{inner}</AppShell>;
}
