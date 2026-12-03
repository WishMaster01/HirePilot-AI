import React from "react";
import { Route, Routes } from "react-router-dom";
import Home from "../pages/Home";
import Auth from "../features/auth/pages/Auth";
import InterviewPage from "../features/interviewCopilot/pages/InterviewPage";
import ContextualVideoInterview from "../features/interviewCopilot/pages/ContextualVideoInterview";
import ProfileInterviewTraining from "../features/interviewCopilot/pages/ProfileInterviewTraining";
import InterviewHistory from "../features/interviewCopilot/pages/InterviewHistory";
import Pricing from "../features/billing/pages/Pricing";
import InterviewReport from "../features/interviewCopilot/pages/InterviewReport";
import AdminConsole from "../admin/AdminDashboard";
import Dashboard from "../pages/Dashboard";
import CareerIntelligence from "../pages/CareerIntelligence";
import ResumeIntelligence from "../pages/ResumeIntelligence";
import JobPlacement from "../pages/JobPlacement";
import CodingDSA from "../pages/CodingDSA";
import PortfolioBranding from "../pages/PortfolioBranding";
import AIMentor from "../pages/AIMentor";
import Community from "../pages/Community";
import Gamification from "../pages/Gamification";
import BillingSubscription from "../pages/BillingSubscription";
import Productivity from "../pages/Productivity";
import AdministrationSuite from "../pages/AdminDashboard";
import PlatformSettings from "../pages/PlatformSettings";
import NotFound from "../pages/NotFound";
import CareerWorkspace from "../pages/CareerWorkspace";
import PrivateRoute from "./PrivateRoute";
import AdminRoute from "./AdminRoute";

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/login" element={<Auth />} />
      <Route path="/register" element={<Auth />} />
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
  );
}

export default AppRoutes;
