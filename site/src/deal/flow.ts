import { sha256Hex, toBase64Url, utf8 } from "./bytes.ts";
import { commitTo, newSalt, type Reveal, type Role } from "./commit.ts";
import { newKey, open, seal } from "./crypto.ts";
import { POINT_BYTES, randomScalar } from "./group.ts";
import {
  type BlindedSet,
  blindSet,
  join,
  matches,
  type Progress,
  raiseToTags,
  readPoints,
  split,
  TAG_BYTES,
} from "./psi.ts";
import type { Facts } from "./receipt.ts";
import { capOf, checkIssues, type Issue, isPackage, type PackageId } from "./space.ts";

/** The encrypted messages of one deal, as the relay stores them. */
export interface Blobs {
  readonly blob1: string;
  readonly blob2?: string | null;
  readonly blob3?: string | null;
  readonly blob4?: string | null;
}

/** What each party keeps on their own device between steps. */
export interface Secrets {
  readonly role: Role;
  readonly key: string;
  readonly issues: readonly Issue[];
  readonly reveal: Reveal;
  /** Initiator only: the blinding secret and what each sent point stands for. */
  readonly scalar?: string;
  readonly order?: BlindedSet["order"];
}

export interface Offer {
  readonly issues: readonly Issue[];
  /** Fingerprint of the issues and a random number, so points from two deals can't be compared. */
  readonly space: string;
  readonly nonce: string;
  readonly points: readonly Uint8Array[];
  readonly commitment: string;
}

export interface Result {
  readonly overlap: readonly PackageId[];
  /** The initiator's ranking of the overlap, best first, when fair pick is on. */
  readonly ranking: readonly PackageId[] | null;
}

/** A message is a small JSON header followed by raw bytes. */
function pack(header: unknown, bytes = new Uint8Array(0)): Uint8Array<ArrayBuffer> {
  const head = utf8(JSON.stringify(header));
  const out = new Uint8Array(4 + head.length + bytes.length);
  new DataView(out.buffer).setUint32(0, head.length);
  out.set(head, 4);
  out.set(bytes, 4 + head.length);
  return out;
}

function unpack(data: Uint8Array<ArrayBuffer>): { header: Record<string, unknown>; bytes: Uint8Array } {
  try {
    const length = new DataView(data.buffer).getUint32(0);
    const header: unknown = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length)));
    if (typeof header !== "object" || header === null) throw new Error();
    return { header: header as Record<string, unknown>, bytes: data.slice(4 + length) };
  } catch {
    throw new Error("The other side sent a message Checkmate can't read.");
  }
}

/** Binds a step to everything sent before it. */
async function context(step: number, blobs: Partial<Blobs>): Promise<string> {
  const before = [blobs.blob1, blobs.blob2, blobs.blob3].slice(0, step - 1).join("|");
  return `checkmate-deal-v1|step ${step}|${await sha256Hex(before)}`;
}

export const fingerprint = (issues: readonly Issue[], nonce: string) =>
  sha256Hex(JSON.stringify([nonce, issues]));
const isHash = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

function readIssues(value: unknown): Issue[] {
  const list = Array.isArray(value) ? value : [];
  const issues = list.map((item: { name?: unknown; values?: unknown }) => ({
    name: String(item?.name ?? ""),
    values: Array.isArray(item?.values) ? item.values.map(String) : [],
  }));
  if (checkIssues(issues)) throw new Error("This deal has issues Checkmate can't read.");
  return issues;
}

function checkChoice(ids: readonly PackageId[], issues: readonly Issue[]): void {
  if (ids.length === 0) throw new Error("Tick at least one package you would accept.");
  if (ids.length > capOf(issues))
    throw new Error(`You can tick up to ${capOf(issues)} packages, 40% of all of them.`);
  if (new Set(ids).size !== ids.length || !ids.every((id) => isPackage(id, issues)))
    throw new Error("Unknown package.");
}

function readList(value: unknown, issues: readonly Issue[]): PackageId[] {
  if (
    !Array.isArray(value) ||
    !value.every((id) => isPackage(id, issues)) ||
    new Set(value).size !== value.length
  )
    throw new Error("The other side sent a result Checkmate can't read.");
  return value as PackageId[];
}

/** Step 1. The initiator blinds their acceptable packages. */
export async function createOffer(
  issues: readonly Issue[],
  accepted: readonly PackageId[],
  progress?: Progress,
): Promise<{ blob1: string; secrets: Secrets }> {
  const problem = checkIssues(issues);
  if (problem) throw new Error(problem);
  checkChoice(accepted, issues);
  const key = newKey();
  const nonce = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const space = await fingerprint(issues, nonce);
  const scalar = randomScalar();
  const { points, order } = await blindSet(accepted, space, scalar, capOf(issues), progress);
  const reveal: Reveal = { role: "a", space, packages: accepted.toSorted(), salt: newSalt() };
  const header = { issues, nonce, commitment: await commitTo(reveal) };
  const blob1 = await seal(key, await context(1, {}), pack(header, join(points, POINT_BYTES)));
  return { blob1, secrets: { role: "a", key, issues, reveal, scalar: scalar.toString(16), order } };
}

export async function readOffer(key: string, blob1: string): Promise<Offer> {
  const { header, bytes } = unpack(await open(key, await context(1, {}), blob1));
  const issues = readIssues(header.issues);
  if (typeof header.nonce !== "string" || !isHash(header.commitment))
    throw new Error("This deal is incomplete.");
  return {
    issues,
    space: await fingerprint(issues, header.nonce),
    nonce: header.nonce,
    points: readPoints(bytes, capOf(issues)),
    commitment: header.commitment,
  };
}

/** Step 2. The responder raises the received points and blinds their own set with the same secret. */
export async function createAnswer(
  key: string,
  blob1: string,
  accepted: readonly PackageId[],
  progress?: Progress,
): Promise<{ blob2: string; secrets: Secrets }> {
  const offer = await readOffer(key, blob1);
  checkChoice(accepted, offer.issues);
  const scalar = randomScalar();
  const tags = await raiseToTags(offer.points, scalar, (s) => progress?.(s / 2));
  const own = await blindSet(accepted, offer.space, scalar, capOf(offer.issues), (s) =>
    progress?.(0.5 + s / 2),
  );
  const reveal: Reveal = { role: "b", space: offer.space, packages: accepted.toSorted(), salt: newSalt() };
  const tagBytes = join(tags, TAG_BYTES);
  const pointBytes = join(own.points, POINT_BYTES);
  const bytes = new Uint8Array(tagBytes.length + pointBytes.length);
  bytes.set(tagBytes);
  bytes.set(pointBytes, tagBytes.length);
  const blob2 = await seal(
    key,
    await context(2, { blob1 }),
    pack({ commitment: await commitTo(reveal) }, bytes),
  );
  return { blob2, secrets: { role: "b", key, issues: offer.issues, reveal } };
}

async function readAnswer(key: string, issues: readonly Issue[], blobs: Blobs) {
  const { header, bytes } = unpack(await open(key, await context(2, blobs), blobs.blob2 ?? ""));
  if (!isHash(header.commitment)) throw new Error("The answer is incomplete.");
  const size = capOf(issues);
  const tags = split(bytes.slice(0, size * TAG_BYTES), TAG_BYTES);
  return { commitment: header.commitment, tags, points: readPoints(bytes.slice(size * TAG_BYTES), size) };
}

/** Step 3, first half. Only the initiator can compute this, and it shows only packages both sides accept. */
export async function findOverlap(secrets: Secrets, blobs: Blobs, progress?: Progress): Promise<PackageId[]> {
  if (!secrets.scalar || !secrets.order)
    throw new Error("Only the person who opened the deal can compute the result.");
  const { tags, points } = await readAnswer(secrets.key, secrets.issues, blobs);
  const theirs = await raiseToTags(points, BigInt(`0x${secrets.scalar}`), progress);
  return matches(secrets.order, tags, theirs);
}

const samePackages = (a: readonly PackageId[], b: readonly PackageId[]) =>
  a.length === b.length && a.toSorted().join() === b.toSorted().join();

/** Step 3, second half. Shares the overlap, and the initiator's ranking of it when fair pick is on. */
export async function createResult(
  secrets: Secrets,
  blobs: Blobs,
  overlap: readonly PackageId[],
  ranking: readonly PackageId[] | null,
): Promise<string> {
  if (ranking && !samePackages(overlap, ranking))
    throw new Error("Rank every package in the overlap exactly once.");
  return seal(secrets.key, await context(3, blobs), pack({ overlap, ranking }));
}

export async function readResult(secrets: Secrets, blobs: Blobs): Promise<Result> {
  const { header } = unpack(await open(secrets.key, await context(3, blobs), blobs.blob3 ?? ""));
  const overlap = readList(header.overlap, secrets.issues).toSorted();
  // The other side computed this list, so check the part I can: everything in it must be mine too.
  const mine = new Set(secrets.reveal.packages);
  if (!overlap.every((id) => mine.has(id)))
    throw new Error("The result contains a package you never accepted. Don't rely on it.");
  if (header.ranking === null) return { overlap, ranking: null };
  const ranking = readList(header.ranking, secrets.issues);
  if (!samePackages(overlap, ranking)) throw new Error("The ranking doesn't match the overlap.");
  return { overlap, ranking };
}

/** Step 4. The responder's ranking of the overlap. */
export async function createRanks(
  secrets: Secrets,
  blobs: Blobs,
  ranking: readonly PackageId[],
): Promise<string> {
  const { overlap } = await readResult(secrets, blobs);
  if (!samePackages(overlap, ranking)) throw new Error("Rank every package in the overlap exactly once.");
  return seal(secrets.key, await context(4, blobs), pack({ ranking }));
}

export async function readRanks(secrets: Secrets, blobs: Blobs): Promise<PackageId[]> {
  const { header } = unpack(await open(secrets.key, await context(4, blobs), blobs.blob4 ?? ""));
  const ranking = readList(header.ranking, secrets.issues);
  const { overlap } = await readResult(secrets, blobs);
  if (!samePackages(overlap, ranking)) throw new Error("The ranking doesn't match the overlap.");
  return ranking;
}

/** Everything both sides put on the receipt, read back from the encrypted messages. */
export async function readFacts(secrets: Secrets, blobs: Blobs): Promise<Facts> {
  const { nonce, space, commitment } = await readOffer(secrets.key, blobs.blob1);
  const answer = await readAnswer(secrets.key, secrets.issues, blobs);
  const own = await commitTo(secrets.reveal);
  if (own !== (secrets.reveal.role === "a" ? commitment : answer.commitment))
    throw new Error("The deal no longer holds the list this browser sealed. Don't rely on it.");
  const { ranking } = await readResult(secrets, blobs);
  if (!ranking) throw new Error("This deal was made without rankings, so it has no receipt.");
  return {
    issues: secrets.issues,
    nonce,
    space,
    commitments: { a: commitment, b: answer.commitment },
    rankings: { a: ranking, b: await readRanks(secrets, blobs) },
    transcript: await sha256Hex([blobs.blob1, blobs.blob2, blobs.blob3, blobs.blob4].join("|")),
  };
}
