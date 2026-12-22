"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileJson,
  KeyRound,
  Laptop,
  ListChecks,
  QrCode,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Upload,
  Wifi,
} from "lucide-react";
import {
  DEFAULT_OPENROUTER_MODEL,
  fetchOpenRouterFreeModels,
  getCachedFreeModels,
  testOpenRouterConnection,
  useAiConfig,
  type AiSystemPersona,
  type OpenRouterModelOption,
} from "@/lib/aiAdvisor";
import { db } from "@/lib/db";
import {
  applyBackupSnapshotToDexie,
  buildJsonBackupSnapshot,
  preCheckBackupJson,
  type BackupPreCheckResult,
} from "@/lib/backup";
import {
  apiJsonRequest,
  discoverLanServerUrl,
  getEffectiveMobileServerUrl,
  getStoredMobileServerUrl,
  getStoredSyncKey,
  isValidLanHostInput,
  nativeAwareFetch,
  normalizeServerUrl,
  resolveApiUrl,
  setStoredMobileServerUrl,
  setStoredSyncKey,
} from "@/lib/api";
import {
  getLastSyncedAt,
  getPendingDirtyCount,
  getSyncClientId,
  pullLaptopToPhone,
  pushPhoneToLaptop,
  syncWithServer,
  type SyncResult,
} from "@/lib/sync";
import { isAndroidNativeIconSyncSupported, syncNativePersonaIcon } from "@/lib/arthaAppIcon";
import { ARTHA_PERSONAS } from "@/lib/arthaMascotEngine";
import { FINTRACK_CLIENT_VERSION } from "@/lib/version";
import { useArthaPersona } from "./ArthaMascot";
import { FinTrackSelect } from "./FinTrackSelect";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";

type SyncMode = "sync" | "ai" | "mascot" | "app" | "backups";
type SyncDirectionMode = "bidirectional" | "pull_laptop" | "push_phone";

const MODE_TABS: Array<{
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

const MODE_ORDER: SyncMode[] = ["sync", "ai", "mascot", "app", "backups"];

const VISUAL_STEPS_BY_MODE: Record<
  SyncMode,
  Array<{ step: number; title: string; desc: string }>
> = {
  sync: [
    {
      step: 1,
      title: "Join Same Wi-Fi",
      desc: "Keep your phone and laptop on the same home Wi-Fi with Artha Docker running.",
    },
    {
      step: 2,
      title: "Verify Server URL",
      desc: "Confirm Mobile Server URL matches http://<LAN_IP>:<BACKEND_PORT> (or tap Use Detected LAN URL).",
    },
    {
      step: 3,
      title: "Tap Sync Now",
      desc: "Merges phone IndexedDB and laptop SQLite cleanly by updated_at timestamp.",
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
      desc: "Tap the roaming Home Artha companion -> Ask Artha AI for executive briefings over mobile data or Wi-Fi.",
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
      title: "Pick Snapshot",
      desc: "Download the Complete Backup Bundle (.csv) or export a single table snapshot.",
    },
    {
      step: 3,
      title: "Archive Safely",
      desc: "Formula-safe CSV files open cleanly in Excel, Google Sheets, or offline cold backups.",
    },
  ],
};

interface AppVersionInfo {
  latest_version: string;
  apk_available: boolean;
  apk_size_bytes: number;
  apk_updated_at: string;
  download_url: string;
}

interface QrPayload {
  lan_ip: string;
  frontend_port: number;
  backend_port: number;
  pair_url: string;
  api_url: string;
  qr_data_url: string;
  is_docker_bridge_guess: boolean;
  persisted_override?: string;
}

function getDetectedApiUrl(payload: QrPayload | null): string {
  if (!payload) return "";
  return (
    payload.api_url ||
    (payload.lan_ip ? `http://${payload.lan_ip}:${payload.backend_port || 8000}` : "")
  );
}

function extractUrlPort(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.port) return parsed.port;
    return parsed.protocol === "https:" ? "443" : "80";
  } catch {
    return null;
  }
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, input, textarea, select, a"));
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

function VisualStepsDrawer({
  mode,
  open,
  onToggle,
}: {
  mode: SyncMode;
  open: boolean;
  onToggle: () => void;
}) {
  const steps = VISUAL_STEPS_BY_MODE[mode];

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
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

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
              {steps.map((item, idx) => (
                <div
                  key={item.step}
                  className="relative rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 flex flex-col gap-1.5"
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SyncExportView() {
  const [activeMode, setActiveMode] = useState<SyncMode>("sync");
  const [swipeDir, setSwipeDir] = useState<1 | -1>(1);
  const { persona: arthaPersona, setPersona: setArthaPersona } = useArthaPersona();
  const [isAndroidNative, setIsAndroidNative] = useState(false);
  const [launcherIconToast, setLauncherIconToast] = useState<string | null>(null);
  const launcherIconTimerRef = useRef<number | null>(null);

  // Per-mode Visual Steps toggles
  const [stepsOpenByMode, setStepsOpenByMode] = useState<Record<SyncMode, boolean>>({
    sync: false,
    ai: false,
    mascot: false,
    app: false,
    backups: false,
  });

  // OpenRouter AI Advisor Settings state
  const { config: aiConfig, updateConfig: updateAiConfig } = useAiConfig();
  const [aiKeyInput, setAiKeyInput] = useState("");
  const [showAiKey, setShowAiKey] = useState(false);
  const [aiKeySavedToast, setAiKeySavedToast] = useState(false);
  const [customModelInput, setCustomModelInput] = useState(DEFAULT_OPENROUTER_MODEL);
  const [freeModels, setFreeModels] = useState<OpenRouterModelOption[]>(getCachedFreeModels);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [modelsSourceNotice, setModelsSourceNotice] = useState<string | null>(null);
  const [testingAi, setTestingAi] = useState(false);
  const [testingAiSeconds, setTestingAiSeconds] = useState(0);
  const [aiTestResult, setAiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Collapsible secondary controls inside Sync mode
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [showSyncKeyPanel, setShowSyncKeyPanel] = useState(false);
  const [showAdvancedSync, setShowAdvancedSync] = useState(false);

  const [qrData, setQrData] = useState<QrPayload | null>(null);
  const [hostOverride, setHostOverride] = useState("");
  const [hostError, setHostError] = useState<string | null>(null);
  const [mobileServerUrl, setMobileServerUrl] = useState("");
  const [savedServerUrl, setSavedServerUrl] = useState("");
  const [serverUrlError, setServerUrlError] = useState<string | null>(null);
  const [serverSavedToast, setServerSavedToast] = useState(false);
  const [scanningServer, setScanningServer] = useState(false);
  const [scanStatusNotice, setScanStatusNotice] = useState<{
    text: string;
    tone: "emerald" | "amber";
  } | null>(null);
  const [testingServer, setTestingServer] = useState(false);
  const [serverTestResult, setServerTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [syncAccessKey, setSyncAccessKey] = useState("");
  const [showSyncKey, setShowSyncKey] = useState(false);
  const [syncKeySavedToast, setSyncKeySavedToast] = useState(false);
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncDirection, setSyncDirection] = useState<SyncDirectionMode>("bidirectional");
  const [confirmForceSync, setConfirmForceSync] = useState<"pull_laptop" | "push_phone" | null>(
    null
  );
  const [lastResult, setLastResult] = useState<SyncResult | null>(null);
  const [appVersion, setAppVersion] = useState<AppVersionInfo | null>(null);
  const [apkDownloadingToast, setApkDownloadingToast] = useState(false);

  // JSON Backup Export & Pre-Checked Import state
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingJson, setExportingJson] = useState(false);
  const [backupPreCheck, setBackupPreCheck] = useState<BackupPreCheckResult | null>(null);
  const [importingBackup, setImportingBackup] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    text: string;
    tone: "emerald" | "rose";
  } | null>(null);

  const guide = useSectionGuide("sync");
  const swipeStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  const [meta, setMeta] = useState({
    clientId: "",
    lastSyncedAt: "Never",
    pending: 0,
    expenses: 0,
    monthly: 0,
    cards: 0,
    modes: 0,
    notes: 0,
    tags: 0,
  });

  const loadMeta = useCallback(async () => {
    const [clientId, lastSynced, pending, expenses, monthly, cards, modes, notes, tags] =
      await Promise.all([
        getSyncClientId(),
        getLastSyncedAt(),
        getPendingDirtyCount(),
        db.expenses.where("is_deleted").equals(0).count(),
        db.monthly_records.where("is_deleted").equals(0).count(),
        db.credit_cards.where("is_deleted").equals(0).count(),
        db.payment_modes.where("is_deleted").equals(0).count(),
        db.notes_and_vouchers.where("is_deleted").equals(0).count(),
        db.tag_colors.where("is_deleted").equals(0).count(),
      ]);

    setMeta({
      clientId,
      lastSyncedAt: lastSynced ? new Date(lastSynced).toLocaleString() : "Never",
      pending,
      expenses,
      monthly,
      cards,
      modes,
      notes,
      tags,
    });
  }, []);

  const fetchQr = useCallback(async (customHost?: string): Promise<QrPayload | null> => {
    try {
      const detectedHost =
        customHost ||
        (typeof window !== "undefined" &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1"
          ? window.location.hostname
          : "");
      const query = detectedHost ? `?host=${encodeURIComponent(detectedHost)}` : "";
      const json = await apiJsonRequest<QrPayload>(`/api/sync/qr${query}`, {
        method: "GET",
        timeoutMs: 4000,
        includeSyncHeaders: false,
      });
      setQrData(json);
      if (json.persisted_override && typeof window !== "undefined") {
        localStorage.setItem("fintrack_lan_host", json.persisted_override);
        setHostOverride(json.persisted_override);
      }
      if (!getStoredMobileServerUrl()) {
        setMobileServerUrl(
          getDetectedApiUrl(json) || getEffectiveMobileServerUrl(json.lan_ip, json.backend_port)
        );
      }
      return json;
    } catch {
      // Offline
    }
    return null;
  }, []);

  const fetchAppVersion = useCallback(async () => {
    try {
      const json = await apiJsonRequest<AppVersionInfo>("/api/app/version", {
        method: "GET",
        timeoutMs: 4000,
        includeSyncHeaders: false,
      });
      setAppVersion(json);
    } catch {
      // Offline
    }
  }, []);

  useEffect(() => {
    setIsAndroidNative(isAndroidNativeIconSyncSupported());
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (
        tabParam === "ai" ||
        tabParam === "sync" ||
        tabParam === "mascot" ||
        tabParam === "app" ||
        tabParam === "backups"
      ) {
        setActiveMode(tabParam);
      }
    }
    const savedHost =
      typeof window !== "undefined" ? localStorage.getItem("fintrack_lan_host") || "" : "";
    const storedUrl = getStoredMobileServerUrl();
    setHostOverride(savedHost);
    setSavedServerUrl(storedUrl);
    setMobileServerUrl(getEffectiveMobileServerUrl(savedHost || undefined));
    setSyncAccessKey(getStoredSyncKey());
    fetchQr(savedHost);
    fetchAppVersion();
    loadMeta();

    const handler = () => loadMeta();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
      if (launcherIconTimerRef.current !== null) {
        window.clearTimeout(launcherIconTimerRef.current);
      }
    };
  }, [fetchQr, fetchAppVersion, loadMeta]);

  useEffect(() => {
    setAiKeyInput(aiConfig.apiKey);
    setCustomModelInput(aiConfig.model);
  }, [aiConfig.apiKey, aiConfig.model]);

  useEffect(() => {
    const closeTopDrawer = (): boolean => {
      if (confirmForceSync) {
        setConfirmForceSync(null);
        return true;
      }
      if (backupPreCheck) {
        setBackupPreCheck(null);
        return true;
      }
      if (showQrPanel) {
        setShowQrPanel(false);
        return true;
      }
      if (showSyncKeyPanel) {
        setShowSyncKeyPanel(false);
        return true;
      }
      if (showAdvancedSync) {
        setShowAdvancedSync(false);
        return true;
      }
      if (stepsOpenByMode[activeMode]) {
        setStepsOpenByMode((prev) => ({ ...prev, [activeMode]: false }));
        return true;
      }
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTopDrawer();
    };
    const handleAndroidBack = (e: Event) => {
      if (closeTopDrawer()) e.preventDefault();
    };
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("fintrack:android-back", handleAndroidBack);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fintrack:android-back", handleAndroidBack);
    };
  }, [confirmForceSync, backupPreCheck, showQrPanel, showSyncKeyPanel, showAdvancedSync, stepsOpenByMode, activeMode]);

  const switchMode = (nextMode: SyncMode) => {
    if (nextMode === activeMode) return;
    triggerHaptic(10);
    const prevIdx = MODE_ORDER.indexOf(activeMode);
    const nextIdx = MODE_ORDER.indexOf(nextMode);
    setSwipeDir(nextIdx >= prevIdx ? 1 : -1);
    setActiveMode(nextMode);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      ignore: isInteractiveTarget(e.target),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.ignore || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const idx = MODE_ORDER.indexOf(activeMode);
      if (dx < 0 && idx < MODE_ORDER.length - 1) {
        triggerHaptic(10);
        switchMode(MODE_ORDER[idx + 1]);
      } else if (dx > 0 && idx > 0) {
        triggerHaptic(10);
        switchMode(MODE_ORDER[idx - 1]);
      }
    }
  };

  const portMismatchHint = useMemo(() => {
    if (!qrData?.backend_port || !savedServerUrl) return null;
    const savedPort = extractUrlPort(savedServerUrl);
    if (!savedPort || savedPort === String(qrData.backend_port)) return null;
    return {
      savedPort,
      detectedPort: String(qrData.backend_port),
    };
  }, [qrData, savedServerUrl]);

  const handleSaveMobileServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = mobileServerUrl.trim();
    if (trimmed && !normalizeServerUrl(trimmed)) {
      setServerUrlError("Enter a valid LAN HTTP URL (e.g. http://192.168.0.105:8000) or HTTPS URL.");
      return;
    }
    setServerUrlError(null);
    const saved = setStoredMobileServerUrl(trimmed);
    setSavedServerUrl(saved);
    setMobileServerUrl(
      saved || getDetectedApiUrl(qrData) || getEffectiveMobileServerUrl(qrData?.lan_ip, qrData?.backend_port)
    );
    setServerSavedToast(true);
    setTimeout(() => setServerSavedToast(false), 2500);
    fetchQr(hostOverride || undefined);
    fetchAppVersion();
  };

  const handleUseDetectedLanUrl = async () => {
    setServerUrlError(null);
    setScanStatusNotice(null);
    const activeQr = qrData ?? (await fetchQr(hostOverride || undefined));
    const detected = getDetectedApiUrl(activeQr);
    if (detected) {
      setMobileServerUrl(detected);
    } else {
      setServerUrlError("Unable to reach /api/sync/qr to detect LAN URL.");
    }
  };

  const handleScanWifiServer = async () => {
    if (scanningServer) return;
    triggerHaptic(10);
    setScanningServer(true);
    setServerUrlError(null);
    setScanStatusNotice(null);
    setServerTestResult(null);
    try {
      const seedUrl = mobileServerUrl.trim() || savedServerUrl || getEffectiveMobileServerUrl();
      const foundUrl = await discoverLanServerUrl(seedUrl, 1200);
      if (foundUrl) {
        const saved = setStoredMobileServerUrl(foundUrl);
        setSavedServerUrl(saved);
        setMobileServerUrl(saved || foundUrl);
        setScanStatusNotice({
          text: `Connected to Artha server at ${foundUrl}`,
          tone: "emerald",
        });
        await Promise.all([fetchQr(hostOverride || undefined), fetchAppVersion()]);
      } else {
        setScanStatusNotice({
          text: "No Artha server found on .2–.254 (ports 8100 / 8000). Verify laptop is on the same Wi-Fi.",
          tone: "amber",
        });
      }
    } finally {
      setScanningServer(false);
    }
  };

  const handleTestServerHealth = async () => {
    if (testingServer) return;
    triggerHaptic(10);
    const raw = mobileServerUrl.trim() || savedServerUrl || getEffectiveMobileServerUrl();
    const targetUrl = normalizeServerUrl(raw);
    if (!targetUrl) {
      setServerTestResult({
        ok: false,
        message: "Enter a valid LAN HTTP URL (e.g. http://192.168.0.104:8100) before testing.",
      });
      return;
    }
    setTestingServer(true);
    setServerUrlError(null);
    setScanStatusNotice(null);
    setServerTestResult(null);
    try {
      const res = await nativeAwareFetch(`${targetUrl}/api/health`, {
        method: "GET",
        timeoutMs: 4000,
      });
      const text = await res.text().catch(() => "");
      let parsed: { status?: string; backend_port?: number | string } = {};
      if (text.trim()) {
        try {
          parsed = JSON.parse(text) as { status?: string; backend_port?: number | string };
        } catch {
          parsed = {};
        }
      }
      if (!res.ok) {
        setServerTestResult({
          ok: false,
          message: `HTTP ${res.status}${text.trim() ? `: ${text.trim().slice(0, 140)}` : ""}`,
        });
        return;
      }
      const statusLabel = parsed.status || "ok";
      const portLabel = parsed.backend_port ?? (new URL(targetUrl).port || "8000");
      setServerTestResult({
        ok: true,
        message: `Health OK (${statusLabel}) · Backend :${portLabel} reachable`,
      });
    } catch (err) {
      setServerTestResult({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTestingServer(false);
    }
  };

  const handleSaveSyncKey = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = setStoredSyncKey(syncAccessKey);
    setSyncAccessKey(saved);
    setSyncKeySavedToast(true);
    setTimeout(() => setSyncKeySavedToast(false), 2500);
  };

  const handleOpenMobileServerUrl = () => {
    const trimmed = mobileServerUrl.trim();
    if (trimmed && !normalizeServerUrl(trimmed)) {
      setServerUrlError("Enter a valid LAN HTTP URL or HTTPS URL before opening.");
      return;
    }
    setServerUrlError(null);
    const target = setStoredMobileServerUrl(trimmed);
    setSavedServerUrl(target);
    const effectiveTarget =
      target || getEffectiveMobileServerUrl(qrData?.lan_ip, qrData?.backend_port);
    if (typeof window !== "undefined" && effectiveTarget) {
      window.location.href = effectiveTarget;
    }
  };

  const handleApplyHost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = hostOverride.trim();
    if (!isValidLanHostInput(cleaned)) {
      setHostError("Enter a private IPv4 (e.g. 192.168.1.42) or .local hostname.");
      return;
    }
    setHostError(null);
    if (typeof window !== "undefined") {
      if (cleaned) localStorage.setItem("fintrack_lan_host", cleaned);
      else localStorage.removeItem("fintrack_lan_host");
    }
    try {
      const data = await apiJsonRequest<{ qr?: QrPayload }>("/api/settings/lan-ip", {
        method: "PUT",
        body: { lan_ip: cleaned },
        includeSyncHeaders: false,
      });
      if (data.qr) {
        setQrData(data.qr);
        if (!getStoredMobileServerUrl()) {
          setMobileServerUrl(
            getDetectedApiUrl(data.qr) ||
              getEffectiveMobileServerUrl(data.qr.lan_ip, data.qr.backend_port)
          );
        }
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("HTTP ")) {
        setHostError(err.message.replace(/^HTTP \d+:\s*/, "") || "Invalid LAN host override.");
        return;
      }
      // Offline fallback to local fetch
    }
    fetchQr(cleaned);
  };

  const handleCopy = async () => {
    if (!qrData?.pair_url) return;
    await navigator.clipboard.writeText(qrData.pair_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleManualSync = async (full = false) => {
    setConfirmForceSync(null);
    setSyncing(true);
    const [res] = await Promise.all([syncWithServer(full, { manual: true }), fetchAppVersion()]);
    setSyncing(false);
    setLastResult(res);
    await loadMeta();
  };

  const handleConfirmedForceSync = async (mode: "pull_laptop" | "push_phone") => {
    setConfirmForceSync(null);
    setSyncing(true);
    const res = mode === "pull_laptop" ? await pullLaptopToPhone() : await pushPhoneToLaptop();
    await fetchAppVersion();
    setSyncing(false);
    setLastResult(res);
    await loadMeta();
  };

  const handleExportJsonSnapshot = async () => {
    if (exportingJson) return;
    setExportingJson(true);
    setBackupNotice(null);
    try {
      const snapshot = await buildJsonBackupSnapshot();
      const jsonText = JSON.stringify(snapshot, null, 2);
      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `fintrack_snapshot_v${snapshot.schema_version}_${dateStr}.json`;
      const totalRows = Object.values(snapshot.counts).reduce((acc, n) => acc + n, 0);

      if (Capacitor.isNativePlatform()) {
        const win = window as Window & {
          FinTrackBackup?: { saveAndShareJson?: (name: string, content: string) => boolean };
        };
        if (typeof win.FinTrackBackup?.saveAndShareJson === "function") {
          const ok = win.FinTrackBackup.saveAndShareJson(filename, jsonText);
          if (!ok) {
            throw new Error("Unable to save JSON snapshot on device.");
          }
          setBackupNotice({
            text: `Prepared JSON snapshot (${totalRows} records) — pick a destination in the share sheet.`,
            tone: "emerald",
          });
          return;
        }

        if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
          const file = new File([jsonText], filename, { type: "application/json" });
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            await navigator.share({ title: filename, files: [file] });
            setBackupNotice({
              text: `Shared JSON snapshot (schema v${snapshot.schema_version}, ${totalRows} records).`,
              tone: "emerald",
            });
            return;
          }
        }

        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(jsonText);
          setBackupNotice({
            text: `Copied JSON snapshot (schema v${snapshot.schema_version}, ${totalRows} records) to clipboard.`,
            tone: "emerald",
          });
          return;
        }

        throw new Error("Native share bridge unavailable on this device.");
      }

      const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupNotice({
        text: `Exported JSON snapshot (schema v${snapshot.schema_version}, ${totalRows} records).`,
        tone: "emerald",
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setBackupNotice(null);
        return;
      }
      setBackupNotice({
        text: err instanceof Error ? err.message : "Failed to export JSON snapshot.",
        tone: "rose",
      });
    } finally {
      setExportingJson(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBackupNotice(null);
    try {
      const text = await file.text();
      const result = preCheckBackupJson(text, file.name);
      setBackupPreCheck(result);
    } catch {
      setBackupNotice({
        text: "Unable to read selected backup file.",
        tone: "rose",
      });
    }
  };

  const handleApplyBackupImport = async () => {
    if (!backupPreCheck || backupPreCheck.status === "incompatible" || importingBackup) return;
    setImportingBackup(true);
    try {
      const res = await applyBackupSnapshotToDexie(backupPreCheck);
      setBackupPreCheck(null);
      await loadMeta();
      setBackupNotice({
        text: `Restored ${res.importedRecords} records across ${res.importedTables} tables (marked pending sync).`,
        tone: "emerald",
      });
    } catch (err) {
      setBackupNotice({
        text: err instanceof Error ? err.message : "Import failed.",
        tone: "rose",
      });
    } finally {
      setImportingBackup(false);
    }
  };

  const downloadCsv = (dataset: "all" | "expenses" | "cards" | "modes" | "notes") => {
    window.location.href = resolveApiUrl(`/api/export/csv?dataset=${dataset}`);
  };

  const handleSaveAiKey = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(10);
    updateAiConfig({ apiKey: aiKeyInput.trim() });
    setAiKeySavedToast(true);
    setAiTestResult(null);
    setTimeout(() => setAiKeySavedToast(false), 2500);
  };

  const handleApplyCustomModel = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customModelInput.trim() || DEFAULT_OPENROUTER_MODEL;
    triggerHaptic(10);
    updateAiConfig({ model: cleaned });
    setCustomModelInput(cleaned);
    setAiTestResult(null);
  };

  const handleRefreshFreeModels = async () => {
    if (refreshingModels) return;
    triggerHaptic(10);
    setRefreshingModels(true);
    setModelsSourceNotice(null);
    const res = await fetchOpenRouterFreeModels();
    setFreeModels(res.models);
    setRefreshingModels(false);
    setModelsSourceNotice(
      res.fromLive
        ? `Loaded ${res.models.length} live :free models from OpenRouter.`
        : `Offline fallback: showing ${res.models.length} cached/curated :free models.`
    );
  };

  const handleTestAiConnection = async () => {
    if (testingAi) return;
    triggerHaptic(10);
    setTestingAi(true);
    setTestingAiSeconds(0);
    setAiTestResult(null);
    const effectiveKey = aiKeyInput.trim() || aiConfig.apiKey;
    const effectiveModel = customModelInput.trim() || aiConfig.model;
    if (effectiveKey !== aiConfig.apiKey || effectiveModel !== aiConfig.model) {
      updateAiConfig({ apiKey: effectiveKey, model: effectiveModel });
    }
    const tick = window.setInterval(() => {
      setTestingAiSeconds((s) => s + 1);
    }, 1000);
    try {
      const res = await testOpenRouterConnection(effectiveKey, effectiveModel);
      if (res.ok) {
        setAiTestResult({
          ok: true,
          message: `Connected (${res.via === "direct" ? "Direct OpenRouter" : "Laptop Proxy"}) · ${res.modelUsed} · ${(res.latencyMs / 1000).toFixed(1)}s`,
        });
      } else {
        setAiTestResult({
          ok: false,
          message: res.error || "Connection test failed.",
        });
      }
    } finally {
      window.clearInterval(tick);
      setTestingAi(false);
    }
  };

  const hasApkUpdate = Boolean(appVersion && appVersion.latest_version !== FINTRACK_CLIENT_VERSION);

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white">
            Sync &amp; Settings
          </h1>
          <p className="hidden lg:block text-xs text-zinc-400 mt-1">
            Calm local-first sync with laptop SQLite, OpenRouter AI Advisor, Wi-Fi APK updates, and CSV backups.
          </p>
        </div>
        <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="Sync, AI Advisor &amp; Backups Guide"
        items={[
          {
            title: "4-Mode Swipe Overview",
            desc: "Swipe or tap across Sync (Phone IndexedDB ⇄ Laptop SQLite), AI Advisor (OpenRouter :free models), App & APK updates, and Backups.",
          },
          {
            title: "Direct Mobile AI + Optional Proxy",
            desc: "With your OpenRouter API key saved locally, Android queries OpenRouter directly over mobile data or Wi-Fi—even away from your laptop.",
          },
          {
            title: "Zero-Cloud Privacy & LAN QR",
            desc: "Financial data stays locally in IndexedDB and ./data/finance.db; AI context is shared only when you ask a question with telemetry enabled.",
          },
        ]}
      />

      {/* Focused Mode Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Sync and Settings sections"
          className="overflow-x-auto no-scrollbar flex items-center gap-1.5 rounded-2xl bg-[#16161A] border border-white/[0.08] p-1.5 w-full sm:w-fit"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeMode === tab.id;
            const showPendingDot = tab.id === "sync" && meta.pending > 0;
            const showUpdateDot = tab.id === "app" && hasApkUpdate;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => switchMode(tab.id)}
                className={`relative cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? "text-black"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="syncModePill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-emerald-500 shadow-sm"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {showPendingDot && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono tabular-nums leading-none ${
                        isActive ? "bg-black/20 text-black" : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {meta.pending}
                    </span>
                  )}
                  {showUpdateDot && (
                    <span
                      title="APK update available"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isActive ? "bg-black" : "bg-amber-400"
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] text-zinc-500 sm:hidden text-center">
          Swipe left or right to switch views
        </span>
      </div>

      {/* Swipeable Mode Container */}
      <div
        data-no-tab-swipe="true"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="touch-pan-y w-full max-w-full min-w-0 min-h-[calc(100dvh-16rem)] overflow-hidden"
      >
        <AnimatePresence mode="wait" initial={false}>
          {activeMode === "sync" && (
            <motion.div
              key="mode-sync"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="space-y-5"
            >
              {/* Primary Sync Card */}
              <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Database className="h-4 w-4 text-emerald-400" />
                      <span>Bidirectional LAN Sync</span>
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Syncs local IndexedDB with laptop SQLite over home Wi-Fi
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                    <Smartphone className="h-4 w-4 text-emerald-400" />
                    <span>⇄</span>
                    <Laptop className="h-4 w-4 text-amber-400" />
                  </div>
                </div>

                {/* Per-mode Visual Steps Toggle */}
                <VisualStepsDrawer
                  mode="sync"
                  open={stepsOpenByMode.sync}
                  onToggle={() =>
                    setStepsOpenByMode((prev) => ({ ...prev, sync: !prev.sync }))
                  }
                />

                {/* Mobile Server URL */}
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Server className="h-3.5 w-3.5 text-amber-400" />
                      Mobile Server URL
                      <HelpTip text="Direct backend URL used by Android APK or PWA sync (http://<LAN_IP>:<BACKEND_PORT>), editable anytime without rebuilding the APK." />
                    </span>
                    <div className="flex items-center gap-2">
                      {serverSavedToast && (
                        <span className="text-[11px] font-semibold text-emerald-400">Saved</span>
                      )}
                      <button
                        type="button"
                        onClick={handleUseDetectedLanUrl}
                        className="cursor-pointer rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition"
                      >
                        Use Detected LAN URL
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveMobileServerUrl}
                    className="flex flex-col sm:flex-row gap-2 min-w-0"
                  >
                    <input
                      type="url"
                      value={mobileServerUrl}
                      onChange={(e) => {
                        setMobileServerUrl(e.target.value);
                        if (serverUrlError) setServerUrlError(null);
                      }}
                      placeholder={getDetectedApiUrl(qrData) || "http://192.168.0.105:8000"}
                      className="flex-1 min-w-0 rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/50"
                    />
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="submit"
                        className="cursor-pointer flex-1 sm:flex-initial min-h-[40px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 px-3.5 py-2 text-xs font-semibold text-emerald-300"
                      >
                        Save URL
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleScanWifiServer()}
                        disabled={scanningServer}
                        className="cursor-pointer flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-300 transition disabled:opacity-50"
                      >
                        <Wifi className={`h-3.5 w-3.5 ${scanningServer ? "animate-pulse" : ""}`} />
                        <span>{scanningServer ? "Scanning..." : "Scan Wi-Fi Server"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTestServerHealth()}
                        disabled={testingServer}
                        className="cursor-pointer min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-100 transition disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${testingServer ? "animate-spin" : ""}`} />
                        <span>{testingServer ? "Testing..." : "Test"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenMobileServerUrl}
                        title="Reload app from this Server URL"
                        className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-zinc-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open
                      </button>
                    </div>
                  </form>

                  {serverTestResult && (
                    <p
                      className={`text-[11px] rounded-lg px-2.5 py-2 border font-mono break-all ${
                        serverTestResult.ok
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      {serverTestResult.message}
                    </p>
                  )}

                  {scanStatusNotice && (
                    <p
                      className={`text-[11px] rounded-lg px-2.5 py-2 border ${
                        scanStatusNotice.tone === "emerald"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-amber-500/10 border-amber-500/25 text-amber-300"
                      }`}
                    >
                      {scanStatusNotice.text}
                    </p>
                  )}

                  {portMismatchHint && (
                    <p className="text-[11px] text-amber-300/90 flex items-start gap-1.5 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-2">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        Detected laptop backend is on port{" "}
                        <code className="font-mono font-semibold">:{portMismatchHint.detectedPort}</code>{" "}
                        while your saved URL uses{" "}
                        <code className="font-mono font-semibold">:{portMismatchHint.savedPort}</code>.
                        Tap <strong>Use Detected LAN URL</strong> and save to update.
                      </span>
                    </p>
                  )}
                  {serverUrlError && <p className="text-[11px] text-rose-400">{serverUrlError}</p>}
                </div>

                {/* Pending Edits, Last Sync & Primary Sync Now CTA */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                    <div className="text-zinc-500">Pending Local Edits</div>
                    <div className="text-xl font-bold font-mono text-amber-400 mt-0.5 tabular-nums">
                      {meta.pending}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                    <div className="text-zinc-500">Last Sync</div>
                    <div className="text-sm font-semibold tabular-nums text-zinc-100 mt-1">
                      {meta.lastSyncedAt}
                    </div>
                    <div className="font-mono tabular-nums text-[10px] text-zinc-500 truncate mt-0.5">
                      Device: {meta.clientId}
                    </div>
                  </div>
                </div>

                {/* Sync Mode Selector */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Sync Mode
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {syncDirection === "bidirectional"
                        ? "Newest timestamp wins per record"
                        : syncDirection === "pull_laptop"
                        ? "Overrides local phone IndexedDB"
                        : "Overrides laptop SQLite & deletes absent rows"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-1.5">
                    {(
                      [
                        {
                          id: "bidirectional" as const,
                          label: "Bidirectional (Default)",
                          icon: RefreshCw,
                        },
                        {
                          id: "pull_laptop" as const,
                          label: "Pull Laptop → Phone",
                          icon: ArrowDownToLine,
                        },
                        {
                          id: "push_phone" as const,
                          label: "Push Phone → Laptop",
                          icon: ArrowUpFromLine,
                        },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = syncDirection === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setSyncDirection(opt.id);
                            setConfirmForceSync(null);
                          }}
                          className={`cursor-pointer min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                            active
                              ? opt.id === "bidirectional"
                                ? "bg-emerald-500 text-black font-bold"
                                : "bg-amber-500 text-black font-bold"
                              : "text-zinc-300 hover:text-white hover:bg-white/[0.04]"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {syncDirection !== "bidirectional" && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      {syncDirection === "pull_laptop" ? (
                        <span>
                          <strong>One-Way Pull (Override Local):</strong> Replaces all local phone
                          records with laptop SQLite.{" "}
                          <span className="font-mono tabular-nums font-bold">{meta.pending}</span>{" "}
                          pending local edit{meta.pending === 1 ? "" : "s"} will be discarded.
                        </span>
                      ) : (
                        <span>
                          <strong>One-Way Push (Override Server):</strong> Pushes all active local
                          phone records to laptop SQLite and soft-deletes server rows absent on this
                          device.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  {syncDirection === "bidirectional" ? (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleManualSync(false)}
                      disabled={syncing}
                      className="cursor-pointer w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-6 py-2.5 transition disabled:opacity-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
                      {syncing ? "Syncing..." : "Sync Now"}
                    </motion.button>
                  ) : (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        triggerHaptic(10);
                        setConfirmForceSync(syncDirection);
                      }}
                      disabled={syncing}
                      className="cursor-pointer w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs px-6 py-2.5 transition disabled:opacity-50"
                    >
                      {syncDirection === "pull_laptop" ? (
                        <ArrowDownToLine className="h-4 w-4" />
                      ) : (
                        <ArrowUpFromLine className="h-4 w-4" />
                      )}
                      {syncing
                        ? "Working..."
                        : syncDirection === "pull_laptop"
                        ? "Pull Laptop → Phone"
                        : "Push Phone → Laptop"}
                    </motion.button>
                  )}

                  {/* Tucked Secondary Toggles */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowQrPanel((v) => !v)}
                      aria-expanded={showQrPanel}
                      className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        showQrPanel
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                          : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-300"
                      }`}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Pair / QR Code</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSyncKeyPanel((v) => !v)}
                      aria-expanded={showSyncKeyPanel}
                      className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        showSyncKeyPanel
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                          : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-300"
                      }`}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Sync Access Key</span>
                      {syncAccessKey && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Key saved" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAdvancedSync((v) => !v)}
                      aria-expanded={showAdvancedSync}
                      className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        showAdvancedSync
                          ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                          : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-300"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Full Reconcile</span>
                    </button>
                  </div>
                </div>

                {confirmForceSync && (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-amber-500/40 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-white">
                          {confirmForceSync === "pull_laptop"
                            ? "Confirm Pull Laptop → Phone (Override Local)?"
                            : "Confirm Push Phone → Laptop (Override Server)?"}
                        </div>
                        <p className="text-zinc-400 leading-relaxed">
                          {confirmForceSync === "pull_laptop"
                            ? "This will clear local IndexedDB tables and replace them with the current laptop SQLite snapshot."
                            : "This will overwrite laptop SQLite records with this device's active records and soft-delete server entries missing locally."}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmForceSync(null)}
                        className="cursor-pointer min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2 text-xs font-semibold text-zinc-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => void handleConfirmedForceSync(confirmForceSync)}
                        className="cursor-pointer min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-black disabled:opacity-50"
                      >
                        {confirmForceSync === "pull_laptop"
                          ? "Yes, Override Local"
                          : "Yes, Override Server"}
                      </button>
                    </div>
                  </div>
                )}

                {lastResult && (
                  <div
                    className={`rounded-xl p-3 text-xs border ${
                      lastResult.ok
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    {lastResult.ok && lastResult.stats ? (
                      <span>
                        Sync complete · Pushed {lastResult.stats.pushed_total} (accepted{" "}
                        {lastResult.stats.inserted + lastResult.stats.updated_from_client},
                        server-newer {lastResult.stats.kept_server}) · Pulled{" "}
                        {lastResult.stats.pulled_total} records.
                      </span>
                    ) : (
                      <span>Sync failed: {lastResult.error}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Tucked Panel 1: Pair / QR Code */}
              <AnimatePresence initial={false}>
                {showQrPanel && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="obsidian-card rounded-2xl p-4 sm:p-6 flex flex-col items-center text-center space-y-4">
                      <div className="w-full flex items-center justify-between">
                        <span className="text-sm font-semibold text-white flex items-center gap-2">
                          <QrCode className="h-4 w-4 text-emerald-400" />
                          Pair Mobile PWA
                          <HelpTip text="Scan with your phone on the same Wi-Fi network and add to Home Screen to run Artha completely offline." />
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <Wifi className="h-3 w-3" /> Same Wi-Fi
                        </span>
                      </div>

                      <div className="mx-auto rounded-2xl bg-[#0D0D0F] border border-white/10 p-4 shadow-inner">
                        {qrData?.qr_data_url ? (
                          <img
                            src={qrData.qr_data_url}
                            alt="Artha LAN Pairing QR"
                            className="h-[190px] w-[190px] rounded-lg mx-auto"
                          />
                        ) : (
                          <div className="h-[190px] w-[190px] flex items-center justify-center text-xs text-zinc-500">
                            Connect to backend for QR
                          </div>
                        )}
                      </div>

                      {qrData && (
                        <div className="w-full max-w-md space-y-2.5">
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5">
                            <span className="text-xs font-mono text-emerald-400 truncate">
                              {qrData.pair_url}
                            </span>
                            <button
                              type="button"
                              onClick={handleCopy}
                              className="cursor-pointer shrink-0 flex items-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1 text-xs text-zinc-200"
                            >
                              {copied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copied ? "Copied" : "Copy"}
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-mono text-zinc-400">
                            <span>Web UI :{qrData.frontend_port}</span>
                            <span className="truncate">API {qrData.api_url}</span>
                          </div>

                          {qrData.is_docker_bridge_guess && (
                            <p className="text-[11px] text-amber-300/90 text-left bg-amber-500/10 border border-amber-500/25 rounded-xl p-2.5">
                              Docker bridge IP detected ({qrData.lan_ip}). Enter your laptop&apos;s
                              Wi-Fi IPv4 below (or set <code className="font-mono">HOST_LAN_IP</code>)
                              so your phone can reach it.
                            </p>
                          )}

                          <form onSubmit={handleApplyHost} className="flex gap-2 pt-1 min-w-0">
                            <input
                              value={hostOverride}
                              onChange={(e) => {
                                setHostOverride(e.target.value);
                                if (hostError) setHostError(null);
                              }}
                              placeholder="Override LAN IP (e.g. 192.168.1.42)"
                              className="flex-1 min-w-0 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white font-mono"
                            />
                            <button
                              type="submit"
                              className="cursor-pointer shrink-0 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white"
                            >
                              Update QR
                            </button>
                          </form>
                          {hostError && (
                            <p className="text-[11px] text-rose-400 text-left">{hostError}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Tucked Panel 2: Optional Sync Access Key */}
              <AnimatePresence initial={false}>
                {showSyncKeyPanel && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
                          Sync Access Key
                          <HelpTip text="Optional passcode sent as X-FinTrack-Sync-Key on /api/sync and /api/bootstrap when FINTRACK_SYNC_TOKEN is configured on the backend." />
                        </span>
                        {syncKeySavedToast && (
                          <span className="text-[11px] font-semibold text-emerald-400">Saved</span>
                        )}
                      </div>
                      <form
                        onSubmit={handleSaveSyncKey}
                        className="flex flex-col sm:flex-row gap-2 min-w-0"
                      >
                        <div className="relative flex-1 min-w-0">
                          <input
                            type={showSyncKey ? "text" : "password"}
                            value={syncAccessKey}
                            onChange={(e) => setSyncAccessKey(e.target.value)}
                            placeholder="Optional (leave blank if disabled)"
                            aria-label="Sync Access Key"
                            className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-3 pr-9 py-2 text-xs text-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSyncKey((v) => !v)}
                            aria-label={showSyncKey ? "Hide sync access key" : "Show sync access key"}
                            className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white"
                          >
                            {showSyncKey ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <button
                          type="submit"
                          className="cursor-pointer shrink-0 min-h-[38px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-200"
                        >
                          Save Key
                        </button>
                      </form>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Tucked Panel 3: Full Reconcile & Local Database Counts */}
              <AnimatePresence initial={false}>
                {showAdvancedSync && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-white">
                            Full Database Reconcile
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            Re-compares every record across all tables instead of only changes since
                            your last sync.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleManualSync(true)}
                          disabled={syncing}
                          className="cursor-pointer shrink-0 min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-semibold text-xs px-4 py-2 transition disabled:opacity-50"
                        >
                          Run Full Reconcile
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-white/[0.06]">
                        <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                          <div className="text-zinc-500">Expenses / Months</div>
                          <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                            {meta.expenses}{" "}
                            <span className="text-xs text-zinc-500">/ {meta.monthly}</span>
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                          <div className="text-zinc-500">Cards · Modes · Notes · Tags</div>
                          <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                            {meta.cards} · {meta.modes} · {meta.notes} · {meta.tags}
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {activeMode === "ai" && (
            <motion.div
              key="mode-ai"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-400" />
                    <span>OpenRouter AI Financial Advisor</span>
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Works directly from Android over mobile data or Wi-Fi—swap :free models anytime without an APK rebuild
                  </p>
                </div>
                <span
                  className={`self-start sm:self-auto rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                    aiConfig.apiKey
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                  }`}
                >
                  {aiConfig.apiKey ? "Key Configured" : "Key Not Set"}
                </span>
              </div>

              <VisualStepsDrawer
                mode="ai"
                open={stepsOpenByMode.ai}
                onToggle={() =>
                  setStepsOpenByMode((prev) => ({ ...prev, ai: !prev.ai }))
                }
              />

              {/* OpenRouter API Key */}
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="openrouter-api-key"
                    className="text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                    <span>OpenRouter API Key</span>
                    <HelpTip text="Stored only in localStorage (fintrack_openrouter_config_v1) and sent straight to openrouter.ai when you ask the Home Bot. Leave blank only if your laptop backend sets OPENROUTER_API_KEY." />
                  </label>
                  {aiKeySavedToast && (
                    <span className="text-[11px] font-semibold text-emerald-400">Saved</span>
                  )}
                </div>

                <form
                  onSubmit={handleSaveAiKey}
                  className="flex flex-col sm:flex-row gap-2 min-w-0"
                >
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="openrouter-api-key"
                      type={showAiKey ? "text" : "password"}
                      value={aiKeyInput}
                      onChange={(e) => setAiKeyInput(e.target.value)}
                      placeholder="sk-or-v1-..."
                      autoComplete="off"
                      className="w-full min-h-[42px] rounded-xl bg-[#16161A] border border-white/10 pl-3 pr-10 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAiKey((v) => !v)}
                      aria-label={showAiKey ? "Hide OpenRouter key" : "Reveal OpenRouter key"}
                      className="cursor-pointer absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
                    >
                      {showAiKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="submit"
                      className="cursor-pointer flex-1 sm:flex-initial min-h-[42px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 px-4 py-2 text-xs font-semibold text-emerald-300"
                    >
                      Save Key
                    </button>
                    {aiConfig.apiKey && (
                      <button
                        type="button"
                        onClick={() => {
                          setAiKeyInput("");
                          updateAiConfig({ apiKey: "" });
                          setAiTestResult(null);
                        }}
                        className="cursor-pointer min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Active :free Model Picker + Live Refresh + Custom Slug */}
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Active OpenRouter Model
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400 mt-0.5 break-all">
                      {aiConfig.model}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRefreshFreeModels()}
                    disabled={refreshingModels}
                    className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${refreshingModels ? "animate-spin" : ""}`}
                    />
                    <span>{refreshingModels ? "Fetching..." : "Refresh :free Models"}</span>
                  </button>
                </div>

                {modelsSourceNotice && (
                  <p className="text-[11px] text-zinc-400">{modelsSourceNotice}</p>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="openrouter-model-select"
                    className="text-[11px] font-medium text-zinc-400 block"
                  >
                    Choose from live / curated :free models ({freeModels.length})
                  </label>
                  <FinTrackSelect
                    id="openrouter-model-select"
                    label="OpenRouter :free Models"
                    placeholder="Select a :free model"
                    searchPlaceholder="Search models or providers..."
                    value={
                      freeModels.some((m) => m.id === aiConfig.model) ? aiConfig.model : "__custom__"
                    }
                    onChange={(val) => {
                      if (val === "__custom__") return;
                      updateAiConfig({ model: val });
                      setCustomModelInput(val);
                      setAiTestResult(null);
                    }}
                    triggerClassName="bg-[#16161A] text-xs"
                    options={[
                      ...freeModels.map((m) => ({
                        value: m.id,
                        label: m.name,
                        badge: `${Math.round(m.context_length / 1024)}K ctx`,
                        description: m.id,
                      })),
                      ...(!freeModels.some((m) => m.id === aiConfig.model)
                        ? [
                            {
                              value: "__custom__",
                              label: `Custom: ${aiConfig.model}`,
                              description: aiConfig.model,
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>

                <form
                  onSubmit={handleApplyCustomModel}
                  className="flex flex-col sm:flex-row gap-2 min-w-0"
                >
                  <input
                    type="text"
                    value={customModelInput}
                    onChange={(e) => setCustomModelInput(e.target.value)}
                    placeholder="Custom OpenRouter slug (e.g. google/gemma-3-27b-it:free)"
                    aria-label="Custom OpenRouter model slug"
                    className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer shrink-0 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-200"
                  >
                    Use Slug
                  </button>
                </form>
              </div>

              {/* Persona & Telemetry Privacy Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-white">Advisor Style</div>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.08] p-1">
                    {(
                      [
                        { id: "concise_advisor", label: "Concise Advisor" },
                        { id: "deep_analyst", label: "Deep Analyst" },
                      ] as Array<{ id: AiSystemPersona; label: string }>
                    ).map((opt) => {
                      const active = aiConfig.systemPersona === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            updateAiConfig({ systemPersona: opt.id });
                          }}
                          className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "bg-emerald-500 text-black font-bold"
                              : "text-zinc-300 hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={aiConfig.includeFinancialContext}
                  onClick={() => {
                    triggerHaptic(10);
                    updateAiConfig({
                      includeFinancialContext: !aiConfig.includeFinancialContext,
                    });
                  }}
                  className="cursor-pointer text-left rounded-xl bg-[#0D0D0F] border border-white/[0.08] hover:border-emerald-500/35 p-4 flex items-center justify-between gap-3 min-h-[44px] transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      Share Local Portfolio &amp; Expense Summary with AI
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Packs Strategy Ledger, active month bills, card dues, loans &amp; goals (~2K tokens) when you ask
                    </p>
                  </div>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      aiConfig.includeFinancialContext ? "bg-emerald-500" : "bg-zinc-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        aiConfig.includeFinancialContext ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </span>
                </button>
              </div>

              {/* Test Connection + Status */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleTestAiConnection()}
                  disabled={testingAi}
                  className="cursor-pointer w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition disabled:opacity-50"
                >
                  <Bot className={`h-4 w-4 ${testingAi ? "animate-pulse" : ""}`} />
                  <span className="tabular-nums">
                    {testingAi ? `Testing Connection... ${testingAiSeconds}s` : "Test Connection"}
                  </span>
                </button>
                <span className="text-[11px] text-zinc-500">
                  {testingAi
                    ? "Waiting up to 60s — free OpenRouter models can take 15–45s to cold-start."
                    : "Tip: Direct client mode needs zero laptop connection when an API key is saved."}
                </span>
              </div>

              {aiTestResult && (
                <div
                  className={`rounded-xl p-3 text-xs border ${
                    aiTestResult.ok
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                  }`}
                >
                  {aiTestResult.message}
                </div>
              )}
            </motion.div>
          )}

          {activeMode === "mascot" && (
            <motion.div
              key="mode-mascot"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5"
            >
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

              <VisualStepsDrawer
                mode="mascot"
                open={stepsOpenByMode.mascot}
                onToggle={() =>
                  setStepsOpenByMode((prev) => ({ ...prev, mascot: !prev.mascot }))
                }
              />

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
                        setArthaPersona(opt.id);
                        void syncNativePersonaIcon(opt.id).then((res) => {
                          if (res.ok) {
                            if (launcherIconTimerRef.current !== null) {
                              window.clearTimeout(launcherIconTimerRef.current);
                            }
                            setLauncherIconToast(
                              res.changed
                                ? `Home screen icon switching to ${opt.shortLabel} — Android may take 1–2s to refresh. Re-pin from the app drawer if your shortcut disappears.`
                                : `Home screen icon already set to ${opt.shortLabel}. Re-pin from the app drawer if your shortcut disappears.`
                            );
                            launcherIconTimerRef.current = window.setTimeout(() => {
                              setLauncherIconToast(null);
                            }, 5000);
                          }
                        });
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
            </motion.div>
          )}

          {activeMode === "app" && (
            <motion.div
              key="mode-app"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-emerald-400" />
                    <span>App &amp; Android APK Updates</span>
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Direct Wi-Fi APK distribution from your laptop Docker server
                  </p>
                </div>
                {hasApkUpdate && appVersion ? (
                  <span className="self-start sm:self-auto rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold font-mono tabular-nums text-amber-300">
                    Update Available (v{appVersion.latest_version})
                  </span>
                ) : (
                  <span className="self-start sm:self-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold font-mono tabular-nums text-emerald-300">
                    v{FINTRACK_CLIENT_VERSION}
                  </span>
                )}
              </div>

              {/* Per-mode Visual Steps Toggle */}
              <VisualStepsDrawer
                mode="app"
                open={stepsOpenByMode.app}
                onToggle={() =>
                  setStepsOpenByMode((prev) => ({ ...prev, app: !prev.app }))
                }
              />

              {/* Plain-English Reload vs APK Explanation */}
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 text-xs leading-relaxed text-zinc-200">
                <strong className="text-emerald-300">Reload vs. APK Install:</strong> Web UI,
                calculators, and Daily Ledger updates apply automatically when you reload the app or
                PWA. You only need to install a new APK when native Android wrapper permissions,
                plugins, or app version builds change.
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                  <div className="text-zinc-500">Running Client</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                    v{FINTRACK_CLIENT_VERSION}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                  <div className="text-zinc-500">Server Latest APK</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                    {appVersion ? `v${appVersion.latest_version}` : "Offline"}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5 col-span-2 sm:col-span-1">
                  <div className="text-zinc-500">APK Build Size</div>
                  <div className="text-sm font-mono tabular-nums font-semibold text-zinc-200 mt-1">
                    {appVersion?.apk_available
                      ? `${(appVersion.apk_size_bytes / (1024 * 1024)).toFixed(2)} MB`
                      : "Not built"}
                  </div>
                </div>
              </div>

              {appVersion?.apk_updated_at && (
                <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                  Server APK built: {new Date(appVersion.apk_updated_at).toLocaleString()}
                </div>
              )}

              {appVersion?.apk_available ? (
                <div className="space-y-2">
                  <a
                    href={resolveApiUrl(appVersion.download_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      setApkDownloadingToast(true);
                      setTimeout(() => setApkDownloadingToast(false), 4000);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl font-bold text-xs py-3 transition active:scale-[0.99] ${
                      hasApkUpdate
                        ? "bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg shadow-emerald-500/20"
                        : "bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300"
                    }`}
                  >
                    <Download className="h-4 w-4" />
                    {hasApkUpdate
                      ? `Update App APK (v${appVersion.latest_version})`
                      : `Update / Download App APK (v${appVersion.latest_version})`}
                  </a>
                  {apkDownloadingToast && (
                    <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs font-medium text-emerald-300 text-center">
                      Downloading APK over Wi-Fi...
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 text-xs text-zinc-400">
                  {appVersion
                    ? "No debug APK found on the server yet. Build the APK to enable one-tap Wi-Fi updates."
                    : "Connect to your laptop backend over Wi-Fi to check for APK updates."}
                </div>
              )}
            </motion.div>
          )}

          {activeMode === "backups" && (
            <motion.div
              key="mode-backups"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5"
            >
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Download className="h-4 w-4 text-amber-400" />
                  <span>Backups &amp; Schema-Validated Restore</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Export live SQLite CSVs or portable local JSON snapshots with compatibility pre-check
                </p>
              </div>

              {/* Per-mode Visual Steps Toggle */}
              <VisualStepsDrawer
                mode="backups"
                open={stepsOpenByMode.backups}
                onToggle={() =>
                  setStepsOpenByMode((prev) => ({ ...prev, backups: !prev.backups }))
                }
              />

              {/* JSON Snapshot Export + Import Pre-Check */}
              <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <FileJson className="h-4 w-4 text-emerald-400" />
                      <span>Portable JSON Snapshot (Schema v9)</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Includes all 18 Dexie tables, schema version, and row counts.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={exportingJson}
                    onClick={() => void handleExportJsonSnapshot()}
                    className="cursor-pointer min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-4 py-2.5 text-xs font-bold text-emerald-300 transition disabled:opacity-50"
                  >
                    <FileJson className="h-4 w-4" />
                    <span>{exportingJson ? "Exporting..." : "Export JSON Snapshot"}</span>
                  </button>

                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleSelectBackupFile(e)}
                    className="hidden"
                    aria-label="Import backup JSON file"
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="cursor-pointer min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-4 py-2.5 text-xs font-bold text-zinc-100 transition"
                  >
                    <Upload className="h-4 w-4 text-amber-400" />
                    <span>Import Backup (.json)</span>
                  </button>
                </div>

                {backupNotice && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs border ${
                      backupNotice.tone === "emerald"
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    {backupNotice.text}
                  </div>
                )}

                {backupPreCheck && (
                  <div className="rounded-2xl bg-[#16161A] border border-white/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {backupPreCheck.fileName}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
                          Schema:{" "}
                          {backupPreCheck.schemaVersion !== null
                            ? `v${backupPreCheck.schemaVersion}`
                            : "Unknown"}{" "}
                          · App: {backupPreCheck.appVersion ?? "Unknown"} ·{" "}
                          {backupPreCheck.totalRecords} records
                        </div>
                      </div>

                      {backupPreCheck.status === "compatible" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Compatible
                        </span>
                      ) : backupPreCheck.status === "warning" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Version/Schema Warning
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/35 px-2.5 py-1 text-[11px] font-bold text-rose-300">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Incompatible
                        </span>
                      )}
                    </div>

                    {backupPreCheck.errors.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-2.5 list-disc list-inside">
                        {backupPreCheck.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    )}

                    {backupPreCheck.warnings.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl p-2.5 list-disc list-inside">
                        {backupPreCheck.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    )}

                    {Object.keys(backupPreCheck.tableCounts).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-mono tabular-nums text-zinc-300">
                        {Object.entries(backupPreCheck.tableCounts)
                          .filter(([, count]) => count > 0)
                          .map(([tbl, count]) => (
                            <span
                              key={tbl}
                              className="rounded-lg bg-[#0D0D0F] border border-white/[0.08] px-2 py-1"
                            >
                              {tbl}: {count}
                            </span>
                          ))}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setBackupPreCheck(null)}
                        className="cursor-pointer min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2 text-xs font-semibold text-zinc-200"
                      >
                        {backupPreCheck.status === "incompatible" ? "Dismiss" : "Cancel"}
                      </button>
                      {backupPreCheck.status !== "incompatible" && (
                        <button
                          type="button"
                          disabled={importingBackup}
                          onClick={() => void handleApplyBackupImport()}
                          className={`cursor-pointer min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold text-black disabled:opacity-50 ${
                            backupPreCheck.status === "warning"
                              ? "bg-amber-500 hover:bg-amber-400"
                              : "bg-emerald-500 hover:bg-emerald-400"
                          }`}
                        >
                          {importingBackup
                            ? "Importing..."
                            : backupPreCheck.status === "warning"
                            ? "Proceed & Import"
                            : "Import Backup"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => downloadCsv("all")}
                  className="cursor-pointer sm:col-span-2 w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 py-3 text-xs font-bold text-amber-300 transition active:scale-[0.99]"
                >
                  <Download className="h-4 w-4" />
                  Download Complete Backup Bundle (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("expenses")}
                  className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
                >
                  <span>Expenses + Monthly Matrix</span>
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("cards")}
                  className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
                >
                  <span>Credit Cards Vault</span>
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("modes")}
                  className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
                >
                  <span>Payment Modes</span>
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadCsv("notes")}
                  className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
                >
                  <span>Notes &amp; Vouchers</span>
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
