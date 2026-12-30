import { decoy, hashAndRaise, type Pair, prove, raise, verify } from "./group.ts";

/** One point to compute. Plain data, so it can be sent to a worker. */
export type Job =
  | { readonly op: "hash"; readonly message: Uint8Array; readonly secret: bigint }
  | { readonly op: "decoy"; readonly seed: Uint8Array }
  | { readonly op: "raise"; readonly point: Uint8Array; readonly secret: bigint; readonly keep: number };

export type Task =
  | { readonly kind: "points"; readonly jobs: readonly Job[] }
  | { readonly kind: "prove"; readonly secret: bigint; readonly pairs: readonly Pair[] }
  | {
      readonly kind: "verify";
      readonly key: Uint8Array;
      readonly pairs: readonly Pair[];
      readonly proof: Uint8Array;
    };
export type Answer<T extends Task> = T extends { kind: "points" }
  ? Uint8Array[]
  : T extends { kind: "prove" }
    ? Uint8Array<ArrayBuffer>
    : boolean;

function runJob(job: Job): Uint8Array {
  switch (job.op) {
    case "hash":
      return hashAndRaise(job.message, job.secret);
    case "decoy":
      return decoy(job.seed);
    case "raise":
      return raise(job.point, job.secret).slice(0, job.keep);
  }
}

export function runTask<T extends Task>(task: T): Answer<T>;
export function runTask(task: Task): Uint8Array[] | Uint8Array | boolean {
  switch (task.kind) {
    case "points":
      return task.jobs.map(runJob);
    case "prove":
      return prove(task.secret, task.pairs);
    case "verify":
      return verify(task.key, task.pairs, task.proof);
  }
}
