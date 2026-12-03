/**
 * Runs npm scripts one after another, even when an earlier one fails, then prints a
 * PASS or FAIL line for each and exits with 1 if any failed. Used by `npm test` and
 * `npm run check`.
 */
import { spawnSync } from "node:child_process";

/** The test suites, as `npm test` runs them. The unit suites also fail under 80% coverage. */
export const TEST_SUITES = [
  { name: "Backend tests and coverage (pytest)", script: "test:backend" },
  { name: "Frontend tests and coverage (Vitest)", script: "test:frontend" },
  { name: "End-to-end tests (Playwright)", script: "test:e2e" },
];

export function runSteps(title, steps) {
  const results = [];
  for (const step of steps) {
    console.log(`\n=== ${step.name}: npm run ${step.script} ===\n`);
    const started = Date.now();
    // npm is npm.cmd on Windows, which needs a shell to start.
    const run = spawnSync("npm", ["run", step.script], { stdio: "inherit", shell: process.platform === "win32" });
    const code = run.error ? 1 : (run.status ?? 1);
    if (run.error) console.error(run.error.message);
    results.push({ ...step, ok: code === 0, seconds: ((Date.now() - started) / 1000).toFixed(1) });
  }

  console.log(`\n=== ${title}: summary ===`);
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}  (${r.seconds}s)`);
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? "\nAll passed." : `\n${failed.length} of ${results.length} failed.`);
  process.exit(failed.length === 0 ? 0 : 1);
}
