"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HelpCircle, Info, Sparkles, X } from "lucide-react";

interface HelpTipProps {
  text: string;
  label?: string;
  placement?: "top" | "bottom";
}

export function HelpTip({ text, label = "More info", placement = "top" }: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onAndroidBack = (e: Event) => {
      e.preventDefault();
      setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("fintrack:android-back", onAndroidBack);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("fintrack:android-back", onAndroidBack);
    };
  }, [open]);

  const isBottom = placement === "bottom";

  return (
    <span ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title={text}
        aria-label={label}
        className="inline-flex min-h-[36px] min-w-[36px] -m-2 items-center justify-center rounded-full text-zinc-400 hover:text-emerald-400 hover:bg-white/[0.06] transition"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: isBottom ? -4 : 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isBottom ? -4 : 4, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className={`absolute right-0 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 ${
              isBottom ? "top-full mt-2" : "bottom-full mb-2"
            } z-50 w-56 sm:w-64 max-w-[82vw] rounded-xl bg-[#1C1C22] border border-emerald-500/30 p-3 text-[11px] leading-relaxed text-zinc-200 shadow-2xl`}
          >
            {text}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

export function useSectionGuide(storageKey: string) {
  const fullKey = `fintrack_guide_${storageKey}`;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem(fullKey);
    // Collapsed by default until toggled via ? Guide
    setOpen(saved === "open");
  }, [fullKey]);

  const dismiss = () => {
    setOpen(false);
    if (typeof window !== "undefined") {
      localStorage.setItem(fullKey, "dismissed");
    }
  };

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem(fullKey, next ? "open" : "dismissed");
      }
      return next;
    });
  };

  return { open, dismiss, toggle };
}

interface GuideToggleButtonProps {
  open: boolean;
  onClick: () => void;
  compact?: boolean;
}

export function GuideToggleButton({ open, onClick, compact = false }: GuideToggleButtonProps) {
  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="Toggle quick guide"
        title="Quick Guide"
        className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition active:scale-95 ${
          open
            ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
            : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.09] text-zinc-300"
        }`}
      >
        <HelpCircle className="h-4 w-4 text-emerald-400" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition active:scale-95 ${
        open
          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
          : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.09] text-zinc-300"
      }`}
    >
      <HelpCircle className="h-3.5 w-3.5 text-emerald-400" />
      <span>? Guide</span>
    </button>
  );
}

interface SectionGuideItem {
  title: string;
  desc: string;
}

interface SectionGuideProps {
  open: boolean;
  onDismiss: () => void;
  heading: string;
  items: SectionGuideItem[];
}

export function SectionGuide({ open, onDismiss, heading, items }: SectionGuideProps) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div className="section-guide-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>{heading}</span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2 py-1 text-[11px] font-medium text-zinc-300"
              >
                <X className="h-3 w-3" />
                Dismiss
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {items.map((item) => (
                <div
                  key={item.title}
                  className="section-guide-item rounded-xl bg-[#0D0D0F]/80 border border-white/[0.07] p-3"
                >
                  <div className="text-xs font-bold text-white">{item.title}</div>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
