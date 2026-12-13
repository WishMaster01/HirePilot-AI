import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  FaArrowLeft,
  FaDatabase,
  FaShieldAlt,
  FaSignOutAlt,
} from "react-icons/fa";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  deleteAdminUser,
  getAdminDashboardBundle,
  getAdminUsersPage,
  updateAdminUserRole,
} from "../services/adminService";
import { setUserData } from "../redux/userSlice";
import api from "../services/api";
import AdminUserDirectory from "./components/AdminUserDirectory";
import AppShell from "../components/layout/AppShell";

const getErrorText = (error) =>
  error?.error?.message || error?.message || "Admin API request failed";

const normalizeBackendUsers = (backendUsers = []) =>
  backendUsers.map((backendUser) => {
    const subscription = backendUser.subscriptions?.[0];
    return {
      id: backendUser.id,
      name: backendUser.name || backendUser.email?.split("@")[0] || "User",
      email: backendUser.email || "",
      plan: subscription?.plan || "FREE",
      status:
        backendUser.isActive === false
          ? "Inactive"
          : backendUser.role === "ADMIN"
            ? "Admin"
            : "Active",
      lastActive: backendUser.lastLoginAt || backendUser.updatedAt,

      role: backendUser.role || "USER",
      credits: { remaining: Number(backendUser.credits) || 0 },
    };
  });
function AdminDashboard() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const userData = useSelector((state) => state.user.userData);
  const [query, setQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const isAuthed = userData?.role === "ADMIN";
  const [users, setUsers] = useState([]);
  const [userPagination, setUserPagination] = useState(null);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [backendBundle, setBackendBundle] = useState(null);
  const [isApiLoading, setIsApiLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [apiSyncedAt, setApiSyncedAt] = useState("");

  const refreshAdminApiData = async () => {
    setIsApiLoading(true);
    try {
      const bundle = await getAdminDashboardBundle();
      const nextUsers = normalizeBackendUsers(bundle.users);
      setUsers(nextUsers);
      setUserPagination(bundle.userPagination);
      setBackendBundle(bundle);
      setApiError("");
      setApiSyncedAt(new Date().toLocaleString());
    } catch (error) {
      setApiError(getErrorText(error));
    } finally {
      setIsApiLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthed) return undefined;

    let cancelled = false;

    const loadAdminApiData = async () => {
      setIsApiLoading(true);
      try {
        const bundle = await getAdminDashboardBundle();
        if (cancelled) return;
        const nextUsers = normalizeBackendUsers(bundle.users);
        setUsers(nextUsers);
        setUserPagination(bundle.userPagination);
        setBackendBundle(bundle);
        setApiError("");
        setApiSyncedAt(new Date().toLocaleString());
      } catch (error) {
        if (!cancelled) setApiError(getErrorText(error));
      } finally {
        if (!cancelled) setIsApiLoading(false);
      }
    };

    loadAdminApiData();

    return () => {
      cancelled = true;
    };
  }, [isAuthed]);

  const loadMoreUsers = async () => {
    if (!userPagination?.hasMore || loadingMoreUsers) return;
    setLoadingMoreUsers(true);
    try {
      const nextPage = await getAdminUsersPage(userPagination.page + 1);
      const nextUsers = normalizeBackendUsers(nextPage.data);
      setUsers((current) => [
        ...current,
        ...nextUsers.filter(
          (item) => !current.some((loaded) => loaded.id === item.id),
        ),
      ]);
      setUserPagination(nextPage.pagination);
      setApiError("");
    } catch (error) {
      setApiError(getErrorText(error));
    } finally {
      setLoadingMoreUsers(false);
    }
  };

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId),
    [selectedUserId, users],
  );

  const filteredUsers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((user) =>
      [user.name, user.email, user.plan, user.status, user.role]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [query, users]);

  const backendUsageData = useMemo(() => {
    const usage =
      backendBundle?.analytics?.algorithmAnalysis?.aiUsageByFeature || {};
    return Object.entries(usage)
      .map(([feature, value]) => ({
        feature,
        requests: value?.requests || 0,
        credits: value?.creditsConsumed || 0,
      }))
      .slice(0, 8);
  }, [backendBundle]);

  const backendOverview = useMemo(() => {
    const analytics = backendBundle?.analytics || {};
    return [
      ["Users", analytics.users ?? users.length],
      ["Interviews", analytics.interviews ?? 0],
      ["AI requests", analytics.aiRequests ?? 0],
      ["Revenue", `Rs. ${analytics.revenue ?? 0}`],
    ];
  }, [backendBundle, users.length]);

  const backendAIPerformance = useMemo(() => {
    const metrics =
      backendBundle?.analytics?.algorithmAnalysis?.aiPerformance || {};
    return Object.entries(metrics)
      .sort((a, b) => b[1].samples - a[1].samples)
      .slice(0, 6);
  }, [backendBundle]);

  const handleLogout = async () => {
    await api.post("/api/auth/logout").catch(() => {});
    dispatch(setUserData(null));
    navigate("/auth");
  };

  const handleRoleChange = async (role) => {
    if (!selectedUser) return;
    try {
      await updateAdminUserRole(selectedUser.id, role);
      await refreshAdminApiData();
    } catch (error) {
      setApiError(getErrorText(error));
    }
  };

  const handleDeleteSelectedUser = async () => {
    if (!selectedUser || !window.confirm(`Delete ${selectedUser.name}?`))
      return;
    try {
      await deleteAdminUser(selectedUser.id);
      setUsers((current) =>
        current.filter((user) => user.id !== selectedUser.id),
      );
      setSelectedUserId("");
      await refreshAdminApiData();
    } catch (error) {
      setApiError(getErrorText(error));
    }
  };

  if (!isAuthed) return null;
  if (!selectedUser)
    return (
      <AppShell>
        <AdminUserDirectory
          users={users}
          filteredUsers={filteredUsers}
          query={query}
          setQuery={setQuery}
          apiError={apiError}
          apiSyncedAt={apiSyncedAt}
          isApiLoading={isApiLoading}
          usersTotal={userPagination?.total ?? users.length}
          usersHasMore={Boolean(userPagination?.hasMore)}
          loadingMoreUsers={loadingMoreUsers}
          onLoadMoreUsers={loadMoreUsers}
          onBack={() => navigate("/")}
          onLogout={handleLogout}
          onSelectUser={setSelectedUserId}
          formatDateTime={(value) =>
            value ? new Date(value).toLocaleString() : "Not available"
          }
        />
      </AppShell>
    );

  return (
    <AppShell>
      <div>
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <button
              onClick={() => setSelectedUserId("")}
              className="btn-secondary h-11 w-11 min-h-0 rounded-full p-0"
            >
              <FaArrowLeft className="text-slate-600" />
            </button>
            <div>
              <p className="eyebrow mb-3">
                <FaShieldAlt /> User Analytics
              </p>
              <h1 className="text-3xl font-black text-slate-950 sm:text-5xl">
                {selectedUser.name}
              </h1>
              <p className="mt-3 max-w-3xl text-slate-500">
                {selectedUser.email} - {selectedUser.role} -{" "}
                {selectedUser.status}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              onClick={refreshAdminApiData}
              className="btn-primary w-fit px-5 py-2"
            >
              <FaDatabase /> Refresh data
            </button>
            <button
              onClick={handleLogout}
              className="btn-danger w-fit px-5 py-2"
            >
              <FaSignOutAlt /> Logout
            </button>
          </div>
        </div>

        <section className="grid gap-4 md:grid-cols-2">
          {[
            ["Plan", selectedUser.plan, FaDatabase],
            [
              "AI credits remaining",
              selectedUser.credits.remaining,
              FaDatabase,
            ],
          ].map(([label, value, Icon]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-white"
            >
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-black uppercase tracking-wide text-slate-300">
                  {label}
                </p>
                {React.createElement(Icon, { className: "text-emerald-300" })}
              </div>
              <p className="mt-4 truncate text-3xl font-black">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-4 lg:grid-cols-[1fr_0.55fr_0.55fr] lg:items-end">
            <label>
              <span className="mb-2 block text-sm font-bold text-slate-700">
                User role
              </span>
              <select
                value={selectedUser.role || "USER"}
                onChange={(event) => handleRoleChange(event.target.value)}
                className="input-field p-3"
              >
                {["USER", "ADMIN"].map((role) => (
                  <option key={role}>{role}</option>
                ))}
              </select>
            </label>
            <button
              onClick={handleDeleteSelectedUser}
              className="btn-danger px-5 py-3"
            >
              Delete user
            </button>
          </div>
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="surface-card p-5 sm:p-6">
            <h2 className="text-2xl font-black text-slate-950">
              Platform Analytics
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Platform totals returned by protected admin endpoints.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {backendOverview.map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg bg-slate-50 p-4 ring-1 ring-slate-100"
                >
                  <p className="text-xs font-black uppercase tracking-wide text-slate-500">
                    {label}
                  </p>
                  <p className="mt-2 text-2xl font-black text-slate-950">
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <button
              onClick={refreshAdminApiData}
              disabled={isApiLoading}
              className="btn-secondary mt-5 w-full px-5 py-3"
            >
              <FaDatabase />{" "}
              {isApiLoading
                ? "Refreshing backend"
                : "Refresh backend analytics"}
            </button>
          </div>

          <div className="surface-card p-5 sm:p-6">
            <h2 className="text-2xl font-black text-slate-950">
              AI Usage By Feature
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Bar graph from /api/admin/analytics
              algorithmAnalysis.aiUsageByFeature.
            </p>
            <div className="mt-5 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    backendUsageData.length
                      ? backendUsageData
                      : [{ feature: "No API data", requests: 0, credits: 0 }]
                  }
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="feature"
                    stroke="#64748b"
                    interval={0}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis stroke="#64748b" />
                  <Tooltip />
                  <Bar
                    dataKey="requests"
                    radius={[6, 6, 0, 0]}
                    fill="#2563eb"
                  />
                  <Bar dataKey="credits" radius={[6, 6, 0, 0]} fill="#059669" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section
          className="surface-card mt-5 p-5 sm:p-6"
          aria-labelledby="ai-latency-heading"
        >
          <h2
            id="ai-latency-heading"
            className="text-xl font-black text-slate-950"
          >
            Observed AI performance
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Latency and success rates from the latest persisted AI usage records
            (up to 1,000 samples).
          </p>
          {backendAIPerformance.length ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {backendAIPerformance.map(([feature, metrics]) => (
                <article
                  key={feature}
                  className="min-w-0 rounded-lg border border-slate-200 p-4"
                >
                  <h3 className="wrap-break-word font-bold text-slate-900">
                    {feature}
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-slate-500">Average</dt>
                      <dd className="font-semibold">
                        {metrics.averageLatencyMs} ms
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">P95</dt>
                      <dd className="font-semibold">
                        {metrics.p95LatencyMs} ms
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Success rate</dt>
                      <dd className="font-semibold">{metrics.successRate}%</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Samples</dt>
                      <dd className="font-semibold">{metrics.samples}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No persisted latency samples are available yet. Metrics will
              appear after AI requests are recorded.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default AdminDashboard;
