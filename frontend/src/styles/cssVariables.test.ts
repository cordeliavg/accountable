/**
 * Every CSS variable the app reads is defined somewhere it ships (AGENTS.md, "Code copied from the
 * course"; tailwindTheme.test.ts checks the classes). A variable that's read and never defined
 * makes its rule draw nothing, with no error anywhere: `--shadow-popover` (invoices' product list) and `--shadow-tooltip` (the chart tooltips) drew no
 * shadow.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.dirname(path.dirname(new URL(import.meta.url).pathname));

/** Variables a library sets on its own elements while the page runs, named by their prefix. */
const SET_BY_LIBRARIES = [
  // Radix sets these on its popper's content (RecordPicker reads the trigger's width).
  "--radix-",
];

/** Every .css, .ts and .tsx file under src, tests left out, as [path, text]. */
function sources(folder = SRC): [string, string][] {
  return readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    if (statSync(full).isDirectory()) return sources(full);
    if (!/\.(css|tsx?)$/.test(name) || /\.test\.tsx?$/.test(name)) return [];
    return [[path.relative(SRC, full), readFileSync(full, "utf8")] as [string, string]];
  });
}

const FILES = sources();

/** Names defined in a stylesheet (`--name: value`) or in a style object (`"--name": value`). */
const DEFINED = new Set(
  FILES.flatMap(([, text]) => [
    ...[...text.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
    ...[...text.matchAll(/["'](--[\w-]+)["']\s*:/g)].map((m) => m[1]),
  ]),
);

/** Each variable read, by `var(--name)` or by a Tailwind class such as `shadow-(--name)`, with where. */
function readVariables(): Map<string, string[]> {
  const read = new Map<string, string[]>();
  for (const [file, text] of FILES) {
    const names = [
      ...[...text.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]),
      ...[...text.matchAll(/[\w:-]-\((--[\w-]+)\)/g)].map((m) => m[1]),
    ];
    for (const name of names) read.set(name, [...(read.get(name) ?? []), file]);
  }
  return read;
}

describe("CSS variables", () => {
  it("finds the variables it checks, so an empty scan can't pass", () => {
    const read = readVariables();
    expect(read.has("--shadow-dialog")).toBe(true);
    expect(read.has("--color-ink")).toBe(true);
    expect(DEFINED.has("--shadow-dialog")).toBe(true);
  });

  it("defines every variable the app reads", () => {
    const undefinedOnes = [...readVariables()]
      .filter(([name]) => !DEFINED.has(name) && !SET_BY_LIBRARIES.some((prefix) => name.startsWith(prefix)))
      .map(([name, files]) => `${name} (read in ${[...new Set(files)].join(", ")})`);
    expect(undefinedOnes).toEqual([]);
  });
});
