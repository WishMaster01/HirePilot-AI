import React from "react";
import {
  FaArrowLeft,
  FaChartLine,
  FaSearch,
  FaSignOutAlt,
  FaUserCircle,
  FaUsers,
} from "react-icons/fa";

export default function AdminUserDirectory({
  users,
  filteredUsers,
  query,
  setQuery,
  apiError,
  apiSyncedAt,
  isApiLoading,
  usersTotal,
  usersHasMore,
  loadingMoreUsers,
  onLoadMoreUsers,
  onBack,
  onLogout,
  onSelectUser,
  formatDateTime,
}) {
  return (
    <div className="page-shell min-h-screen px-4 py-8 sm:px-6">
      <div className="wide-shell">
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <button
              onClick={onBack}
              className="btn-secondary h-11 w-11 min-h-0 rounded-full p-0"
              aria-label="Back to home"
            >
              <FaArrowLeft className="text-slate-600" />
            </button>
            <div>
              <p className="eyebrow mb-3">
                <FaUsers /> Admin Users
              </p>
              <h1 className="text-3xl font-black text-slate-950 sm:text-5xl">
                User Directory
              </h1>
              <p className="mt-3 max-w-3xl text-slate-500">
                Select a user to review account, subscription, and platform
                analytics.
              </p>
            </div>
          </div>
          <button onClick={onLogout} className="btn-danger w-fit px-5 py-2">
            <FaSignOutAlt /> Logout
          </button>
        </div>

        <section className="surface-card p-5 sm:p-6">
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-2xl font-black text-slate-950">All Users</h2>
              <p className="mt-1 text-sm text-slate-500">
                User records are loaded from protected admin APIs.
              </p>
              <p
                className={`mt-2 text-xs font-bold ${apiError ? "text-amber-700" : "text-emerald-700"}`}
              >
                {apiError
                  ? apiError
                  : apiSyncedAt
                    ? `Backend synced: ${apiSyncedAt}`
                    : "Backend sync pending"}
              </p>
            </div>
            <label className="relative w-full lg:max-w-sm">
              <FaSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="input-field p-3 pl-11"
                placeholder="Search loaded users, roles, plans..."
              />
            </label>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="hidden grid-cols-[1.2fr_0.8fr_0.7fr_0.7fr_0.6fr] gap-4 bg-slate-950 px-5 py-3 text-xs font-black uppercase tracking-wide text-white lg:grid">
              <span>User</span>
              <span>Role</span>
              <span>Plan</span>
              <span>Status</span>
              <span>Open</span>
            </div>
            <div className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">
                  {isApiLoading
                    ? "Loading users..."
                    : apiError
                      ? "User data could not be loaded."
                      : users.length
                        ? "No users match this search."
                        : "No users found."}
                </p>
              ) : (
                filteredUsers.map((user) => (
                  <button
                    key={user.id}
                    onClick={() => onSelectUser(user.id)}
                    className="grid w-full gap-4 px-5 py-5 text-left transition hover:bg-emerald-50/60 lg:grid-cols-[1.2fr_0.8fr_0.7fr_0.7fr_0.6fr] lg:items-center"
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-950 text-white">
                        <FaUserCircle />
                      </span>
                      <span>
                        <span className="block font-black text-slate-950">
                          {user.name}
                        </span>
                        <span className="block text-sm text-slate-500">
                          {user.email}
                        </span>
                        <span className="mt-1 block text-xs font-bold text-slate-400">
                          Last active: {formatDateTime(user.lastActive)}
                        </span>
                      </span>
                    </span>
                    <span className="font-bold text-slate-700">
                      {user.role}
                    </span>
                    <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700 ring-1 ring-slate-200">
                      {user.plan}
                    </span>
                    <span className="block text-lg font-black text-slate-950">
                      {user.status}
                    </span>
                    <span className="inline-flex items-center gap-2 font-black text-emerald-700">
                      Dashboard <FaChartLine />
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Loaded {users.length} of {usersTotal} users. Search covers the
              users loaded so far.
            </p>
            {usersHasMore && (
              <button
                type="button"
                onClick={onLoadMoreUsers}
                disabled={loadingMoreUsers}
                className="btn-secondary px-4 py-2"
              >
                {loadingMoreUsers ? "Loading users…" : "Load more users"}
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
