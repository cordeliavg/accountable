/**
 * Claude Code Stop hook: when Claude finishes a turn, runs `npm run check:quick`. If it
 * fails, the hook blocks the stop once (exit code 2) and sends the failures back to Claude
 * to fix. When Claude stops again after that (`stop_hook_active`), it lets it stop, so it
 * can never loop.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const MAX_LINES_PER_STEP = 60;

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
if (input.stop_hook_active) process.exit(0);

const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
// `2>&1` keeps each step's errors inside that step's section (works in sh and cmd).
const run = spawnSync("npm run check:quick 2>&1", { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: true });
if (run.status === 0) process.exit(0);

// The runner prints "=== <name>: npm run <script> ===" before each step, then a summary.
const output = `${run.stdout ?? ""}${run.error ? `\n${run.error.message}` : ""}`;
const sections = output.split(/^(?==== )/m);
const summary = sections.find((s) => /^=== .*: summary ===/.test(s)) ?? "";
const failedNames = [...summary.matchAll(/^FAIL {2}(.+?) {2}\(/gm)].map((m) => m[1]);
const failedSections = sections.filter((s) => failedNames.some((name) => s.startsWith(`=== ${name}:`)));
const tail = (text) => text.trimEnd().split("\n").slice(-MAX_LINES_PER_STEP).join("\n");

const report = [
  "npm run check:quick failed. Fix what it found (fix the code, not the rules), then run it again.",
  "",
  ...(failedSections.length > 0 ? failedSections.map(tail) : [tail(output)]),
  "",
  summary.trim(),
].join("\n");
process.stderr.write(`${report}\n`);
process.exit(2);
