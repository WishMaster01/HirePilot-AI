import React from "react";
import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

function AdminRoute({ children }) {
  const { userData, authReady } = useSelector((state) => state.user);
  if (!authReady) return <div className="page-shell min-h-screen" />;
  return userData?.role === "ADMIN" ? (
    children
  ) : (
    <Navigate to="/auth" replace />
  );
}

export default AdminRoute;
