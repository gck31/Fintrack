"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { BottomSheet } from "./BottomSheet";

export interface FinTrackSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  swatch?: string;
  disabled?: boolean;
}

interface FinTrackSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: FinTrackSelectOption[];
  id?: string;
  label?: string;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
}

let openSelectCount = 0;

export function isFinTrackSelectOpen(): boolean {
  return openSelectCount > 0;
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

export function FinTrackSelect({
  value,
  onChange,
  options,
  id,
  label,
  placeholder = "Select an option",
  searchable,
  searchPlaceholder = "Search options...",
  emptyMessage = "No matching options",
  disabled = false,
  ariaLabel,
  className = "",
  triggerClassName = "",
}: FinTrackSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isSearchable = searchable ?? options.length >= 10;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    if (!isSearchable) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.description?.toLowerCase().includes(q) ?? false) ||
        (opt.badge?.toLowerCase().includes(q) ?? false)
    );
  }, [options, isSearchable, query]);

  const handleClose = () => {
    setOpen(false);
    setQuery("");
  };

  useEffect(() => {
    if (!open) return;
    openSelectCount += 1;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
        setQuery("");
      }
    };

    const handleAndroidBack = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      setOpen(false);
      setQuery("");
    };

    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("fintrack:android-back", handleAndroidBack, true);

    return () => {
      openSelectCount = Math.max(0, openSelectCount - 1);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("fintrack:android-back", handleAndroidBack, true);
    };
  }, [open]);

  const handleSelect = (opt: FinTrackSelectOption) => {
    if (opt.disabled) return;
    triggerHaptic(10);
    onChange(opt.value);
    setOpen(false);
    setQuery("");
  };

  const sheetTitle = label || ariaLabel || "Select Option";

  return (
    <div className={`w-full min-w-0 ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || label}
        onClick={() => {
          if (disabled) return;
          triggerHaptic(10);
          setQuery("");
          setOpen(true);
        }}
        className={`cursor-pointer min-h-[42px] w-full flex items-center justify-between gap-2 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white text-left transition hover:border-white/20 focus:outline-none focus-visible:border-emerald-500/60 focus-visible:ring-1 focus-visible:ring-emerald-500/40 disabled:opacity-50 disabled:cursor-not-allowed ${triggerClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {selectedOption?.swatch && (
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full shrink-0 border border-white/20"
              style={{ background: selectedOption.swatch }}
            />
          )}
          <span
            className={`truncate ${selectedOption ? "text-white" : "text-zinc-400"}`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span className="shrink-0 rounded-md bg-white/[0.06] border border-white/10 px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-zinc-300">
              {selectedOption.badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
            open ? "rotate-180 text-emerald-400" : ""
          }`}
        />
      </button>

      <BottomSheet
        open={open}
        onClose={handleClose}
        ariaLabel={sheetTitle}
        maxWidthClass="max-w-md"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white truncate">{sheetTitle}</h3>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close selector"
            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isSearchable && (
          <div className="relative">
            <Search className="pointer-events-none h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Filter options"
              className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-9 pr-9 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="cursor-pointer absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <div
          role="listbox"
          aria-label={sheetTitle}
          className="flex flex-col gap-1.5 max-h-[55dvh] overflow-y-auto overscroll-contain pr-0.5"
        >
          {filteredOptions.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-400">
              {emptyMessage}
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isActive = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  disabled={opt.disabled}
                  onClick={() => handleSelect(opt)}
                  className={`cursor-pointer min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed ${
                    isActive
                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                      : "bg-[#0D0D0F] border-white/[0.07] text-zinc-100 hover:bg-white/[0.05] hover:border-white/15"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0 flex-1">
                    {opt.swatch && (
                      <span
                        aria-hidden="true"
                        className="h-5 w-5 rounded-full shrink-0 border border-white/20 shadow-sm"
                        style={{ background: opt.swatch }}
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold truncate">
                          {opt.label}
                        </span>
                        {opt.badge && (
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-mono tabular-nums ${
                              isActive
                                ? "bg-emerald-500/20 border-emerald-500/35 text-emerald-200"
                                : "bg-white/[0.05] border-white/10 text-zinc-300"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </span>
                      {opt.description && (
                        <span className="block text-[11px] font-mono text-zinc-400 truncate mt-0.5">
                          {opt.description}
                        </span>
                      )}
                    </span>
                  </span>
                  {isActive && (
                    <Check className="h-4 w-4 text-emerald-400 shrink-0 stroke-[2.5]" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
