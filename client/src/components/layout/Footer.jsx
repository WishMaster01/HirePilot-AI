import React from "react";
import { useNavigate } from "react-router-dom";
import BrandLogo from "./BrandLogo";

function Footer() {
  const navigate = useNavigate();

  return (
    <footer className="mt-12 border-t border-[#CBE7F0] bg-[#043946] text-cyan-50">
      <div className="mx-auto flex max-w-[88rem] flex-col items-center justify-between gap-6 px-4 py-10 sm:flex-row sm:px-8">
        <div className="text-center sm:text-left">
          <BrandLogo size={26} light />
          <p className="mt-2 max-w-md text-xs leading-relaxed text-cyan-100/75">
            Complete Career Intelligence Platform to build skills, optimize your
            profile, and land your dream job.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-cyan-100/85">
          <button
            type="button"
            onClick={() => navigate("/resume-ai")}
            className="transition hover:text-white"
          >
            Resume AI
          </button>
          <button
            type="button"
            onClick={() => navigate("/job-matching")}
            className="transition hover:text-white"
          >
            Job Matching
          </button>
          <button
            type="button"
            onClick={() => navigate("/interview-preparation")}
            className="transition hover:text-white"
          >
            Interview Prep
          </button>
          <button
            type="button"
            onClick={() => navigate("/dsa-coach")}
            className="transition hover:text-white"
          >
            DSA Coach
          </button>
          <button
            type="button"
            onClick={() => navigate("/pricing")}
            className="transition hover:text-white"
          >
            Pricing
          </button>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
