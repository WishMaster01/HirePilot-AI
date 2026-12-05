const rows = [
  ["Education", "education"],
  ["Degree", "degree"],
  ["Graduation year", "graduationYear"],
  ["Experience", "experience"],
  ["Experience level", "experienceLevel"],
  ["Location", "location"],
  ["Preferred locations", "preferredLocations"],
  ["Work preference", "workPreference"],
];

export default function CareerProfileSummary({ profile }) {
  if (!profile)
    return (
      <p className="text-sm text-slate-600">
        Not enough data yet. Complete your profile and upload a resume to build
        your Career DNA.
      </p>
    );
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, key]) => {
        const value = profile[key];
        return (
          <div key={key} className="min-w-0">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {label}
            </dt>
            <dd className="mt-1 wrap-break-word text-sm text-slate-800">
              {Array.isArray(value)
                ? value.join(", ") || "Not provided"
                : value || "Not provided"}
            </dd>
          </div>
        );
      })}
      {profile.experienceOrigin === "AI_DERIVED" && (
        <p className="text-xs text-amber-700 sm:col-span-2">
          Experience was extracted from resume text and has not been confirmed
          by you.
        </p>
      )}
    </dl>
  );
}
