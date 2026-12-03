import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

const actions = {
  career: { title: "Career Intelligence", submit: "Save Career DNA", endpoint: "/api/career-profile", method: "patch" },
  resume: { title: "Resume Intelligence", submit: "Analyze resume", endpoint: "/api/resume/analyze", method: "post" },
  jobs: { title: "Job Matching", submit: "Analyze match", endpoint: "/api/job-matches/analyze", method: "post" },
  placement: { title: "Placement Tracker", submit: "Add application", endpoint: "/api/placements", method: "post" },
  interview: { title: "Interview Practice", submit: "Create interview", endpoint: "/api/interviews", method: "post" },
  dsa: { title: "DSA Coach", submit: "Save assessment", endpoint: "/api/dsa/assessment", method: "post" },
  project: { title: "Project Analyzer", submit: "Analyze project", endpoint: "/api/projects/analyze", method: "post" },
  linkedin: { title: "LinkedIn Optimizer", submit: "Analyze profile", endpoint: "/api/linkedin/analyze", method: "post" },
  mentor: { title: "AI Career Mentor", submit: "Ask mentor", endpoint: "/api/mentor/chat", method: "post" },
  roadmap: { title: "Personalized Learning Roadmap", submit: "Generate roadmap", endpoint: "/api/roadmaps/generate", method: "post" },
};

const fields = {
  career: [["education", "Education", "text"], ["experience", "Experience", "textarea"], ["techStack", "Skills (comma separated)", "list"], ["projects", "Projects (comma separated)", "list"], ["interests", "Target roles and interests (comma separated)", "list"]],
  resume: [["content", "Resume text (or upload a text based PDF/TXT below)", "textarea"], ["jobDescription", "Target job description (optional)", "textarea"]],
  jobs: [["resumeText", "Resume or career summary", "textarea"], ["targetRoles", "Target roles (comma separated)", "list"], ["jobSkills", "Required job skills (comma separated)", "list"], ["jobDescription", "Job description", "textarea"]],
  placement: [["company", "Company", "text"], ["role", "Role", "text"], ["status", "Stage", "status"], ["notes", "Notes", "textarea"]],
  interview: [["role", "Target role", "text"], ["company", "Company (optional)", "text"], ["experience", "Experience level", "text"], ["mode", "Interview type", "text"], ["difficulty", "Difficulty", "difficulty"]],
  dsa: [["topic", "Topic", "text"], ["answers", "Practice reflection (or where are you stuck?)", "textarea"], ["code", "Code to review (optional)", "textarea"], ["language", "Programming language", "text"], ["timeSpentSeconds", "Time spent in seconds (optional)", "number"], ["mistakes", "Mistakes or patterns (comma separated)", "list"]],
  project: [["githubUrl", "Repository URL", "text"], ["readme", "README or project summary", "textarea"], ["filePaths", "Important file paths (comma separated)", "list"]],
  linkedin: [["profileUrl", "Profile URL (optional)", "text"], ["headline", "Headline", "text"], ["about", "About section", "textarea"], ["targetRoleKeywords", "Target role keywords (comma separated)", "list"]],
  mentor: [["message", "What do you want help with?", "textarea"]],
  roadmap: [["role", "Target role", "text"], ["timeline", "Available timeline", "text"]],
};

const emptyForms = Object.fromEntries(Object.keys(actions).map((key) => [key, {}]));
const historyEndpoints = { resume: "/api/resumes", jobs: "/api/job-matches", placement: "/api/placements", interview: "/api/interviews", project: "/api/projects/analyses", linkedin: "/api/linkedin/analyses", mentor: "/api/mentor/sessions", roadmap: "/api/roadmaps" };
const arrayFields = new Set(["techStack", "projects", "interests", "targetRoles", "strengths", "weaknesses", "targetRoleKeywords", "mistakes"]);
const isRequired = (workspace, key, resumeFile) => {
  if (workspace === "resume") return key === "content" && !resumeFile;
  if (workspace === "career" || workspace === "linkedin") return false;
  if (workspace === "jobs") return key === "targetRoles";
  if (workspace === "placement") return ["company", "role"].includes(key);
  if (workspace === "interview") return ["role", "experience", "mode"].includes(key);
  if (workspace === "dsa") return key === "topic";
  if (workspace === "project") return key === "githubUrl";
  if (workspace === "mentor") return key === "message";
  if (workspace === "roadmap") return key === "role";
  return false;
};

export default function CareerWorkspace({ workspace = "career" }) {
  const config = actions[workspace] || actions.career;
  const [form, setForm] = useState(emptyForms[workspace] || {});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [intelligence, setIntelligence] = useState(null);
  const [resumeFile, setResumeFile] = useState(null);
  const [mentorSessionId, setMentorSessionId] = useState(null);
  const [resumeMode, setResumeMode] = useState("analyze");
  const [history, setHistory] = useState([]);
  const [stageSaving, setStageSaving] = useState(null);
  const loadIntelligence = useCallback(async () => {
    try { const response = await api.get("/api/career-intelligence"); setIntelligence(response.data.data); }
    catch { /* The workspace remains usable if intelligence has no saved data yet. */ }
  }, []);
  const loadHistory = useCallback(async () => {
    if (workspace === "dsa") {
      try { const response = await api.get("/api/career-intelligence"); const data = response.data.data.data; setHistory([...(data.dsa || []), ...(data.submissions || [])]); }
      catch { setHistory([]); }
      return;
    }
    if (!historyEndpoints[workspace]) return;
    try { const response = await api.get(historyEndpoints[workspace]); const rows = response.data.data; setHistory(Array.isArray(rows) ? rows : []); }
    catch { setHistory([]); }
  }, [workspace]);
  useEffect(() => { loadIntelligence(); loadHistory(); }, [loadIntelligence, loadHistory]);
  const updatePlacementStage = async (id, status) => {
    setStageSaving(id);
    try { await api.patch(`/api/placements/${id}`, { status }); await loadHistory(); await loadIntelligence(); }
    catch (requestError) { setError(requestError.error?.message || "Unable to update application stage."); }
    finally { setStageSaving(null); }
  };
  const onChange = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault(); setLoading(true); setError("");
    if (workspace === "dsa" && !form.answers?.trim() && !form.code?.trim()) { setError("Add a practice reflection or code sample before submitting."); setLoading(false); return; }
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, arrayFields.has(key) ? String(value || "").split(",").map((part) => part.trim()).filter(Boolean) : value]));
    if (workspace === "mentor" && mentorSessionId) payload.sessionId = mentorSessionId;
    if (workspace === "jobs") {
      if (payload.jobDescription || payload.jobSkills?.length) payload.jobs = [{ title: payload.targetRoles?.[0] || "Target role", description: payload.jobDescription, skills: payload.jobSkills || [] }];
      delete payload.jobDescription;
      delete payload.jobSkills;
    }
    if (workspace === "dsa" && payload.answers) payload.answers = payload.answers.split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    if (workspace === "dsa" && payload.timeSpentSeconds) payload.timeSpentSeconds = Number(payload.timeSpentSeconds);
    try {
      let response;
      if (workspace === "resume" && resumeFile) {
        const data = new FormData(); data.append("resume", resumeFile); data.append("title", resumeFile.name);
        const uploaded = await api.post("/api/resumes", data);
        response = await api.post(`/api/resumes/${uploaded.data.data.id}/${resumeMode}`, { jobDescription: payload.jobDescription });
      } else if (workspace === "resume") {
        response = await api.post(`/api/resume/${resumeMode}`, payload);
      } else if (workspace === "dsa" && payload.code) {
        const saved = await api.post("/api/dsa/submissions", { code: payload.code, language: payload.language || "javascript", topic: payload.topic, timeSpentSeconds: payload.timeSpentSeconds, mistakes: payload.mistakes || [] });
        response = await api.post(`/api/dsa/submissions/${saved.data.data.id}/review`);
      } else if (workspace === "dsa") {
        response = await api.post("/api/dsa/assessment", { topic: payload.topic, answers: payload.answers });
      } else response = await api[config.method](config.endpoint, payload);
      setResult(response.data.data ?? response.data);
      if (workspace === "mentor" && response.data.data?.sessionId) setMentorSessionId(response.data.data.sessionId);
      await loadIntelligence();
      await loadHistory();
    } catch (requestError) { setError(requestError.error?.message || requestError.message || "Request failed. Please try again."); }
    finally { setLoading(false); }
  };
  return <main className="page-shell min-h-screen px-4 py-8 sm:px-6"><div className="wide-shell">
    <header className="mb-7"><p className="eyebrow mb-2">Evidence based career workspace</p><h1 className="text-3xl font-black text-slate-950 sm:text-4xl">{config.title}</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Saved inputs and analysis come from your account. AI generated guidance and algorithmic measurements are identified separately.</p></header>
    {workspace === "career" && intelligence && <><section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(intelligence.dimensions).map(([name, item]) => <article className="surface-card p-4" key={name}><p className="text-sm font-bold capitalize text-slate-600">{name.replace(/[A-Z]/g, (letter) => ` ${letter}`)}</p><p className="mt-1 text-2xl font-black">{item.score === null ? "—" : `${item.score}%`}</p><p className="mt-2 text-xs text-slate-500">{item.explanation}</p><p className="mt-2 text-xs font-semibold text-emerald-800">Next: {item.nextAction}</p><span className="mt-2 inline-block text-[10px] font-bold tracking-wide text-slate-400">{item.source}</span></article>)}</section><details className="surface-card mb-6 p-4"><summary className="cursor-pointer font-bold">View connected Career DNA and evidence</summary><pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">{JSON.stringify(intelligence.dna, null, 2)}</pre></details></>}
    {workspace === "placement" && intelligence && <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{Object.entries(intelligence.data.placementMetrics).filter(([key]) => key !== "source").map(([key, value]) => <article className="surface-card p-4" key={key}><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{key.replace(/[A-Z]/g, (letter) => ` ${letter}`)}</p><p className="mt-2 text-2xl font-black">{value === null ? "—" : key === "applications" ? value : `${value}%`}</p><p className="mt-1 text-xs text-slate-500">Calculated from your saved application stages.</p></article>)}</section>}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"><form onSubmit={submit} className="surface-card grid content-start gap-4 p-5 sm:p-7">{workspace === "resume" && <label className="grid gap-1.5 text-sm font-semibold">Analysis workflow<select value={resumeMode} onChange={(event) => setResumeMode(event.target.value)} className="rounded-lg border border-slate-300 bg-white p-3"><option value="analyze">Resume and skill analysis</option><option value="ats-check">Job specific ATS check</option><option value="rewrite">AI rewrite (saves a prior version)</option><option value="keyword-optimize">Keyword optimization</option></select></label>}{(fields[workspace] || fields.career).map(([key, label, kind]) => <label key={key} className="grid gap-1.5 text-sm font-semibold text-slate-700">{label}{kind === "textarea" ? <textarea required={isRequired(workspace, key, resumeFile)} rows={5} value={form[key] || ""} onChange={(e) => onChange(key, e.target.value)} className="rounded-lg border border-slate-300 bg-white p-3" /> : kind === "status" ? <select value={form[key] || "APPLIED"} onChange={(e) => onChange(key, e.target.value)} className="rounded-lg border border-slate-300 bg-white p-3"><option>APPLIED</option><option>ASSESSMENT</option><option>OA_SCHEDULED</option><option>OA_CLEARED</option><option>TECHNICAL</option><option>HR</option><option>INTERVIEW</option><option>OFFER</option><option>REJECTED</option></select> : kind === "difficulty" ? <select value={form[key] || "MEDIUM"} onChange={(e) => onChange(key, e.target.value)} className="rounded-lg border border-slate-300 bg-white p-3"><option>EASY</option><option>MEDIUM</option><option>HARD</option></select> : <input required={!["company", "profileUrl"].includes(key)} type={kind === "number" ? "number" : "text"} min={kind === "number" ? 0 : undefined} max={kind === "number" ? 100 : undefined} value={form[key] || ""} onChange={(e) => onChange(key, e.target.value)} className="rounded-lg border border-slate-300 bg-white p-3" />}</label>)}{workspace === "resume" && <label className="grid gap-2 text-sm font-semibold">Upload text based PDF or TXT<input type="file" accept="application/pdf,text/plain" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} className="rounded-lg border border-slate-300 p-3" /></label>}<button disabled={loading} className="btn-primary px-5 py-3">{loading ? "Working…" : config.submit}</button>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form>
    <aside className="surface-card h-fit p-5"><h2 className="font-black">Connected workspaces</h2><nav className="mt-3 grid gap-2 text-sm">{[["Career Intelligence","/career-intelligence"],["Resume","/resume-ai"],["Job Matching","/job-matching"],["Interview Practice","/mock-interview"],["DSA Coach","/dsa-coach"],["Projects","/project-analyzer"],["LinkedIn","/linkedin-optimizer"],["Placement Tracker","/placement-tracker"],["AI Mentor","/mentor-chat"],["Learning Roadmap","/roadmap-generator"]].map(([label, href]) => <Link className="rounded-md bg-slate-50 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-50" to={href} key={href}>{label}</Link>)}</nav></aside></div>
    {result && <section className="surface-card mt-6 p-5"><h2 className="mb-3 font-black">Saved result <span className="text-xs font-semibold text-slate-500">(returned by connected backend)</span></h2><pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-4 text-xs text-emerald-100">{JSON.stringify(result, null, 2)}</pre></section>}
    {history.length > 0 && <section className="surface-card mt-6 p-5"><h2 className="font-black">Saved {config.title} history</h2><div className="mt-3 grid gap-3">{history.slice(0, 10).map((item, index) => <article key={item.id || item.sessionId || index} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{item.title || item.role || item.topic || item.company || item.githubUrl || item.featureName || item.plan || item.id}</p><p className="mt-1 text-xs text-slate-500">{item.status || item.type || item.createdAt && new Date(item.createdAt).toLocaleString()}{workspace === "resume" ? ` · ${item._count?.versions || item.versions?.length || 0} saved versions` : ""}</p></div>{workspace === "placement" && <select disabled={stageSaving === item.id} aria-label={`Update stage for ${item.company}`} value={item.status} onChange={(event) => updatePlacementStage(item.id, event.target.value)} className="rounded-md border border-slate-300 p-2 text-sm"><option>APPLIED</option><option>ASSESSMENT</option><option>OA_SCHEDULED</option><option>OA_CLEARED</option><option>TECHNICAL</option><option>HR</option><option>OFFER</option><option>REJECTED</option></select>}{workspace === "resume" && item._count?.versions > 0 && <button onClick={async () => { const response = await api.get(`/api/resumes/${item.id}`); setResult(response.data.data); }} className="text-xs font-bold text-emerald-800">Open version history</button>}</div><details className="mt-2 text-xs"><summary className="cursor-pointer font-bold text-emerald-800">View saved evidence</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-3">{JSON.stringify(item, null, 2)}</pre></details></article>)}</div></section>}
  </div></main>;
}
