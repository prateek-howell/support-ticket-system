import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// When BACKEND_URL is set at build time (e.g. on Vercel), forward /api/v1/* to the
// backend so the API is same-origin: the login cookie stays first-party, which
// browsers that block third-party cookies (Safari) require.
const backendUrl = process.env["https://support-ticket-system-virid-nine.vercel.app"]?.replace(/\/+$/, "");

if (process.env["VERCEL"] && !backendUrl) {
  throw new Error(
    "Set the BACKEND_URL environment variable in Vercel to the backend's URL " +
      "(e.g. https://support-ticket-system.vercel.app) so /api/v1 requests can be forwarded.",
  );
}

// The Lovable config's `nitro` type only lists a few options, but it passes the
// whole object through to nitro, which supports routeRules.
type LovableNitroOptions = { preset?: string };

const nitroProxy = {
  routeRules: {
    "/api/v1/**": { proxy: `${backendUrl}/api/v1/**` },
  },
} as unknown as LovableNitroOptions;

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  ...(backendUrl ? { nitro: nitroProxy } : {}),
});