"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  QrCode,
  RefreshCw,
  Server,
  SlidersHorizontal,
  Smartphone,
  Wifi,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type { SyncResult } from "@/lib/sync";
import { BottomSheet } from "../BottomSheet";
import { HelpTip } from "../HelpUI";
import {
  getDetectedApiUrl,
  triggerHaptic,
  type QrPayload,
  type SyncDirectionMode,
  type SyncMetaSummary,
} from "./syncConfig";

interface SyncModePanelProps {
  meta: SyncMetaSummary;
  syncing: boolean;
  syncDirection: SyncDirectionMode;
  onChangeDirection: (dir: SyncDirectionMode) => void;
  confirmForceSync: "pull_laptop" | "push_phone" | null;
  onSetConfirmForceSync: (mode: "pull_laptop" | "push_phone" | null) => void;
  onManualSync: (full?: boolean) => void;
  onConfirmedForceSync: (mode: "pull_laptop" | "push_phone") => void;
  lastResult: SyncResult | null;
  connectionSetupOpen: boolean;
  onToggleConnectionSetup: () => void;
  showQrPanel: boolean;
  onToggleQrPanel: () => void;
  showSyncKeyPanel: boolean;
  onToggleSyncKeyPanel: () => void;
  showAdvancedSync: boolean;
  onToggleAdvancedSync: () => void;
  qrData: QrPayload | null;
  hostOverride: string;
  onChangeHostOverride: (val: string) => void;
  hostError: string | null;
  onClearHostError: () => void;
  onApplyHost: (e: React.FormEvent) => void;
  copied: boolean;
  onCopyPairUrl: () => void;
  mobileServerUrl: string;
  onChangeMobileServerUrl: (val: string) => void;
  serverUrlError: string | null;
  onClearServerUrlError: () => void;
  serverSavedToast: boolean;
  onSaveMobileServerUrl: (e: React.FormEvent) => void;
  onUseDetectedLanUrl: () => void;
  scanningServer: boolean;
  onScanWifiServer: () => void;
  testingServer: boolean;
  onTestServerHealth: () => void;
  onOpenMobileServerUrl: () => void;
  serverTestResult: { ok: boolean; message: string } | null;
  scanStatusNotice: { text: string; tone: "emerald" | "amber" } | null;
  portMismatchHint: { savedPort: string; detectedPort: string } | null;
  syncAccessKey: string;
  onChangeSyncAccessKey: (val: string) => void;
  showSyncKey: boolean;
  onToggleShowSyncKey: () => void;
  syncKeySavedToast: boolean;
  onSaveSyncKey: (e: React.FormEvent) => void;
}

export function SyncModePanel({
  meta,
  syncing,
  syncDirection,
  onChangeDirection,
  confirmForceSync,
  onSetConfirmForceSync,
  onManualSync,
  onConfirmedForceSync,
  lastResult,
  connectionSetupOpen,
  onToggleConnectionSetup,
  showQrPanel,
  onToggleQrPanel,
  showSyncKeyPanel,
  onToggleSyncKeyPanel,
  showAdvancedSync,
  onToggleAdvancedSync,
  qrData,
  hostOverride,
  onChangeHostOverride,
  hostError,
  onClearHostError,
  onApplyHost,
  copied,
  onCopyPairUrl,
  mobileServerUrl,
  onChangeMobileServerUrl,
  serverUrlError,
  onClearServerUrlError,
  serverSavedToast,
  onSaveMobileServerUrl,
  onUseDetectedLanUrl,
  scanningServer,
  onScanWifiServer,
  testingServer,
  onTestServerHealth,
  onOpenMobileServerUrl,
  serverTestResult,
  scanStatusNotice,
  portMismatchHint,
  syncAccessKey,
  onChangeSyncAccessKey,
  showSyncKey,
  onToggleShowSyncKey,
  syncKeySavedToast,
  onSaveSyncKey,
}: SyncModePanelProps) {
  useBackLayer(
    Boolean(confirmForceSync),
    () => onSetConfirmForceSync(null),
    "confirm-force-sync-sheet",
    28
  );

  return (
    <div className="space-y-4">
      {/* Above-the-fold Primary Focus: Sync Status + Sync Mode + Sync Now CTA */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-400" />
              <span>Local-First Sync</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Syncs phone IndexedDB with laptop SQLite over Wi-Fi / Tailscale
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
            <Smartphone className="h-4 w-4 text-emerald-400" />
            <span>⇄</span>
            <Laptop className="h-4 w-4 text-amber-400" />
          </div>
        </div>

        {/* Status Snapshot */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
            <div className="text-zinc-500">Pending Edits</div>
            <div
              className={`text-xl font-bold font-mono mt-0.5 tabular-nums ${
                meta.pending > 0 ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              {meta.pending}
            </div>
          </div>
          <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5 min-w-0">
            <div className="text-zinc-500">Last Sync</div>
            <div className="text-xs sm:text-sm font-semibold tabular-nums text-zinc-100 mt-1 truncate">
              {meta.lastSyncedAt}
            </div>
            <div className="font-mono tabular-nums text-[10px] text-zinc-500 truncate mt-0.5">
              Device: {meta.clientId}
            </div>
          </div>
        </div>

        {/* Primary Action CTA */}
        <div className="space-y-3">
          {syncDirection === "bidirectional" ? (
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => onManualSync(false)}
              disabled={syncing}
              className="cursor-pointer w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm px-6 py-2.5 shadow-lg shadow-emerald-500/15 transition disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Sync Now"}</span>
            </motion.button>
          ) : (
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                triggerHaptic(10);
                onSetConfirmForceSync(syncDirection);
              }}
              disabled={syncing}
              className="cursor-pointer w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm px-6 py-2.5 transition disabled:opacity-50"
            >
              {syncDirection === "pull_laptop" ? (
                <ArrowDownToLine className="h-4 w-4" />
              ) : (
                <ArrowUpFromLine className="h-4 w-4" />
              )}
              <span>
                {syncing
                  ? "Working..."
                  : syncDirection === "pull_laptop"
                  ? "Pull Laptop → Phone"
                  : "Push Phone → Laptop"}
              </span>
            </motion.button>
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
                <span className="tabular-nums">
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

        {/* Sync Mode Selector */}
        <div className="space-y-2 pt-1 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Sync Mode
            </span>
            <span className="text-[11px] text-zinc-500">
              {syncDirection === "bidirectional"
                ? "Newest timestamp wins"
                : syncDirection === "pull_laptop"
                ? "Overrides phone IndexedDB"
                : "Overrides laptop SQLite"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-1.5">
            {(
              [
                { id: "bidirectional" as const, label: "Bidirectional", icon: RefreshCw },
                { id: "pull_laptop" as const, label: "Pull Laptop → Phone", icon: ArrowDownToLine },
                { id: "push_phone" as const, label: "Push Phone → Laptop", icon: ArrowUpFromLine },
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
                    onChangeDirection(opt.id);
                    onSetConfirmForceSync(null);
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
                  <strong>One-Way Pull (Override Local):</strong> Replaces all local phone records
                  with laptop SQLite.{" "}
                  <span className="font-mono tabular-nums font-bold">{meta.pending}</span> pending
                  local edit{meta.pending === 1 ? "" : "s"} will be discarded.
                </span>
              ) : (
                <span>
                  <strong>One-Way Push (Override Server):</strong> Pushes all active local phone
                  records to laptop SQLite and soft-deletes server rows absent on this device.
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Expandable Connection Setup Drawer (keeps URL / QR / Sync Key / Reconcile calm below fold) */}
      <div className="obsidian-card rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onToggleConnectionSetup();
          }}
          aria-expanded={connectionSetupOpen}
          className="cursor-pointer w-full min-h-[52px] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Server className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-white">Connection Setup</div>
              <div className="text-[11px] font-mono text-zinc-400 truncate">
                {mobileServerUrl || getDetectedApiUrl(qrData) || "Server URL, QR Code & Sync Key"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {portMismatchHint && (
              <span className="h-2 w-2 rounded-full bg-amber-400" title="Port mismatch detected" />
            )}
            <ChevronDown
              className={`h-4 w-4 text-zinc-400 transition-transform ${
                connectionSetupOpen ? "rotate-180" : ""
              }`}
            />
          </div>
        </button>

        <AnimatePresence initial={false}>
          {connectionSetupOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-white/[0.06]"
            >
              <div className="p-4 sm:p-6 space-y-4">
                {/* Mobile Server URL */}
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white flex items-center gap-1">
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
                        onClick={onUseDetectedLanUrl}
                        className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-[11px] font-medium text-emerald-300 transition"
                      >
                        Use Detected LAN URL
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={onSaveMobileServerUrl}
                    className="flex flex-col sm:flex-row gap-2 min-w-0"
                  >
                    <input
                      type="url"
                      value={mobileServerUrl}
                      onChange={(e) => {
                        onChangeMobileServerUrl(e.target.value);
                        if (serverUrlError) onClearServerUrlError();
                      }}
                      placeholder={getDetectedApiUrl(qrData) || "http://192.168.0.105:8000"}
                      className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/50"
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
                        onClick={onScanWifiServer}
                        disabled={scanningServer}
                        className="cursor-pointer flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-300 transition disabled:opacity-50"
                      >
                        <Wifi className={`h-3.5 w-3.5 ${scanningServer ? "animate-pulse" : ""}`} />
                        <span>{scanningServer ? "Scanning..." : "Scan Wi-Fi Server"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onTestServerHealth}
                        disabled={testingServer}
                        className="cursor-pointer min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-100 transition disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 text-emerald-400 ${
                            testingServer ? "animate-spin" : ""
                          }`}
                        />
                        <span>{testingServer ? "Testing..." : "Test"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenMobileServerUrl}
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
                        <code className="font-mono font-semibold">
                          :{portMismatchHint.detectedPort}
                        </code>{" "}
                        while your saved URL uses{" "}
                        <code className="font-mono font-semibold">
                          :{portMismatchHint.savedPort}
                        </code>
                        . Tap <strong>Use Detected LAN URL</strong> and save to update.
                      </span>
                    </p>
                  )}
                  {serverUrlError && <p className="text-[11px] text-rose-400">{serverUrlError}</p>}
                </div>

                {/* Secondary Setup Toggles */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleQrPanel}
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
                    onClick={onToggleSyncKeyPanel}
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
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                        title="Key saved"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAdvancedSync}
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

                {/* Sub-Panel 1: Pair / QR Code */}
                <AnimatePresence initial={false}>
                  {showQrPanel && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 flex flex-col items-center text-center space-y-4">
                        <div className="w-full flex items-center justify-between">
                          <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                            <QrCode className="h-4 w-4 text-emerald-400" />
                            Pair Mobile PWA
                            <HelpTip text="Scan with your phone on the same Wi-Fi network and add to Home Screen to run Artha completely offline." />
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                            <Wifi className="h-3 w-3" /> Same Wi-Fi
                          </span>
                        </div>

                        <div className="mx-auto rounded-2xl bg-[#16161A] border border-white/10 p-4 shadow-inner">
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
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#16161A] border border-white/10 px-3 py-2">
                              <span className="text-xs font-mono text-emerald-400 truncate">
                                {qrData.pair_url}
                              </span>
                              <button
                                type="button"
                                onClick={onCopyPairUrl}
                                className="cursor-pointer shrink-0 min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-xs text-zinc-200"
                              >
                                {copied ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                {copied ? "Copied" : "Copy"}
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-mono tabular-nums text-zinc-400">
                              <span>Web UI :{qrData.frontend_port}</span>
                              <span className="truncate">API {qrData.api_url}</span>
                            </div>

                            {qrData.is_docker_bridge_guess && (
                              <p className="text-[11px] text-amber-300/90 text-left bg-amber-500/10 border border-amber-500/25 rounded-xl p-2.5">
                                Docker bridge IP detected ({qrData.lan_ip}). Enter your laptop&apos;s
                                Wi-Fi IPv4 below (or set{" "}
                                <code className="font-mono">HOST_LAN_IP</code>) so your phone can
                                reach it.
                              </p>
                            )}

                            <form onSubmit={onApplyHost} className="flex gap-2 pt-1 min-w-0">
                              <input
                                value={hostOverride}
                                onChange={(e) => {
                                  onChangeHostOverride(e.target.value);
                                  if (hostError) onClearHostError();
                                }}
                                placeholder="Override LAN IP (e.g. 192.168.1.42)"
                                className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white font-mono"
                              />
                              <button
                                type="submit"
                                className="cursor-pointer shrink-0 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white"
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

                {/* Sub-Panel 2: Optional Sync Access Key */}
                <AnimatePresence initial={false}>
                  {showSyncKeyPanel && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white flex items-center gap-1">
                            <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
                            Sync Access Key
                            <HelpTip text="Optional passcode sent as X-FinTrack-Sync-Key on /api/sync and /api/bootstrap when FINTRACK_SYNC_TOKEN is configured on the backend." />
                          </span>
                          {syncKeySavedToast && (
                            <span className="text-[11px] font-semibold text-emerald-400">
                              Saved
                            </span>
                          )}
                        </div>
                        <form
                          onSubmit={onSaveSyncKey}
                          className="flex flex-col sm:flex-row gap-2 min-w-0"
                        >
                          <div className="relative flex-1 min-w-0">
                            <input
                              type={showSyncKey ? "text" : "password"}
                              value={syncAccessKey}
                              onChange={(e) => onChangeSyncAccessKey(e.target.value)}
                              placeholder="Optional (leave blank if disabled)"
                              aria-label="Sync Access Key"
                              className="w-full min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 pl-3 pr-11 py-2 text-xs text-white font-mono"
                            />
                            <button
                              type="button"
                              onClick={onToggleShowSyncKey}
                              aria-label={
                                showSyncKey ? "Hide sync access key" : "Show sync access key"
                              }
                              className="cursor-pointer absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
                            >
                              {showSyncKey ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                          <button
                            type="submit"
                            className="cursor-pointer shrink-0 min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-200"
                          >
                            Save Key
                          </button>
                        </form>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Sub-Panel 3: Full Reconcile & Local Database Counts */}
                <AnimatePresence initial={false}>
                  {showAdvancedSync && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-bold text-white">
                              Full Database Reconcile
                            </div>
                            <p className="text-[11px] text-zinc-400 mt-0.5">
                              Re-compares every record across all tables instead of only changes
                              since your last sync.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onManualSync(true)}
                            disabled={syncing}
                            className="cursor-pointer shrink-0 min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-semibold text-xs px-4 py-2 transition disabled:opacity-50"
                          >
                            Run Full Reconcile
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-white/[0.06]">
                          <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
                            <div className="text-zinc-500">Expenses / Months</div>
                            <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                              {meta.expenses}{" "}
                              <span className="text-xs text-zinc-500">/ {meta.monthly}</span>
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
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
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Portaled BottomSheet Confirmation for One-Way Force Sync */}
      <BottomSheet
        open={Boolean(confirmForceSync)}
        onClose={() => onSetConfirmForceSync(null)}
        maxWidthClass="max-w-md"
        ariaLabel="Confirm one-way force sync"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-white">
                {confirmForceSync === "pull_laptop"
                  ? "Pull Laptop → Phone (Override Local)?"
                  : "Push Phone → Laptop (Override Server)?"}
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                {confirmForceSync === "pull_laptop"
                  ? `This will clear local IndexedDB tables and replace them with the current laptop SQLite snapshot. ${meta.pending} pending local edit${meta.pending === 1 ? "" : "s"} will be discarded.`
                  : "This will overwrite laptop SQLite records with this device's active records and soft-delete server entries missing locally."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSetConfirmForceSync(null)}
            aria-label="Close confirmation"
            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => onSetConfirmForceSync(null)}
            className="cursor-pointer flex-1 min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2 text-xs font-semibold text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => confirmForceSync && onConfirmedForceSync(confirmForceSync)}
            className="cursor-pointer flex-1 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-black disabled:opacity-50"
          >
            {confirmForceSync === "pull_laptop"
              ? "Yes, Override Local"
              : "Yes, Override Server"}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
