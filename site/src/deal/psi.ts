import { hex, shuffle, utf8 } from "./bytes.ts";
import { decoy, hashAndRaise, POINT_BYTES, raise } from "./group.ts";
import type { PackageId } from "./space.ts";

/** Bytes kept of a double-blinded point. 80 bits: a chance match among 1,638 × 1,638 pairs is below 2^-58. */
export const TAG_BYTES = 10;
/** Called with a share between 0 and 1. */
export type Progress = (share: number) => void;

const CHUNK = 12;
/** Runs the slow curve work in short slices, so the page stays responsive. */
async function each<T, R>(items: readonly T[], work: (item: T) => R, progress?: Progress): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    for (const item of items.slice(i, i + CHUNK)) out.push(work(item));
    progress?.(Math.min(1, (i + CHUNK) / items.length));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return out;
}

export interface BlindedSet {
  readonly points: readonly Uint8Array[];
  /** Which package each point stands for; null marks a decoy. Never leaves this device. */
  readonly order: ReadonlyArray<PackageId | null>;
}

/**
 * H(package)^secret for each package, padded with decoys to exactly `size` and shuffled. Without the padding,
 * the number of points would tell the other side how flexible you are.
 */
export async function blindSet(
  ids: readonly PackageId[],
  context: string,
  secret: bigint,
  size: number,
  progress?: Progress,
): Promise<BlindedSet> {
  const order = shuffle<PackageId | null>([...ids, ...new Array<null>(size - ids.length).fill(null)]);
  const points = await each(
    order,
    (id) => (id === null ? decoy() : hashAndRaise(utf8(`${context}|${id}`), secret)),
    progress,
  );
  return { points, order };
}

/** Raises points to a secret, in the order received, and keeps a short tag of each result. */
export async function raiseToTags(
  points: readonly Uint8Array[],
  secret: bigint,
  progress?: Progress,
): Promise<Uint8Array[]> {
  return each(points, (point) => raise(point, secret).slice(0, TAG_BYTES), progress);
}

/** My packages whose double-blinded tag also appears on the other side. */
export function matches(
  order: BlindedSet["order"],
  mine: readonly Uint8Array[],
  theirs: readonly Uint8Array[],
): PackageId[] {
  const known = new Set(theirs.map(hex));
  return order
    .filter((id, i): id is PackageId => id !== null && known.has(hex(mine[i] as Uint8Array)))
    .toSorted();
}

export function join(parts: readonly Uint8Array[], size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.length * size);
  parts.forEach((part, i) => {
    out.set(part, i * size);
  });
  return out;
}

export function split(bytes: Uint8Array, size: number): Uint8Array[] {
  return Array.from({ length: bytes.length / size }, (_, i) => bytes.slice(i * size, (i + 1) * size));
}

/** Exactly the padded size, and no repeats: a repeated point would let someone test the same package twice. */
export function readPoints(bytes: Uint8Array, size: number): Uint8Array[] {
  if (bytes.length !== size * POINT_BYTES)
    throw new Error("The other side broke the 40% limit, so this deal was stopped.");
  const points = split(bytes, POINT_BYTES);
  if (new Set(points.map(hex)).size !== points.length)
    throw new Error("The other side repeated a point, so this deal was stopped.");
  return points;
}
