/**
 * Every Tailwind class the screens copied from the course use makes a rule with this app's theme
 * (AGENTS.md, "Code copied from the course"). finance/tailwind.css has no theme.css, so a class
 * whose value lives there makes no rule here, with no error anywhere: invoices' `md:` stacked the
 * ledger's panels, and in reports `font-normal`, `rounded`, `rounded-md` and `animate-pulse` drew
 * nothing, so Profit and loss's row names were the browser's bold.
 *
 * A class counts if it makes a rule with Tailwind's own theme, as the course's screens have it,
 * so this app's own class names, and any other word in the files, are left alone.
 */
import { compile } from "@tailwindcss/node";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const FINANCE = path.join(path.dirname(path.dirname(new URL(import.meta.url).pathname)), "finance");
const UTILITIES = '@import "tailwindcss/utilities.css" source(none);';

/** The finance screens' source files, tests left out. */
function screens(folder = FINANCE): string[] {
  return readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    if (statSync(full).isDirectory()) return screens(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Every word that could be a class: split on spaces, quotes, backticks and template holes. */
const WORDS = [...new Set(screens().flatMap((file) => readFileSync(file, "utf8").split(/[\s"'`]+|\$\{|\}/)))].filter(
  Boolean,
);

/** The classes among `words` that make a rule with the given stylesheet. */
async function drawn(css: string, words: string[]): Promise<string[]> {
  const compiler = await compile(css, { base: FINANCE, onDependency: () => {} });
  // A compiler keeps what it has built, so a word that makes a rule makes the output longer.
  let length = compiler.build([]).length;
  return words.filter((word) => {
    const next = compiler.build([word]).length;
    const grew = next > length;
    length = next;
    return grew;
  });
}

describe("this app's Tailwind theme", () => {
  it("makes a rule for every Tailwind class the copied screens use", async () => {
    const tailwinds = await drawn(`@import "tailwindcss/theme.css"; ${UTILITIES}`, WORDS);
    // The check finds the classes it checks, so an empty scan can't pass.
    expect(tailwinds).toEqual(expect.arrayContaining(["font-semibold", "md:grid-cols-[minmax(240px,320px)_1fr]"]));

    const ours = readFileSync(path.join(FINANCE, "tailwind.css"), "utf8");
    const made = new Set(await drawn(ours, tailwinds));
    expect(tailwinds.filter((word) => !made.has(word))).toEqual([]);
  }, 60_000);
});
