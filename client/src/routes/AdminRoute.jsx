import React from "react";
import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

function AdminRoute({ children }) {
  const { userData, authReady } = useSelector((state) => state.user);
  if (!authReady)
    return (
      <main
        className="page-shell min-h-screen p-6"
        aria-live="polite"
        aria-busy="true"
      >
        <div className="wide-shell animate-pulse" role="status">
          <span className="sr-only">Checking administrator access</span>
          <div className="h-8 w-1/3 rounded bg-slate-200" />
          <div className="mt-5 h-40 rounded bg-slate-100" />
        </div>
      </main>
    );
  return userData?.role === "ADMIN" ? (
    children
  ) : (
    <Navigate to="/auth" replace />
  );
}

export default AdminRoute;
