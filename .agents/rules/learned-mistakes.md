---
trigger: always_on
description: "Project-specific learned mistakes and regression guardrails for FinTrack. Never reintroduce these bugs."
---
# Learned Mistakes (FinTrack)

- **Symptom:** Stale PWA UI/assets after updates | **Root Cause:** Service worker cache version not incremented | **Guardrail:** Always bump the cache version in `sw.js` whenever modifying cached frontend assets or routing.
- **Symptom:** Mobile touch targets or back-navigation feel broken on Android | **Root Cause:** Missing Capacitor hardware back-button handler or cramped tap zones | **Guardrail:** Keep interactive controls at least `min-h-[40px]` and verify hardware back-button stack unwinding on nested views.
