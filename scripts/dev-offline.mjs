/**
 * `npm run dev:offline`: the app on this computer with no Supabase and no internet, for
 * ui-check and for trying things out (R55).
 *
 * It uses a SQLite database of its own, made fresh with the sample data each time it starts,
 * and the backend's stand-in for Supabase Auth (test mode), which prints its made-up people
 * when it starts. Its own ports let it run alongside `npm run dev` and the end-to-end tests.
 * Every setting is set here, so `.env` and the team's data are never touched.
 */
import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { run } from "./with-env.mjs";

export const WEB_PORT = 5190;
export const API_PORT = 8190;
const DB_PATH = path.join(os.tmpdir(), "accountable-offline", "offline.db");

for (const suffix of ["", "-wal", "-shm"]) rmSync(DB_PATH + suffix, { force: true });

const env = {
  ...process.env,
  DATABASE_URL: `sqlite:///${DB_PATH}`,
  // The browser reaches the stand-in through the web app's own address, as the tests do.
  SUPABASE_URL: `http://localhost:${WEB_PORT}`,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_offline",
  ACCOUNTABLE_TEST: "1",
  ACCOUNTABLE_API_PORT: String(API_PORT),
  ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
};
delete env.RENDER;

console.log(`Accountable offline: open http://localhost:${WEB_PORT}`);
run(
  "concurrently",
  [
    "--kill-others",
    "--names",
    "api,web",
    "--prefix-colors",
    "cyan,green",
    "npm:dev:api",
    // --bypass-lock: Vite 8 refuses a second dev server for the same project, and this one
    // must run while `npm run dev` is open.
    "npm run dev:web -- --bypass-lock",
  ],
  env,
);
