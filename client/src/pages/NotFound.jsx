import React from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import BrandLogo from "../components/layout/BrandLogo";

function NotFound() {
  return (
    <div className="page-shell flex min-h-screen flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="surface-card max-w-lg p-8 text-center sm:p-10">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#043946] to-[#14A3B5] shadow-md">
            <BrandLogo size={28} light showText={false} />
          </div>
          <h1 className="font-display text-3xl font-extrabold text-[#0B2536]">
            Page not found
          </h1>
          <p className="mt-3 text-sm text-[#4B6475]">
            The page you opened does not exist in HirePilot AI.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/" className="btn-primary px-6 py-2.5 text-sm">
              Go Home
            </Link>
            <Link to="/dashboard" className="btn-secondary px-6 py-2.5 text-sm">
              Open Dashboard
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default NotFound;
