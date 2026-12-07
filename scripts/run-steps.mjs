/**
 * Runs npm scripts one after another, even when an earlier one fails, then prints a
 * PASS or FAIL line for each and exits with 1 if any failed. Used by `npm test` and
 * `npm run check`.
 *
 * Only one run at a time: two runs write the same coverage files and the end-to-end tests
 * start their servers on the same ports, so they break each other. A run that finds
 * another one going (the Stop hook's `check:quick` while a `npm run check` started by hand
 * is still going, say) waits for it to finish, up to WAIT_MINUTES, before it starts.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The test suites, as `npm test` runs them. The unit suites also fail under 80% coverage. */
export const TEST_SUITES = [
  { name: "Backend tests and coverage (pytest)", script: "test:backend" },
  { name: "Frontend tests and coverage (Vitest)", script: "test:frontend" },
  { name: "End-to-end tests (Playwright)", script: "test:e2e" },
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Git-ignored, and inside the project, so runs in two copies of the project don't wait on each other.
const LOCK = path.join(ROOT, "node_modules", ".cache", "accountable-run.lock");
const WAIT_MINUTES = 8;

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** Takes the lock and returns null, or returns the pid of the run that holds it. */
function tryLock() {
  try {
    writeFileSync(LOCK, String(process.pid), { flag: "wx" });
    return null;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const holder = Number(readFileSync(LOCK, "utf8"));
  if (holder > 0 && isRunning(holder)) return holder;
  // Left behind by a run that was stopped before it could remove it.
  rmSync(LOCK, { force: true });
  return tryLock();
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function waitForLock(title) {
  mkdirSync(path.dirname(LOCK), { recursive: true });
  const deadline = Date.now() + WAIT_MINUTES * 60_000;
  let holder = tryLock();
  if (holder) console.log(`${title}: waiting for another run (pid ${holder}) to finish first…`);
  while (holder) {
    if (Date.now() > deadline) {
      console.error(
        `${title}: another run (pid ${holder}) is still going after ${WAIT_MINUTES} minutes. Wait for it to finish, or stop it, then run this again.`,
      );
      process.exit(1);
    }
    sleep(2000);
    holder = tryLock();
  }
  process.on("exit", () => {
    try {
      if (Number(readFileSync(LOCK, "utf8")) === process.pid) rmSync(LOCK, { force: true });
    } catch {
      // Already gone.
    }
  });
}

export function runSteps(title, steps) {
  waitForLock(title);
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
