/** A device whose light or dark setting the test controls, as `window.matchMedia` reports it. */
import { vi } from "vitest";

export function fakeDevice(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return dark;
    },
    addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => query),
  );
  return {
    switchTo(nextDark: boolean) {
      dark = nextDark;
      listeners.forEach((listener) => listener());
    },
    listening: () => listeners.size,
  };
}
