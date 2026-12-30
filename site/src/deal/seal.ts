import { sha512 } from "@noble/hashes/sha2.js";
import { join, sha256Hex, toBase64Url, utf8 } from "./bytes.ts";
import { decoy, hashAndRaise, publicKey, toScalar } from "./group.ts";
import type { PackageId } from "./space.ts";

export type Role = "a" | "b";
/** Called with a share between 0 and 1. */
export type Progress = (share: number) => void;

/**
 * One side's whole contribution. Everything random in the message it sends is derived from `seed`, so whoever
 * holds these fields can rebuild the message exactly, and nobody can later claim to have sealed another list.
 */
export interface Reveal {
  readonly role: Role;
  /** Fingerprint of the deal. */
  readonly space: string;
  /** True when `packages` is in order of preference, best first. */
  readonly ranked: boolean;
  readonly packages: readonly PackageId[];
  readonly seed: string;
}

export interface Sealed {
  readonly points: readonly Uint8Array[];
  readonly publicKey: Uint8Array;
}

export const newSeed = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

const derive = ({ role, space, seed }: Reveal, label: string) =>
  sha512(utf8(`checkmate-seal-v2|${role}|${space}|${label}|${seed}`));
export const secretOf = (reveal: Reveal): bigint => toScalar(derive(reveal, "secret"));
/** What gets hashed to the group for one package. */
export const packageMessage = (space: string, id: PackageId) => utf8(`${space}|${id}`);

/** The first `count` numbers of a random permutation of 0…size−1, always the same for the same seed. */
function draw(reveal: Reveal, label: string, count: number, size: number): number[] {
  const all = Array.from({ length: size }, (_, i) => i);
  for (let i = 0; i < count; i++) {
    // 64 bits over at most 1,638 choices: the bias is far too small to see.
    const word = new DataView(derive(reveal, `${label}|${i}`).buffer).getBigUint64(0);
    const j = i + Number(word % BigInt(size - i));
    [all[i], all[j]] = [all[j] as number, all[i] as number];
  }
  return all.slice(0, count);
}

/**
 * Which slot of the message holds which package; null marks a decoy. The packages keep their order, so among
 * two packages the one in the earlier slot is the one its owner likes better. Without a ranking they are shuffled.
 */
export function arrange(reveal: Reveal, size: number): Array<PackageId | null> {
  const { packages, ranked } = reveal;
  const slots = draw(reveal, "slots", packages.length, size).toSorted((a, b) => a - b);
  const order = ranked
    ? packages
    : draw(reveal, "mix", packages.length, packages.length).map((i) => packages[i] as PackageId);
  const out = new Array<PackageId | null>(size).fill(null);
  slots.forEach((slot, i) => {
    out[slot] = order[i] as PackageId;
  });
  return out;
}

const CHUNK = 12;
/** Runs the slow curve work in short slices, so the page stays responsive. */
export async function each<T, R>(
  items: readonly T[],
  work: (item: T, index: number) => R,
  progress?: Progress,
): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    items.slice(i, i + CHUNK).forEach((item, k) => {
      out.push(work(item, i + k));
    });
    progress?.(Math.min(1, (i + CHUNK) / items.length));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return out;
}

/** H(package)^secret for every package, padded with decoys to exactly `size` points. */
export async function sealList(reveal: Reveal, size: number, progress?: Progress): Promise<Sealed> {
  const secret = secretOf(reveal);
  const points = await each(
    arrange(reveal, size),
    (id, i) =>
      id === null
        ? decoy(derive(reveal, `decoy|${i}`))
        : hashAndRaise(packageMessage(reveal.space, id), secret),
    progress,
  );
  return { points, publicKey: publicKey(secret) };
}

/** Fixes one side's message. The points hide the list; this hash of them goes on the receipt. */
export function commitTo(role: Role, space: string, ranked: boolean, sealed: Sealed): Promise<string> {
  const body = toBase64Url(join([sealed.publicKey, ...sealed.points], 32));
  return sha256Hex(`checkmate-commit-v2|${role}|${space}|${ranked ? "ranked" : "unranked"}|${body}`);
}

/** Rebuilds the message from the revealed fields and compares it with the commitment. */
export async function verifyReveal(reveal: Reveal, commitment: string, size: number): Promise<boolean> {
  if (reveal.packages.length > size || new Set(reveal.packages).size !== reveal.packages.length) return false;
  return (
    (await commitTo(reveal.role, reveal.space, reveal.ranked, await sealList(reveal, size))) === commitment
  );
}
