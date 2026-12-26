"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ListChecks, X } from "lucide-react";
import { VISUAL_STEPS_BY_MODE, type SyncMode } from "./syncConfig";

interface VisualStepsDrawerProps {
  mode: SyncMode;
  open: boolean;
  onToggle: () => void;
  showTrigger?: boolean;
}

export function VisualStepsDrawer({
  mode,
  open,
  onToggle,
  showTrigger = true,
}: VisualStepsDrawerProps) {
  const steps = VISUAL_STEPS_BY_MODE[mode];

  return (
    <div className="space-y-2.5">
      {showTrigger && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
            open
              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
              : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-300"
          }`}
        >
          <ListChecks className="h-3.5 w-3.5 text-emerald-400" />
          <span>Visual Steps</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="section-guide-card rounded-2xl border border-emerald-500/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <ListChecks className="h-4 w-4 shrink-0" />
                  <span>Quick Steps</span>
                </span>
                <button
                  type="button"
                  onClick={onToggle}
                  aria-label="Hide guide"
                  className="cursor-pointer min-h-[40px] min-w-[40px] -m-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {steps.map((item, idx) => (
                  <div
                    key={item.step}
                    className="section-guide-item relative rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                        <span className="h-5 w-5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] flex items-center justify-center shrink-0">
                          {item.step}
                        </span>
                        <span>{item.title}</span>
                      </span>
                      {idx < steps.length - 1 && (
                        <span className="hidden md:inline text-[11px] font-mono text-zinc-500">
                          →
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-zinc-400">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
