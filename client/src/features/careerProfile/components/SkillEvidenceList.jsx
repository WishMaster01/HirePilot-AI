export default function SkillEvidenceList({ items = [] }) {
  if (!items.length)
    return (
      <p className="text-sm text-slate-500">
        No supporting evidence recorded yet.
      </p>
    );

  return (
    <ul className="mt-3 grid gap-2">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-medium text-slate-800">{item.claim}</p>
          <p className="mt-1 text-xs text-slate-500">
            {item.sourceType.replaceAll("_", " ")} ·{" "}
            {item.origin.replaceAll("_", " ")} · evidence quality{" "}
            {item.qualityScore}/100
            {item.sourceId ? ` · source ${item.sourceId}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
