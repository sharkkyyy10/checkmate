import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");

/** npm package file → path under site/public/tesseract. The three cores cover every SIMD level browsers report. */
export const TESSERACT_FILES: ReadonlyArray<readonly [from: string, to: string]> = [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "core/tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "core/tesseract-core-simd-lstm.wasm.js"],
  [
    "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
    "core/tesseract-core-relaxedsimd-lstm.wasm.js",
  ],
  ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "lang/eng.traineddata.gz"],
  ["@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz", "lang/fra.traineddata.gz"],
];

/** Copies the OCR engine and language data out of node_modules, so the site never calls a CDN. */
export function copyTesseractAssets(site = SITE): void {
  for (const [from, to] of TESSERACT_FILES) {
    const src = join(site, "node_modules", from);
    const dst = join(site, "public", "tesseract", to);
    if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
  }
}

export function tesseractAssets(): Plugin {
  return { name: "checkmate-tesseract-assets", config: () => copyTesseractAssets() };
}
