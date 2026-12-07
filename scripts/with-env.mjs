/**
 * Runs a command with the project's `.env` loaded into its environment, when the file exists
 * (R53). A variable already set in the environment, as on Render, wins over `.env`. Node reads
 * `.env` itself, so the Python backend needs no dotenv package and reads only its environment.
 *
 *   node scripts/with-env.mjs [--require-settings] <command> [args...]
 *
 * With --require-settings it first stops, naming the first missing setting, so `npm run dev`,
 * `npm start` and `npm run build` never start half-configured.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = path.join(ROOT, ".env");
export const REQUIRED_SETTINGS = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"];

/** The first required setting that's missing or blank, or undefined. */
export function missingSetting(env) {
  return REQUIRED_SETTINGS.find((name) => !(env[name] ?? "").trim());
}

/** Runs a command, passing on its exit code, with the given environment. */
export function run(command, args, env) {
  const child = spawn(command, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}

function main(argv) {
  const requireSettings = argv[0] === "--require-settings";
  const [command, ...args] = requireSettings ? argv.slice(1) : argv;
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  const missing = requireSettings && missingSetting(process.env);
  if (missing) {
    console.error(`Accountable needs ${missing} in .env. See .env.example.`);
    process.exit(1);
  }
  run(command, args, process.env);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
