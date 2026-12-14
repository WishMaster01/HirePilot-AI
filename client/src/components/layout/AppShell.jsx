import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { motion } from "motion/react";
import {
  BsGrid1X2Fill,
  BsStars,
  BsFileEarmarkText,
  BsBriefcase,
  BsMic,
  BsCodeSlash,
  BsFolder2Open,
  BsChatDots,
  BsKanban,
  BsPeople,
  BsBook,
  BsGear,
  BsSearch,
  BsBell,
  BsStarFill,
  BsCoin,
  BsList,
  BsX,
  BsShieldLock,
  BsBoxArrowRight,
} from "react-icons/bs";
import BrandLogo from "./BrandLogo";
import api from "../../services/api";
import { setUserData } from "../../redux/userSlice";

const MotionDiv = motion.div;

const NAV_ITEMS = [
  { label: "Dashboard", path: "/dashboard", match: ["/dashboard", "/career"], icon: BsGrid1X2Fill },
  { label: "Career Intelligence", path: "/career-intelligence", match: ["/career-intelligence", "/career-profile"], icon: BsStars },
  { label: "Resume AI", path: "/resume-ai", match: ["/resume-ai", "/resume-intelligence"], icon: BsFileEarmarkText },
  { label: "Job Matching", path: "/job-matching", match: ["/job-matching"], icon: BsBriefcase },
  { label: "Interviews", path: "/interview-preparation", match: ["/interview-preparation", "/interview", "/mock-interview", "/contextual-video-interview", "/interview-training", "/video-analysis"], icon: BsMic },
  { label: "DSA Coach", path: "/dsa-coach", match: ["/dsa-coach", "/coding-dsa"], icon: BsCodeSlash },
  { label: "Projects", path: "/project-analyzer", match: ["/project-analyzer", "/portfolio-branding", "/linkedin-optimizer"], icon: BsFolder2Open },
  { label: "Mentor", path: "/mentor-chat", match: ["/mentor-chat", "/ai-mentor", "/roadmap-generator"], icon: BsChatDots },
  { label: "Placement Tracker", path: "/placement-tracker", match: ["/placement-tracker", "/job-placement"], icon: BsKanban },
  { label: "Community", path: "/community", match: ["/community", "/community-suite", "/gamification", "/gamification-suite"], icon: BsPeople },
  { label: "Library", path: "/history", match: ["/history", "/report"], icon: BsBook },
  { label: "Settings", path: "/settings", match: ["/settings", "/platform-settings", "/billing-subscription", "/productivity"], icon: BsGear },
];

function AppShell({ children, title, subtitle }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { userData } = useSelector((state) => state.user);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const isActive = (item) =>
    item.match.some((prefix) =>
      prefix === "/report"
        ? location.pathname.startsWith("/report")
        : location.pathname === prefix,
    );

  const handleLogout = async () => {
    try {
      await api.post("/api/auth/logout");
    } catch {
      // ignore error and clear local state
    }
    dispatch(setUserData(null));
    setUserMenuOpen(false);
    navigate("/");
  };

  const filteredNav = searchQuery.trim()
    ? NAV_ITEMS.filter((item) =>
        item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
      )
    : NAV_ITEMS;

  const displayName = userData?.name || "Career Explorer";
  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between py-5 px-3.5">
      <div>
        <button
          type="button"
          onClick={() => {
            navigate("/");
            setMobileOpen(false);
          }}
          className="mb-6 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/10"
        >
          <BrandLogo size={26} light />
        </button>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  navigate(item.path);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-[#1396A6] to-[#1BB0C2] text-white shadow-lg shadow-cyan-950/30 ring-1 ring-cyan-200/30"
                    : "text-cyan-100/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon
                  size={15}
                  className={active ? "text-white" : "text-cyan-200/75"}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {userData?.role === "admin" && (
            <button
              type="button"
              onClick={() => {
                navigate("/admin");
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition ${
                location.pathname.startsWith("/admin")
                  ? "bg-gradient-to-r from-[#1396A6] to-[#1BB0C2] text-white shadow-lg shadow-cyan-950/30"
                  : "text-cyan-100/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <BsShieldLock size={15} className="text-cyan-200/75" />
              <span className="truncate">Admin Console</span>
            </button>
          )}
        </nav>
      </div>

      <div className="mt-6 rounded-2xl border border-cyan-300/15 bg-white/8 p-3.5 text-cyan-50">
        <div className="flex items-center justify-between text-xs font-semibold text-cyan-100/85">
          <span>AI Credits</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-400/20 px-2 py-0.5 text-cyan-100">
            <BsCoin size={12} /> {userData?.credits ?? 0}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            navigate("/pricing");
            setMobileOpen(false);
          }}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/25"
        >
          <BsStarFill className="text-amber-300" size={11} />
          Upgrade Plan
        </button>
      </div>
    </div>
  );

  return (
    <div className="page-shell flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="hp-sidebar hidden w-[232px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="hp-sidebar relative z-10 h-full w-64 overflow-y-auto">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 rounded-lg p-1.5 text-cyan-100 hover:bg-white/10"
            >
              <BsX size={22} />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#CFEAF2]/80 bg-white/75 px-4 py-3 backdrop-blur-xl sm:px-7">
          <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#CBE7F0] bg-white text-[#043946] shadow-xs lg:hidden"
              >
                <BsList size={20} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="flex items-center gap-3 rounded-full pr-2 text-left transition hover:bg-cyan-50/80"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#074F60] to-[#14A3B5] text-sm font-bold text-white shadow-sm ring-2 ring-cyan-100">
                    {initials}
                  </div>
                  <div className="hidden sm:block">
                    <p className="font-display text-sm font-bold leading-tight text-[#0B2536]">
                      Welcome back, {displayName}!
                    </p>
                    <p className="text-xs font-medium text-[#5A7587]">
                      Your AI Career Companion
                    </p>
                  </div>
                </button>

                {userMenuOpen && (
                  <div className="surface-card absolute left-0 mt-2 w-56 p-3 z-50">
                    <p className="text-xs font-semibold text-[#5A7587]">
                      Signed in as
                    </p>
                    <p className="truncate text-sm font-bold text-[#0B2536]">
                      {displayName}
                    </p>
                    <div className="my-2 border-t border-cyan-100" />
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigate("/history");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[#0B2536] hover:bg-cyan-50"
                    >
                      <BsBook size={13} /> Interview Library
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigate("/settings");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[#0B2536] hover:bg-cyan-50"
                    >
                      <BsGear size={13} /> Settings
                    </button>
                    {userData ? (
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <BsBoxArrowRight size={13} /> Sign out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigate("/login");
                        }}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[#0E8A98] hover:bg-cyan-50"
                      >
                        Sign in
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSearchOpen((prev) => !prev)}
                  aria-label="Quick workspace search"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBE7F0] bg-white text-[#4B6475] transition hover:border-[#0E8A98] hover:text-[#043946]"
                >
                  <BsSearch size={14} />
                </button>

                {searchOpen && (
                  <div className="surface-card absolute right-0 mt-2 w-64 p-3 z-50">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Jump to workspace..."
                      className="input-field px-3 py-1.5 text-xs"
                      autoFocus
                    />
                    <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                      {filteredNav.map((item) => (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => {
                            navigate(item.path);
                            setSearchOpen(false);
                            setSearchQuery("");
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#0B2536] hover:bg-cyan-50"
                        >
                          <item.icon size={12} className="text-[#0E8A98]" />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate("/history")}
                aria-label="Recent activity"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBE7F0] bg-white text-[#4B6475] transition hover:border-[#0E8A98] hover:text-[#043946]"
              >
                <BsBell size={14} />
              </button>

              <button
                type="button"
                onClick={() => navigate("/pricing")}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#043946] to-[#085A6C] px-4 py-2 text-xs font-bold text-white shadow-md shadow-cyan-950/15 transition hover:brightness-110"
              >
                <BsStarFill className="text-amber-300" size={11} />
                <span>Upgrade to Pro</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-3 py-5 sm:px-7 sm:py-7"
        >
          <MotionDiv
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="mx-auto max-w-[84rem]"
          >
            {(title || subtitle) && (
              <div className="mb-6">
                {title && (
                  <h1 className="font-display text-2xl font-extrabold text-[#0B2536] sm:text-3xl">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-1 text-sm font-medium text-[#5A7587]">
                    {subtitle}
                  </p>
                )}
              </div>
            )}
            {children}
          </MotionDiv>
        </main>
      </div>
    </div>
  );
}

export default AppShell;
