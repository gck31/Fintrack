import { Capacitor } from "@capacitor/core";
import type { ArthaPersona } from "./arthaMascotEngine";

interface NativeArthaAppIconPlugin {
  setPersonaIcon(options: { persona: ArthaPersona }): Promise<{
    ok?: boolean;
    changed?: boolean;
    persona?: string;
    alias?: string;
  }>;
}

const PERSONA_ICON_SRC: Record<ArthaPersona, string> = {
  solo_him: "/icon-aru-192.png",
  solo_her: "/icon-tara-192.png",
  couple: "/icon-couple-192.png",
};

export function getPersonaIconSrc(persona: ArthaPersona): string {
  return PERSONA_ICON_SRC[persona] ?? PERSONA_ICON_SRC.solo_him;
}

export function isAndroidNativeIconSyncSupported(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export async function syncNativePersonaIcon(
  persona: ArthaPersona
): Promise<{ ok: boolean; changed?: boolean; skipped?: boolean; error?: string }> {
  if (!isAndroidNativeIconSyncSupported()) {
    return { ok: false, skipped: true };
  }

  try {
    const plugins = (Capacitor as unknown as { Plugins?: { ArthaAppIcon?: NativeArthaAppIconPlugin } }).Plugins;
    const plugin = plugins?.ArthaAppIcon;
    if (!plugin || typeof plugin.setPersonaIcon !== "function") {
      return { ok: false, skipped: true, error: "ArthaAppIcon plugin unavailable" };
    }
    const res = await plugin.setPersonaIcon({ persona });
    return { ok: Boolean(res?.ok ?? true), changed: Boolean(res?.changed) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
