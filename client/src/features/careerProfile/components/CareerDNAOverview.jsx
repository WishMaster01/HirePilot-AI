import { useCallback, useEffect, useState } from "react";
import api from "../../../services/api";
import {
  createCareerSkill,
  getCareerDNA,
  refreshCareerDNA,
  saveCareerGoals,
  saveTargetRole,
} from "../careerDNAApi";
import CareerProfileSummary from "./CareerProfileSummary";
import CareerSkillCard from "./CareerSkillCard";
import TargetRoleSummary from "./TargetRoleSummary";

const splitList = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export default function CareerDNAOverview() {
  const [dna, setDNA] = useState(null);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [skillName, setSkillName] = useState("");
  const [proficiency, setProficiency] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [roleSkills, setRoleSkills] = useState("");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalType, setGoalType] = useState("SHORT_TERM");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dnaResponse, goalsResponse] = await Promise.all([
        getCareerDNA(),
        api.get("/api/career/goals"),
      ]);
      setDNA(dnaResponse.data.data);
      setGoals(goalsResponse.data.data || []);
    } catch (requestError) {
      setError(
        requestError.error?.message ||
          "Career DNA could not be loaded. Retry to refresh your saved data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runSave = async (action) => {
    setSaving(true);
    setError("");
    try {
      await action();
      let refreshFailed = false;
      try {
        await api.post("/api/career/recalculate");
      } catch {
        refreshFailed = true;
      }
      await load();
      if (refreshFailed)
        setError(
          "Your Career DNA was saved, but Career Intelligence could not be refreshed. Recalculate from the Career Intelligence panel.",
        );
      return true;
    } catch (requestError) {
      setError(
        requestError.error?.message ||
          "Your change could not be saved. Check the fields and retry.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const addSkill = (event) => {
    event.preventDefault();
    if (!skillName.trim()) return;
    return runSave(() =>
      createCareerSkill({
        name: skillName.trim(),
        ...(proficiency ? { proficiency } : {}),
      }),
    ).then((saved) => {
      if (saved) {
        setSkillName("");
        setProficiency("");
      }
    });
  };

  const addTargetRole = (event) => {
    event.preventDefault();
    if (!roleTitle.trim()) return;
    return runSave(() =>
      saveTargetRole({
        roleTitle: roleTitle.trim(),
        requiredSkills: splitList(roleSkills),
        isPrimary: true,
      }),
    ).then((saved) => {
      if (saved) {
        setRoleTitle("");
        setRoleSkills("");
      }
    });
  };

  const addGoal = (event) => {
    event.preventDefault();
    if (!goalTitle.trim()) return;
    return runSave(() =>
      saveCareerGoals([
        ...goals.map(
          ({ id, goalType: type, title, description, targetDate, status }) => ({
            id,
            goalType: type,
            title,
            description,
            targetDate,
            status,
          }),
        ),
        { goalType, title: goalTitle.trim() },
      ]),
    ).then((saved) => {
      if (saved) setGoalTitle("");
    });
  };

  if (loading)
    return (
      <section className="page-shell py-6" aria-busy="true" role="status">
        <div className="surface-card animate-pulse p-6">
          <span className="sr-only">Loading Career DNA</span>
          <div className="h-6 w-1/3 rounded bg-slate-200" />
          <div className="mt-4 h-28 rounded bg-slate-100" />
        </div>
      </section>
    );

  return (
    <section
      className="page-shell grid gap-5 pb-10"
      aria-labelledby="career-dna-title"
    >
      <header className="surface-card flex flex-wrap items-start justify-between gap-4 p-5 sm:p-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
            Evidence-backed profile
          </p>
          <h1
            id="career-dna-title"
            className="mt-1 text-2xl font-black text-slate-950"
          >
            Career DNA
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Skills and preferences are linked to their sources. Resume
            extraction is a lead for review, not a verified proficiency claim.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => runSave(refreshCareerDNA)}
          className="btn-secondary px-4 py-2"
        >
          {saving ? "Refreshing…" : "Refresh from saved activity"}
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
            onClick={load}
            className="btn-secondary px-3 py-2"
          >
            Retry
          </button>
        </div>
      )}

      {!dna?.hasEnoughData && (
        <p className="surface-card p-5 text-sm text-slate-600">
          Not enough data yet. Complete your profile and upload a resume to
          build your Career DNA.
        </p>
      )}

      <section
        className="surface-card p-5 sm:p-7"
        aria-labelledby="dna-profile-title"
      >
        <h2 id="dna-profile-title" className="mb-4 text-lg font-bold">
          Profile
        </h2>
        <CareerProfileSummary profile={dna?.profile} />
      </section>

      <section
        className="surface-card grid gap-4 p-5 sm:p-7"
        aria-labelledby="dna-targets-title"
      >
        <div>
          <h2 id="dna-targets-title" className="text-lg font-bold">
            Target roles
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Role requirements remain user or job sourced; no default market
            requirements are inserted.
          </p>
        </div>
        <TargetRoleSummary roles={dna?.targetRoles || []} />
        <form
          onSubmit={addTargetRole}
          className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2"
        >
          <label className="grid gap-1 text-sm font-semibold">
            Add or update primary role
            <input
              value={roleTitle}
              onChange={(event) => setRoleTitle(event.target.value)}
              maxLength={160}
              required
              className="input-field p-3"
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Required skills (from your target listing)
            <input
              value={roleSkills}
              onChange={(event) => setRoleSkills(event.target.value)}
              className="input-field p-3"
            />
          </label>
          <button
            disabled={saving}
            className="btn-primary px-4 py-2 sm:col-span-2"
          >
            Save target role
          </button>
        </form>
      </section>

      <section
        className="surface-card grid gap-4 p-5 sm:p-7"
        aria-labelledby="dna-skills-title"
      >
        <div>
          <h2 id="dna-skills-title" className="text-lg font-bold">
            Skills and evidence
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Proficiency is set only by you. Confidence describes how well the
            skill claim is supported by accumulated evidence.
          </p>
        </div>
        <form
          onSubmit={addSkill}
          className="grid gap-3 sm:grid-cols-[1fr_200px_auto]"
        >
          <label className="grid gap-1 text-sm font-semibold">
            Skill
            <input
              value={skillName}
              onChange={(event) => setSkillName(event.target.value)}
              maxLength={100}
              required
              className="input-field p-3"
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Your proficiency (optional)
            <select
              value={proficiency}
              onChange={(event) => setProficiency(event.target.value)}
              className="input-field p-3"
            >
              <option value="">Not specified</option>
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
              <option value="EXPERT">Expert</option>
            </select>
          </label>
          <button disabled={saving} className="btn-primary self-end px-4 py-3">
            Add skill
          </button>
        </form>
        {dna?.skills?.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {dna.skills.map((skill) => (
              <CareerSkillCard key={skill.id} skill={skill} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            No skills are saved yet. Add a skill or update your career profile.
          </p>
        )}
      </section>

      <section
        className="surface-card grid gap-4 p-5 sm:p-7"
        aria-labelledby="dna-goals-title"
      >
        <div>
          <h2 id="dna-goals-title" className="text-lg font-bold">
            Career goals
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Goals are user-provided and stay attached to this profile.
          </p>
        </div>
        {goals.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {goals.map((goal) => (
              <li
                key={goal.id}
                className="rounded-lg border border-slate-200 p-3"
              >
                <p className="font-semibold">{goal.title}</p>
                <p className="text-xs text-slate-500">
                  {goal.goalType.replaceAll("_", " ")} ·{" "}
                  {goal.status.toLowerCase()}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">No career goals saved yet.</p>
        )}
        <form
          onSubmit={addGoal}
          className="grid gap-3 sm:grid-cols-[1fr_180px_auto]"
        >
          <label className="grid gap-1 text-sm font-semibold">
            Goal
            <input
              value={goalTitle}
              onChange={(event) => setGoalTitle(event.target.value)}
              maxLength={200}
              required
              className="input-field p-3"
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Timeframe
            <select
              value={goalType}
              onChange={(event) => setGoalType(event.target.value)}
              className="input-field p-3"
            >
              <option value="SHORT_TERM">Short term</option>
              <option value="LONG_TERM">Long term</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <button disabled={saving} className="btn-primary self-end px-4 py-3">
            Add goal
          </button>
        </form>
      </section>

      <section
        className="surface-card p-5 sm:p-7"
        aria-labelledby="dna-sources-title"
      >
        <h2 id="dna-sources-title" className="mb-3 text-lg font-bold">
          Connected saved data
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(dna?.sources || {}).map(([source, value]) => (
            <div key={source} className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {source}
              </p>
              <p className="mt-1 font-semibold">
                {Array.isArray(value)
                  ? value.length
                  : value
                    ? "Saved"
                    : "Not available"}
              </p>
            </div>
          ))}
        </div>
      </section>
    </section>
  );
}
