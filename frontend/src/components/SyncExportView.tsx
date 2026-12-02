"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  QrCode,
  RefreshCw,
  Server,
  Smartphone,
  Wifi,
} from "lucide-react";
import { db } from "@/lib/db";
import {
  getEffectiveMobileServerUrl,
  getStoredMobileServerUrl,
  getStoredSyncKey,
  isValidLanHostInput,
  normalizeServerUrl,
  resolveApiUrl,
  setStoredMobileServerUrl,
  setStoredSyncKey,
} from "@/lib/api";
import {
  getLastSyncedAt,
  getPendingDirtyCount,
  getSyncClientId,
  syncWithServer,
  type SyncResult,
} from "@/lib/sync";
import { FINTRACK_CLIENT_VERSION } from "@/lib/version";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";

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

export function SyncExportView() {
  const [qrData, setQrData] = useState<QrPayload | null>(null);
  const [hostOverride, setHostOverride] = useState("");
  const [hostError, setHostError] = useState<string | null>(null);
  const [mobileServerUrl, setMobileServerUrl] = useState("");
  const [serverUrlError, setServerUrlError] = useState<string | null>(null);
  const [serverSavedToast, setServerSavedToast] = useState(false);
  const [syncAccessKey, setSyncAccessKey] = useState("");
  const [showSyncKey, setShowSyncKey] = useState(false);
  const [syncKeySavedToast, setSyncKeySavedToast] = useState(false);
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<SyncResult | null>(null);
  const [appVersion, setAppVersion] = useState<AppVersionInfo | null>(null);
  const [apkDownloadingToast, setApkDownloadingToast] = useState(false);
  const guide = useSectionGuide("sync");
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
      const res = await fetch(resolveApiUrl(`/api/sync/qr${query}`));
      if (res.ok) {
        const json: QrPayload = await res.json();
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
      }
    } catch {
      // Offline
    }
    return null;
  }, []);

  const fetchAppVersion = useCallback(async () => {
    try {
      const res = await fetch(resolveApiUrl("/api/app/version"));
      if (res.ok) {
        const json: AppVersionInfo = await res.json();
        setAppVersion(json);
      }
    } catch {
      // Offline
    }
  }, []);

  useEffect(() => {
    const savedHost =
      typeof window !== "undefined" ? localStorage.getItem("fintrack_lan_host") || "" : "";
    setHostOverride(savedHost);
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
    };
  }, [fetchQr, fetchAppVersion, loadMeta]);

  const handleSaveMobileServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = mobileServerUrl.trim();
    if (trimmed && !normalizeServerUrl(trimmed)) {
      setServerUrlError("Enter a valid LAN HTTP URL (e.g. http://192.168.0.105:8000) or HTTPS URL.");
      return;
    }
    setServerUrlError(null);
    const saved = setStoredMobileServerUrl(trimmed);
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
    const activeQr = qrData ?? (await fetchQr(hostOverride || undefined));
    const detected = getDetectedApiUrl(activeQr);
    if (detected) {
      setMobileServerUrl(detected);
    } else {
      setServerUrlError("Unable to reach /api/sync/qr to detect LAN URL.");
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
    const target =
      setStoredMobileServerUrl(trimmed) ||
      getEffectiveMobileServerUrl(qrData?.lan_ip, qrData?.backend_port);
    if (typeof window !== "undefined" && target) {
      window.location.href = target;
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
      const res = await fetch(resolveApiUrl("/api/settings/lan-ip"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lan_ip: cleaned }),
      });
      if (res.ok) {
        const data = await res.json();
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
      } else {
        const errData = await res.json().catch(() => ({}));
        setHostError(errData.detail || "Invalid LAN host override.");
        return;
      }
    } catch {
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
    setSyncing(true);
    const [res] = await Promise.all([syncWithServer(full), fetchAppVersion()]);
    setSyncing(false);
    setLastResult(res);
    await loadMeta();
  };

  const downloadCsv = (dataset: "all" | "expenses" | "cards" | "modes" | "notes") => {
    window.location.href = resolveApiUrl(`/api/export/csv?dataset=${dataset}`);
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Wi-Fi Sync &amp; Backup Export
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Sync local IndexedDB with laptop SQLite over home Wi-Fi or export CSV backups.
          </p>
        </div>
        <GuideToggleButton open={guide.open} onClick={guide.toggle} />
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="How Local Wi-Fi Sync Works"
        items={[
          {
            title: "Phone IndexedDB ⇄ Laptop SQLite",
            desc: "Your phone stores everything offline in IndexedDB (Dexie). Your laptop persists the canonical database in ./data/finance.db with zero cloud servers.",
          },
          {
            title: "Timestamp Conflict Merge",
            desc: "When you tap Sync Now over Wi-Fi, both devices compare updated_at timestamps per record so the newest edit always wins.",
          },
          {
            title: "Persistent LAN QR",
            desc: "Enter your laptop's Wi-Fi IPv4 once if Docker uses a bridge IP—it saves to SQLite so QR pairing survives restarts.",
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
        {/* QR Code Mobile Pairing */}
        <div className="obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full flex flex-col items-center text-center space-y-4">
          <div className="w-full flex items-center justify-between">
            <span className="text-sm font-semibold text-white flex items-center gap-2">
              <QrCode className="h-4 w-4 text-emerald-400" />
              Pair Mobile PWA
              <HelpTip text="Scan with your phone on the same Wi-Fi network and add to Home Screen to run FinTrack completely offline." />
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              <Wifi className="h-3 w-3" /> Same Wi-Fi
            </span>
          </div>

          <div className="mx-auto rounded-2xl bg-[#0D0D0F] border border-white/10 p-4 shadow-inner">
            {qrData?.qr_data_url ? (
              <img
                src={qrData.qr_data_url}
                alt="FinTrack LAN Pairing QR"
                className="h-[200px] w-[200px] rounded-lg mx-auto"
              />
            ) : (
              <div className="h-[200px] w-[200px] flex items-center justify-center text-xs text-zinc-500">
                Connect to backend for QR
              </div>
            )}
          </div>

          {qrData && (
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5">
                <span className="text-xs font-mono text-emerald-400 truncate">
                  {qrData.pair_url}
                </span>
                <button
                  onClick={handleCopy}
                  className="shrink-0 flex items-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1 text-xs text-zinc-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-mono text-zinc-400">
                <span>Web UI :{qrData.frontend_port}</span>
                <span className="truncate">API {qrData.api_url}</span>
              </div>

              {qrData.is_docker_bridge_guess && (
                <p className="text-[11px] text-amber-300/90 text-left bg-amber-500/10 border border-amber-500/25 rounded-xl p-2.5">
                  Docker bridge IP detected ({qrData.lan_ip}). Enter your laptop&apos;s Wi-Fi IPv4
                  below (or set <code className="font-mono">HOST_LAN_IP</code>) so your phone can reach it.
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
                  className="shrink-0 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white"
                >
                  Update QR
                </button>
              </form>
              {hostError && (
                <p className="text-[11px] text-rose-400 text-left">{hostError}</p>
              )}
            </div>
          )}

          <p className="text-xs text-zinc-500 leading-relaxed">
            Scan on your phone camera, open in Chrome/Safari, and tap{" "}
            <strong className="text-zinc-300">Add to Home Screen</strong> to install the offline PWA.
          </p>

          {/* Configurable Mobile Server URL (useful inside Capacitor APK when laptop LAN IP changes) */}
          <div className="w-full pt-3 border-t border-white/[0.07] text-left space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-amber-400" />
                Mobile Server URL
                <HelpTip text="Overrides the server URL used for Wi-Fi sync from the Android APK or PWA if your laptop's IP or backend port changes, without rebuilding the APK." />
              </span>
              <div className="flex items-center gap-2">
                {serverSavedToast && (
                  <span className="text-[11px] font-semibold text-emerald-400">Saved</span>
                )}
                <button
                  type="button"
                  onClick={handleUseDetectedLanUrl}
                  className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition"
                >
                  Use Detected LAN URL
                </button>
              </div>
            </div>
            <form onSubmit={handleSaveMobileServerUrl} className="flex flex-col sm:flex-row gap-2 min-w-0">
              <input
                type="url"
                value={mobileServerUrl}
                onChange={(e) => {
                  setMobileServerUrl(e.target.value);
                  if (serverUrlError) setServerUrlError(null);
                }}
                placeholder={getDetectedApiUrl(qrData) || "http://192.168.0.105:8000"}
                className="flex-1 min-w-0 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white font-mono"
              />
              <div className="flex gap-2 shrink-0">
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial min-h-[38px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 px-3 py-2 text-xs font-semibold text-emerald-300"
                >
                  Save URL
                </button>
                <button
                  type="button"
                  onClick={handleOpenMobileServerUrl}
                  title="Reload app from this Server URL"
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-zinc-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open
                </button>
              </div>
            </form>
            {serverUrlError && (
              <p className="text-[11px] text-rose-400">{serverUrlError}</p>
            )}
          </div>

          {/* Optional Sync Access Key (X-FinTrack-Sync-Key) */}
          <div className="w-full pt-3 border-t border-white/[0.07] text-left space-y-2">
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
            <form onSubmit={handleSaveSyncKey} className="flex flex-col sm:flex-row gap-2 min-w-0">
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
                  {showSyncKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <button
                type="submit"
                className="shrink-0 min-h-[38px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3.5 py-2 text-xs font-semibold text-zinc-200"
              >
                Save Key
              </button>
            </form>
          </div>
        </div>

        {/* Bidirectional Sync Status & Export */}
        <div className="lg:col-span-7 min-w-0 max-w-full space-y-5">
          <div className="obsidian-card rounded-2xl p-4 sm:p-6 min-w-0 max-w-full space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-400" />
                  Bidirectional Timestamp Sync
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Compares <code className="font-mono text-zinc-300">updated_at</code> across Mobile IndexedDB and Laptop SQLite
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                <Smartphone className="h-4 w-4 text-emerald-400" />
                <span>⇄</span>
                <Laptop className="h-4 w-4 text-amber-400" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-zinc-500">Pending Local Edits</div>
                <div className="text-lg font-bold font-mono text-amber-400 mt-0.5">
                  {meta.pending}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-zinc-500">Expenses / Months</div>
                <div className="text-lg font-bold font-mono text-white mt-0.5">
                  {meta.expenses} <span className="text-xs text-zinc-500">/ {meta.monthly}</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3 col-span-2 sm:col-span-1">
                <div className="text-zinc-500">Cards · Modes · Notes · Tags</div>
                <div className="text-lg font-bold font-mono text-emerald-400 mt-0.5">
                  {meta.cards} · {meta.modes} · {meta.notes} · {meta.tags}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
              <div className="text-xs text-zinc-400 space-y-0.5">
                <div>
                  Last Sync: <span className="text-zinc-200 font-medium">{meta.lastSyncedAt}</span>
                </div>
                <div className="font-mono text-[11px] text-zinc-500 truncate max-w-[260px]">
                  Device ID: {meta.clientId}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleManualSync(false)}
                  disabled={syncing}
                  className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
                  {syncing ? "Syncing..." : "Sync Now"}
                </motion.button>
                <button
                  onClick={() => handleManualSync(true)}
                  disabled={syncing}
                  className="w-full sm:w-auto min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 font-semibold text-xs px-4 py-2.5 transition"
                >
                  Full Reconcile
                </button>
              </div>
            </div>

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
                    {lastResult.stats.inserted + lastResult.stats.updated_from_client}, server-newer{" "}
                    {lastResult.stats.kept_server}) · Pulled {lastResult.stats.pulled_total} records.
                  </span>
                ) : (
                  <span>Sync failed: {lastResult.error}</span>
                )}
              </div>
            )}
          </div>

          {/* Client & Android APK Wi-Fi OTA Update */}
          <div className="obsidian-card rounded-2xl p-4 sm:p-6 min-w-0 max-w-full space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-emerald-400" />
                  Client &amp; App Version
                  <HelpTip text="Checks the laptop server for a newer Android APK build and installs it directly over Wi-Fi without needing external apps." />
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Direct Wi-Fi APK distribution from your laptop Docker server
                </p>
              </div>
              {appVersion && appVersion.latest_version !== FINTRACK_CLIENT_VERSION ? (
                <span className="self-start sm:self-auto rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  Update Available (v{appVersion.latest_version})
                </span>
              ) : (
                <span className="self-start sm:self-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  v{FINTRACK_CLIENT_VERSION}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-zinc-500">Running Client</div>
                <div className="text-base font-bold font-mono text-white mt-0.5">
                  v{FINTRACK_CLIENT_VERSION}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-zinc-500">Server Latest APK</div>
                <div className="text-base font-bold font-mono text-emerald-400 mt-0.5">
                  {appVersion ? `v${appVersion.latest_version}` : "Offline"}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3 col-span-2 sm:col-span-1">
                <div className="text-zinc-500">APK Build Size</div>
                <div className="text-sm font-mono font-semibold text-zinc-200 mt-0.5">
                  {appVersion?.apk_available
                    ? `${(appVersion.apk_size_bytes / (1024 * 1024)).toFixed(2)} MB`
                    : "Not built"}
                </div>
              </div>
            </div>

            {appVersion?.apk_updated_at && (
              <div className="text-[11px] text-zinc-500 font-mono">
                Server APK built: {new Date(appVersion.apk_updated_at).toLocaleString()}
              </div>
            )}

            {appVersion?.apk_available && (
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
                    appVersion.latest_version !== FINTRACK_CLIENT_VERSION
                      ? "bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg shadow-emerald-500/20"
                      : "bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300"
                  }`}
                >
                  <Download className="h-4 w-4" />
                  {appVersion.latest_version !== FINTRACK_CLIENT_VERSION
                    ? `Update App APK (v${appVersion.latest_version})`
                    : `Update / Download App APK (v${appVersion.latest_version})`}
                </a>
                {apkDownloadingToast && (
                  <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs font-medium text-emerald-300 text-center">
                    Downloading APK over Wi-Fi...
                  </div>
                )}
              </div>
            )}
          </div>

          {/* One-Click CSV Backup Export */}
          <div className="obsidian-card rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Download className="h-4 w-4 text-amber-400" />
                One-Click CSV Backup Export
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Export live SQLite snapshots directly to CSV for Excel or cold backup
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => downloadCsv("all")}
                className="sm:col-span-2 w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 py-3 text-xs font-bold text-amber-300 transition active:scale-[0.99]"
              >
                <Download className="h-4 w-4" />
                Download Complete Backup Bundle (.csv)
              </button>
              <button
                onClick={() => downloadCsv("expenses")}
                className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-zinc-200"
              >
                <span>Expenses + Monthly Matrix</span>
                <Download className="h-3.5 w-3.5 text-zinc-400" />
              </button>
              <button
                onClick={() => downloadCsv("cards")}
                className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-zinc-200"
              >
                <span>Credit Cards Vault</span>
                <Download className="h-3.5 w-3.5 text-zinc-400" />
              </button>
              <button
                onClick={() => downloadCsv("modes")}
                className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-zinc-200"
              >
                <span>Payment Modes</span>
                <Download className="h-3.5 w-3.5 text-zinc-400" />
              </button>
              <button
                onClick={() => downloadCsv("notes")}
                className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-zinc-200"
              >
                <span>Notes & Vouchers</span>
                <Download className="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
