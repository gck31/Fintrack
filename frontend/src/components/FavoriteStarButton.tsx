"use client";

import React from "react";
import { Star } from "lucide-react";
import { useFavorites, type FavoriteId } from "@/lib/favorites";

export function FavoriteStarButton({
  id,
  label,
  className = "",
}: {
  id: FavoriteId;
  label?: string;
  className?: string;
}) {
  const { isStarred, toggle } = useFavorites();
  const active = isStarred(id);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          try {
            navigator.vibrate(10);
          } catch {
            // Ignore unsupported vibration
          }
        }
        toggle(id);
      }}
      aria-pressed={active}
      aria-label={active ? `Unstar ${label || id}` : `Pin ${label || id} to Home Favorites`}
      title={active ? "Pinned to Home Favorites (tap to unstar)" : "Pin to Home Favorites"}
      className={`cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition active:scale-95 shrink-0 ${
        active
          ? "bg-amber-500/15 border-amber-500/40 text-amber-400"
          : "bg-[#16161A] border-white/[0.08] text-zinc-400 hover:text-amber-300"
      } ${className}`}
    >
      <Star className={`h-4 w-4 ${active ? "fill-amber-400 text-amber-400" : ""}`} />
    </button>
  );
}
