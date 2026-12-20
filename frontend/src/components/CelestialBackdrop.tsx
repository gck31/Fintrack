"use client";

import React, { useEffect, useRef } from "react";
import type { FinTrackTheme } from "@/lib/theme";

const STARS = [
  { top: "6%", left: "9%", size: 2.5, opacity: 0.6, delay: "0s" },
  { top: "11%", left: "21%", size: 1.5, opacity: 0.42, delay: "0.7s" },
  { top: "8%", left: "34%", size: 2, opacity: 0.55, delay: "1.4s" },
  { top: "15%", left: "48%", size: 1.5, opacity: 0.38, delay: "2.1s" },
  { top: "7%", left: "63%", size: 2.5, opacity: 0.62, delay: "0.4s" },
  { top: "13%", left: "77%", size: 2, opacity: 0.48, delay: "1.1s" },
  { top: "9%", left: "90%", size: 2, opacity: 0.54, delay: "1.8s" },
  { top: "20%", left: "14%", size: 1.5, opacity: 0.36, delay: "0.9s" },
  { top: "24%", left: "29%", size: 2, opacity: 0.5, delay: "1.6s" },
  { top: "19%", left: "44%", size: 1.5, opacity: 0.35, delay: "2.4s" },
  { top: "26%", left: "58%", size: 2, opacity: 0.45, delay: "0.3s" },
  { top: "22%", left: "72%", size: 2.5, opacity: 0.52, delay: "1.2s" },
  { top: "28%", left: "85%", size: 1.5, opacity: 0.4, delay: "2.0s" },
  { top: "33%", left: "6%", size: 1.5, opacity: 0.32, delay: "0.5s" },
  { top: "36%", left: "23%", size: 2, opacity: 0.44, delay: "1.3s" },
  { top: "31%", left: "53%", size: 1.5, opacity: 0.34, delay: "2.2s" },
  { top: "37%", left: "69%", size: 2, opacity: 0.4, delay: "0.8s" },
  { top: "32%", left: "94%", size: 2, opacity: 0.46, delay: "1.5s" },
] as const;

function computeCelestialPositions(now: Date, scrollRatio: number) {
  const hr = now.getHours();
  const min = now.getMinutes();
  const minsSinceMidnight = hr * 60 + min;

  // Solar baseline: 06:00 (360) -> 18:00 (1080)
  let baseSolar: number;
  if (minsSinceMidnight >= 360 && minsSinceMidnight <= 1080) {
    baseSolar = (minsSinceMidnight - 360) / 720;
  } else if (minsSinceMidnight > 1080 || minsSinceMidnight < 180) {
    baseSolar = 0.85;
  } else {
    baseSolar = 0.12;
  }
  baseSolar = Math.max(0.08, Math.min(0.92, baseSolar));

  // Lunar baseline: 18:00 (1080) -> 06:00 (360)
  let baseLunar: number;
  if (hr >= 18) {
    baseLunar = ((hr - 18) * 60 + min) / 720;
  } else if (hr < 6) {
    baseLunar = ((hr + 6) * 60 + min) / 720;
  } else {
    baseLunar = hr < 12 ? 0.22 : 0.78;
  }
  baseLunar = Math.max(0.08, Math.min(0.92, baseLunar));

  // Combine time-of-day baseline with live scroll progression (0 -> 1)
  const s = Math.max(0, Math.min(1, scrollRatio));
  const solarStart = 0.08 + baseSolar * 0.28;
  const solarProgress = Math.max(
    0.08,
    Math.min(0.92, solarStart + s * (0.92 - solarStart))
  );

  const lunarStart = 0.08 + baseLunar * 0.28;
  const lunarProgress = Math.max(
    0.08,
    Math.min(0.92, lunarStart + s * (0.92 - lunarStart))
  );

  const solarArc = 4 * solarProgress * (1 - solarProgress);
  const lunarArc = 4 * lunarProgress * (1 - lunarProgress);

  return {
    solarProgress,
    lunarProgress,
    sunX: 10 + solarProgress * 80,
    sunY: 24 - solarArc * 14, // Upper visible arc: 10%..24%
    moonX: 12 + lunarProgress * 76,
    moonY: 24 - lunarArc * 14, // Upper visible arc: 10%..24%
  };
}

export function CelestialBackdrop({ theme }: { theme: FinTrackTheme }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const orbRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updatePositions = (now: Date, scrollRatio: number) => {
      const root = rootRef.current;
      if (!root) return;
      const { solarProgress, lunarProgress, sunX, sunY, moonX, moonY } =
        computeCelestialPositions(now, scrollRatio);
      const sunriseOpacity = (0.36 - solarProgress * 0.16).toFixed(2);
      const sunsetOpacity = (0.18 + solarProgress * 0.26).toFixed(2);
      const moonHorizonOpacity = (0.18 + Math.sin(lunarProgress * Math.PI) * 0.14).toFixed(2);

      root.style.setProperty("--sun-x", `${sunX.toFixed(1)}%`);
      root.style.setProperty("--sun-y", `${(sunY + 8).toFixed(1)}%`);
      root.style.setProperty("--moon-x", `${moonX.toFixed(1)}%`);
      root.style.setProperty("--sunrise-op", sunriseOpacity);
      root.style.setProperty("--sunset-op", sunsetOpacity);
      root.style.setProperty("--moon-horizon-op", moonHorizonOpacity);

      const orb = orbRef.current;
      if (orb) {
        const x = theme === "light" ? sunX : moonX;
        const y = theme === "light" ? sunY : moonY;
        orb.style.transform = `translate3d(${x.toFixed(2)}vw, ${y.toFixed(2)}vh, 0) translate(-50%, -50%)`;
      }
    };

    const readScrollRatio = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      return maxScroll > 8 ? Math.max(0, Math.min(1, window.scrollY / maxScroll)) : 0;
    };

    let rafId: number | null = null;
    const applyScrollFrame = () => {
      rafId = null;
      updatePositions(new Date(), readScrollRatio());
    };

    const onScrollOrResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyScrollFrame);
    };

    applyScrollFrame();
    const id = window.setInterval(applyScrollFrame, 5 * 60 * 1000);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      window.clearInterval(id);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [theme]);

  if (theme === "light") {
    return (
      <div
        ref={rootRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
        style={
          {
            "--sun-x": "30%",
            "--sun-y": "24%",
            "--sunrise-op": "0.32",
            "--sunset-op": "0.24",
          } as React.CSSProperties
        }
      >
        {/* Atmospheric Sunrise -> Midday -> Sunset Cove Sky (scroll-reactive) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 12% 16%, rgba(251, 191, 36, var(--sunrise-op)) 0%, transparent 48%), radial-gradient(circle at 88% 18%, rgba(251, 113, 133, var(--sunset-op)) 0%, transparent 50%), radial-gradient(circle at var(--sun-x) var(--sun-y), rgba(253, 186, 116, 0.22) 0%, transparent 40%), linear-gradient(180deg, rgba(186, 230, 253, 0.56) 0%, rgba(246, 247, 249, 0.84) 48%, rgba(254, 215, 170, 0.34) 84%, rgba(253, 186, 116, 0.42) 100%)",
          }}
        />

        {/* Soft Drifting Clouds */}
        <div className="celestial-cloud absolute top-[14%] left-[12%] h-10 w-44 rounded-full bg-white/55 blur-xl" />
        <div
          className="celestial-cloud absolute top-[21%] right-[14%] h-12 w-56 rounded-full bg-amber-50/50 blur-xl"
          style={{ animationDelay: "-12s", animationDuration: "46s" }}
        />

        {/* Crisp Glowing Sun Orb + Warm Sunbeam Halo */}
        <div
          ref={orbRef}
          className="absolute left-0 top-0 will-change-transform"
          style={{
            transform: "translate3d(30vw, 16vh, 0) translate(-50%, -50%)",
          }}
        >
          <div className="h-64 w-64 rounded-full bg-amber-300/35 blur-3xl" />
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-28 w-28 rounded-full opacity-55"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, rgba(251,191,36,0.45) 18deg, transparent 36deg, transparent 72deg, rgba(251,146,60,0.4) 90deg, transparent 108deg, transparent 144deg, rgba(251,191,36,0.45) 162deg, transparent 180deg, transparent 216deg, rgba(251,146,60,0.4) 234deg, transparent 252deg, transparent 288deg, rgba(251,191,36,0.45) 306deg, transparent 324deg)",
              filter: "blur(3px)",
            }}
          />
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-16 w-16 rounded-full"
            style={{
              background:
                "radial-gradient(circle at 38% 36%, #fffbeb 0%, #fde047 42%, #f59e0b 84%, rgba(245, 158, 11, 0.2) 100%)",
              boxShadow:
                "0 0 48px rgba(251, 191, 36, 0.65), 0 0 96px rgba(251, 146, 60, 0.35)",
            }}
          />
        </div>

        {/* 3 Layered Atmospheric Mountain Ridges */}
        <svg
          viewBox="0 0 1440 280"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-12 h-44 sm:h-56 w-full"
        >
          <path
            d="M0,155 C190,82 370,185 610,115 C840,48 1090,170 1440,95 L1440,280 L0,280 Z"
            fill="rgba(251, 146, 60, 0.14)"
          />
          <path
            d="M0,192 C250,128 470,218 760,154 C1020,96 1230,198 1440,145 L1440,280 L0,280 Z"
            fill="rgba(16, 185, 129, 0.12)"
          />
          <path
            d="M0,224 C300,178 550,248 840,196 C1100,152 1270,225 1440,192 L1440,280 L0,280 Z"
            fill="rgba(15, 23, 42, 0.09)"
          />
        </svg>

        {/* Shimmering Sunset Water-Reflection Horizon Band */}
        <div
          className="absolute inset-x-0 bottom-0 h-16"
          style={{
            background:
              "radial-gradient(ellipse 36% 90% at var(--sun-x) 0%, rgba(251, 191, 36, 0.36) 0%, rgba(251, 146, 60, 0.16) 45%, transparent 80%), linear-gradient(180deg, rgba(14, 165, 233, 0.1) 0%, rgba(16, 185, 129, 0.12) 55%, rgba(15, 23, 42, 0.06) 100%)",
          }}
        >
          <div className="h-[1px] w-full bg-gradient-to-r from-amber-400/30 via-white/70 to-rose-400/30" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      style={
        {
          "--moon-x": "30%",
          "--moon-horizon-op": "0.26",
        } as React.CSSProperties
      }
    >
      {/* Nocturnal Obsidian-to-Midnight Sky + Subtle Aurora Glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 65% 32% at 50% 18%, rgba(16, 185, 129, 0.1) 0%, rgba(56, 189, 248, 0.07) 42%, transparent 78%), radial-gradient(circle at 82% 88%, rgba(16, 185, 129, 0.1) 0%, transparent 48%), linear-gradient(180deg, #070910 0%, #0d0d11 54%, #10151d 100%)",
        }}
      />

      {/* Twinkling Starfield */}
      {STARS.map((star, idx) => (
        <span
          key={idx}
          className="celestial-star-twinkle absolute rounded-full bg-zinc-100"
          style={{
            top: star.top,
            left: star.left,
            width: `${star.size}px`,
            height: `${star.size}px`,
            opacity: star.opacity,
            animationDelay: star.delay,
          }}
        />
      ))}

      {/* Crescent Moon Orb + Crater Details + Luminous Halo */}
      <div
        ref={orbRef}
        className="absolute left-0 top-0 will-change-transform"
        style={{
          transform: "translate3d(30vw, 16vh, 0) translate(-50%, -50%)",
        }}
      >
        <div className="h-60 w-60 rounded-full bg-sky-300/15 blur-3xl" />
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-14 w-14 rounded-full overflow-hidden"
          style={{
            background:
              "radial-gradient(circle at 32% 32%, #f8fafc 0%, #cbd5e1 55%, #94a3b8 88%, rgba(148, 163, 184, 0.2) 100%)",
            boxShadow:
              "0 0 38px rgba(186, 230, 253, 0.38), 0 0 72px rgba(56, 189, 248, 0.16)",
          }}
        >
          {/* Subtle Lunar Craters */}
          <span className="absolute left-2.5 top-4 h-2 w-2 rounded-full bg-slate-500/25" />
          <span className="absolute left-4 top-8 h-1.5 w-1.5 rounded-full bg-slate-500/20" />
          <span className="absolute left-2 top-9 h-1 w-1 rounded-full bg-slate-500/25" />
          {/* Crescent Shadow Cutout */}
          <span
            className="absolute -right-2.5 -top-1.5 h-12 w-12 rounded-full"
            style={{ backgroundColor: "#090b12" }}
          />
        </div>
      </div>

      {/* 3 Layered Atmospheric Obsidian Mountain Ridges */}
      <svg
        viewBox="0 0 1440 280"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-12 h-44 sm:h-56 w-full"
      >
        <path
          d="M0,155 C195,86 385,186 630,118 C865,54 1110,172 1440,98 L1440,280 L0,280 Z"
          fill="rgba(56, 189, 248, 0.06)"
        />
        <path
          d="M0,192 C255,130 480,216 765,156 C1030,98 1235,196 1440,148 L1440,280 L0,280 Z"
          fill="rgba(16, 185, 129, 0.075)"
        />
        <path
          d="M0,224 C310,176 565,244 845,194 C1110,148 1280,222 1440,190 L1440,280 L0,280 Z"
          fill="rgba(15, 17, 24, 0.82)"
        />
      </svg>

      {/* Shimmering Moonlit Water-Reflection Horizon Band */}
      <div
        className="absolute inset-x-0 bottom-0 h-16"
        style={{
          background:
            "radial-gradient(ellipse 32% 90% at var(--moon-x) 0%, rgba(186, 230, 253, var(--moon-horizon-op)) 0%, rgba(16, 185, 129, 0.1) 50%, transparent 82%), linear-gradient(180deg, rgba(15, 23, 42, 0.55) 0%, rgba(9, 11, 18, 0.88) 100%)",
        }}
      >
        <div className="h-[1px] w-full bg-gradient-to-r from-sky-400/15 via-emerald-300/35 to-sky-400/15" />
      </div>
    </div>
  );
}
