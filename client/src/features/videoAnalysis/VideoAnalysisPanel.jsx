import { useRef, useState } from "react";
import api from "../../services/api";
import {
  createVideoAnalysisJob,
  waitForVideoAnalysisJob,
} from "./videoAnalysisApi";

const initialForm = {
  role: "",
  company: "",
  experience: "",
  mode: "Technical",
  difficulty: "MEDIUM",
  transcript: "",
  durationSeconds: 60,
};

export default function VideoAnalysisPanel() {
  const [form, setForm] = useState(initialForm);
  const [job, setJob] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const idempotencyKey = useRef(null);
  const update = (key, value) => {
    idempotencyKey.current = null;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    setJob(null);
    try {
      const interviewResponse = await api.post("/api/interviews", {
        role: form.role,
        company: form.company || undefined,
        experience: form.experience,
        mode: form.mode,
        difficulty: form.difficulty,
      });
      idempotencyKey.current ||=
        globalThis.crypto?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const queued = await createVideoAnalysisJob(
        {
          interviewId: interviewResponse.data.data.id,
          transcript: form.transcript,
          durationSeconds: Number(form.durationSeconds),
          targetRole: form.role,
          interviewType: form.mode,
          difficulty: form.difficulty,
        },
        idempotencyKey.current,
      );
      setJob(queued.data.data);
      const completed = await waitForVideoAnalysisJob(queued.data.data.id, {
        onStatus: setJob,
      });
      if (completed.status !== "SUCCEEDED")
        throw new Error(
          completed.errorMessage || "Analysis failed. Retry shortly.",
        );
      setResult(completed.result);
      idempotencyKey.current = null;
    } catch (requestError) {
      setError(
        requestError?.error?.message ||
          requestError?.message ||
          "Video analysis could not be completed. Retry shortly.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className="surface-card mt-6 p-5 sm:p-7"
      aria-labelledby="queued-video-analysis-heading"
    >
      <h2
        id="queued-video-analysis-heading"
        className="text-xl font-black text-slate-950"
      >
        Queued interview analysis
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Create an interview record, submit a transcript for analysis, and follow
        the durable worker status.
      </p>
      <form
        onSubmit={submit}
        aria-busy={loading}
        className="mt-5 grid gap-4 sm:grid-cols-2"
      >
        <label className="grid gap-1.5 text-sm font-semibold">
          Target role
          <input
            required
            maxLength={160}
            value={form.role}
            onChange={(event) => update("role", event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Company (optional)
          <input
            maxLength={160}
            value={form.company}
            onChange={(event) => update("company", event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Experience level
          <input
            required
            maxLength={100}
            value={form.experience}
            onChange={(event) => update("experience", event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Difficulty
          <select
            value={form.difficulty}
            onChange={(event) => update("difficulty", event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
          >
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">
          Interview transcript
          <textarea
            required
            maxLength={30000}
            rows={6}
            value={form.transcript}
            onChange={(event) => update("transcript", event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Duration (seconds)
          <input
            required
            type="number"
            min="1"
            max="7200"
            value={form.durationSeconds}
            onChange={(event) => update("durationSeconds", event.target.value)}
            className="rounded-lg border border-slate-300 p-3"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="btn-primary self-end px-5 py-3"
        >
          {loading ? "Analyzing…" : "Queue video analysis"}
        </button>
      </form>
      {loading && (
        <p
          className="mt-4 text-sm text-slate-600"
          role="status"
          aria-live="polite"
        >
          {job
            ? `Analysis job ${job.status.toLowerCase()}…`
            : "Creating interview and queueing analysis…"}
        </p>
      )}
      {error && (
        <p className="mt-4 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      {result && (
        <section
          className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4"
          aria-live="polite"
        >
          <h3 className="font-bold text-emerald-950">
            Video analysis complete
          </h3>
          <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap wrap-break-word text-sm text-slate-800">
            {JSON.stringify(result, null, 2)}
          </pre>
        </section>
      )}
    </section>
  );
}
