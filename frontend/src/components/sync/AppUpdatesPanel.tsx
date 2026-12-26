"use client";

import React from "react";
import { Download, Smartphone } from "lucide-react";
import { resolveApiUrl } from "@/lib/api";
import { FINTRACK_CLIENT_VERSION } from "@/lib/version";
import type { AppVersionInfo } from "./syncConfig";

interface AppUpdatesPanelProps {
  appVersion: AppVersionInfo | null;
  hasApkUpdate: boolean;
  apkDownloadingToast: boolean;
  onStartDownload: () => void;
}

export function AppUpdatesPanel({
  appVersion,
  hasApkUpdate,
  apkDownloadingToast,
  onStartDownload,
}: AppUpdatesPanelProps) {
  return (
    <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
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

      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 text-xs leading-relaxed text-zinc-200">
        <strong className="text-emerald-300">Reload vs. APK Install:</strong> Web UI, calculators,
        and Daily Ledger updates apply automatically when you reload the app or PWA. You only need
        to install a new APK when native Android wrapper permissions, plugins, or app version builds
        change.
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
            onClick={onStartDownload}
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
    </div>
  );
}
