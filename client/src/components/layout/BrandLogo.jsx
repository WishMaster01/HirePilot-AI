import React from "react";

function BrandLogo({ size = 28, light = true, showText = true }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="hp-wing-grad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="55%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#14B8A6" />
          </linearGradient>
        </defs>
        <path
          d="M31.5 5.2L4.2 15.8C3.2 16.2 3.3 17.6 4.3 17.9L13.8 20.8L25.4 10.6L16.3 22.1L23.9 28.4C24.7 29.1 26 28.7 26.3 27.6L32.8 6.6C33.1 5.6 32.3 4.8 31.5 5.2Z"
          fill="url(#hp-wing-grad)"
        />
        <path
          d="M13.8 20.8V28.3C13.8 29.2 14.9 29.6 15.5 28.9L19.2 24.5L16.3 22.1L13.8 20.8Z"
          fill={light ? "#BAE6FD" : "#0E8A98"}
          opacity="0.9"
        />
      </svg>
      {showText && (
        <span
          className={`font-display text-lg font-extrabold tracking-tight ${
            light ? "text-white" : "text-[#0B2536]"
          }`}
        >
          HirePilot AI
        </span>
      )}
    </span>
  );
}

export default BrandLogo;
