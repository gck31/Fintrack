"use client";

import React from "react";
import {
  AlertTriangle,
  Download,
  FileJson,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import { BACKUP_SCHEMA_VERSION, type BackupPreCheckResult } from "@/lib/backup";
import { BottomSheet } from "../BottomSheet";

interface BackupsRestorePanelProps {
  backupInputRef: React.RefObject<HTMLInputElement | null>;
  exportingJson: boolean;
  onExportJsonSnapshot: () => void;
  onSelectBackupFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  backupPreCheck: BackupPreCheckResult | null;
  onDismissPreCheck: () => void;
  importingBackup: boolean;
  onApplyBackupImport: () => void;
  backupNotice: { text: string; tone: "emerald" | "rose" } | null;
  onDownloadCsv: (dataset: "all" | "expenses" | "cards" | "modes" | "notes") => void;
}

export function BackupsRestorePanel({
  backupInputRef,
  exportingJson,
  onExportJsonSnapshot,
  onSelectBackupFile,
  backupPreCheck,
  onDismissPreCheck,
  importingBackup,
  onApplyBackupImport,
  backupNotice,
  onDownloadCsv,
}: BackupsRestorePanelProps) {
  useBackLayer(
    Boolean(backupPreCheck),
    onDismissPreCheck,
    "backup-precheck-sheet",
    28
  );

  return (
    <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
      <div>
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Download className="h-4 w-4 text-amber-400" />
          <span>Backups &amp; Schema-Validated Restore</span>
        </h2>
        <p className="text-xs text-zinc-400 mt-0.5">
          Export live SQLite CSVs or portable local JSON snapshots with compatibility pre-check
        </p>
      </div>

      {/* JSON Snapshot Export + Import Pre-Check */}
      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <FileJson className="h-4 w-4 text-emerald-400" />
            <span>Portable JSON Snapshot (Schema v{BACKUP_SCHEMA_VERSION})</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Includes all local Dexie tables, schema version, and row counts.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={exportingJson}
            onClick={onExportJsonSnapshot}
            className="cursor-pointer min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-4 py-2.5 text-xs font-bold text-emerald-300 transition disabled:opacity-50"
          >
            <FileJson className="h-4 w-4" />
            <span>{exportingJson ? "Exporting..." : "Export JSON Snapshot"}</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={onSelectBackupFile}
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
      </div>

      {/* CSV Exports */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onDownloadCsv("all")}
          className="cursor-pointer sm:col-span-2 w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 py-3 text-xs font-bold text-amber-300 transition active:scale-[0.99]"
        >
          <Download className="h-4 w-4" />
          Download Complete Backup Bundle (.csv)
        </button>
        <button
          type="button"
          onClick={() => onDownloadCsv("expenses")}
          className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
        >
          <span>Expenses + Monthly Matrix</span>
          <Download className="h-3.5 w-3.5 text-zinc-400" />
        </button>
        <button
          type="button"
          onClick={() => onDownloadCsv("cards")}
          className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
        >
          <span>Credit Cards Vault</span>
          <Download className="h-3.5 w-3.5 text-zinc-400" />
        </button>
        <button
          type="button"
          onClick={() => onDownloadCsv("modes")}
          className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
        >
          <span>Payment Modes</span>
          <Download className="h-3.5 w-3.5 text-zinc-400" />
        </button>
        <button
          type="button"
          onClick={() => onDownloadCsv("notes")}
          className="cursor-pointer min-h-[44px] flex items-center justify-between rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.08] px-4 py-3 text-xs font-medium text-zinc-200 transition"
        >
          <span>Notes &amp; Vouchers</span>
          <Download className="h-3.5 w-3.5 text-zinc-400" />
        </button>
      </div>

      {/* Portaled BottomSheet for Backup Pre-Check */}
      <BottomSheet
        open={Boolean(backupPreCheck)}
        onClose={onDismissPreCheck}
        maxWidthClass="max-w-lg"
        ariaLabel="Backup compatibility pre-check"
      >
        {backupPreCheck && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
                  Backup Pre-Check
                </span>
                <h3 className="text-sm font-bold text-white truncate mt-0.5">
                  {backupPreCheck.fileName}
                </h3>
                <div className="text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
                  Schema:{" "}
                  {backupPreCheck.schemaVersion !== null
                    ? `v${backupPreCheck.schemaVersion}`
                    : "Unknown"}{" "}
                  · App: {backupPreCheck.appVersion ?? "Unknown"} · {backupPreCheck.totalRecords}{" "}
                  records
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissPreCheck}
                aria-label="Close backup pre-check"
                className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              {backupPreCheck.status === "compatible" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Compatible
                </span>
              ) : backupPreCheck.status === "warning" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 px-3 py-1 text-[11px] font-bold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Version / Schema Warning
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/35 px-3 py-1 text-[11px] font-bold text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Incompatible
                </span>
              )}
            </div>

            {backupPreCheck.errors.length > 0 && (
              <ul className="space-y-1 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3 list-disc list-inside">
                {backupPreCheck.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}

            {backupPreCheck.warnings.length > 0 && (
              <ul className="space-y-1 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 list-disc list-inside">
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

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onDismissPreCheck}
                className="cursor-pointer flex-1 min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2 text-xs font-semibold text-zinc-200"
              >
                {backupPreCheck.status === "incompatible" ? "Dismiss" : "Cancel"}
              </button>
              {backupPreCheck.status !== "incompatible" && (
                <button
                  type="button"
                  disabled={importingBackup}
                  onClick={onApplyBackupImport}
                  className={`cursor-pointer flex-1 min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold text-black disabled:opacity-50 ${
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
      </BottomSheet>
    </div>
  );
}
