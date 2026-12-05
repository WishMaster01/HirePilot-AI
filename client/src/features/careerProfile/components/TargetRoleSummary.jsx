export default function TargetRoleSummary({ roles = [] }) {
  if (!roles.length)
    return (
      <p className="text-sm text-slate-600">
        No target role saved yet. Add one in Career Profile.
      </p>
    );
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {roles.map((role) => (
        <li key={role.id} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-slate-900">{role.roleTitle}</h3>
            {role.isPrimary && (
              <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800">
                Primary
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {[role.seniority, role.industry, role.employmentType]
              .filter(Boolean)
              .join(" · ") || "Seniority and job preferences not provided"}
          </p>
          {!!role.requiredSkills?.length && (
            <p className="mt-2 wrap-break-word text-xs text-slate-600">
              Required skills: {role.requiredSkills.join(", ")}
            </p>
          )}
          {!!role.preferredTechnologies?.length && (
            <p className="mt-1 wrap-break-word text-xs text-slate-600">
              Preferred technologies: {role.preferredTechnologies.join(", ")}
            </p>
          )}
          {!!role.targetCompanies?.length && (
            <p className="mt-1 wrap-break-word text-xs text-slate-600">
              Companies: {role.targetCompanies.join(", ")}
            </p>
          )}
          {!!role.locations?.length && (
            <p className="mt-1 wrap-break-word text-xs text-slate-600">
              Locations: {role.locations.join(", ")}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
