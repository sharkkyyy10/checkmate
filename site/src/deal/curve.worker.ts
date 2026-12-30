import { runTask, type Task } from "./jobs.ts";

self.addEventListener("message", ({ data }: MessageEvent<Task>) => {
  try {
    self.postMessage({ value: runTask(data) });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
});
