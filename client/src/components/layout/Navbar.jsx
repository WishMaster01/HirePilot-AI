import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { motion } from "motion/react";
import { BsChevronDown, BsCoin, BsClockHistory } from "react-icons/bs";
import { HiOutlineLogout } from "react-icons/hi";
import { useNavigate } from "react-router-dom";
import { setUserData } from "../../redux/userSlice";
import api from "../../services/api";
import BrandLogo from "./BrandLogo";

const MotionDiv = motion.div;

function Navbar() {
  const { userData } = useSelector((state) => state.user);
  const [showResources, setShowResources] = useState(false);
  const [showUserPopup, setShowUserPopup] = useState(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const handleLogout = async () => {
    try {
      await api.post("/api/auth/logout");
      dispatch(setUserData(null));
      setShowUserPopup(false);
      navigate("/");
    } catch (error) {
      console.error(
        "Logout request failed",
        error?.requestId || error?.error?.code,
      );
    }
  };

  const scrollToFeatures = () => {
    const el = document.getElementById("features");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate("/#features");
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full hp-topbar-brand shadow-lg shadow-cyan-950/15">
      <MotionDiv
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mx-auto flex max-w-[88rem] items-center justify-between gap-4 px-4 py-3.5 sm:px-8"
      >
        <div className="flex items-center gap-8">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="rounded-lg text-left focus-ring"
            aria-label="HirePilot AI home"
          >
            <BrandLogo size={28} light />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 md:flex"
          >
            <button
              type="button"
              onClick={scrollToFeatures}
              className="text-sm font-semibold text-cyan-50/90 transition hover:text-white"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => navigate("/pricing")}
              className="text-sm font-semibold text-cyan-50/90 transition hover:text-white"
            >
              Pricing
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowResources((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-50/90 transition hover:text-white"
              >
                Resources <BsChevronDown size={11} />
              </button>
              {showResources && (
                <div className="surface-card absolute left-0 mt-3 w-52 p-2 z-50">
                  {[
                    ["Career Hub", "/dashboard"],
                    ["Resume AI", "/resume-ai"],
                    ["Job Matching", "/job-matching"],
                    ["Interview Prep", "/interview-preparation"],
                    ["DSA Coach", "/dsa-coach"],
                    ["Career Intelligence", "/career-intelligence"],
                  ].map(([label, path]) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => {
                        setShowResources(false);
                        navigate(path);
                      }}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0B2536] transition hover:bg-cyan-50 hover:text-[#0E8A98]"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {userData ? (
            <>
              <button
                type="button"
                onClick={() => navigate("/pricing")}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/25"
              >
                <BsCoin size={14} className="text-amber-300" />
                {userData.credits || 0} Credits
              </button>
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#043946] shadow-sm transition hover:bg-cyan-50 sm:text-sm"
              >
                Open Dashboard
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowUserPopup((prev) => !prev)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#032C37] text-xs font-bold text-white ring-2 ring-cyan-300/40 transition hover:ring-cyan-200"
                  aria-label={`Account menu for ${userData.name}`}
                >
                  {userData.name?.slice(0, 1).toUpperCase() || "U"}
                </button>
                {showUserPopup && (
                  <div className="surface-card absolute right-0 mt-3 w-52 p-3.5 z-50">
                    <p className="text-xs text-[#5A7587]">Signed in as</p>
                    <p className="truncate text-sm font-bold text-[#0B2536]">
                      {userData.name}
                    </p>
                    <div className="my-2 border-t border-cyan-100" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserPopup(false);
                        navigate("/history");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-semibold text-[#0B2536] hover:bg-cyan-50"
                    >
                      <BsClockHistory size={14} /> Interview History
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <HiOutlineLogout size={15} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="rounded-full bg-white/95 px-5 py-2 text-xs font-bold text-[#043946] shadow-sm transition hover:bg-white sm:text-sm"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => navigate("/register")}
                className="rounded-full bg-[#032C37] px-5 py-2 text-xs font-bold text-white ring-1 ring-cyan-300/25 shadow-md transition hover:bg-[#05404F] sm:text-sm"
              >
                Get Started Free
              </button>
            </>
          )}
        </div>
      </MotionDiv>
    </header>
  );
}

export default Navbar;
