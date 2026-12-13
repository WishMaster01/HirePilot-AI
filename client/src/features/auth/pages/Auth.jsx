import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { FcGoogle } from "react-icons/fc";
import {
  BsArrowLeft,
  BsEye,
  BsEyeSlash,
  BsShieldCheck,
  BsLightningCharge,
  BsGraphUp,
} from "react-icons/bs";
import { signInWithPopup } from "firebase/auth";
import { auth, provider } from "../../../utils/firebase";
import axios from "axios";
import { ServerUrl } from "../../../constants/api";
import { useDispatch, useSelector } from "react-redux";
import { setUserData } from "../../../redux/userSlice";
import { useLocation, useNavigate } from "react-router-dom";

const MotionDiv = motion.div;

const getGoogleAuthErrorMessage = (error) => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }

  switch (error?.code) {
    case "auth/configuration-not-found":
      return "Firebase Authentication is not configured. Enable Google sign-in in Firebase Console.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication settings.";
    case "auth/popup-closed-by-user":
      return "Google sign-in was closed before completion.";
    case "auth/popup-blocked":
      return "Google sign-in popup was blocked by the browser.";
    case "auth/network-request-failed":
      return "Network error while connecting to Firebase.";
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
    case "auth/invalid-api-key":
      return "Firebase API key is invalid. Check the client Firebase config.";
    default:
      return "Google sign-in failed. Please try again.";
  }
};

function Auth({ isModel = false, initialMode }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { userData } = useSelector((state) => state.user);

  const derivedMode =
    initialMode ||
    (location.pathname === "/register" ? "signup" : "login");

  const [mode, setMode] = useState(derivedMode);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  useEffect(() => {
    setMode(derivedMode);
  }, [derivedMode]);

  useEffect(() => {
    if (!isModel && userData) {
      navigate("/dashboard", { replace: true });
    }
  }, [isModel, userData, navigate]);

  const handleGoogleAuth = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMessage("");
    setInfoMessage("");
    try {
      const response = await signInWithPopup(auth, provider);
      const idToken = await response.user.getIdToken();
      const result = await axios.post(
        ServerUrl + "/api/auth/google",
        { idToken },
        { withCredentials: true },
      );
      dispatch(setUserData(result.data));
      if (!isModel) {
        navigate("/dashboard");
      }
    } catch (error) {
      setErrorMessage(getGoogleAuthErrorMessage(error));
      dispatch(setUserData(null));
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setErrorMessage("");
    setInfoMessage(
      "Email/password sign-in is currently routed through Google Workspace SSO. Click Continue with Google below to enter immediately.",
    );
  };

  const authCard = (
    <div
      className={`w-full ${
        isModel
          ? "rounded-3xl border border-stone-200 bg-[#FAF8F5] p-7 shadow-2xl"
          : "max-w-md rounded-3xl border border-stone-200/90 bg-white p-7 shadow-xl shadow-stone-900/5 sm:p-9"
      }`}
    >
      <div className="mb-6 flex items-center justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900">
            {mode === "signup" ? "New Account" : "Member Access"}
          </span>
          <h1
            id={isModel ? "auth-dialog-title" : undefined}
            className="mt-3 font-display text-2xl font-extrabold tracking-tight text-stone-950 sm:text-3xl"
          >
            {mode === "signup" ? "Create your studio account" : "Welcome back"}
          </h1>
          <p className="mt-1 text-xs text-stone-500 sm:text-sm">
            {mode === "signup"
              ? "Start optimizing your resume, interviews, and DSA skills."
              : "Sign in to continue your AI career preparation."}
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mb-6 grid grid-cols-2 rounded-2xl bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setInfoMessage("");
            setErrorMessage("");
            if (!isModel && location.pathname !== "/login") {
              navigate("/login");
            }
          }}
          className={`rounded-xl py-2 text-xs font-bold transition sm:text-sm ${
            mode === "login"
              ? "bg-stone-950 text-white shadow-sm"
              : "text-stone-600 hover:text-stone-950"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            setInfoMessage("");
            setErrorMessage("");
            if (!isModel && location.pathname !== "/register") {
              navigate("/register");
            }
          }}
          className={`rounded-xl py-2 text-xs font-bold transition sm:text-sm ${
            mode === "signup"
              ? "bg-stone-950 text-white shadow-sm"
              : "text-stone-600 hover:text-stone-950"
          }`}
        >
          Create Account
        </button>
      </div>

      {/* Google SSO Primary Button */}
      <button
        type="button"
        onClick={handleGoogleAuth}
        disabled={loading}
        className="flex w-full items-center justify-center gap-3 rounded-2xl border border-stone-300 bg-white px-5 py-3.5 text-sm font-bold text-stone-900 shadow-sm transition hover:border-amber-500 hover:bg-amber-50/40 disabled:opacity-60"
      >
        <FcGoogle size={20} />
        {loading
          ? "Connecting..."
          : mode === "signup"
            ? "Sign up with Google"
            : "Continue with Google"}
      </button>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-stone-200" />
        <span className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
          or use email
        </span>
        <div className="h-px flex-1 bg-stone-200" />
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4">
        {mode === "signup" && (
          <div>
            <label
              htmlFor="auth-name"
              className="mb-1.5 block text-xs font-bold text-stone-700"
            >
              Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Alex Kumar"
              className="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2.5 text-sm text-stone-900 outline-none transition focus:border-amber-600 focus:bg-white focus:ring-4 focus:ring-amber-500/15"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="mb-1.5 block text-xs font-bold text-stone-700"
          >
            Work or University Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="alex@example.com"
            className="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2.5 text-sm text-stone-900 outline-none transition focus:border-amber-600 focus:bg-white focus:ring-4 focus:ring-amber-500/15"
          />
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="mb-1.5 block text-xs font-bold text-stone-700"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              className="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2.5 pr-10 text-sm text-stone-900 outline-none transition focus:border-amber-600 focus:bg-white focus:ring-4 focus:ring-amber-500/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-3 flex items-center text-stone-400 hover:text-stone-700"
            >
              {showPassword ? <BsEyeSlash size={16} /> : <BsEye size={16} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="w-full rounded-2xl bg-gradient-to-r from-stone-950 via-stone-900 to-amber-950 py-3.5 text-sm font-bold text-white shadow-lg shadow-stone-950/20 transition hover:brightness-110"
        >
          {mode === "signup" ? "Create Free Account" : "Sign In to Cockpit"}
        </button>
      </form>

      {infoMessage && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          {infoMessage}
        </p>
      )}

      {errorMessage && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs font-semibold text-red-700">
          {errorMessage}
        </p>
      )}

      <p className="mt-5 text-center text-[11px] leading-relaxed text-stone-400">
        Encrypted session · Your interview history, resumes, and credits stay
        synced across devices.
      </p>
    </div>
  );

  if (isModel) {
    return <div className="w-full py-2">{authCard}</div>;
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left Obsidian Editorial Panel (distinct from main app) */}
      <aside
        className="relative hidden flex-col justify-between overflow-hidden bg-[#0B0F19] p-10 text-stone-100 lg:flex xl:p-14"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 20%, rgba(245, 158, 11, 0.16), transparent 28rem), radial-gradient(circle at 82% 78%, rgba(244, 63, 94, 0.14), transparent 28rem), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "auto, auto, 24px 24px",
        }}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-stone-200 transition hover:bg-white/10"
          >
            <BsArrowLeft size={13} /> Back to HirePilot AI
          </button>
          <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Career Studio
          </span>
        </div>

        <MotionDiv
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="my-auto max-w-lg"
        >
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">
            Built for ambitious engineers
          </p>
          <h2 className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white xl:text-5xl">
            Where ambition meets{" "}
            <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 bg-clip-text text-transparent">
              interview precision.
            </span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-stone-400 xl:text-base">
            Benchmark your resume against ATS filters, rehearse adaptive voice
            interviews, and track your career readiness score in one private
            workspace.
          </p>

          <div className="mt-8 grid gap-3.5">
            {[
              {
                icon: BsLightningCharge,
                title: "Adaptive AI Mock Interviews",
                desc: "Real-time technical & HR follow-ups tailored to your resume.",
              },
              {
                icon: BsGraphUp,
                title: "Unified Career Readiness",
                desc: "Track resume strength, DSA streaks, and placement momentum.",
              },
              {
                icon: BsShieldCheck,
                title: "Private & Verified",
                desc: "Your career data stays encrypted and under your control.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                    <Icon size={16} />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs text-stone-400">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </MotionDiv>

        <p className="text-xs text-stone-500">
          HirePilot AI · Career Intelligence &amp; Interview Studio
        </p>
      </aside>

      {/* Right Warm-Stone Form Column */}
      <main className="flex flex-col items-center justify-center bg-[#FAF8F5] px-4 py-10 sm:px-8">
        <div className="mb-6 flex w-full max-w-md items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800"
          >
            <BsArrowLeft size={13} /> Home
          </button>
          <span className="font-display text-sm font-extrabold text-stone-950">
            HirePilot AI
          </span>
        </div>

        <MotionDiv
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full flex justify-center"
        >
          {authCard}
        </MotionDiv>
      </main>
    </div>
  );
}

export default Auth;
