"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { AnimatePresence, motion } from "framer-motion";
import {
  DEFAULT_OPENROUTER_MODEL,
  fetchOpenRouterFreeModels,
  getCachedFreeModels,
  testOpenRouterConnection,
  useAiConfig,
  type OpenRouterModelOption,
} from "@/lib/aiAdvisor";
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
import { isAndroidNativeIconSyncSupported, syncNativePersonaIcon } from "@/lib/arthaAppIcon";
import { ARTHA_PERSONAS } from "@/lib/arthaMascotEngine";
import { useBackLayer } from "@/lib/backStack";
import {
  applyBackupSnapshotToDexie,
  buildJsonBackupSnapshot,
  preCheckBackupJson,
  type BackupPreCheckResult,
} from "@/lib/backup";
import { db } from "@/lib/db";
import {
  getLastSyncedAt,
  getPendingDirtyCount,
  getSyncClientId,
  pullLaptopToPhone,
  pushPhoneToLaptop,
  syncWithServer,
  type SyncResult,
} from "@/lib/sync";
import { FINTRACK_CLIENT_VERSION } from "@/lib/version";
import { useArthaPersona } from "./ArthaMascot";
import { GuideToggleButton, useSectionGuide } from "./HelpUI";
import { AiAdvisorSettingsPanel } from "./sync/AiAdvisorSettingsPanel";
import { AppUpdatesPanel } from "./sync/AppUpdatesPanel";
import { BackupsRestorePanel } from "./sync/BackupsRestorePanel";
import { MascotPersonaPanel } from "./sync/MascotPersonaPanel";
import { SyncModePanel } from "./sync/SyncModePanel";
import { VisualStepsDrawer } from "./sync/VisualStepsDrawer";
import {
  MODE_ORDER,
  MODE_TABS,
  extractUrlPort,
  getDetectedApiUrl,
  isInteractiveTarget,
  triggerHaptic,
  type AppVersionInfo,
  type QrPayload,
  type SyncDirectionMode,
  type SyncMetaSummary,
  type SyncMode,
} from "./sync/syncConfig";

export function SyncExportView() {
  const [activeMode, setActiveMode] = useState<SyncMode>("sync");
  const [swipeDir, setSwipeDir] = useState<1 | -1>(1);
  const { persona: arthaPersona, setPersona: setArthaPersona } = useArthaPersona();
  const [isAndroidNative, setIsAndroidNative] = useState(false);
  const [launcherIconToast, setLauncherIconToast] = useState<string | null>(null);
  const launcherIconTimerRef = useRef<number | null>(null);

  // Single unified guide toggle in header (eliminates double SectionGuide + VisualStepsDrawer chrome)
  const guide = useSectionGuide("sync");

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

  // Collapsible Connection Setup & nested panels inside Sync mode
  const [connectionSetupOpen, setConnectionSetupOpen] = useState(false);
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

  const swipeStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  // Priority LIFO backStack registration for collapsible setup drawers (sheets register in child panels)
  useBackLayer(showQrPanel, () => setShowQrPanel(false), "sync-qr-panel", 16);
  useBackLayer(showSyncKeyPanel, () => setShowSyncKeyPanel(false), "sync-key-panel", 16);
  useBackLayer(showAdvancedSync, () => setShowAdvancedSync(false), "sync-advanced-panel", 16);
  useBackLayer(
    connectionSetupOpen,
    () => setConnectionSetupOpen(false),
    "sync-connection-setup",
    12
  );
  useBackLayer(guide.open, guide.dismiss, "sync-guide", 10);

  const [meta, setMeta] = useState<SyncMetaSummary>({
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
    const dy = Math.abs(e.changedTouches[0].clientY - start.y);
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

  const handleSelectPersona = (personaId: typeof arthaPersona) => {
    setArthaPersona(personaId);
    const opt = ARTHA_PERSONAS.find((p) => p.id === personaId);
    void syncNativePersonaIcon(personaId).then((res) => {
      if (res.ok && opt) {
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
  };

  const hasApkUpdate = Boolean(appVersion && appVersion.latest_version !== FINTRACK_CLIENT_VERSION);

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* Header with single calm guide trigger */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white">
            Sync &amp; Settings
          </h1>
          <p className="hidden lg:block text-xs text-zinc-400 mt-1">
            Calm local-first sync with laptop SQLite, OpenRouter AI Advisor, Wi-Fi APK updates, and backups.
          </p>
        </div>
        <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
      </div>

      {/* Single contextual guide synced to active mode (zero duplicate guidance chrome) */}
      <VisualStepsDrawer
        mode={activeMode}
        open={guide.open}
        onToggle={guide.toggle}
        showTrigger={false}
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
            >
              <SyncModePanel
                meta={meta}
                syncing={syncing}
                syncDirection={syncDirection}
                onChangeDirection={setSyncDirection}
                confirmForceSync={confirmForceSync}
                onSetConfirmForceSync={setConfirmForceSync}
                onManualSync={(full) => void handleManualSync(full)}
                onConfirmedForceSync={(mode) => void handleConfirmedForceSync(mode)}
                lastResult={lastResult}
                connectionSetupOpen={connectionSetupOpen}
                onToggleConnectionSetup={() => setConnectionSetupOpen((v) => !v)}
                showQrPanel={showQrPanel}
                onToggleQrPanel={() => setShowQrPanel((v) => !v)}
                showSyncKeyPanel={showSyncKeyPanel}
                onToggleSyncKeyPanel={() => setShowSyncKeyPanel((v) => !v)}
                showAdvancedSync={showAdvancedSync}
                onToggleAdvancedSync={() => setShowAdvancedSync((v) => !v)}
                qrData={qrData}
                hostOverride={hostOverride}
                onChangeHostOverride={setHostOverride}
                hostError={hostError}
                onClearHostError={() => setHostError(null)}
                onApplyHost={(e) => void handleApplyHost(e)}
                copied={copied}
                onCopyPairUrl={() => void handleCopy()}
                mobileServerUrl={mobileServerUrl}
                onChangeMobileServerUrl={setMobileServerUrl}
                serverUrlError={serverUrlError}
                onClearServerUrlError={() => setServerUrlError(null)}
                serverSavedToast={serverSavedToast}
                onSaveMobileServerUrl={handleSaveMobileServerUrl}
                onUseDetectedLanUrl={() => void handleUseDetectedLanUrl()}
                scanningServer={scanningServer}
                onScanWifiServer={() => void handleScanWifiServer()}
                testingServer={testingServer}
                onTestServerHealth={() => void handleTestServerHealth()}
                onOpenMobileServerUrl={handleOpenMobileServerUrl}
                serverTestResult={serverTestResult}
                scanStatusNotice={scanStatusNotice}
                portMismatchHint={portMismatchHint}
                syncAccessKey={syncAccessKey}
                onChangeSyncAccessKey={setSyncAccessKey}
                showSyncKey={showSyncKey}
                onToggleShowSyncKey={() => setShowSyncKey((v) => !v)}
                syncKeySavedToast={syncKeySavedToast}
                onSaveSyncKey={handleSaveSyncKey}
              />
            </motion.div>
          )}

          {activeMode === "ai" && (
            <motion.div
              key="mode-ai"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <AiAdvisorSettingsPanel
                aiConfig={aiConfig}
                updateAiConfig={updateAiConfig}
                aiKeyInput={aiKeyInput}
                onChangeAiKeyInput={setAiKeyInput}
                showAiKey={showAiKey}
                onToggleShowAiKey={() => setShowAiKey((v) => !v)}
                aiKeySavedToast={aiKeySavedToast}
                onSaveAiKey={handleSaveAiKey}
                customModelInput={customModelInput}
                onChangeCustomModelInput={setCustomModelInput}
                onApplyCustomModel={handleApplyCustomModel}
                freeModels={freeModels}
                refreshingModels={refreshingModels}
                onRefreshFreeModels={() => void handleRefreshFreeModels()}
                modelsSourceNotice={modelsSourceNotice}
                testingAi={testingAi}
                testingAiSeconds={testingAiSeconds}
                onTestAiConnection={() => void handleTestAiConnection()}
                aiTestResult={aiTestResult}
                onClearTestResult={() => setAiTestResult(null)}
              />
            </motion.div>
          )}

          {activeMode === "mascot" && (
            <motion.div
              key="mode-mascot"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <MascotPersonaPanel
                arthaPersona={arthaPersona}
                onSelectPersona={handleSelectPersona}
                isAndroidNative={isAndroidNative}
                launcherIconToast={launcherIconToast}
              />
            </motion.div>
          )}

          {activeMode === "app" && (
            <motion.div
              key="mode-app"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <AppUpdatesPanel
                appVersion={appVersion}
                hasApkUpdate={hasApkUpdate}
                apkDownloadingToast={apkDownloadingToast}
                onStartDownload={() => {
                  setApkDownloadingToast(true);
                  setTimeout(() => setApkDownloadingToast(false), 4000);
                }}
              />
            </motion.div>
          )}

          {activeMode === "backups" && (
            <motion.div
              key="mode-backups"
              initial={{ opacity: 0, x: swipeDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: swipeDir * -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <BackupsRestorePanel
                backupInputRef={backupInputRef}
                exportingJson={exportingJson}
                onExportJsonSnapshot={() => void handleExportJsonSnapshot()}
                onSelectBackupFile={(e) => void handleSelectBackupFile(e)}
                backupPreCheck={backupPreCheck}
                onDismissPreCheck={() => setBackupPreCheck(null)}
                importingBackup={importingBackup}
                onApplyBackupImport={() => void handleApplyBackupImport()}
                backupNotice={backupNotice}
                onDownloadCsv={downloadCsv}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
