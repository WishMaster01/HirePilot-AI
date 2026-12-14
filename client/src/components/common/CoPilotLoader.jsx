import React from "react";
import { useLocation } from "react-router-dom";
import { motion } from "motion/react";
import BrandLogo from "../layout/BrandLogo";

const MotionDiv = motion.div;

const CONTEXT_CONFIG = {
  resume: {
    badge: "Resume AI Engine",
    title: "Scanning Resume & ATS Signals",
    subtitle: "Checking keyword density, skills coverage, and impact metrics...",
    steps: ["Parsing structure", "ATS keyword scan", "Scoring impact"],
  },
  jobs: {
    badge: "Job Matching Engine",
    title: "Calculating Role & Skill Fit",
    subtitle: "Comparing your Career DNA against live role requirements...",
    steps: ["Skill alignment", "Experience match", "Ranking fit"],
  },
  interview: {
    badge: "AI Interview Studio",
    title: "Calibrating Your AI Interviewer",
    subtitle: "Preparing adaptive technical & behavioral prompts for your role...",
    steps: ["Role rubric", "Adaptive prompts", "Voice pipeline"],
  },
  dsa: {
    badge: "DSA Coach",
    title: "Indexing Coding Patterns & Streaks",
    subtitle: "Loading topic benchmarks, accuracy metrics, and problem drills...",
    steps: ["Pattern index", "Accuracy trends", "Practice queue"],
  },
  career: {
    badge: "Career Intelligence",
    title: "Computing Career Readiness Score",
    subtitle: "Aggregating resume, interview, and coding evidence...",
    steps: ["Readiness score", "Skill gaps", "Next best action"],
  },
  mentor: {
    badge: "AI Career Mentor",
    title: "Waking Your Career Co-Pilot",
    subtitle: "Loading your career context and personalized roadmap history...",
    steps: ["Context sync", "Roadmap check", "Mentor ready"],
  },
  placement: {
    badge: "Placement Tracker",
    title: "Syncing Application Pipeline",
    subtitle: "Fetching interview stages, offers, and conversion metrics...",
    steps: ["Pipeline stages", "Offer metrics", "Timeline sync"],
  },
  history: {
    badge: "Interview Library",
    title: "Retrieving Interview Reports",
    subtitle: "Loading past sessions, scorecards, and feedback transcripts...",
    steps: ["Session archive", "Scorecards", "Transcripts"],
  },
  admin: {
    badge: "Admin Console",
    title: "Loading Platform Telemetry",
    subtitle: "Aggregating user directory, usage metrics, and AI latency...",
    steps: ["User directory", "Usage metrics", "Latency logs"],
  },
  auth: {
    badge: "HirePilot Security",
    title: "Verifying Your Co-Pilot Session",
    subtitle: "Syncing your encrypted account, credits, and career workspace...",
    steps: ["Session check", "Credit sync", "Workspace ready"],
  },
  pricing: {
    badge: "Pro Plans & Credits",
    title: "Loading Credit & Plan Options",
    subtitle: "Fetching available AI interview credit bundles and tiers...",
    steps: ["Plan tiers", "Credit balance", "Checkout ready"],
  },
  default: {
    badge: "HirePilot AI Co-Pilot",
    title: "Preparing Your Career Workspace",
    subtitle: "Connecting AI analytics, resume insights, and interview tools...",
    steps: ["Syncing profile", "Loading AI tools", "Ready for takeoff"],
  },
};

function resolveContextFromPath(pathname = "") {
  if (pathname.includes("resume")) return "resume";
  if (pathname.includes("job")) return "jobs";
  if (pathname.includes("interview") || pathname.includes("video")) return "interview";
  if (pathname.includes("dsa") || pathname.includes("coding")) return "dsa";
  if (pathname.includes("career")) return "career";
  if (pathname.includes("mentor") || pathname.includes("roadmap")) return "mentor";
  if (pathname.includes("placement")) return "placement";
  if (pathname.includes("history") || pathname.includes("report")) return "history";
  if (pathname.includes("admin")) return "admin";
  if (pathname.includes("pricing") || pathname.includes("billing")) return "pricing";
  if (pathname.includes("login") || pathname.includes("register") || pathname.includes("auth")) return "auth";
  return "default";
}

function CoPilotLoader({
  variant = "card",
  context,
  title,
  subtitle,
  showSkeletonGrid = true,
}) {
  const location = useLocation();
  const activeKey = context || resolveContextFromPath(location.pathname);
  const cfg = CONTEXT_CONFIG[activeKey] || CONTEXT_CONFIG.default;

  const content = (
    <div
      className="surface-card relative overflow-hidden p-6 sm:p-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      {/* Animated gradient shimmer bar at top */}
      <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-cyan-100">
        <div className="hp-loader-bar h-full w-1/2 rounded-full bg-gradient-to-r from-[#043946] via-[#14A3B5] to-[#38BDF8]" />
      </div>

      <div className="flex flex-col items-center text-center">
        {/* Orbital Radar + Paper-Plane Emblem */}
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-dashed border-[#14A3B5]/45 animate-[spin_7s_linear_infinite]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-2 rounded-full bg-gradient-to-tr from-[#0E8A98]/20 to-[#38BDF8]/25 animate-pulse"
          />
          <MotionDiv
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
            className="relative flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-[#043946] via-[#0B6678] to-[#14A3B5] shadow-lg shadow-cyan-900/20"
          >
            <BrandLogo size={26} light showText={false} />
          </MotionDiv>
        </div>

        <span className="eyebrow mt-4">{cfg.badge}</span>
        <h2 className="mt-3 font-display text-xl font-extrabold text-[#0B2536] sm:text-2xl">
          {title || cfg.title}
        </h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#5A7587] sm:text-sm">
          {subtitle || cfg.subtitle}
        </p>

        {/* Live Pipeline Step Pills */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {cfg.steps.map((step, idx) => (
            <span
              key={step}
              style={{ animationDelay: `${idx * 240}ms` }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE7F0] bg-cyan-50/80 px-3 py-1 text-[11px] font-bold text-[#074F60] animate-pulse"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#14A3B5]" />
              {step}
            </span>
          ))}
        </div>
      </div>

      {showSkeletonGrid && variant !== "inline" && (
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-xl border border-[#DAF0F7] bg-[#F4FBFD] p-4"
            >
              <div className="skeleton h-3 w-20 rounded-full" />
              <div className="skeleton mt-3 h-6 w-2/3 rounded-lg" />
              <div className="skeleton mt-2 h-3 w-full rounded-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (variant === "fullscreen") {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="page-shell flex min-h-screen items-center justify-center px-4 py-10"
      >
        <div className="w-full max-w-2xl">{content}</div>
      </main>
    );
  }

  return content;
}

export default CoPilotLoader;
