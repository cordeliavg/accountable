/**
 * The theme (R45): Light, Dark, or System, which follows the device's setting and changes
 * with it while the app is open. Each person's choice is saved in the database (R51); the
 * browser keeps a copy of the last signed-in person's, only so the first paint is already
 * right. index.html reads the same key before the app loads.
 */
import type { Theme } from "../api/types";

export const THEME_KEY = "accountable.theme";
export const THEMES: Theme[] = ["light", "dark", "system"];
const DARK_DEVICE = "(prefers-color-scheme: dark)";

function isTheme(value: unknown): value is Theme {
  return THEMES.includes(value as Theme);
}

/** The browser's copy, or System when there's none or it isn't a theme. */
export function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isTheme(value) ? value : "system";
  } catch {
    return "system";
  }
}

export function deviceIsDark(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(DARK_DEVICE).matches;
}

/** The mode a theme shows: System is the device's. */
export function modeOf(theme: Theme): "light" | "dark" {
  if (theme === "system") return deviceIsDark() ? "dark" : "light";
  return theme;
}

/** Shows the theme on <html>, so dialogs and toasts outside the app's root follow it. */
export function showTheme(theme: Theme) {
  document.documentElement.dataset.theme = modeOf(theme);
}

/** Shows the theme and keeps the browser's copy. */
export function applyTheme(theme: Theme) {
  showTheme(theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is off: the database still has the choice, so only the first paint can be wrong.
  }
}

/** Calls `onChange` when the device switches between light and dark; returns a function that stops. */
export function onDeviceChange(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(DARK_DEVICE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
