// Runs the real recognition engine on six rendered screenshots, with the same files the site serves.
// `npm run results` stores the figures in results/ocr.json.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Message } from "../src/engine/types.ts";
import { findBubbles } from "../src/ingest/bubbles.ts";
import { flatten } from "../src/ingest/flatten.ts";
import { pageWords } from "../src/ingest/ocr.ts";
import { assignSpeakers } from "../src/ingest/speakers.ts";
import { draw, SCREENSHOTS, type Screenshot } from "./screenshots.ts";

const FILE = new URL("../../results/ocr.json", import.meta.url);
const LANG_PATH = fileURLToPath(new URL("../public/tesseract/lang", import.meta.url));

let worker: Worker;
const read = new Map<string, Message[]>();

async function recognise(shot: Screenshot): Promise<Message[]> {
  const original = draw(shot);
  const scale = 1200 / original.width;
  const canvas = createCanvas(1200, Math.round(original.height * scale));
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(original, 0, 0, canvas.width, canvas.height);
  const image = g.getImageData(0, 0, canvas.width, canvas.height);
  flatten(image.data, canvas.width, canvas.height);
  g.putImageData(image, 0, 0);
  const { data } = await worker.recognize(await canvas.encode("png"), {}, { blocks: true });
  return assignSpeakers(findBubbles(pageWords(data), canvas.width));
}

/** Share of characters that are right: 1 − edit distance / length. */
function similarity(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        (row[j] as number) + 1,
        (next[j - 1] as number) + 1,
        (row[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return 1 - (row[b.length] as number) / Math.max(a.length, b.length, 1);
}

beforeAll(async () => {
  worker = await createWorker(["eng", "fra"], 1, { langPath: LANG_PATH, cacheMethod: "none" });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  for (const shot of SCREENSHOTS) read.set(shot.name, await recognise(shot));
}, 90_000);
afterAll(() => worker.terminate());

describe("screenshots", () => {
  it.each(SCREENSHOTS)("$name: every message is found and given to the right person", (shot) => {
    const found = read.get(shot.name) ?? [];
    expect(found.map((m) => m.speaker)).toEqual(shot.messages.map(([speaker]) => speaker));
    shot.messages.forEach(([, text], i) => {
      expect(similarity(found[i]?.text ?? "", text), `${text} → ${found[i]?.text}`).toBeGreaterThan(0.85);
    });
  });

  it("reads printed clocks as message times", () => {
    const times = (read.get("green-clocks") ?? []).map(
      (m) => (m.time ?? 0) - (read.get("green-clocks")?.[0]?.time ?? 0),
    );
    expect(times).toEqual([0, 28, 29, 53, 54]);
  });

  it("matches the committed figures", () => {
    const pairs = SCREENSHOTS.flatMap((shot) =>
      shot.messages.map(([speaker, text], i) => ({ speaker, text, found: read.get(shot.name)?.[i] })),
    );
    const current = {
      screenshots: SCREENSHOTS.length,
      messages: pairs.length,
      speakerAccuracy: pairs.filter((p) => p.found?.speaker === p.speaker).length / pairs.length,
      characterAccuracy:
        Math.round(
          (1000 * pairs.reduce((sum, p) => sum + similarity(p.found?.text ?? "", p.text), 0)) / pairs.length,
        ) / 1000,
    };
    if (process.env.UPDATE_RESULTS) writeFileSync(FILE, `${JSON.stringify(current, null, 2)}\n`);
    const stored = JSON.parse(readFileSync(FILE, "utf8")) as typeof current;
    expect(current).toMatchObject({ screenshots: 6, messages: stored.messages, speakerAccuracy: 1 });
    expect(stored.speakerAccuracy).toBe(1);
    expect(Math.abs(current.characterAccuracy - stored.characterAccuracy)).toBeLessThanOrEqual(0.02);
  });
});
