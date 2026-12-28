"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Calculator,
  Flame,
  Home,
  Moon,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { isNativeCapacitorApp } from "@/lib/api";
import { popTopBackLayer, useBackLayer } from "@/lib/backStack";
import { getPersonaIconSrc } from "@/lib/arthaAppIcon";
import { db } from "@/lib/db";
import {
  CORE_BUDGET_CAP,
  computeBudgetStreak,
  getSortedMonthLabels,
  type BudgetStreakInfo,
} from "@/lib/finance";
import { formatINR } from "@/lib/format";
import {
  AMBIENT_ACTIVITY_EVENT,
  ensureLocalBootstrapped,
  getLastSyncedAt,
  getPendingDirtyCount,
  syncWithServer,
  type AmbientActivityDetail,
} from "@/lib/sync";
import {
  applyThemeToDom,
  fetchThemeFromServer,
  getStoredTheme,
  persistThemeLocal,
  syncThemeToServer,
  type FinTrackTheme,
} from "@/lib/theme";
import { useArthaPersona } from "./ArthaMascot";
import { CelestialBackdrop } from "./CelestialBackdrop";
import { GlassShatterOverlay, type GlassShatterBurst } from "./GlassShatterOverlay";
import { usePrefersReducedMotion } from "./OdometerNumber";
import { PondRipple, triggerPondHaptic } from "./PondRipple";
import { QuoteSanctuary } from "./QuoteSanctuary";
import { useQuoteSanctuary } from "@/lib/useQuoteSanctuary";

const NAV_ITEMS = [
  { href: "/cards", label: "Wallet (Cards & Vault)", shortLabel: "Wallet", icon: Wallet, isCenter: false },
  { href: "/expenses", label: "Monthly Expenses", shortLabel: "Expenses", icon: Receipt, isCenter: false },
  { href: "/", label: "Home", shortLabel: "Home", icon: Home, isCenter: true },
  { href: "/tools", label: "Finance Tools", shortLabel: "Tools", icon: Calculator, isCenter: false },
  { href: "/sync", label: "Sync & Settings", shortLabel: "Settings", icon: Settings, isCenter: false },
];

const CORE_BUDGET_CAP_LABEL = formatINR(CORE_BUDGET_CAP, true);

const DESKTOP_NAV_ITEMS = [
  NAV_ITEMS[2],
  NAV_ITEMS[1],
  NAV_ITEMS[0],
  NAV_ITEMS[3],
  NAV_ITEMS[4],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = usePrefersReducedMotion();
  const { persona: arthaPersona } = useArthaPersona();
  const arthaIconSrc = getPersonaIconSrc(arthaPersona);
  const quoteSanctuary = useQuoteSanctuary();
  const bottomNavSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [ambientToast, setAmbientToast] = useState<string | null>(null);
  const [activeOpsCount, setActiveOpsCount] = useState(0);
  const [settingsPulse, setSettingsPulse] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [theme, setTheme] = useState<FinTrackTheme>("dark");
  const [shatterBurst, setShatterBurst] = useState<GlassShatterBurst | null>(null);
  const shatterTimerRef = useRef<number | null>(null);
  const localChangeTimerRef = useRef<number | null>(null);
  const syncToastTimerRef = useRef<number | null>(null);
  const ambientToastTimerRef = useRef<number | null>(null);
  const settingsPulseTimerRef = useRef<number | null>(null);
  const activeOpsRef = useRef(0);
  const [streakPopoverOpen, setStreakPopoverOpen] = useState(false);
  const streakBtnRef = useRef<HTMLButtonElement | null>(null);
  const streakPopoverRef = useRef<HTMLDivElement | null>(null);
  const [streakPopoverPos, setStreakPopoverPos] = useState<{ top: number; right: number } | null>(
    null
  );
  const [streak, setStreak] = useState<BudgetStreakInfo>({
    streakMonths: 0,
    currentMonthSpend: 0,
    isWithinBudget: true,
    cap: CORE_BUDGET_CAP,
  });

  useBackLayer(
    streakPopoverOpen,
    () => setStreakPopoverOpen(false),
    "mobile-streak-popover",
    35
  );

  useEffect(() => {
    if (!streakPopoverOpen) return;
    const updatePos = () => {
      const btn = streakBtnRef.current;
      if (!btn || typeof window === "undefined") return;
      const rect = btn.getBoundingClientRect();
      setStreakPopoverPos({
        top: rect.bottom + 8,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    };
    updatePos();
    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (streakBtnRef.current?.contains(target)) return;
      if (streakPopoverRef.current?.contains(target)) return;
      setStreakPopoverOpen(false);
    };
    window.addEventListener("resize", updatePos);
    document.addEventListener("mousedown", onOutsideClick);
    return () => {
      window.removeEventListener("resize", updatePos);
      document.removeEventListener("mousedown", onOutsideClick);
    };
  }, [streakPopoverOpen]);

  const refreshMeta = useCallback(async () => {
    try {
      const [pending, last, exps, mrs, mMeta] = await Promise.all([
        getPendingDirtyCount(),
        getLastSyncedAt(),
        db.expenses.where("is_deleted").equals(0).toArray(),
        db.monthly_records.toArray(),
        db.months_meta.where("is_deleted").equals(0).toArray(),
      ]);
      setPendingCount(pending);
      setLastSyncedAt(last);
      setStreak(computeBudgetStreak(exps, mrs, getSortedMonthLabels(mMeta)));
    } catch {
      // IndexedDB not ready yet
    }
  }, []);

  const triggerSync = useCallback(
    async (silent = false) => {
      if (syncing) return;
      setSyncing(true);
      const res = await syncWithServer(false, { manual: !silent });
      setSyncing(false);
      await refreshMeta();
      if (!silent && !res.ok) {
        setToast(`Offline / Sync paused (${res.error || "unreachable"})`);
        if (syncToastTimerRef.current !== null) {
          window.clearTimeout(syncToastTimerRef.current);
        }
        syncToastTimerRef.current = window.setTimeout(() => {
          syncToastTimerRef.current = null;
          setToast(null);
        }, 3000);
      }
    },
    [refreshMeta, syncing]
  );

  const triggerSyncRef = useRef(triggerSync);
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);
  useEffect(() => {
    triggerSyncRef.current = triggerSync;
  }, [triggerSync]);
  useEffect(() => {
    pathnameRef.current = pathname;
    routerRef.current = router;
  }, [pathname, router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;

    let baseW = window.innerWidth;
    let baseH = Math.max(window.innerHeight, vv.height);

    const updateKeyboardState = () => {
      const curW = window.innerWidth;
      if (curW !== baseW) {
        baseW = curW;
        baseH = Math.max(window.innerHeight, vv.height);
        setKeyboardOpen(false);
        return;
      }
      if (vv.height > baseH) {
        baseH = vv.height;
      }
      setKeyboardOpen(vv.height < baseH - 140);
    };

    vv.addEventListener("resize", updateKeyboardState);
    window.addEventListener("resize", updateKeyboardState);
    return () => {
      vv.removeEventListener("resize", updateKeyboardState);
      window.removeEventListener("resize", updateKeyboardState);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (shatterTimerRef.current !== null) {
        window.clearTimeout(shatterTimerRef.current);
      }
      if (syncToastTimerRef.current !== null) {
        window.clearTimeout(syncToastTimerRef.current);
      }
      if (ambientToastTimerRef.current !== null) {
        window.clearTimeout(ambientToastTimerRef.current);
      }
      if (settingsPulseTimerRef.current !== null) {
        window.clearTimeout(settingsPulseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const localTheme = getStoredTheme();
    setTheme(localTheme);
    applyThemeToDom(localTheme);
    if (typeof window !== "undefined" && !localStorage.getItem("fintrack_theme")) {
      fetchThemeFromServer().then((srvTheme) => {
        if (srvTheme) {
          setTheme(srvTheme);
          persistThemeLocal(srvTheme);
        }
      });
    }

    let onControllerChange: (() => void) | null = null;
    if (typeof window !== "undefined" && "serviceWorker" in navigator && !isNativeCapacitorApp()) {
      let hadController = Boolean(navigator.serviceWorker.controller);
      onControllerChange = () => {
        if (!hadController) {
          hadController = true;
          return;
        }
        setUpdateReady(true);
      };
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    ensureLocalBootstrapped().then(() => {
      refreshMeta();
    });

    const handleOnline = () => {
      setOnline(true);
      void triggerSyncRef.current(true);
    };
    const handleOffline = () => setOnline(false);
    const handleDataChanged = () => refreshMeta();
    const handleLocalChange = () => {
      if (localChangeTimerRef.current !== null) {
        window.clearTimeout(localChangeTimerRef.current);
      }
      localChangeTimerRef.current = window.setTimeout(() => {
        localChangeTimerRef.current = null;
        void refreshMeta();
      }, 250);
    };

    const handleEscapeCapture = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (popTopBackLayer()) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };
    const handleAndroidBackCapture = (e: Event) => {
      if (e.defaultPrevented) return;
      if (popTopBackLayer()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };

    const showAmbientToast = (message: string) => {
      setAmbientToast(message);
      if (ambientToastTimerRef.current !== null) {
        window.clearTimeout(ambientToastTimerRef.current);
      }
      ambientToastTimerRef.current = window.setTimeout(() => {
        ambientToastTimerRef.current = null;
        setAmbientToast(null);
      }, 2800);
    };

    const handleAmbientActivity = (e: Event) => {
      const detail = (e as CustomEvent<AmbientActivityDetail>).detail;
      if (!detail) return;

      if (detail.status === "start") {
        activeOpsRef.current += 1;
        setActiveOpsCount(activeOpsRef.current);
        return;
      }

      activeOpsRef.current = Math.max(0, activeOpsRef.current - 1);
      setActiveOpsCount(activeOpsRef.current);

      if (detail.status !== "done") return;

      const count = typeof detail.count === "number" ? detail.count : 0;
      if (detail.source === "lan-sync") {
        setSettingsPulse(true);
        if (settingsPulseTimerRef.current !== null) {
          window.clearTimeout(settingsPulseTimerRef.current);
        }
        settingsPulseTimerRef.current = window.setTimeout(() => {
          settingsPulseTimerRef.current = null;
          setSettingsPulse(false);
        }, 1800);

        const currentPath = pathnameRef.current?.replace(/\/+$/, "") || "/";
        if (currentPath !== "/sync") {
          if (count > 0) {
            showAmbientToast(`Synced ${count} ${count === 1 ? "edit" : "edits"} · LAN`);
          } else if (detail.manual) {
            showAmbientToast("Vault synced · LAN");
          }
        }
      } else if (detail.source === "cmp-refresh" && count > 0) {
        showAmbientToast(`Updated ${count} ${count === 1 ? "CMP" : "CMPs"}`);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("fintrack:synced", handleDataChanged);
    window.addEventListener("fintrack:local-change", handleLocalChange);
    window.addEventListener(AMBIENT_ACTIVITY_EVENT, handleAmbientActivity);
    window.addEventListener("keydown", handleEscapeCapture, true);
    window.addEventListener("fintrack:android-back", handleAndroidBackCapture, true);

    let disposed = false;
    let backListenerHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener("backButton", () => {
        if (popTopBackLayer()) {
          return;
        }
        const event = new CustomEvent("fintrack:android-back", { cancelable: true });
        window.dispatchEvent(event);
        if (event.defaultPrevented) {
          return;
        }
        const currentPath = pathnameRef.current?.replace(/\/+$/, "") || "/";
        if (currentPath !== "/") {
          routerRef.current.push("/");
        } else {
          void CapacitorApp.exitApp();
        }
      }).then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          backListenerHandle = handle;
        }
      });
    }

    return () => {
      disposed = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("fintrack:synced", handleDataChanged);
      window.removeEventListener("fintrack:local-change", handleLocalChange);
      window.removeEventListener(AMBIENT_ACTIVITY_EVENT, handleAmbientActivity);
      window.removeEventListener("keydown", handleEscapeCapture, true);
      window.removeEventListener("fintrack:android-back", handleAndroidBackCapture, true);
      if (localChangeTimerRef.current !== null) {
        window.clearTimeout(localChangeTimerRef.current);
        localChangeTimerRef.current = null;
      }
      if (onControllerChange && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      }
      if (backListenerHandle) {
        void backListenerHandle.remove();
      }
    };
  }, [refreshMeta]);

  const toggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: FinTrackTheme = theme === "dark" ? "light" : "dark";
    triggerPondHaptic(10);

    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect.height > 0 ? rect.top + rect.height / 2 : 36;
      const id = Date.now();
      setShatterBurst({ id, x, y, targetTheme: next });
      if (shatterTimerRef.current !== null) {
        window.clearTimeout(shatterTimerRef.current);
      }
      shatterTimerRef.current = window.setTimeout(() => {
        setShatterBurst((cur) => (cur?.id === id ? null : cur));
      }, 860);
    }

    setTheme(next);
    persistThemeLocal(next);
    syncThemeToServer(next);
  };

  const formattedLastSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "Never";

  const handleBottomNavTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) {
      bottomNavSwipeRef.current = null;
      return;
    }
    bottomNavSwipeRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleBottomNavTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = bottomNavSwipeRef.current;
    bottomNavSwipeRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = Math.abs(e.changedTouches[0].clientY - start.y);
    const currentIdx = NAV_ITEMS.findIndex((item) => item.href === pathname);
    if (currentIdx < 0) return;

    if (dx > 48 && dx > dy * 1.3 && currentIdx > 0) {
      navigator.vibrate?.(10);
      router.push(NAV_ITEMS[currentIdx - 1].href);
    } else if (dx < -48 && Math.abs(dx) > dy * 1.3 && currentIdx < NAV_ITEMS.length - 1) {
      navigator.vibrate?.(10);
      router.push(NAV_ITEMS[currentIdx + 1].href);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="fintrack-shell relative isolate flex min-h-screen w-full max-w-full overflow-x-clip bg-[#0D0D0F] text-zinc-100">
        {activeOpsCount > 0 && (
          <div
            data-ambient-ribbon="true"
            aria-hidden="true"
            className="pointer-events-none fixed top-0 inset-x-0 z-[65] h-[2px] overflow-hidden"
          >
            <div className="ambient-ribbon-bar" />
          </div>
        )}
        <CelestialBackdrop theme={theme} />
        <GlassShatterOverlay burst={shatterBurst} />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/[0.07] bg-[#111114]/95 backdrop-blur-xl z-30">
        <div className="flex items-center justify-between gap-2 px-5 py-6 border-b border-white/[0.06]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-emerald-500/25 bg-[#0F6B4E] shadow-lg shadow-emerald-500/15">
              <img
                src={arthaIconSrc}
                alt="Artha"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <span className="text-lg font-bold tracking-tight text-white block truncate">Artha</span>
              <p className="text-xs text-zinc-500 truncate">Wealth, with purpose.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme"}
            aria-label={theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme"}
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] flex items-center justify-center text-zinc-300 transition"
          >
            {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-zinc-700" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-5">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group relative overflow-hidden flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-colors border ${
                  active
                    ? "text-white artha-sidebar-pill-active liquid-glass-pill"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border-transparent"
                }`}
              >
                <span className="relative flex items-center justify-center shrink-0">
                  <Icon
                    className={`h-4 w-4 transition-colors ${
                      active ? "text-emerald-400" : "text-zinc-500 group-hover:text-zinc-300"
                    }`}
                  />
                  {item.href === "/sync" && settingsPulse && (
                    <span
                      data-settings-sync-pulse="true"
                      aria-hidden="true"
                      className={`pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#111114] shadow-[0_0_8px_rgba(16,185,129,0.75)] ${
                        prefersReducedMotion ? "" : "animate-pulse"
                      }`}
                    />
                  )}
                </span>
                <span>{item.label}</span>
                {item.href === "/sync" && pendingCount > 0 && (
                  <span className="ml-auto rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-mono font-bold tabular-nums text-black">
                    {pendingCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/[0.06] space-y-3">
          {/* Duolingo-style Budget Streak Pill */}
          <div
            title={`Consecutive months with Core Active spend ≤ ${CORE_BUDGET_CAP_LABEL}`}
            className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between ${
              streak.isWithinBudget
                ? "bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-[#16161A] border-amber-500/30"
                : "bg-rose-500/10 border-rose-500/30"
            }`}
          >
            <div className="flex items-center gap-2">
              <Flame
                className={`h-4 w-4 ${
                  streak.isWithinBudget ? "text-amber-400 fill-amber-400/20" : "text-rose-400"
                }`}
              />
              <div>
                <div className="text-xs font-bold text-white">Budget Streak</div>
                <div className="text-[10px] text-zinc-400">Core ≤ {CORE_BUDGET_CAP_LABEL}</div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-mono font-bold ${
                streak.isWithinBudget
                  ? "bg-amber-500 text-black"
                  : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
              }`}
            >
              {streak.streakMonths}m
            </span>
          </div>

          <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-zinc-300 font-medium">
                {online ? (
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                )}
                {online ? "Wi-Fi Ready" : "Offline Mode"}
              </span>
              <span className="text-[11px] text-zinc-500 font-mono">{formattedLastSync}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500/80" />
                Zero Cloud · SQLite + IDB
              </span>
              {pendingCount > 0 && <span className="text-amber-400 font-medium">{pendingCount} unsynced</span>}
            </div>
            <button
              onClick={() => triggerSync(false)}
              disabled={syncing}
              className="relative overflow-hidden mt-3 w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 py-2 text-xs font-semibold text-emerald-300 transition active:scale-[0.98] disabled:opacity-50"
            >
              <PondRipple tone="emerald" />
              <RefreshCw className={`relative z-10 h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span className="relative z-10">{syncing ? "Syncing..." : "Sync Now"}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative flex-1 min-w-0 max-w-full lg:pl-64 flex flex-col min-h-screen">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 pt-safe bg-[#0D0D0F]/92 backdrop-blur-xl border-b border-white/[0.06]">
          <div className="h-14 flex items-center justify-between px-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-xl border border-emerald-500/25 bg-[#0F6B4E] shadow-md shadow-emerald-500/15">
                <img
                  src={arthaIconSrc}
                  alt="Artha"
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="text-lg font-bold tracking-tight text-white truncate">Artha</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                ref={streakBtnRef}
                type="button"
                onClick={() => {
                  triggerPondHaptic(10);
                  setStreakPopoverOpen((v) => !v);
                }}
                aria-expanded={streakPopoverOpen}
                aria-haspopup="dialog"
                aria-label={`Budget streak ${streak.streakMonths} months. Tap for details.`}
                className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-mono font-bold tabular-nums border active:scale-95 transition ${
                  streak.isWithinBudget
                    ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                    : "bg-rose-500/15 border-rose-500/35 text-rose-300"
                }`}
              >
                <Flame
                  className={`h-3.5 w-3.5 ${
                    streak.isWithinBudget
                      ? "text-amber-400 fill-amber-400/30"
                      : "text-rose-400"
                  }`}
                />
                {streak.streakMonths}m
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to Light theme" : "Switch to Dark theme"}
                className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#16161A] border border-white/[0.09] text-zinc-200 active:scale-95 transition"
              >
                {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-zinc-700" />}
              </button>
              <button
                onClick={() => triggerSync(false)}
                aria-label={
                  syncing
                    ? "Syncing with laptop SQLite"
                    : pendingCount > 0
                    ? `Sync now (${pendingCount} unsynced changes)`
                    : online
                    ? "Sync now"
                    : "Offline — tap to retry sync"
                }
                className="cursor-pointer relative overflow-hidden min-h-[40px] flex items-center gap-1.5 rounded-full bg-[#16161A] border border-white/[0.09] px-3 py-1.5 text-xs font-semibold tabular-nums text-zinc-100 active:scale-95 transition"
              >
                <PondRipple tone="emerald" />
                {online ? (
                  <RefreshCw className={`relative z-10 h-3.5 w-3.5 text-emerald-400 ${syncing ? "animate-spin" : ""}`} />
                ) : (
                  <WifiOff className="relative z-10 h-3.5 w-3.5 text-amber-400" />
                )}
                <span className="relative z-10">{pendingCount > 0 ? `${pendingCount}` : online ? "Sync" : "Offline"}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-4 py-4 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-8 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Home centered at 3/5, supports horizontal swipe between tabs) */}
      <nav
        onTouchStart={handleBottomNavTouchStart}
        onTouchEnd={handleBottomNavTouchEnd}
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-[#141418]/95 backdrop-blur-xl border-t border-white/[0.09] shadow-2xl shadow-black/90 px-1.5 touch-pan-y transition-transform duration-200 ${
          keyboardOpen ? "translate-y-full pointer-events-none" : "translate-y-0"
        }`}
      >
        <div className="h-16 grid grid-cols-5 gap-1 items-center">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            if (item.isCenter) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => navigator.vibrate?.(10)}
                  aria-label={item.shortLabel}
                  className="relative flex flex-col items-center justify-center -mt-3.5 min-h-[44px] min-w-[44px]"
                >
                  <motion.div
                    whileTap={{ scale: 0.88 }}
                    transition={{ type: "spring", stiffness: 520, damping: 28 }}
                    className={`flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border transition-all ring-4 ring-[#141418] ${
                      active
                        ? "bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60 text-black shadow-[0_6px_22px_rgba(16,185,129,0.45)]"
                        : "bg-[#1C1C22] border-white/15 text-zinc-300 shadow-lg shadow-black/40 hover:border-emerald-500/40"
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${active ? "text-black stroke-[2.25]" : "text-zinc-300"}`} />
                  </motion.div>
                  <span
                    className={`mt-1 text-[10px] leading-none font-bold tracking-tight ${
                      active ? "text-emerald-400" : "text-zinc-400"
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => navigator.vibrate?.(10)}
                className="relative flex flex-col items-center justify-center min-h-[44px] min-w-[44px] h-12 rounded-xl active:scale-95 transition-transform"
              >
                {active && (
                  <motion.div
                    layoutId="mobile-tab-pill"
                    className="absolute inset-0 rounded-xl border artha-sidebar-pill-active liquid-glass-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                )}
                <div className="relative flex items-center justify-center">
                  <Icon className={`h-5 w-5 ${active ? "text-emerald-400" : "text-zinc-500"}`} />
                  {item.href === "/sync" && settingsPulse && (
                    <span
                      data-settings-sync-pulse="true"
                      aria-hidden="true"
                      className={`pointer-events-none absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#141418] shadow-[0_0_8px_rgba(16,185,129,0.75)] ${
                        prefersReducedMotion ? "" : "animate-pulse"
                      }`}
                    />
                  )}
                  {item.href === "/sync" && pendingCount > 0 && !settingsPulse && (
                    <span className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-amber-400" />
                  )}
                </div>
                <span className={`relative mt-1 text-[10px] sm:text-[11px] leading-none font-semibold truncate max-w-full px-0.5 ${active ? "text-emerald-300" : "text-zinc-500"}`}>
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Accessible Mobile Streak Popover */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {streakPopoverOpen && streakPopoverPos && (
              <motion.div
                ref={streakPopoverRef}
                role="dialog"
                aria-label="Budget streak details"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: prefersReducedMotion ? 0.1 : 0.16 }}
                style={{ top: streakPopoverPos.top, right: streakPopoverPos.right }}
                className="lg:hidden fixed z-[65] w-[264px] max-w-[calc(100vw-1.5rem)] liquid-glass rounded-2xl p-3.5 shadow-2xl space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Flame
                      className={`h-4 w-4 shrink-0 ${
                        streak.isWithinBudget
                          ? "text-amber-400 fill-amber-400/25"
                          : "text-rose-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">Budget Streak</div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                        {streak.streakMonths} consecutive month{streak.streakMonths === 1 ? "" : "s"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStreakPopoverOpen(false)}
                    aria-label="Close budget streak details"
                    className="cursor-pointer min-h-[40px] min-w-[40px] -m-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="rounded-xl bg-[#0D0D0F]/80 border border-white/[0.08] px-3 py-2 text-[11px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Current Core Spend</span>
                    <span className="font-mono font-bold tabular-nums text-zinc-100">
                      {formatINR(streak.currentMonthSpend, true)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Monthly Cap</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-400">
                      ≤ {CORE_BUDGET_CAP_LABEL}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold ${
                      streak.isWithinBudget ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {streak.isWithinBudget ? "Within budget target" : "Above monthly target"}
                  </span>
                  <Link
                    href="/expenses"
                    onClick={() => setStreakPopoverOpen(false)}
                    className="min-h-[40px] inline-flex items-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 text-[11px] font-semibold text-zinc-100"
                  >
                    Expenses →
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Full-Screen Finance Quote Sanctuary Overlay */}
      <QuoteSanctuary
        open={quoteSanctuary.open}
        quote={quoteSanctuary.quote}
        onDismiss={quoteSanctuary.dismiss}
      />

      {/* Unified Bottom Toast Queue (Ambient sync/CMP + Sync errors + SW Update Ready) */}
      {(ambientToast || toast || updateReady) && (
        <div
          role="region"
          aria-label="Notifications"
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-[65] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 flex flex-col items-center gap-2 max-w-[calc(100vw-2rem)]"
        >
          <AnimatePresence>
            {updateReady && (
              <motion.div
                key="update-ready-toast"
                role="status"
                aria-live="polite"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: prefersReducedMotion ? 0.12 : 0.2 }}
                className="pointer-events-auto flex items-center gap-3 rounded-xl liquid-glass border-amber-500/40 px-3.5 py-2 text-xs font-medium text-amber-100 shadow-2xl"
              >
                <span>Update ready —</span>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="cursor-pointer min-h-[40px] rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black transition hover:bg-emerald-400 active:scale-95"
                >
                  Reload
                </button>
              </motion.div>
            )}
            {toast && (
              <motion.div
                key="sync-error-toast"
                role="status"
                aria-live="polite"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: prefersReducedMotion ? 0.12 : 0.2 }}
                className="pointer-events-auto rounded-xl liquid-glass border-amber-500/35 px-4 py-2.5 text-xs font-medium text-amber-200 shadow-2xl text-center"
              >
                {toast}
              </motion.div>
            )}
            {ambientToast && (
              <motion.div
                key="ambient-toast-pill"
                data-ambient-toast="true"
                role="status"
                aria-live="polite"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.12 }
                    : { type: "spring", stiffness: 420, damping: 32 }
                }
                className="inline-flex items-center gap-2 rounded-full liquid-glass border-emerald-500/35 px-4 py-2 text-xs font-mono font-semibold tabular-nums text-emerald-200 shadow-2xl whitespace-nowrap"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span>{ambientToast}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
      </div>
    </MotionConfig>
  );
}
