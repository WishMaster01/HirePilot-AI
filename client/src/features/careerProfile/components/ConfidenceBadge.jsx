const styles = {
  HIGH: "bg-emerald-100 text-emerald-800",
  MEDIUM: "bg-amber-100 text-amber-800",
  LOW: "bg-slate-100 text-slate-700",
  UNKNOWN: "bg-slate-100 text-slate-500",
};

export default function ConfidenceBadge({ value = "UNKNOWN" }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-bold ${styles[value] || styles.UNKNOWN}`}
    >
      {String(value).toLowerCase()} confidence
    </span>
  );
}
