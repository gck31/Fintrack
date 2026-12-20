package com.fintrack.app;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private long activeApkDownloadId = -1L;
    private boolean receiverRegistered = false;

    private final BroadcastReceiver downloadCompleteReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
            if (completedId == -1L || completedId != activeApkDownloadId) {
                return;
            }
            activeApkDownloadId = -1L;

            DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) return;

            DownloadManager.Query query = new DownloadManager.Query().setFilterById(completedId);
            try (Cursor cursor = dm.query(query)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                    if (statusIdx >= 0 && cursor.getInt(statusIdx) != DownloadManager.STATUS_SUCCESSFUL) {
                        Toast.makeText(context, "APK download failed", Toast.LENGTH_SHORT).show();
                        return;
                    }

                    Uri installUri = dm.getUriForDownloadedFile(completedId);
                    if (installUri == null) {
                        int localUriIdx = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
                        if (localUriIdx >= 0) {
                            String localUri = cursor.getString(localUriIdx);
                            if (localUri != null) {
                                File file = new File(Uri.parse(localUri).getPath());
                                installUri = FileProvider.getUriForFile(
                                    context,
                                    context.getPackageName() + ".fileprovider",
                                    file
                                );
                            }
                        }
                    }

                    if (installUri != null) {
                        Intent installIntent = new Intent(Intent.ACTION_VIEW);
                        installIntent.setDataAndType(installUri, "application/vnd.android.package-archive");
                        installIntent.addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION
                        );
                        context.startActivity(installIntent);
                    }
                }
            } catch (Exception e) {
                Toast.makeText(context, "Unable to open APK installer", Toast.LENGTH_SHORT).show();
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ArthaAppIconPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        ContextCompat.registerReceiver(
            this,
            downloadCompleteReceiver,
            new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            ContextCompat.RECEIVER_EXPORTED
        );
        receiverRegistered = true;

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.addJavascriptInterface(new BackupJsBridge(), "FinTrackBackup");
            webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
                String lowerUrl = url != null ? url.toLowerCase(Locale.ROOT) : "";
                if (url == null || !(lowerUrl.startsWith("http://") || lowerUrl.startsWith("https://"))) {
                    Toast.makeText(this, "This file can't be downloaded directly", Toast.LENGTH_SHORT).show();
                    return;
                }

                boolean isApk =
                    url.contains("/api/app/apk") || lowerUrl.endsWith(".apk") ||
                    (mimeType != null && mimeType.contains("android.package-archive"));

                String guessedName = URLUtil.guessFileName(
                    url,
                    contentDisposition,
                    isApk ? "application/vnd.android.package-archive" : mimeType
                );
                if (isApk && !guessedName.toLowerCase(Locale.ROOT).endsWith(".apk")) {
                    guessedName = "FinTrack-update.apk";
                }

                DownloadManager.Request request;
                try {
                    request = new DownloadManager.Request(Uri.parse(url));
                } catch (IllegalArgumentException e) {
                    Toast.makeText(this, "Unsupported download URL", Toast.LENGTH_SHORT).show();
                    return;
                }
                request.setMimeType(isApk ? "application/vnd.android.package-archive" : mimeType);
                String cookies = CookieManager.getInstance().getCookie(url);
                if (cookies != null) {
                    request.addRequestHeader("Cookie", cookies);
                }
                if (userAgent != null) {
                    request.addRequestHeader("User-Agent", userAgent);
                }
                request.setTitle(guessedName);
                request.setDescription(isApk ? "Downloading FinTrack APK over Wi-Fi..." : "Downloading file...");
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, guessedName);

                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    long downloadId = dm.enqueue(request);
                    if (isApk) {
                        if (isPrivateLanApkUrl(url)) {
                            activeApkDownloadId = downloadId;
                            Toast.makeText(this, "Downloading APK over Wi-Fi...", Toast.LENGTH_SHORT).show();
                        } else {
                            activeApkDownloadId = -1L;
                            Toast.makeText(
                                this,
                                "APK saved to Downloads (auto-install restricted to private LAN)",
                                Toast.LENGTH_SHORT
                            ).show();
                        }
                    }
                }
            });
        }
    }

    private static boolean isPrivateLanApkUrl(String url) {
        if (url == null) {
            return false;
        }
        String host = Uri.parse(url).getHost();
        if (host == null || host.isEmpty()) {
            return false;
        }
        String h = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(h) || "127.0.0.1".equals(h)) {
            return true;
        }
        String[] parts = h.split("\\.");
        if (parts.length != 4) {
            return false;
        }
        int[] octets = new int[4];
        for (int i = 0; i < 4; i++) {
            if (parts[i].isEmpty() || parts[i].length() > 3) {
                return false;
            }
            for (int j = 0; j < parts[i].length(); j++) {
                if (!Character.isDigit(parts[i].charAt(j))) {
                    return false;
                }
            }
            int val = Integer.parseInt(parts[i]);
            if (val < 0 || val > 255) {
                return false;
            }
            octets[i] = val;
        }
        if (octets[0] == 10) {
            return true;
        }
        if (octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31) {
            return true;
        }
        if (octets[0] == 192 && octets[1] == 168) {
            return true;
        }
        // Tailscale CGNAT (100.64.0.0/10), matching frontend/src/lib/api.ts
        return octets[0] == 100 && octets[1] >= 64 && octets[1] <= 127;
    }

    private final class BackupJsBridge {
        @JavascriptInterface
        public boolean saveAndShareJson(String filename, String jsonContent) {
            if (jsonContent == null) {
                return false;
            }
            String safeName = filename != null ? filename.replaceAll("[^A-Za-z0-9._-]", "_") : "fintrack_snapshot.json";
            while (safeName.contains("..")) {
                safeName = safeName.replace("..", "_");
            }
            if (safeName.isEmpty() || safeName.startsWith(".")) {
                safeName = "fintrack_snapshot.json";
            }
            if (!safeName.toLowerCase(Locale.ROOT).endsWith(".json")) {
                safeName = safeName + ".json";
            }

            try {
                File outFile = new File(getCacheDir(), safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                    fos.write(jsonContent.getBytes(StandardCharsets.UTF_8));
                }

                final String shareName = safeName;
                runOnUiThread(() -> {
                    try {
                        Uri contentUri = FileProvider.getUriForFile(
                            MainActivity.this,
                            getPackageName() + ".fileprovider",
                            outFile
                        );
                        Intent shareIntent = new Intent(Intent.ACTION_SEND);
                        shareIntent.setType("application/json");
                        shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                        shareIntent.putExtra(Intent.EXTRA_SUBJECT, shareName);
                        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(shareIntent, "Export FinTrack JSON Snapshot"));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Unable to open share sheet for backup", Toast.LENGTH_SHORT).show();
                    }
                });
                return true;
            } catch (Exception e) {
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this, "Failed to save JSON backup", Toast.LENGTH_SHORT).show()
                );
                return false;
            }
        }
    }

    @Override
    public void onDestroy() {
        if (receiverRegistered) {
            try {
                unregisterReceiver(downloadCompleteReceiver);
            } catch (IllegalArgumentException ignored) {
                // Already unregistered
            }
            receiverRegistered = false;
        }
        super.onDestroy();
    }
}
