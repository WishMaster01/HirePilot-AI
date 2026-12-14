import React from "react";
import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import CoPilotLoader from "../components/common/CoPilotLoader";

function AdminRoute({ children }) {
  const { userData, authReady } = useSelector((state) => state.user);
  if (!authReady) {
    return (
      <CoPilotLoader
        variant="fullscreen"
        context="admin"
        title="Verifying Administrator Access"
        subtitle="Checking admin privileges and platform telemetry permissions..."
      />
    );
  }
  return userData?.role === "ADMIN" ? (
    children
  ) : (
    <Navigate to="/login" replace />
  );
}

export default AdminRoute;
