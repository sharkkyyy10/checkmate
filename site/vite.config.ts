import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { relayServer } from "./tools/relay.ts";
import { tesseractAssets } from "./tools/tesseract-assets.ts";

/** The live site's security headers (worker/_headers), so that preview and the browser tests use them too. */
const text = readFileSync(new URL("../worker/_headers", import.meta.url), "utf8");
const everywhere = text.slice(text.indexOf("\n/*\n") + 4, text.indexOf("\n/assets/"));
const headers = Object.fromEntries(
  [...everywhere.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map((m) => [m[1], m[2]]),
);

export default defineConfig({
  plugins: [tesseractAssets(), relayServer()],
  define: { __MOONSHOT__: JSON.stringify((process.env.MOONSHOT ?? "1") === "1") },
  build: { target: "es2022", assetsInlineLimit: 0, sourcemap: false },
  preview: { headers },
  test: { include: ["test/**/*.test.ts"], testTimeout: 60_000 },
});
