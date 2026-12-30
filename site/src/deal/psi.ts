import { hex, split } from "./bytes.ts";
import { POINT_BYTES } from "./group.ts";
import { computePoints, type Progress } from "./pool.ts";
import type { PackageId } from "./space.ts";

/** Bytes kept of a double-blinded point. 80 bits: a chance match among 8,294 × 8,294 pairs is below 2^-53. */
export const TAG_BYTES = 10;

/** Raises points to a secret, in the order received, and keeps a short tag of each result. */
export function raiseToTags(
  points: readonly Uint8Array[],
  secret: bigint,
  progress?: Progress,
): Promise<Uint8Array[]> {
  return computePoints(
    points.map((point) => ({ op: "raise", point, secret, keep: TAG_BYTES })),
    progress,
  );
}

/** A package both sides accept, and its slot in each side's message. */
export interface Match {
  readonly id: PackageId;
  readonly a: number;
  readonly b: number;
}

/** `mine[i]` and `theirs[j]` are equal exactly when my slot i and their slot j hold the same package. */
export function matches(
  order: ReadonlyArray<PackageId | null>,
  mine: readonly Uint8Array[],
  theirs: readonly Uint8Array[],
): Match[] {
  const slots = new Map(theirs.map((tag, j) => [hex(tag), j]));
  return order
    .flatMap((id, a) => {
      const b = slots.get(hex(mine[a] as Uint8Array));
      return id !== null && b !== undefined ? [{ id, a, b }] : [];
    })
    .toSorted((x, y) => (x.id < y.id ? -1 : 1));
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
