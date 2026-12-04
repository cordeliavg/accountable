/**
 * The color mode (R45). The database holds the choice; the browser keeps a copy only so the
 * first paint is already right. index.html reads the same key before the app loads.
 */
import type { ColorMode } from "../api/types";

export const COLOR_MODE_KEY = "accountable.colorMode";

/** The browser's copy, or light when there's none or it isn't a mode. */
export function storedColorMode(): ColorMode {
  try {
    return localStorage.getItem(COLOR_MODE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** Shows the mode, on <html> so dialogs and toasts outside the app's root follow it, and keeps the copy. */
export function applyColorMode(mode: ColorMode) {
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(COLOR_MODE_KEY, mode);
  } catch {
    // Storage is off: the database still has the choice, so only the first paint can be wrong.
  }
}
