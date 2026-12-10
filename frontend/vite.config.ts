import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT ?? 5173);
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT ?? 8000);
const api = `http://127.0.0.1:${apiPort}`;

// Exactly these two settings reach the browser, and no other (R46, R53). `npm run dev` and
// `npm run build` load them from .env first (scripts/with-env.mjs) and stop if they're missing.
export const browserSettings = {
  __SUPABASE_URL__: JSON.stringify(process.env.SUPABASE_URL ?? ""),
  __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(process.env.SUPABASE_PUBLISHABLE_KEY ?? ""),
};

// Vite listens on this computer only: the deployed app is on Render, never on this network.
export default defineConfig({
  // Tailwind serves only the books screens copied from the course (src/finance/tailwind.css).
  plugins: [react(), tailwindcss()],
  define: browserSettings,
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: {
      "/api": { target: api, changeOrigin: false },
      // The sign-in stand-in (R55), which answers at the paths Supabase Auth uses, in test mode only.
      "/auth/v1": { target: api, changeOrigin: false },
    },
  },
});
