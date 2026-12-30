import { type Issue, midpoint, type PackageId, toIndices } from "./space.ts";

/** The rule's name goes into every receipt, so a later change can't be confused with this version. */
export type Rule = "fair-pick-v1" | "midpoint-v1";
export type Rankings = Readonly<Record<"a" | "b", readonly PackageId[] | null>>;

/** Two rankings give the fair pick. If someone didn't rank, it is the package nearest the middle. */
export function propose(
  overlap: readonly PackageId[],
  { a, b }: Rankings,
  issues: readonly Issue[],
): { pick: PackageId | null; rule: Rule } {
  return a && b
    ? { pick: fairPick(a, b), rule: "fair-pick-v1" }
    : { pick: midpoint(overlap, issues), rule: "midpoint-v1" };
}

/**
 * Picks the package whose least happy side is as happy as possible. Ties go to the larger product of both sides'
 * scores, then to the smallest id. A package in place r of n scores n − 1 − r, so whole numbers decide everything.
 */
export function fairPick(a: readonly PackageId[], b: readonly PackageId[]): PackageId | null {
  const places = new Map(b.map((id, i) => [id, i]));
  if (
    a.length !== b.length ||
    places.size !== b.length ||
    new Set(a).size !== a.length ||
    !a.every((id) => places.has(id))
  )
    throw new Error("Both rankings must hold the same packages.");
  let best: { id: PackageId; low: number; product: number } | null = null;
  a.forEach((id, place) => {
    const [mine, theirs] = [a.length - 1 - place, b.length - 1 - (places.get(id) as number)];
    const [low, product] = [Math.min(mine, theirs), mine * theirs];
    if (
      !best ||
      low > best.low ||
      (low === best.low && (product > best.product || (product === best.product && id < best.id)))
    )
      best = { id, low, product };
  });
  return (best as { id: PackageId } | null)?.id ?? null;
}

/** What someone wants on one issue: the value they like best, and how much the issue matters (0 = not at all). */
export interface Preference {
  readonly best: number;
  readonly weight: number;
}

/** A first ranking from simple preferences: the closer to the favourite values, the higher. */
export function rankBy(
  overlap: readonly PackageId[],
  issues: readonly Issue[],
  preferences: readonly Preference[],
): PackageId[] {
  const cost = (id: PackageId) =>
    toIndices(id).reduce((sum, v, i) => {
      const { best, weight } = preferences[i] ?? { best: 0, weight: 0 };
      return sum + (weight * Math.abs(v - best)) / Math.max(1, (issues[i]?.values.length ?? 1) - 1);
    }, 0);
  return overlap
    .map((id) => ({ id, cost: cost(id) }))
    .toSorted((x, y) => (Math.abs(x.cost - y.cost) > 1e-9 ? x.cost - y.cost : x.id < y.id ? -1 : 1))
    .map(({ id }) => id);
}
