import { afterEach, describe, expect, it } from "vitest";
import { applyColorMode, COLOR_MODE_KEY, storedColorMode } from "./colorMode";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("color mode (R45)", () => {
  it("shows the mode on <html> and keeps the browser's copy", () => {
    applyColorMode("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(storedColorMode()).toBe("dark");
    applyColorMode("light");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(storedColorMode()).toBe("light");
  });

  it("reads light when the browser has no copy, or one that isn't a mode", () => {
    expect(storedColorMode()).toBe("light");
    localStorage.setItem(COLOR_MODE_KEY, "blue");
    expect(storedColorMode()).toBe("light");
  });
});
