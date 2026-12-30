// The only file that knows the curve library. Everything else sees points as 32 bytes and secrets as scalars.
import { mulAddUnsafe, pippenger } from "@noble/curves/abstract/curve.js";
import { ristretto255, ristretto255_hasher } from "@noble/curves/ed25519.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { join, utf8 } from "./bytes.ts";

export const POINT_BYTES = 32;
export const PROOF_BYTES = 64;
const DST = "checkmate-deal-v2-ristretto255_XMD:SHA-512_R255MAP_RO_";
const { Point } = ristretto255;
type Point = InstanceType<typeof Point>;
const ORDER = Point.Fn.ORDER;

const reduce = (bytes: Uint8Array) => bytes.reduce((n, byte) => (n << 8n) | BigInt(byte), 0n) % ORDER;
const mod = (n: bigint) => ((n % ORDER) + ORDER) % ORDER;

/** A non-zero scalar from 64 uniform bytes. */
export const toScalar = (wide: Uint8Array): bigint => (reduce(wide) % (ORDER - 1n)) + 1n;
export const randomScalar = () => toScalar(crypto.getRandomValues(new Uint8Array(64)));

const encode = (point: Point): Uint8Array => point.toBytes();
const hashed = (message: Uint8Array, dst = DST): Point =>
  ristretto255_hasher.hashToCurve(message, { DST: dst });

function decode(bytes: Uint8Array): Point {
  let point: Point;
  try {
    point = Point.fromBytes(bytes);
  } catch {
    throw new Error("The other side sent a value that isn't a valid point.");
  }
  if (point.equals(Point.ZERO))
    throw new Error("The other side sent the zero point, which would break the blinding.");
  return point;
}

/** H(message)^secret */
export const hashAndRaise = (message: Uint8Array, secret: bigint) => encode(hashed(message).multiply(secret));
/** point^secret */
export const raise = (point: Uint8Array, secret: bigint) => encode(decode(point).multiply(secret));
/** G^secret: names a secret without showing it. */
export const publicKey = (secret: bigint) => encode(Point.BASE.multiply(secret));
/** A point that stands for no package. It looks like any other. */
export const decoy = (seed: Uint8Array) => encode(hashed(seed, `${DST}decoy`));

/** A message and the point that should be H(message)^secret. */
export interface Pair {
  readonly message: Uint8Array;
  readonly point: Uint8Array;
}

/** Σ points[i]·weights[i]. Sharing the work makes this many times faster than one by one. */
const sum = (points: Point[], weights: bigint[]): Point =>
  points.length < 8 ? mulAddUnsafe(Point, points, weights) : pippenger(Point, points, weights);

/** Folds many pairs into one with weights nobody can choose, as in RFC 9497 (batched DLEQ proofs). */
function fold(key: Uint8Array, pairs: readonly Pair[]): { left: Point; right: Point; bases: Uint8Array } {
  const bases = pairs.map(({ message }) => hashed(message));
  const all = join([key, ...bases.map(encode), ...pairs.map((p) => p.point)], POINT_BYTES);
  const seed = sha512(join([utf8("checkmate-dleq-v2-seed|"), all]));
  // 128 random bits per weight leave a cheater a chance of 2^-128.
  const weights = pairs.map((_, i) => reduce(sha512(join([seed, utf8(`|${i}`)])).slice(0, 16)) + 1n);
  // Everything here is known to both sides, so variable-time arithmetic is safe.
  const left = sum(bases, weights);
  const right = sum(
    pairs.map((p) => decode(p.point)),
    weights,
  );
  return { left, right, bases: seed };
}

const challenge = (seed: Uint8Array, key: Uint8Array, ...points: Point[]) =>
  reduce(sha512(join([utf8("checkmate-dleq-v2-challenge|"), seed, key, ...points.map(encode)])));

const toBytes = (n: bigint) =>
  Uint8Array.from({ length: 32 }, (_, i) => Number((n >> BigInt(8 * (31 - i))) & 255n));

/** Proves that every point is H(message)^secret for the one secret behind the public key, without showing it. */
export function prove(secret: bigint, pairs: readonly Pair[]): Uint8Array<ArrayBuffer> {
  const key = publicKey(secret);
  const { left, right, bases } = fold(key, pairs);
  const nonce = randomScalar();
  const c = challenge(bases, key, left, right, Point.BASE.multiply(nonce), left.multiply(nonce));
  return join([toBytes(c), toBytes(mod(nonce - c * secret))]);
}

export function verify(key: Uint8Array, pairs: readonly Pair[], proof: Uint8Array): boolean {
  if (proof.length !== PROOF_BYTES || pairs.length === 0) return false;
  const [c, r] = [0, 32].map((at) =>
    proof.slice(at, at + 32).reduce((n, b) => (n << 8n) | BigInt(b), 0n),
  ) as [bigint, bigint];
  if (c >= ORDER || r >= ORDER) return false;
  const { left, right, bases } = fold(key, pairs);
  const t1 = Point.BASE.multiplyUnsafe(r).add(decode(key).multiplyUnsafe(c));
  const t2 = left.multiplyUnsafe(r).add(right.multiplyUnsafe(c));
  return challenge(bases, key, left, right, t1, t2) === c;
}
