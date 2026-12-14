import React from "react";
import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import CoPilotLoader from "../components/common/CoPilotLoader";

function PrivateRoute({ children }) {
  const { userData, authReady } = useSelector((state) => state.user);
  if (!authReady) {
    return (
      <CoPilotLoader
        variant="fullscreen"
        context="auth"
        title="Verifying Your Co-Pilot Session"
        subtitle="Checking your account status, credits, and saved career workspace..."
      />
    );
  }
  return userData ? children : <Navigate to="/login" replace />;
}

export default PrivateRoute;
