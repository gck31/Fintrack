import { resolveApiUrl } from "./api";

export type FinTrackTheme = "dark" | "light";

const THEME_STORAGE_KEY = "fintrack_theme";

export function applyThemeToDom(theme: FinTrackTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("light", theme === "light");
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute("content", theme === "light" ? "#F6F7F9" : "#0D0D0F");
  }
}

export function getStoredTheme(): FinTrackTheme {
  if (typeof window === "undefined") return "dark";
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" ? "light" : "dark";
}

export function persistThemeLocal(theme: FinTrackTheme): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }
  applyThemeToDom(theme);
}

export async function syncThemeToServer(theme: FinTrackTheme): Promise<void> {
  try {
    await fetch(resolveApiUrl("/api/settings/theme"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    });
  } catch {
    // Offline — localStorage persists theme
  }
}

export async function fetchThemeFromServer(): Promise<FinTrackTheme | null> {
  try {
    const res = await fetch(resolveApiUrl("/api/settings/theme"));
    if (!res.ok) return null;
    const data = await res.json();
    return data.theme === "light" || data.theme === "dark" ? data.theme : null;
  } catch {
    return null;
  }
}
