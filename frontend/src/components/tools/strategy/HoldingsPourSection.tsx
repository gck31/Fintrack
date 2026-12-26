"use client";

import React, { useRef } from "react";
import { useScroll, useSpring } from "framer-motion";
import { LiquidPourOverlay } from "../../LiquidPourOverlay";

export function HoldingsPourSection({
  label,
  countText,
  children,
}: {
  label: string;
  countText: string;
  children: React.ReactNode;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: listRef,
    offset: ["start 85%", "end 95%"],
  });
  const pourProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <div
      ref={listRef}
      aria-label={`${label} (${countText})`}
      className="relative overflow-hidden rounded-2xl p-2 sm:p-2.5 border border-white/[0.06] bg-[#0D0D0F]/35"
    >
      <LiquidPourOverlay progress={pourProgress} />
      <div className="relative z-10 space-y-2.5">{children}</div>
    </div>
  );
}
