import ConfidenceBadge from "./ConfidenceBadge";
import SkillEvidenceList from "./SkillEvidenceList";

export default function CareerSkillCard({ skill }) {
  return (
    <article className="surface-card min-w-0 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-slate-900">{skill.name}</h3>
          <p className="text-xs text-slate-500">
            {[skill.category, skill.level].filter(Boolean).join(" · ") ||
              "Proficiency not provided"}
          </p>
        </div>
        <ConfidenceBadge value={skill.confidenceLevel} />
      </div>
      <p className="mt-2 text-xs text-slate-600">
        Evidence confidence{" "}
        {skill.confidenceScore == null
          ? "not established"
          : `${skill.confidenceScore}/100`}
        {skill.trend !== "UNKNOWN" ? ` · ${skill.trend.toLowerCase()}` : ""}
      </p>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          Evidence ({skill.evidence?.length || 0})
        </summary>
        <SkillEvidenceList items={skill.evidence || []} />
      </details>
    </article>
  );
}
