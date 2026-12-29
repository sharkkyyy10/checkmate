import { hex, sha256Hex } from "./bytes.ts";
import type { PackageId } from "./space.ts";

export type Role = "a" | "b";

/** What a party can show a mediator later: the exact set and the salt that hid it. */
export interface Reveal {
  readonly role: Role;
  readonly space: string;
  readonly packages: readonly PackageId[];
  readonly salt: string;
}

export const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(32)));

/** SHA-256 over the role, the deal's fingerprint, a random salt and the sorted set. */
export function commitTo({ role, space, packages, salt }: Reveal): Promise<string> {
  return sha256Hex(`checkmate-commit-v1|${role}|${space}|${salt}|${packages.toSorted().join(",")}`);
}

export async function verifyReveal(reveal: Reveal, commitment: string): Promise<boolean> {
  return (await commitTo(reveal)) === commitment;
}
