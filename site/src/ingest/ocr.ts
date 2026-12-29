import type { Page, Worker } from "tesseract.js";
import type { Lang, Message } from "../engine/types.ts";
import { findBubbles, type Word } from "./bubbles.ts";
import { flatten } from "./flatten.ts";
import { assignSpeakers, type MySide } from "./speakers.ts";

export const MAX_IMAGES = 10;
const MAX_BYTES = 20 * 1024 * 1024;
/** Small screenshots are enlarged, because recognition needs letters about 20 px tall. */
const TARGET_WIDTH = 1200;

export function checkImages(
  files: ReadonlyArray<{ name: string; type: string; size: number }>,
): string | null {
  if (files.length === 0) return "Choose at least one screenshot.";
  if (files.length > MAX_IMAGES)
    return `Up to ${MAX_IMAGES} screenshots per session, please. You chose ${files.length}.`;
  const wrong = files.find((f) => f.type !== "image/png" && f.type !== "image/jpeg");
  if (wrong) return `“${wrong.name}” isn't a PNG or JPEG image.`;
  const large = files.find((f) => f.size > MAX_BYTES);
  return large ? `“${large.name}” is larger than 20 MB.` : null;
}

export function pageWords(page: Pick<Page, "blocks">): Word[] {
  return (
    (page.blocks ?? [])
      .flatMap((block) => block.paragraphs)
      .flatMap((paragraph) => paragraph.lines)
      .flatMap((line) => line.words)
      .filter((word) => word.confidence >= 25)
      // A capital I in a sans-serif font is often read as a vertical bar.
      .map(({ text, confidence, bbox }) => ({ text: text.replaceAll("|", "I"), confidence, ...bbox }))
  );
}

async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, TARGET_WIDTH / bitmap.width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("This browser can't read images on a canvas.");
  g.imageSmoothingQuality = "high";
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const image = g.getImageData(0, 0, canvas.width, canvas.height);
  flatten(image.data, canvas.width, canvas.height);
  g.putImageData(image, 0, 0);
  return canvas;
}

export interface OcrProgress {
  readonly image: number;
  readonly images: number;
  readonly share: number;
}

/**
 * Reads screenshots on this device. The engine runs in a worker started from a blob, because such a worker
 * inherits this page's connection policy; its code and language data come from our own origin.
 */
export async function readScreenshots(
  files: readonly File[],
  lang: Lang,
  mySide: MySide,
  onProgress: (progress: OcrProgress) => void,
): Promise<Message[]> {
  const problem = checkImages(files);
  if (problem) throw new Error(problem);
  const { createWorker, PSM } = await import("tesseract.js");
  const base = `${location.origin}/tesseract`;
  let image = 0;
  const worker: Worker = await createWorker(lang === "fr" ? ["fra", "eng"] : ["eng"], 1, {
    workerPath: `${base}/worker.min.js`,
    corePath: `${base}/core`,
    langPath: `${base}/lang`,
    workerBlobURL: true,
    cacheMethod: "none",
    logger: ({ status, progress }) => {
      if (status === "recognizing text") onProgress({ image, images: files.length, share: progress });
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const messages: Message[] = [];
    for (const file of files) {
      const canvas = await prepare(file);
      const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
      const lastDay = Math.floor((messages.findLast((m) => m.time !== undefined)?.time ?? 0) / 1440);
      messages.push(...assignSpeakers(findBubbles(pageWords(data), canvas.width), mySide, lastDay));
      image++;
    }
    return messages;
  } finally {
    await worker.terminate();
  }
}
