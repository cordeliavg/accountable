import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeDevice } from "../test/device";
import { applyTheme, modeOf, storedTheme, THEME_KEY } from "./theme";
import { useTheme } from "./useTheme";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

const shown = () => document.documentElement.dataset.theme;

describe("the theme (R45)", () => {
  it("shows Light and Dark as they are, and System as the device's setting", () => {
    fakeDevice(true);
    expect([modeOf("light"), modeOf("dark"), modeOf("system")]).toEqual(["light", "dark", "dark"]);
    fakeDevice(false);
    expect(modeOf("system")).toBe("light");
  });

  it("shows the theme on <html> and keeps the browser's copy", () => {
    fakeDevice(true);
    applyTheme("system");
    expect(shown()).toBe("dark");
    expect(storedTheme()).toBe("system");
    applyTheme("light");
    expect(shown()).toBe("light");
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
  });

  it("reads System when the browser has no copy, or one that isn't a theme", () => {
    expect(storedTheme()).toBe("system");
    localStorage.setItem(THEME_KEY, "blue");
    expect(storedTheme()).toBe("system");
  });

  it("with System, follows the device as it changes, and stops for another choice", () => {
    const device = fakeDevice(false);
    const { rerender, unmount } = renderHook(({ saved }) => useTheme(saved), {
      initialProps: { saved: "system" as "system" | "dark" },
    });
    expect(shown()).toBe("light");
    device.switchTo(true);
    expect(shown()).toBe("dark");
    rerender({ saved: "dark" });
    expect(device.listening()).toBe(0);
    device.switchTo(false);
    expect(shown()).toBe("dark");
    unmount();
  });

  it("the saved theme wins over the browser's copy and updates it", () => {
    fakeDevice(false);
    localStorage.setItem(THEME_KEY, "dark");
    const { rerender } = renderHook(({ saved }) => useTheme(saved), {
      initialProps: { saved: undefined as "light" | undefined },
    });
    expect(shown()).toBe("dark");
    rerender({ saved: "light" });
    expect(shown()).toBe("light");
    expect(storedTheme()).toBe("light");
  });
});
