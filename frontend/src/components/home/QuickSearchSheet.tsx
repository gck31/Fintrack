"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import { BottomSheet } from "../BottomSheet";
import { triggerHaptic, type SearchHit } from "./homeConstants";

interface QuickSearchSheetProps {
  open: boolean;
  onClose: () => void;
  searchQuery: string;
  onChangeQuery: (next: string) => void;
  searchResults: SearchHit[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectHit: (href: string) => void;
}

export function QuickSearchSheet({
  open,
  onClose,
  searchQuery,
  onChangeQuery,
  searchResults,
  searchInputRef,
  onSelectHit,
}: QuickSearchSheetProps) {
  useBackLayer(open, onClose, "quick-search-sheet", 28);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3"
      ariaLabel="Quick search"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
          Quick Search
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick search"
          className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="relative w-full min-w-0">
        <Search className="h-4 w-4 text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchInputRef}
          type="search"
          value={searchQuery}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="Search tickers, cards, vouchers, or bills..."
          aria-label="Quick search across local data"
          className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/15 pl-10 pr-11 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              onChangeQuery("");
              searchInputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="cursor-pointer absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="max-h-[55dvh] overflow-y-auto overscroll-contain space-y-1.5 pr-0.5">
        {searchResults.length === 0 ? (
          <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-6 text-center text-xs text-zinc-400">
            No matching tickers, cards, vouchers, or bills found offline.
          </div>
        ) : (
          searchResults.map((hit) => (
            <button
              key={hit.id}
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onClose();
                onSelectHit(hit.href);
              }}
              className="cursor-pointer w-full text-left min-h-[44px] rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3 transition"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300 shrink-0">
                    {hit.group}
                  </span>
                  <span className="text-xs font-bold text-white truncate">{hit.title}</span>
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">{hit.subtitle}</div>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-zinc-200 shrink-0">
                {hit.valueText}
              </span>
            </button>
          ))
        )}
      </div>
    </BottomSheet>
  );
}
