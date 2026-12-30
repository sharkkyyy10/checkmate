import { fromBase64Url, join, sha256Hex, split, toBase64Url } from "./bytes.ts";
import { newKey, open, seal } from "./crypto.ts";
import { pack, unpack } from "./envelope.ts";
import { POINT_BYTES } from "./group.ts";
import { compute, type Progress } from "./pool.ts";
import { type Match, matches, raiseToTags, readPoints, TAG_BYTES } from "./psi.ts";
import {
  arrange,
  commitTo,
  newSeed,
  packageMessage,
  type Reveal,
  type Role,
  type Sealed,
  sealList,
  secretOf,
} from "./seal.ts";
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
  readonly key: string;
  readonly issues: readonly Issue[];
  readonly reveal: Reveal;
}

/** What someone accepts. `ranked` means the list is in order of preference, best first. */
export interface Choice {
  readonly packages: readonly PackageId[];
  readonly ranked: boolean;
}

/** One side's sealed list as the other side sees it. */
export interface Side extends Sealed {
  readonly ranked: boolean;
  readonly commitment: string;
}
export interface Offer extends Side {
  readonly issues: readonly Issue[];
  /** Fingerprint of the issues and a random number, so points from two deals can't be compared. */
  readonly space: string;
  readonly nonce: string;
}

export interface Result {
  readonly matches: readonly Match[];
  /** Each side's ranking of the overlap, best first; null for a side that didn't rank. */
  readonly rankings: Readonly<Record<Role, readonly PackageId[] | null>>;
}

/** Binds a step to everything sent before it. */
async function context(step: number, blobs: Partial<Blobs>): Promise<string> {
  const before = [blobs.blob1, blobs.blob2, blobs.blob3].slice(0, step - 1).join("|");
  return `checkmate-deal-v2|step ${step}|${await sha256Hex(before)}`;
}

export const fingerprint = (issues: readonly Issue[], nonce: string) =>
  sha256Hex(JSON.stringify([nonce, issues]));

function readIssues(value: unknown): Issue[] {
  const list = Array.isArray(value) ? value : [];
  const issues = list.map((item: { name?: unknown; values?: unknown }) => ({
    name: String(item?.name ?? ""),
    values: Array.isArray(item?.values) ? item.values.map(String) : [],
  }));
  if (checkIssues(issues)) throw new Error("This deal has issues Checkmate can't read.");
  return issues;
}

function readBytes(value: unknown, length: number): Uint8Array {
  let bytes = new Uint8Array(0);
  try {
    if (typeof value === "string") bytes = fromBase64Url(value);
  } catch {
    bytes = new Uint8Array(0);
  }
  if (bytes.length !== length) throw new Error("The other side sent an incomplete message.");
  return bytes;
}

function checkChoice({ packages }: Choice, issues: readonly Issue[]): void {
  if (packages.length === 0) throw new Error("Tick at least one package you would accept.");
  if (packages.length > capOf(issues))
    throw new Error(`You can tick up to ${capOf(issues)} packages, 40% of all of them.`);
  if (new Set(packages).size !== packages.length || !packages.every((id) => isPackage(id, issues)))
    throw new Error("Unknown package.");
}

const revealFor = (role: Role, space: string, { packages, ranked }: Choice): Reveal => ({
  role,
  space,
  ranked,
  packages: ranked ? packages : packages.toSorted(),
  seed: newSeed(),
});

async function readSide(
  role: Role,
  space: string,
  header: Record<string, unknown>,
  points: Uint8Array[],
): Promise<Side> {
  const sealed = { points, publicKey: readBytes(header.publicKey, POINT_BYTES) };
  const ranked = header.ranked === true;
  return { ...sealed, ranked, commitment: await commitTo(role, space, ranked, sealed) };
}

/** Step 1. The initiator seals their list, in order of preference. */
export async function createOffer(
  issues: readonly Issue[],
  choice: Choice,
  progress?: Progress,
): Promise<{ blob1: string; secrets: Secrets }> {
  const problem = checkIssues(issues);
  if (problem) throw new Error(problem);
  checkChoice(choice, issues);
  const key = newKey();
  const nonce = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const reveal = revealFor("a", await fingerprint(issues, nonce), choice);
  const { points, publicKey } = await sealList(reveal, capOf(issues), progress);
  const header = { issues, nonce, ranked: choice.ranked, publicKey: toBase64Url(publicKey) };
  const blob1 = await seal(key, await context(1, {}), pack(header, join(points, POINT_BYTES)));
  return { blob1, secrets: { key, issues, reveal } };
}

export async function readOffer(key: string, blob1: string): Promise<Offer> {
  const { header, body } = unpack(await open(key, await context(1, {}), blob1));
  const issues = readIssues(header.issues);
  if (typeof header.nonce !== "string") throw new Error("This deal is incomplete.");
  const space = await fingerprint(issues, header.nonce);
  const side = await readSide("a", space, header, readPoints(body, capOf(issues)));
  return { ...side, issues, space, nonce: header.nonce };
}

/** Step 2. The responder raises the received points and seals their own list with the same secret. */
export async function createAnswer(
  key: string,
  blob1: string,
  choice: Choice,
  progress?: Progress,
): Promise<{ blob2: string; secrets: Secrets }> {
  const { issues, space, points } = await readOffer(key, blob1);
  checkChoice(choice, issues);
  const reveal = revealFor("b", space, choice);
  const tags = await raiseToTags(points, secretOf(reveal), (s) => progress?.(s / 2));
  const own = await sealList(reveal, capOf(issues), (s) => progress?.(0.5 + s / 2));
  const header = { ranked: choice.ranked, publicKey: toBase64Url(own.publicKey) };
  const body = join([join(tags, TAG_BYTES), join(own.points, POINT_BYTES)]);
  return {
    blob2: await seal(key, await context(2, { blob1 }), pack(header, body)),
    secrets: { key, issues, reveal },
  };
}

async function readAnswer(
  { key, issues, reveal }: Secrets,
  blobs: Blobs,
): Promise<Side & { tags: Uint8Array[] }> {
  const { header, body } = unpack(await open(key, await context(2, blobs), blobs.blob2 ?? ""));
  const at = capOf(issues) * TAG_BYTES;
  const side = await readSide("b", reveal.space, header, readPoints(body.slice(at), capOf(issues)));
  return { ...side, tags: split(body.slice(0, at), TAG_BYTES) };
}

/** Step 3, first half. Only the initiator can compute this, and it shows only packages both sides accept. */
export async function findOverlap(secrets: Secrets, blobs: Blobs, progress?: Progress): Promise<Match[]> {
  const { tags, points } = await readAnswer(secrets, blobs);
  const theirs = await raiseToTags(points, secretOf(secrets.reveal), progress);
  return matches(arrange(secrets.reveal, capOf(secrets.issues)), tags, theirs);
}

const pairsOf = (role: Role, space: string, found: readonly Match[], side: Sealed) =>
  found.map((m) => ({ message: packageMessage(space, m.id), point: side.points[m[role]] as Uint8Array }));

/** Proves that every package of the overlap really sits in the named slot of the message this side sent. */
async function proofFor(secrets: Secrets, blobs: Blobs, found: readonly Match[]): Promise<string | null> {
  if (found.length === 0) return null;
  const { role, space } = secrets.reveal;
  const side = role === "a" ? await readOffer(secrets.key, blobs.blob1) : await readAnswer(secrets, blobs);
  const pairs = pairsOf(role, space, found, side);
  return toBase64Url(await compute({ kind: "prove", secret: secretOf(secrets.reveal), pairs }));
}

/** Proofs that already passed: the page reads the same result several times. */
const passed = new Set<string>();

async function checkProof(
  role: Role,
  space: string,
  found: readonly Match[],
  side: Side,
  proof: unknown,
): Promise<void> {
  if (found.length === 0) return;
  const claim = JSON.stringify([role, space, side.commitment, found, proof]);
  if (passed.has(claim)) return;
  const task = {
    kind: "verify" as const,
    key: side.publicKey,
    pairs: pairsOf(role, space, found, side),
    proof: readBytes(proof, 64),
  };
  if (!(await compute(task)))
    throw new Error(
      "The other side's proof is wrong: the result doesn't follow from the list they sealed. Don't rely on it.",
    );
  passed.add(claim);
}

/** Step 3, second half. Shares the overlap with a proof. */
export async function createResult(secrets: Secrets, blobs: Blobs, found: readonly Match[]): Promise<string> {
  const header = {
    matches: found.map((m) => [m.id, m.a, m.b]),
    proof: await proofFor(secrets, blobs, found),
  };
  return seal(secrets.key, await context(3, blobs), pack(header));
}

function readMatches(value: unknown, issues: readonly Issue[]): Match[] {
  const slot = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < capOf(issues);
  const rows = Array.isArray(value) ? value : [null];
  const found = rows.map((row) => {
    if (!Array.isArray(row) || !isPackage(row[0], issues) || !slot(row[1]) || !slot(row[2]))
      throw new Error("The other side sent a result Checkmate can't read.");
    return { id: row[0], a: row[1] as number, b: row[2] as number };
  });
  for (const part of ["id", "a", "b"] as const)
    if (new Set(found.map((m) => m[part])).size !== found.length)
      throw new Error("The other side sent the same package twice.");
  return found.toSorted((x, y) => (x.id < y.id ? -1 : 1));
}

/** Reads the overlap and checks everything this side can check about it. */
export async function readResult(secrets: Secrets, blobs: Blobs): Promise<Result> {
  const { header } = unpack(await open(secrets.key, await context(3, blobs), blobs.blob3 ?? ""));
  const found = readMatches(header.matches, secrets.issues);
  const { role, space } = secrets.reveal;
  const mine = arrange(secrets.reveal, capOf(secrets.issues));
  if (!found.every((m) => mine[m[role]] === m.id))
    throw new Error("The result contains a package you never accepted. Don't rely on it.");
  const offer = await readOffer(secrets.key, blobs.blob1);
  if (role === "b") await checkProof("a", space, found, offer, header.proof);
  const answer = await readAnswer(secrets, blobs);
  const ranking = (side: Side, by: Role) =>
    side.ranked ? found.toSorted((x, y) => x[by] - y[by]).map((m) => m.id) : null;
  return { matches: found, rankings: { a: ranking(offer, "a"), b: ranking(answer, "b") } };
}

/** Step 4. The responder's browser has checked the result and proves its own half. */
export async function createConfirmation(secrets: Secrets, blobs: Blobs): Promise<string> {
  const result = await readResult(secrets, blobs);
  return seal(
    secrets.key,
    await context(4, blobs),
    pack({ proof: await proofFor(secrets, blobs, result.matches) }),
  );
}

export async function readConfirmation(secrets: Secrets, blobs: Blobs): Promise<void> {
  const { header } = unpack(await open(secrets.key, await context(4, blobs), blobs.blob4 ?? ""));
  const { matches: found } = await readResult(secrets, blobs);
  await checkProof("b", secrets.reveal.space, found, await readAnswer(secrets, blobs), header.proof);
}

/** Everything a receipt needs, read back from the encrypted messages. */
export async function readFacts(secrets: Secrets, blobs: Blobs) {
  await readConfirmation(secrets, blobs);
  const offer = await readOffer(secrets.key, blobs.blob1);
  const answer = await readAnswer(secrets, blobs);
  const result = await readResult(secrets, blobs);
  return {
    issues: secrets.issues,
    nonce: offer.nonce,
    space: offer.space,
    commitments: { a: offer.commitment, b: answer.commitment },
    overlap: result.matches.map((m) => m.id),
    rankings: result.rankings,
    transcript: await sha256Hex([blobs.blob1, blobs.blob2, blobs.blob3, blobs.blob4].join("|")),
  };
}
