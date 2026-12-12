---
trigger: always_on
description: "Project-specific learned mistakes and regression guardrails for FinTrack. Never reintroduce these bugs."
---
# Learned Mistakes (FinTrack)

- **Symptom:** Stale PWA UI/assets after updates | **Root Cause:** Service worker cache version not incremented | **Guardrail:** Always bump the cache version in `sw.js` whenever modifying cached frontend assets or routing.
- **Symptom:** Mobile touch targets or back-navigation feel broken on Android | **Root Cause:** Missing Capacitor hardware back-button handler or cramped tap zones | **Guardrail:** Keep interactive controls at least `min-h-[40px]` and verify hardware back-button stack unwinding on nested views.
- **Symptom:** Mobile modals clip behind `AppShell` bottom nav and Android LAN sync fails with `Failed to fetch` | **Root Cause:** Modals inside `z-10` main wrapper were trapped behind the sibling `z-30` `<nav>`, and WebView `fetch()` blocked cleartext LAN HTTP calls | **Guardrail:** Always portal overlay modals to `document.body` at `z-[70]` with `pb-[calc(1.5rem+env(safe-area-inset-bottom))]`, and route all LAN backend API calls through `nativeAwareFetch` / `apiJsonRequest` (`CapacitorHttp`).
- **Symptom:** Android app times out at TCP handshake (`CapacitorHttp` + `WebView fetch`) reaching `192.168.x.x:8100` while Chrome reaches `/api/health` | **Root Cause:** Local Wi-Fi router band/client isolation, ColorOS dual-radio (`5G` + `Wi-Fi`) app socket routing, and Windows `Public` Wi-Fi + WSL2 `wslrelay.exe` port forwarding drop third-party app LAN sockets | **Guardrail:** Use Tailscale (`http://100.x.x.x:8100`) for reliable phone-to-laptop sync (with `100.*` in `allowNavigation`), keep `CapacitorHttp: { enabled: true }` + `nativeAwareFetch` raw JSON string body + 1-tap `Test` health check, and keep `targetSdkVersion = 36` + `ACCESS_WIFI_STATE` in Android builds.
