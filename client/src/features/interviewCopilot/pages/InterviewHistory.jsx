import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../../../services/api";
import { FaArrowLeft } from "react-icons/fa";

function InterviewHistory() {
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pagination, setPagination] = useState(null);
  const pageRef = useRef(1);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const getReportId = (item) =>
    item?.id || item?._id || item?.interviewId || item?.reportId;

  const getMyInterviews = useCallback(async (append = false) => {
    const nextPage = append ? pageRef.current + 1 : 1;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");
    try {
      const result = await api.get("/api/interview/get-interview", {
        params: { page: nextPage, pageSize: 20 },
      });
      const rows = Array.isArray(result.data?.data)
        ? result.data.data
        : Array.isArray(result.data)
          ? result.data
          : [];
      setInterviews((current) => (append ? [...current, ...rows] : rows));
      setPagination(result.data?.pagination || null);
      pageRef.current = nextPage;
    } catch (requestError) {
      setError(
        requestError?.error?.message ||
          "Interview history could not be loaded. Check your connection and retry.",
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    getMyInterviews();
  }, [getMyInterviews]);

  return (
    <div className="page-shell min-h-screen py-10 px-4 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-10 flex w-full flex-wrap items-start gap-4">
          <button
            type="button"
            aria-label="Back to home"
            onClick={() => navigate("/")}
            className="btn-secondary mt-1 h-11 w-11 min-h-0 rounded-full p-0"
          >
            <FaArrowLeft className="text-slate-600" />
          </button>

          <div>
            <p className="eyebrow mb-3">Practice history</p>
            <h1 className="text-3xl font-black text-slate-950 sm:text-4xl">
              Interview History
            </h1>
            <p className="mt-2 text-slate-500">
              Track previous HirePilot-AI sessions, scores, and detailed
              feedback reports.
            </p>
          </div>
        </div>

        {loading ? (
          <div
            className="surface-card animate-pulse p-8"
            role="status"
            aria-live="polite"
          >
            <span className="sr-only">Loading interview history</span>
            <div className="h-6 w-1/3 rounded bg-slate-200" />
            <div className="mt-4 h-20 rounded bg-slate-100" />
          </div>
        ) : error ? (
          <div className="surface-card p-8" role="alert">
            <h2 className="text-lg font-bold">History unavailable</h2>
            <p className="mt-2 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={getMyInterviews}
              className="btn-primary mt-4 px-4 py-2"
            >
              Retry
            </button>
          </div>
        ) : interviews.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <h2 className="text-xl font-black text-slate-950">
              No interviews yet
            </h2>
            <p className="mt-2 text-slate-500">
              No interviews found. Start your first interview.
            </p>
          </div>
        ) : (
          <div className="grid gap-5">
            {interviews.map((item, index) => {
              const reportId = getReportId(item);

              return (
                <article
                  key={reportId || `${item.role}-${item.createdAt}-${index}`}
                  className="surface-card lift-card p-5 sm:p-6"
                >
                  {reportId ? (
                    <Link
                      to={`/report/${reportId}`}
                      className="block rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
                    >
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                          <h3 className="text-lg font-bold text-slate-950">
                            {item.role}
                          </h3>

                          <p className="mt-1 text-sm text-slate-500">
                            {item.experience} | {item.mode}
                          </p>

                          <p className="mt-2 text-xs font-medium text-slate-400">
                            {new Date(item.createdAt).toLocaleDateString()}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                          <div className="text-left sm:text-right">
                            <p className="text-2xl font-black text-emerald-700">
                              {Number.isFinite(item.finalScore)
                                ? `${item.finalScore}/100`
                                : "Not scored"}
                            </p>
                            <p className="text-xs font-semibold text-slate-400">
                              Overall Score
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                              item.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ) : (
                    <div className="opacity-70" aria-disabled="true">
                      Interview report unavailable
                    </div>
                  )}
                </article>
              );
            })}
            {pagination?.hasMore && (
              <button
                type="button"
                onClick={() => getMyInterviews(true)}
                disabled={loadingMore}
                className="btn-secondary mx-auto px-5 py-3"
              >
                {loadingMore ? "Loading more…" : "Load more interviews"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default InterviewHistory;
