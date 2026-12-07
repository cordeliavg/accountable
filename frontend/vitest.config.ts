import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The tests give the app a fake sign-in client, so these are never used to reach anything.
  define: {
    __SUPABASE_URL__: JSON.stringify("http://localhost:54321"),
    __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify("sb_publishable_test"),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    // A leftover .only would silently skip the other tests in its file.
    allowOnly: false,
    // Coverage runs with `vitest run --coverage` (npm test, npm run check): every source file
    // counts, tested or not, and each figure must reach 80%.
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
