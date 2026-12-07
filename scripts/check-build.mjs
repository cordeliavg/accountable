/**
 * Runs before `npm start`, which serves the frontend from `frontend/dist` without building it
 * (R54). With no build it stops and says what to run. With a build older than the frontend's
 * code it warns and lets the start go on. On Render the build step always comes just before,
 * so it says nothing there.
 *
 *   node scripts/check-build.mjs [frontend folder]
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The newest change time among the files that go into the build. */
function newestSource(frontend) {
  const files = [path.join(frontend, "index.html"), path.join(frontend, "vite.config.ts")];
  const src = path.join(frontend, "src");
  if (existsSync(src)) {
    for (const entry of readdirSync(src, { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) files.push(path.join(entry.parentPath, entry.name));
    }
  }
  return Math.max(...files.filter((file) => existsSync(file)).map((file) => statSync(file).mtimeMs));
}

function main(frontend) {
  const built = path.join(frontend, "dist", "index.html");
  if (!existsSync(built)) {
    console.error("The frontend isn't built. Run npm run build first.");
    process.exit(1);
  }
  if (newestSource(frontend) > statSync(built).mtimeMs) {
    console.error("The built frontend is older than its code. Run npm run build to see your latest changes.");
  }
}

main(path.resolve(process.argv[2] ?? path.join(ROOT, "frontend")));
