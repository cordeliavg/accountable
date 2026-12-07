/**
 * Keeps the theme on screen (R45). The person's saved theme wins over the browser's copy once
 * it loads, and updates the copy; until then, and while signed out, the copy shows. With
 * System, the page follows the device's light or dark setting as it changes.
 */
import { useEffect } from "react";
import type { Theme } from "../api/types";
import { applyTheme, onDeviceChange, showTheme, storedTheme } from "./theme";

export function useTheme(saved: Theme | undefined) {
  const theme = saved ?? storedTheme();
  useEffect(() => {
    if (saved) applyTheme(saved);
    else showTheme(theme);
  }, [saved, theme]);
  useEffect(() => (theme === "system" ? onDeviceChange(() => showTheme("system")) : undefined), [theme]);
}
