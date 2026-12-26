"use client";

import React from "react";
import { Star, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import { FAVORITE_CATALOG, type FavoriteId } from "@/lib/favorites";
import { BottomSheet } from "../BottomSheet";
import { triggerHaptic } from "./homeConstants";

interface CustomizeFavoritesSheetProps {
  open: boolean;
  onClose: () => void;
  isStarred: (id: FavoriteId) => boolean;
  onToggle: (id: FavoriteId) => void;
  renderFavoriteIcon: (id: FavoriteId) => React.ReactNode;
}

export function CustomizeFavoritesSheet({
  open,
  onClose,
  isStarred,
  onToggle,
  renderFavoriteIcon,
}: CustomizeFavoritesSheetProps) {
  useBackLayer(open, onClose, "customize-favorites-sheet", 28);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      ariaLabel="Pin modules and tools"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
            Home Telemetry
          </span>
          <h3 className="text-base font-bold text-white">Pin Modules &amp; Tools (★)</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customize favorites"
          className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2">
        {FAVORITE_CATALOG.map((item) => {
          const starred = isStarred(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onToggle(item.id);
              }}
              className={`cursor-pointer w-full min-h-[44px] rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                starred
                  ? "bg-amber-500/10 border-amber-500/35"
                  : "bg-[#0D0D0F] border-white/[0.08]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {renderFavoriteIcon(item.id)}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{item.label}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{item.subtitle}</div>
                </div>
              </div>
              <Star
                className={`h-4 w-4 shrink-0 ${
                  starred ? "fill-amber-400 text-amber-400" : "text-zinc-500"
                }`}
              />
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="cursor-pointer w-full min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs"
      >
        Done
      </button>
    </BottomSheet>
  );
}
