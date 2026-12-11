/**
 * Spec section 5 and R45: colors live only in tokens.css, and every text and background
 * pair reaches WCAG AA (4.5:1) in each mode, worked out from the token file itself.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STAGE_COLORS, STAGE_ORDER, STAGE_TEXT_COLORS } from "../lib/stages";

const STYLES = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.dirname(STYLES);
const TOKENS_CSS = readFileSync(path.join(STYLES, "tokens.css"), "utf8");

type Mode = "light" | "dark";
type Rgba = [number, number, number, number];

/** The `--name: value` declarations in the rule whose selector is given. */
function declarations(selector: string): Map<string, string> {
  const start = TOKENS_CSS.indexOf(`${selector} {`);
  if (start < 0) return new Map();
  const body = TOKENS_CSS.slice(start, TOKENS_CSS.indexOf("}", start));
  return new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const LIGHT = declarations(":root");
const DARK_OVERRIDES = declarations(':root[data-theme="dark"]');
const TOKENS: Record<Mode, Map<string, string>> = { light: LIGHT, dark: new Map([...LIGHT, ...DARK_OVERRIDES]) };

function parseColor(value: string): Rgba | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const rgba = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1].split(",").map(Number);
    return [r, g, b, a];
  }
  const hsl = /^hsl\(([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)$/.exec(value);
  if (hsl) return hslToRgb(Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100);
  return null;
}

/** CSS's own conversion, without rounding, as the browser draws it. */
function hslToRgb(hue: number, saturation: number, lightness: number): Rgba {
  const k = (n: number) => (n + hue / 30) % 12;
  const a = saturation * Math.min(lightness, 1 - lightness);
  const f = (n: number) => lightness - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255, 1];
}

/** A token's color in a mode. Accepts "--name" or "var(--name)", as stages.ts writes them. */
function token(mode: Mode, name: string): Rgba {
  const key = name.replace(/^var\((--[\w-]+)\)$/, "$1");
  const color = parseColor(TOKENS[mode].get(key) ?? "");
  if (!color) throw new Error(`${key} is not a color in ${mode} mode`);
  return color;
}

/** Paints each layer over the one before it, bottom first. */
function over(...layers: Rgba[]): Rgba {
  return layers.reduce((below, [r, g, b, a]) => [
    r * a + below[0] * (1 - a),
    g * a + below[1] * (1 - a),
    b * a + below[2] * (1 - a),
    1,
  ]);
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [text, background, ...layers over the background]: what the app puts on screen. */
const PAIRS: string[][] = [
  ...["--panel", "--page", "--row-hover", "--field-quiet", "--cerulean-faint", "--column", "--column-closed"].map(
    (bg) => ["--ink", bg],
  ),
  ...["--panel", "--page", "--row-hover", "--column", "--column-closed"].map((bg) => ["--ink-muted", bg]),
  ["--ink", "--column", "--column-button"],
  ["--ink", "--column", "--column-button-hover"],
  ["--ink-muted", "--column", "--column-button"],
  ["--on-ink", "--ink"],
  ["--on-bright", "--sea-green"],
  ["--on-bright", "--marigold"],
  ["--on-bright", "--coral"],
  ["--on-color", "--cerulean-deep"],
  ["--on-color", "--raspberry-deep"],
  ["--sea-green-text", "--panel"],
  // The Copilot's change cards sit on --page: their links, "Done" and "Couldn't save" (R61).
  ["--sea-green-text", "--page"],
  ["--sea-green-text", "--sea-green-soft"],
  ["--marigold-text", "--panel"],
  ["--marigold-text", "--marigold-soft"],
  ["--coral-text", "--panel"],
  ["--cerulean-text", "--panel"],
  ["--cerulean-text", "--page"],
  ["--cerulean-text", "--cerulean-soft"],
  ["--raspberry-text", "--panel"],
  ["--raspberry-text", "--page"],
  ["--raspberry-text", "--raspberry-soft"],
  ["--note-ink", "--note"],
  ["--toast-ink", "--panel"],
  ["--ink", "--tooltip"],
  // The search results and the user menu, and the row highlighted in them.
  ...["--raised", "--raised-hover"].flatMap((bg) =>
    ["--ink", "--ink-muted", "--cerulean-text", "--sea-green-text"].map((text) => [text, bg]),
  ),
];

/** [part, what it sits on]: controls whose state is shown by one color against another. */
const NON_TEXT_PAIRS: [string, string][] = [["--switch-thumb-on", "--sea-green-text"]];

const MODES: Mode[] = ["light", "dark"];

describe("tokens", () => {
  it("every token has a light and a dark value", () => {
    const colorTokens = [...LIGHT.keys()].filter((name) => !name.startsWith("--font-"));
    expect(colorTokens.length).toBeGreaterThan(40);
    expect(colorTokens.filter((name) => !DARK_OVERRIDES.has(name))).toEqual([]);
    expect([...DARK_OVERRIDES.keys()].filter((name) => !LIGHT.has(name))).toEqual([]);
  });

  it("reads hsl() as CSS does", () => {
    expect(parseColor("hsl(0, 0%, 9%)")).toEqual([22.95, 22.95, 22.95, 1]);
    expect(parseColor("hsl(120, 100%, 50%)")).toEqual([0, 255, 0, 1]);
  });

  it("dark mode follows the brand skill's surfaces", () => {
    expect(DARK_OVERRIDES.get("--page")).toBe("#04232e");
    expect(DARK_OVERRIDES.get("--panel")).toBe("#000000");
    expect(DARK_OVERRIDES.get("--ink")).toBe("#cdd8db");
  });
});

describe.each(MODES)("%s mode", (mode) => {
  it.each(PAIRS.map((pair) => [`${pair[0]} on ${pair.slice(1).join(" + ")}`, pair] as const))(
    "%s reaches 4.5:1",
    (_name, pair) => {
      const [text, background, ...layers] = pair;
      const behind = over(token(mode, background), ...layers.map((l) => token(mode, l)));
      expect(contrast(token(mode, text), behind)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(NON_TEXT_PAIRS.map((pair) => [`${pair[0]} on ${pair[1]}`, pair] as const))(
    "%s reaches 3:1, WCAG's rule for things that aren't text",
    (_name, [part, background]) => {
      expect(contrast(token(mode, part), token(mode, background))).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(STAGE_ORDER)("the %s stage pill's text reaches 4.5:1", (stage) => {
    const [r, g, b] = token(mode, STAGE_COLORS[stage]);
    const pill = over(token(mode, "--panel"), [r, g, b, 0.09]);
    expect(contrast(token(mode, STAGE_TEXT_COLORS[stage]), pill)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("colors stay in tokens.css", () => {
  const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/gi;

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return /\.(tsx?|css)$/.test(entry.name) ? [full] : [];
    });
  }

  // The rule is for the code that draws the screens. Tests are left out, as the course left them
  // out: their colors are data, such as an accent color a person types, and this file's own test
  // below needs sample colors (the owner's decision, docs/changes/quotes/plan.md, Build notes).
  const isTest = (file: string) => /\.test\.tsx?$/.test(file);

  it("no other file in src writes a color out", () => {
    const files = sourceFiles(SRC).filter((file) => file !== path.join(STYLES, "tokens.css") && !isTest(file));
    expect(files.map((file) => path.relative(SRC, file))).toEqual(
      expect.arrayContaining([
        "styles/app.css",
        "lib/stages.ts",
        "pages/dashboard/RevenueLine.tsx",
        "finance/tailwind.css",
        "finance/components.css",
        "finance/components/Chip.tsx",
      ]),
    );
    const offenders = files.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(LITERAL)].map((m) => `${path.relative(SRC, file)}: ${m[0]}`),
    );
    expect(offenders).toEqual([]);
  });

  it("each color the books screens name is one of this app's tokens (src/finance)", () => {
    const theme = readFileSync(path.join(SRC, "finance", "tailwind.css"), "utf8");
    const mapped = new Map([...theme.matchAll(/--color-([a-z-]+):\s*var\((--[a-z-]+)\)/g)].map((m) => [m[1], m[2]]));
    for (const token of mapped.values()) expect(TOKENS_CSS).toContain(`${token}:`);
    // Tailwind makes no rule for a color it has no name for, so the element would go unstyled.
    const NOT_COLORS =
      /^(left|right|center|justify|start|end|wrap|nowrap|ellipsis|clip|separate|collapse|spacing|spacing-[xy]|none)$/;
    const used = sourceFiles(path.join(SRC, "finance"))
      .filter((file) => file.endsWith(".tsx") && !isTest(file))
      .flatMap((file) => [
        ...readFileSync(file, "utf8").matchAll(
          /\b(?:bg|text|border|fill|stroke|ring|outline|decoration)-([a-z][a-z-]*[a-z])\b/g,
        ),
      ])
      .map((m) => m[1])
      .filter((name) => !NOT_COLORS.test(name));
    expect(used).toContain("archived");
    expect([...new Set(used)].filter((name) => !mapped.has(name))).toEqual([]);
  });

  it("the check finds a hex, rgb() and rgba() color", () => {
    expect('fill="#06D6A0" a: rgb(1, 2, 3) b: rgba(0, 0, 0, 0.5)'.match(LITERAL)).toHaveLength(3);
  });
});
