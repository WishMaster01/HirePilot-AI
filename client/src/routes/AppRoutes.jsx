import React, { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";

const Home = lazy(() => import("../pages/Home"));
const Auth = lazy(() => import("../features/auth/pages/Auth"));
const InterviewPage = lazy(
  () => import("../features/interviewCopilot/pages/InterviewPage"),
);
const ContextualVideoInterview = lazy(
  () => import("../features/interviewCopilot/pages/ContextualVideoInterview"),
);
const ProfileInterviewTraining = lazy(
  () => import("../features/interviewCopilot/pages/ProfileInterviewTraining"),
);
const InterviewHistory = lazy(
  () => import("../features/interviewCopilot/pages/InterviewHistory"),
);
const Pricing = lazy(() => import("../features/billing/pages/Pricing"));
const InterviewReport = lazy(
  () => import("../features/interviewCopilot/pages/InterviewReport"),
);
const AdminConsole = lazy(() => import("../admin/AdminDashboard"));
const Dashboard = lazy(() => import("../pages/Dashboard"));
const CareerIntelligence = lazy(() => import("../pages/CareerIntelligence"));
const ResumeIntelligence = lazy(() => import("../pages/ResumeIntelligence"));
const JobPlacement = lazy(() => import("../pages/JobPlacement"));
const CodingDSA = lazy(() => import("../pages/CodingDSA"));
const PortfolioBranding = lazy(() => import("../pages/PortfolioBranding"));
const AIMentor = lazy(() => import("../pages/AIMentor"));
const Community = lazy(() => import("../pages/Community"));
const Gamification = lazy(() => import("../pages/Gamification"));
const BillingSubscription = lazy(() => import("../pages/BillingSubscription"));
const Productivity = lazy(() => import("../pages/Productivity"));
const AdministrationSuite = lazy(() => import("../pages/AdminDashboard"));
const PlatformSettings = lazy(() => import("../pages/PlatformSettings"));
const NotFound = lazy(() => import("../pages/NotFound"));
const CareerWorkspace = lazy(() => import("../pages/CareerWorkspace"));
const InterviewPreparation = lazy(
  () => import("../pages/InterviewPreparation"),
);
import PrivateRoute from "./PrivateRoute";
import AdminRoute from "./AdminRoute";

function RouteLoading() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="page-shell min-h-screen p-6"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="wide-shell animate-pulse space-y-4" role="status">
        <span className="sr-only">Loading page</span>
        <div className="h-8 w-1/3 rounded bg-slate-200" />
        <div className="h-32 rounded-lg bg-slate-100" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-36 rounded-lg bg-slate-100" />
          <div className="h-36 rounded-lg bg-slate-100" />
        </div>
      </div>
    </main>
  );
}

function MainLandmarkTarget() {
  const location = useLocation();
  useEffect(() => {
    const main = document.querySelector("main:not([id])");
    if (!main) return undefined;
    main.id = "main-content";
    main.tabIndex = -1;
    return () => {
      if (main.id === "main-content") main.removeAttribute("id");
      if (main.tabIndex === -1) main.removeAttribute("tabindex");
    };
  }, [location.pathname]);
  return null;
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <MainLandmarkTarget />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/login" element={<Auth initialMode="login" />} />
        <Route path="/register" element={<Auth initialMode="signup" />} />
        <Route
          path="/dashboard"
          element={
            <PrivateRoute>
              <Dashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/career"
          element={
            <PrivateRoute>
              <Dashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/career-intelligence"
          element={
            <PrivateRoute>
              <CareerIntelligence />
            </PrivateRoute>
          }
        />
        <Route
          path="/resume-intelligence"
          element={
            <PrivateRoute>
              <ResumeIntelligence />
            </PrivateRoute>
          }
        />
        <Route
          path="/job-placement"
          element={
            <PrivateRoute>
              <JobPlacement />
            </PrivateRoute>
          }
        />
        <Route
          path="/interview-preparation"
          element={
            <PrivateRoute>
              <InterviewPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/coding-dsa"
          element={
            <PrivateRoute>
              <CodingDSA />
            </PrivateRoute>
          }
        />
        <Route
          path="/portfolio-branding"
          element={
            <PrivateRoute>
              <PortfolioBranding />
            </PrivateRoute>
          }
        />
        <Route
          path="/ai-mentor"
          element={
            <PrivateRoute>
              <AIMentor />
            </PrivateRoute>
          }
        />
        <Route
          path="/community-suite"
          element={
            <PrivateRoute>
              <Community />
            </PrivateRoute>
          }
        />
        <Route
          path="/gamification-suite"
          element={
            <PrivateRoute>
              <Gamification />
            </PrivateRoute>
          }
        />
        <Route
          path="/billing-subscription"
          element={
            <PrivateRoute>
              <BillingSubscription />
            </PrivateRoute>
          }
        />
        <Route
          path="/productivity"
          element={
            <PrivateRoute>
              <Productivity />
            </PrivateRoute>
          }
        />
        <Route
          path="/admin-dashboard"
          element={
            <AdminRoute>
              <AdminConsole />
            </AdminRoute>
          }
        />
        <Route
          path="/administration-suite"
          element={
            <AdminRoute>
              <AdministrationSuite />
            </AdminRoute>
          }
        />
        <Route
          path="/platform-settings"
          element={
            <PrivateRoute>
              <PlatformSettings />
            </PrivateRoute>
          }
        />
        <Route
          path="/career-profile"
          element={
            <PrivateRoute>
              <CareerIntelligence />
            </PrivateRoute>
          }
        />
        <Route
          path="/resume-ai"
          element={
            <PrivateRoute>
              <ResumeIntelligence />
            </PrivateRoute>
          }
        />
        <Route
          path="/job-matching"
          element={
            <PrivateRoute>
              <CareerWorkspace workspace="jobs" />
            </PrivateRoute>
          }
        />
        <Route
          path="/interview"
          element={
            <PrivateRoute>
              <InterviewPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/mock-interview"
          element={
            <PrivateRoute>
              <InterviewPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/contextual-video-interview"
          element={
            <PrivateRoute>
              <ContextualVideoInterview />
            </PrivateRoute>
          }
        />
        <Route
          path="/interview-training"
          element={
            <PrivateRoute>
              <ProfileInterviewTraining />
            </PrivateRoute>
          }
        />
        <Route
          path="/video-analysis"
          element={
            <PrivateRoute>
              <InterviewPreparation />
            </PrivateRoute>
          }
        />
        <Route
          path="/roadmap-generator"
          element={
            <PrivateRoute>
              <CareerWorkspace workspace="roadmap" />
            </PrivateRoute>
          }
        />
        <Route
          path="/dsa-coach"
          element={
            <PrivateRoute>
              <CodingDSA />
            </PrivateRoute>
          }
        />
        <Route
          path="/project-analyzer"
          element={
            <PrivateRoute>
              <PortfolioBranding />
            </PrivateRoute>
          }
        />
        <Route
          path="/linkedin-optimizer"
          element={
            <PrivateRoute>
              <CareerWorkspace workspace="linkedin" />
            </PrivateRoute>
          }
        />
        <Route
          path="/placement-tracker"
          element={
            <PrivateRoute>
              <JobPlacement />
            </PrivateRoute>
          }
        />
        <Route
          path="/mentor-chat"
          element={
            <PrivateRoute>
              <AIMentor />
            </PrivateRoute>
          }
        />
        <Route
          path="/community"
          element={
            <PrivateRoute>
              <Community />
            </PrivateRoute>
          }
        />
        <Route
          path="/gamification"
          element={
            <PrivateRoute>
              <Gamification />
            </PrivateRoute>
          }
        />
        <Route
          path="/history"
          element={
            <PrivateRoute>
              <InterviewHistory />
            </PrivateRoute>
          }
        />
        <Route path="/pricing" element={<Pricing />} />
        <Route
          path="/settings"
          element={
            <PrivateRoute>
              <PlatformSettings />
            </PrivateRoute>
          }
        />
        <Route
          path="/report/:id"
          element={
            <PrivateRoute>
              <InterviewReport />
            </PrivateRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <AdminConsole />
            </AdminRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default AppRoutes;
