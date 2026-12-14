import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  BsArrowRight,
  BsPlayCircle,
  BsFileEarmarkText,
  BsBriefcase,
  BsMic,
  BsCodeSlash,
  BsChatDots,
  BsGraphUpArrow,
  BsPeople,
  BsCheckCircle,
  BsStarFill,
  BsRocketTakeoff,
  BsX,
} from "react-icons/bs";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import BrandLogo from "../components/layout/BrandLogo";

const MotionDiv = motion.div;
const MotionH1 = motion.h1;

const FLOATING_PILLS = [
  {
    label: "Resume AI",
    path: "/resume-ai",
    icon: BsFileEarmarkText,
    color: "text-[#0E8A98] bg-cyan-50",
    pos: "lg:-left-8 lg:top-6",
  },
  {
    label: "Job Matching",
    path: "/job-matching",
    icon: BsBriefcase,
    color: "text-emerald-600 bg-emerald-50",
    pos: "lg:-left-12 lg:top-1/2 lg:-translate-y-1/2",
  },
  {
    label: "Interview Prep",
    path: "/interview-preparation",
    icon: BsMic,
    color: "text-sky-600 bg-sky-50",
    pos: "lg:-left-6 lg:bottom-6",
  },
  {
    label: "DSA Coach",
    path: "/dsa-coach",
    icon: BsCodeSlash,
    color: "text-indigo-600 bg-indigo-50",
    pos: "lg:-right-8 lg:top-8",
  },
  {
    label: "AI Mentor",
    path: "/mentor-chat",
    icon: BsChatDots,
    color: "text-teal-600 bg-teal-50",
    pos: "lg:-right-10 lg:top-1/2 lg:-translate-y-1/2",
  },
  {
    label: "Career Analytics",
    path: "/career-intelligence",
    icon: BsGraphUpArrow,
    color: "text-cyan-700 bg-cyan-50",
    pos: "lg:-right-6 lg:bottom-8",
  },
];

const PLATFORM_MODULES = [
  {
    title: "Resume AI",
    desc: "ATS compatibility scoring, keyword gap detection, and actionable bullet-point improvements.",
    path: "/resume-ai",
    icon: BsFileEarmarkText,
    metric: "92% Avg ATS Lift",
  },
  {
    title: "Job Matching",
    desc: "Match your skills and experience against target roles with transparent fit breakdowns.",
    path: "/job-matching",
    icon: BsBriefcase,
    metric: "95% Match Precision",
  },
  {
    title: "Interview Prep",
    desc: "Role-specific mock interviews with real-time voice practice and structured scorecards.",
    path: "/interview-preparation",
    icon: BsMic,
    metric: "HR + Tech Modes",
  },
  {
    title: "DSA Coach",
    desc: "Targeted algorithm practice by topic and difficulty with accuracy & streak analytics.",
    path: "/dsa-coach",
    icon: BsCodeSlash,
    metric: "Pattern Mastery",
  },
  {
    title: "Career Intelligence",
    desc: "Unified readiness score combining technical skills, resume strength, and interview prep.",
    path: "/career-intelligence",
    icon: BsGraphUpArrow,
    metric: "Next Best Action",
  },
  {
    title: "AI Mentor & Tracker",
    desc: "24/7 career guidance, personalized roadmaps, and placement application tracking.",
    path: "/mentor-chat",
    icon: BsChatDots,
    metric: "Guided Roadmaps",
  },
];

function Home() {
  const { userData } = useSelector((state) => state.user);
  const navigate = useNavigate();
  const [showDemo, setShowDemo] = useState(false);

  const handleJourney = (path = "/dashboard") => {
    if (!userData) {
      navigate("/login");
      return;
    }
    navigate(path);
  };

  return (
    <div className="page-shell min-h-screen flex flex-col">
      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-8 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20">
          {/* Animated aurora gradient background */}
          <div
            aria-hidden="true"
            className="hp-aurora-bg pointer-events-none absolute inset-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-[34rem] w-[34rem] rounded-full bg-cyan-300/25 blur-3xl animate-pulse"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-10 h-72 w-72 rounded-full bg-teal-300/20 blur-3xl"
          />

          <div className="wide-shell relative">
            <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr]">
              {/* Left Copy */}
              <div>
                <MotionH1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45 }}
                  className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-[#0B2536] sm:text-5xl lg:text-[3.75rem]"
                >
                  Your AI Career <br />
                  <span className="gradient-text">Co-Pilot</span>
                </MotionH1>

                <p className="mt-4 font-display text-lg font-bold text-[#0B2536] sm:text-xl">
                  Understand. Improve. Get Hired.
                </p>

                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#4B6475] sm:text-base">
                  Complete Career Intelligence Platform to build skills,
                  optimize your profile and land your dream job.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => handleJourney("/dashboard")}
                    className="btn-primary px-7 py-3.5 text-sm sm:text-base"
                  >
                    Start Your Journey <BsArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDemo(true)}
                    className="btn-secondary px-6 py-3.5 text-sm sm:text-base"
                  >
                    <BsPlayCircle size={17} className="text-[#0E8A98]" />
                    Watch Demo
                  </button>
                </div>
              </div>

              {/* Right Laptop Visual + Floating Feature Pills */}
              <MotionDiv
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, delay: 0.1 }}
                className="relative mx-auto w-full max-w-xl py-6 lg:px-10"
              >
                {/* Laptop Mockup */}
                <div className="relative mx-auto w-full max-w-[400px]">
                  {/* Screen */}
                  <div className="relative rounded-t-2xl border-[6px] border-[#0A2F3D] bg-gradient-to-br from-[#043946] via-[#0B6678] to-[#14A3B5] p-5 shadow-2xl shadow-cyan-950/25">
                    <div className="flex items-center justify-between border-b border-white/15 pb-3">
                      <BrandLogo size={20} light />
                      <span className="rounded-full bg-cyan-300/20 px-2.5 py-0.5 text-[10px] font-bold text-cyan-100">
                        AI Co-Pilot Live
                      </span>
                    </div>

                    <div className="my-7 flex flex-col items-center justify-center text-center">
                      <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-white/12 ring-1 ring-cyan-200/35 shadow-inner backdrop-blur-md">
                        <BrandLogo size={54} light showText={false} />
                      </div>
                      <p className="mt-3 text-xs font-semibold tracking-wide text-cyan-100/90">
                        Resume · Interviews · DSA · Readiness
                      </p>
                    </div>
                  </div>
                  {/* Laptop Base */}
                  <div className="mx-auto h-4 w-[108%] -ml-[4%] rounded-b-xl bg-gradient-to-b from-[#D5E9F0] to-[#9FC6D4] shadow-lg" />
                  <div className="mx-auto h-1.5 w-24 rounded-b-md bg-[#7CA8B8]" />
                </div>

                {/* Floating Feature Pills */}
                <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:mt-0 lg:block">
                  {FLOATING_PILLS.map((pill, idx) => {
                    const Icon = pill.icon;
                    return (
                      <MotionDiv
                        key={pill.label}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: [0, -5, 0] }}
                        transition={{
                          opacity: { duration: 0.4, delay: 0.15 + idx * 0.06 },
                          y: {
                            duration: 3.4 + (idx % 3) * 0.6,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: idx * 0.25,
                          },
                        }}
                        className={`lg:absolute ${pill.pos}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleJourney(pill.path)}
                          className="glass-panel lift-card flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-xs font-bold text-[#0B2536]"
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${pill.color}`}
                          >
                            <Icon size={14} />
                          </span>
                          <span className="truncate">{pill.label}</span>
                        </button>
                      </MotionDiv>
                    );
                  })}
                </div>
              </MotionDiv>
            </div>

            {/* Bottom Stats Strip (from reference image) */}
            <div className="glass-panel mt-10 grid grid-cols-2 gap-4 rounded-2xl px-6 py-5 sm:grid-cols-4 sm:divide-x sm:divide-[#CFEAF2]">
              {[
                { icon: BsPeople, value: "100K+", label: "Active Users" },
                { icon: BsCheckCircle, value: "95%", label: "Success Rate" },
                { icon: BsStarFill, value: "4.8/5", label: "User Rating" },
                { icon: BsRocketTakeoff, value: "10x", label: "Career Growth" },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="flex items-center justify-center gap-3 px-2"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-[#0E8A98]">
                      <Icon size={18} />
                    </span>
                    <div>
                      <p className="font-display text-xl font-extrabold leading-none text-[#0B2536] sm:text-2xl">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#5A7587]">
                        {stat.label}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Platform Suites Overview */}
        <section id="features" className="wide-shell py-10 sm:py-14">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow mb-3">All-in-One Career Intelligence</p>
              <h2 className="font-display text-2xl font-extrabold text-[#0B2536] sm:text-3xl">
                Everything you need in one cohesive workspace
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleJourney("/dashboard")}
              className="btn-secondary w-fit px-5 py-2.5 text-xs sm:text-sm"
            >
              Explore All Workspaces <BsArrowRight />
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.title}
                  type="button"
                  onClick={() => handleJourney(mod.path)}
                  className="surface-card lift-card flex flex-col justify-between p-6 text-left"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#064D5D] to-[#14A3B5] text-white shadow-md shadow-cyan-900/15">
                        <Icon size={19} />
                      </span>
                      <span className="rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-bold text-[#0E8A98]">
                        {mod.metric}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-extrabold text-[#0B2536]">
                      {mod.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4B6475]">
                      {mod.desc}
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0E8A98]">
                    Open workspace <BsArrowRight />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <Footer />

      {/* Watch Demo Modal */}
      {showDemo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Platform walkthrough"
        >
          <div className="surface-card relative w-full max-w-2xl p-6 sm:p-8">
            <button
              type="button"
              onClick={() => setShowDemo(false)}
              aria-label="Close demo"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-cyan-100 bg-white text-[#4B6475] hover:text-[#0B2536]"
            >
              <BsX size={20} />
            </button>
            <p className="eyebrow mb-3">Quick Tour</p>
            <h2 className="font-display text-2xl font-extrabold text-[#0B2536]">
              How HirePilot AI accelerates your job search
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                ["1. Analyze", "Upload your resume & profile to benchmark your readiness score."],
                ["2. Practice", "Run adaptive AI mock interviews and targeted DSA drills."],
                ["3. Land Offers", "Match with top roles and track every application stage."],
              ].map(([step, text]) => (
                <div key={step} className="surface-card-muted p-4">
                  <p className="font-display text-sm font-extrabold text-[#0E8A98]">
                    {step}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4B6475]">
                    {text}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDemo(false)}
                className="btn-secondary px-5 py-2.5 text-xs"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDemo(false);
                  handleJourney("/dashboard");
                }}
                className="btn-primary px-5 py-2.5 text-xs"
              >
                Start Your Journey <BsArrowRight />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Home;
