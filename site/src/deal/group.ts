// The only file that knows the curve library. Everything else sees points as 32 bytes and secrets as scalars.
import { ristretto255, ristretto255_hasher } from "@noble/curves/ed25519.js";

export const POINT_BYTES = 32;
const DST = "checkmate-deal-v1-ristretto255_XMD:SHA-512_R255MAP_RO_";
const { Point } = ristretto255;
type Point = InstanceType<typeof Point>;

/** A uniformly random non-zero scalar: 64 random bytes reduced modulo the group order. */
export function randomScalar(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(64));
  const wide = bytes.reduce((n, byte) => (n << 8n) | BigInt(byte), 0n);
  return (wide % (Point.Fn.ORDER - 1n)) + 1n;
}

const encode = (point: Point): Uint8Array => point.toBytes();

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
export function hashAndRaise(message: Uint8Array, secret: bigint): Uint8Array {
  return encode(ristretto255_hasher.hashToCurve(message, { DST }).multiply(secret));
}

/** point^secret */
export function raise(point: Uint8Array, secret: bigint): Uint8Array {
  return encode(decode(point).multiply(secret));
}

/** A point nobody knows the origin of. It can't match a real package and looks like any other. */
export function decoy(): Uint8Array {
  return encode(
    ristretto255_hasher.hashToCurve(crypto.getRandomValues(new Uint8Array(64)), { DST: `${DST}decoy` }),
  );
}
