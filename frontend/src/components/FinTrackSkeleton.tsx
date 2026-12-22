"use client";

import React from "react";

export interface SkeletonBlockProps {
  className?: string;
}

/**
 * Purely decorative matched-geometry hydration placeholder.
 * Uses GPU-only `.skeleton-shimmer` sweep under `prefers-reduced-motion: no-preference`,
 * falling back to a calm static tint under reduced motion in both Dark and Light themes.
 */
export function SkeletonBlock({ className = "" }: SkeletonBlockProps) {
  return <span aria-hidden="true" className={`skeleton-shimmer block ${className}`} />;
}
