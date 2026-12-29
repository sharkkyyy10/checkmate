import { defineConfig } from "vitest/config";
import { relayServer } from "./tools/relay.ts";
import { tesseractAssets } from "./tools/tesseract-assets.ts";

// `frame-ancestors` only works as a real header: inside a <meta> policy browsers ignore it and log an error.
const FRAME_HEADERS = { "Content-Security-Policy": "frame-ancestors 'none'", "X-Frame-Options": "DENY" };

export default defineConfig({
  plugins: [tesseractAssets(), relayServer()],
  define: { __MOONSHOT__: JSON.stringify((process.env.MOONSHOT ?? "1") === "1") },
  build: { target: "es2022", assetsInlineLimit: 0, sourcemap: false },
  preview: { headers: FRAME_HEADERS },
  test: { include: ["test/**/*.test.ts"], testTimeout: 60_000 },
});
