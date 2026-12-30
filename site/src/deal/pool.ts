// Runs the slow curve work on several processor cores. Without workers, or for small deals, it runs in the page.
import { type Answer, type Job, runTask, type Task } from "./jobs.ts";

/** Called with a share between 0 and 1. */
export type Progress = (share: number) => void;

const SLICE = 12;
/** Below this many points, starting workers takes longer than the work. */
const WORTH_IT = 200;
const WORKER_SLICE = 48;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

function start(): Worker {
  return new Worker(new URL("./curve.worker.ts", import.meta.url), { type: "module" });
}

/** Resolves to null when the worker itself fails, for example because its script didn't load. */
function ask<T extends Task>(worker: Worker, task: T): Promise<Answer<T> | null> {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<{ value?: Answer<T>; error?: string }>) =>
      data.error === undefined ? resolve(data.value as Answer<T>) : reject(new Error(data.error));
    worker.onerror = () => resolve(null);
    worker.onmessageerror = () => resolve(null);
    worker.postMessage(task);
  });
}

export async function computePoints(jobs: readonly Job[], progress?: Progress): Promise<Uint8Array[]> {
  const out = new Array<Uint8Array>(jobs.length);
  let [next, done] = [0, 0];
  const put = (at: number, points: readonly Uint8Array[]) => {
    points.forEach((point, i) => {
      out[at + i] = point;
    });
    done += points.length;
    progress?.(done / jobs.length);
  };
  const inPage = async () => {
    while (next < jobs.length) {
      const at = next;
      next += SLICE;
      put(at, runTask({ kind: "points", jobs: jobs.slice(at, at + SLICE) }));
      // Short slices keep the page responsive.
      await pause();
    }
  };
  if (typeof Worker === "undefined" || jobs.length < WORTH_IT) {
    await inPage();
    return out;
  }
  const count = Math.min(8, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
  const workers = Array.from({ length: count }, start);
  const lost: number[] = [];
  try {
    await Promise.all(
      workers.map(async (worker) => {
        while (next < jobs.length) {
          const at = next;
          next += WORKER_SLICE;
          const points = await ask(worker, { kind: "points", jobs: jobs.slice(at, at + WORKER_SLICE) });
          if (!points) {
            lost.push(at);
            return;
          }
          put(at, points);
        }
      }),
    );
  } finally {
    for (const worker of workers) worker.terminate();
  }
  await inPage();
  for (const at of lost) {
    put(at, runTask({ kind: "points", jobs: jobs.slice(at, at + WORKER_SLICE) }));
    await pause();
  }
  return out;
}

/** Runs one proof step without freezing the page. */
export async function compute<T extends Task & { kind: "prove" | "verify" }>(task: T): Promise<Answer<T>> {
  if (typeof Worker === "undefined" || task.pairs.length < WORTH_IT) return runTask(task);
  const worker = start();
  try {
    return (await ask(worker, task)) ?? runTask(task);
  } finally {
    worker.terminate();
  }
}
