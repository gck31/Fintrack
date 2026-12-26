"use client";

import type React from "react";
import { Bot, Download, RefreshCw, Smartphone, Sparkles } from "lucide-react";

export type SyncMode = "sync" | "ai" | "mascot" | "app" | "backups";
export type SyncDirectionMode = "bidirectional" | "pull_laptop" | "push_phone";

export const MODE_TABS: Array<{
  id: SyncMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "sync", label: "Sync", icon: RefreshCw },
  { id: "ai", label: "AI Advisor", icon: Bot },
  { id: "mascot", label: "Mascot", icon: Sparkles },
  { id: "app", label: "App & APK", icon: Smartphone },
  { id: "backups", label: "Backups", icon: Download },
];

export const MODE_ORDER: SyncMode[] = ["sync", "ai", "mascot", "app", "backups"];

export const VISUAL_STEPS_BY_MODE: Record<
  SyncMode,
  Array<{ step: number; title: string; desc: string }>
> = {
  sync: [
    {
      step: 1,
      title: "Join Same Wi-Fi / Tailscale",
      desc: "Keep your phone and laptop reachable with Artha Docker running.",
    },
    {
      step: 2,
      title: "Tap Sync Now",
      desc: "Merges phone IndexedDB and laptop SQLite cleanly by updated_at timestamp.",
    },
    {
      step: 3,
      title: "Open Connection Setup",
      desc: "Expand Connection Setup only when changing server URL, QR pairing, or sync key.",
    },
  ],
  ai: [
    {
      step: 1,
      title: "Add OpenRouter Key",
      desc: "Paste your free OpenRouter API key once—stored only in this device's localStorage.",
    },
    {
      step: 2,
      title: "Pick Live :free Model",
      desc: "Tap Refresh :free Models anytime to pull new weekly free models without rebuilding the APK.",
    },
    {
      step: 3,
      title: "Ask Bot on Home",
      desc: "Tap the roaming Home Artha companion → Ask Artha AI for briefings over mobile data or Wi-Fi.",
    },
  ],
  mascot: [
    {
      step: 1,
      title: "Choose Persona",
      desc: "Switch instantly between Solo Him (Aru), Solo Her (Tara), or Couple (Aru & Tara).",
    },
    {
      step: 2,
      title: "Sync Launcher Icon",
      desc: "On Android, your home screen icon updates automatically to match your selected persona.",
    },
    {
      step: 3,
      title: "Meet on Home",
      desc: "Return to Home to see your chosen companion patrolling, reacting, and presenting AI briefings.",
    },
  ],
  app: [
    {
      step: 1,
      title: "Check Versions",
      desc: "Compare Running Client against Server Latest APK while connected over Wi-Fi.",
    },
    {
      step: 2,
      title: "Reload vs. Native APK",
      desc: "Reload handles web/UI/tool changes; install the APK only for native Android updates.",
    },
    {
      step: 3,
      title: "Install Over Wi-Fi",
      desc: "Tap Update App APK and accept Android's installer prompt—your local data stays intact.",
    },
  ],
  backups: [
    {
      step: 1,
      title: "Sync Latest Edits",
      desc: "Run Sync Now first if you have pending phone changes so SQLite includes everything.",
    },
    {
      step: 2,
      title: "Export or Restore JSON",
      desc: "Download a portable schema-checked JSON snapshot or import one with pre-check.",
    },
    {
      step: 3,
      title: "Archive CSV Safely",
      desc: "Formula-safe CSV files open cleanly in Excel, Google Sheets, or offline cold backups.",
    },
  ],
};

export interface AppVersionInfo {
  latest_version: string;
  apk_available: boolean;
  apk_size_bytes: number;
  apk_updated_at: string;
  download_url: string;
}

export interface QrPayload {
  lan_ip: string;
  frontend_port: number;
  backend_port: number;
  pair_url: string;
  api_url: string;
  qr_data_url: string;
  is_docker_bridge_guess: boolean;
  persisted_override?: string;
}

export interface SyncMetaSummary {
  clientId: string;
  lastSyncedAt: string;
  pending: number;
  expenses: number;
  monthly: number;
  cards: number;
  modes: number;
  notes: number;
  tags: number;
}

export function getDetectedApiUrl(payload: QrPayload | null): string {
  if (!payload) return "";
  return (
    payload.api_url ||
    (payload.lan_ip ? `http://${payload.lan_ip}:${payload.backend_port || 8000}` : "")
  );
}

export function extractUrlPort(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.port) return parsed.port;
    return parsed.protocol === "https:" ? "443" : "80";
  } catch {
    return null;
  }
}

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, input, textarea, select, a"));
}

export function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}
