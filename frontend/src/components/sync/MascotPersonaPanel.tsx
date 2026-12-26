"use client";

import React from "react";
import { Smartphone, Sparkles } from "lucide-react";
import { ARTHA_PERSONAS, type ArthaPersona } from "@/lib/arthaMascotEngine";
import { triggerHaptic } from "./syncConfig";

interface MascotPersonaPanelProps {
  arthaPersona: ArthaPersona;
  onSelectPersona: (persona: ArthaPersona) => void;
  isAndroidNative: boolean;
  launcherIconToast: string | null;
}

export function MascotPersonaPanel({
  arthaPersona,
  onSelectPersona,
  isAndroidNative,
  launcherIconToast,
}: MascotPersonaPanelProps) {
  return (
    <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Artha Companion Persona</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            {ARTHA_PERSONAS.find((p) => p.id === arthaPersona)?.tagline}
          </p>
        </div>
        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-emerald-300">
          Instant switch
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label="Artha Companion Persona"
        className="artha-persona-group grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl p-1.5"
      >
        {ARTHA_PERSONAS.map((opt) => {
          const active = arthaPersona === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                triggerHaptic(10);
                onSelectPersona(opt.id);
              }}
              className={`artha-persona-pill cursor-pointer min-h-[48px] rounded-lg px-3.5 py-2.5 text-xs transition flex flex-col items-center justify-center gap-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                active ? "artha-persona-pill-active font-bold" : "font-semibold"
              }`}
            >
              <span className="truncate">{opt.label}</span>
              <span className="text-[10px] font-normal opacity-75 truncate max-w-full">
                {opt.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {(isAndroidNative || launcherIconToast) && (
        <p className="text-[11px] text-emerald-300/90 flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3">
          <Smartphone className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>
            {launcherIconToast ||
              "App launcher icon syncs with your selected persona (Android may take 1–2s to refresh). Re-pin from the app drawer if your shortcut disappears."}
          </span>
        </p>
      )}
    </div>
  );
}
