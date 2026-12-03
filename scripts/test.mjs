/**
 * `npm test`: runs every test suite (pytest, Vitest, Playwright) even when an earlier
 * one fails, then prints a summary and exits with 1 if any suite failed.
 */
import { spawnSync } from "node:child_process";

const SUITES = [
  { name: "Backend (pytest)", script: "test:backend" },
  { name: "Frontend (Vitest)", script: "test:frontend" },
  { name: "End-to-end (Playwright)", script: "test:e2e" },
];

const results = [];
for (const suite of SUITES) {
  console.log(`\n=== ${suite.name}: npm run ${suite.script} ===\n`);
  const started = Date.now();
  // npm is npm.cmd on Windows, which needs a shell to start.
  const run = spawnSync("npm", ["run", suite.script], { stdio: "inherit", shell: process.platform === "win32" });
  const code = run.error ? 1 : (run.status ?? 1);
  if (run.error) console.error(run.error.message);
  results.push({ ...suite, ok: code === 0, seconds: ((Date.now() - started) / 1000).toFixed(1) });
}

console.log("\n=== Summary ===");
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}  (${r.seconds}s)`);
const failed = results.filter((r) => !r.ok);
console.log(failed.length === 0 ? "\nAll test suites passed." : `\n${failed.length} of ${results.length} test suites failed.`);
process.exit(failed.length === 0 ? 0 : 1);
