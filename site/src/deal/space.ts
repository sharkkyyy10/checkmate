/** One thing to settle, with the values it can take. */
export interface Issue {
  readonly name: string;
  readonly values: readonly string[];
}
/** One full proposal: a value index for every issue, as "03.00.11". Sorting ids sorts packages. */
export type PackageId = string;

export const MAX_ISSUES = 4;
/** Enough for every day of a month. */
export const MAX_VALUES = 31;
/** Four issues with twelve values each. The messages for this many still fit the relay's 512 KiB. */
export const MAX_PACKAGES = 20_736;
/** With fewer packages, a 40% cap would leave nothing to choose from. */
export const MIN_PACKAGES = 5;
const CAP_SHARE = 0.4;
const MAX_LABEL = 60;

export const packageCount = (issues: readonly Issue[]) => issues.reduce((n, i) => n * i.values.length, 1);

/** Nobody may tick more than 40% of all packages, or they could read the other side's set off the result. */
export const capOf = (issues: readonly Issue[]) => Math.floor(CAP_SHARE * packageCount(issues));

export function checkIssues(issues: readonly Issue[]): string | null {
  if (issues.length === 0) return "Add at least one issue.";
  if (issues.length > MAX_ISSUES) return `Use up to ${MAX_ISSUES} issues.`;
  for (const { name, values } of issues) {
    if (!name.trim() || name.length > MAX_LABEL)
      return `Every issue needs a name of up to ${MAX_LABEL} characters.`;
    if (values.length < 2) return `“${name}” needs at least two values.`;
    if (values.length > MAX_VALUES)
      return `“${name}” has ${values.length} values. The limit is ${MAX_VALUES}.`;
    if (values.some((v) => !v.trim() || v.length > MAX_LABEL))
      return `A value of “${name}” is empty or too long.`;
    if (new Set(values).size !== values.length) return `“${name}” lists the same value twice.`;
  }
  const count = packageCount(issues);
  if (count < MIN_PACKAGES)
    return `That makes only ${count} packages. Add values until there are at least ${MIN_PACKAGES}.`;
  if (count > MAX_PACKAGES)
    return `That makes ${count.toLocaleString("en")} packages. The limit is ${MAX_PACKAGES.toLocaleString("en")}, so use fewer or coarser values.`;
  return null;
}

export const toId = (indices: readonly number[]): PackageId =>
  indices.map((i) => String(i).padStart(2, "0")).join(".");
export const toIndices = (id: PackageId): number[] => id.split(".").map(Number);

export function isPackage(id: unknown, issues: readonly Issue[]): id is PackageId {
  if (typeof id !== "string" || !/^\d\d(?:\.\d\d){0,3}$/.test(id)) return false;
  const indices = toIndices(id);
  return indices.length === issues.length && indices.every((v, i) => v < (issues[i]?.values.length ?? 0));
}

export function allPackages(issues: readonly Issue[]): PackageId[] {
  let rows: number[][] = [[]];
  for (const { values } of issues) rows = rows.flatMap((row) => values.map((_, v) => [...row, v]));
  return rows.map(toId);
}

export function describePackage(id: PackageId, issues: readonly Issue[]): string {
  return toIndices(id)
    .map((v, i) => `${issues[i]?.name}: ${issues[i]?.values[v]}`)
    .join(", ");
}

/** Reads "€100..€1200 step 100" or a comma-separated list. */
export function parseValues(input: string): string[] {
  const range = input
    .trim()
    .match(/^(\D*?)(\d+(?:\.\d+)?)(\D*?)\s*\.\.\s*\D*?(\d+(?:\.\d+)?)\D*?\s+step\s+\D*?(\d+(?:\.\d+)?)/i);
  if (range) {
    const [, before = "", from, after = "", to, by] = range;
    const [low, high, step] = [Number(from), Number(to), Number(by)];
    const count = Math.floor((high - low) / step + 1e-9) + 1;
    // One more than allowed is enough for the check to complain about it.
    if (step > 0 && count > 0)
      return Array.from(
        { length: Math.min(count, 200) },
        (_, i) => `${before}${Number((low + i * step).toFixed(6))}${after}`,
      );
  }
  return input
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** The package nearest the middle of the overlap; ties go to the smallest id. */
export function midpoint(overlap: readonly PackageId[], issues: readonly Issue[]): PackageId | null {
  const points = overlap.toSorted().map((id) => ({
    id,
    at: toIndices(id).map((v, i) => v / Math.max(1, (issues[i]?.values.length ?? 1) - 1)),
  }));
  const centre = issues.map((_, i) => points.reduce((sum, p) => sum + (p.at[i] ?? 0), 0) / points.length);
  let best: { id: PackageId; distance: number } | null = null;
  for (const { id, at } of points) {
    const distance = at.reduce((sum, v, i) => sum + (v - (centre[i] ?? 0)) ** 2, 0);
    if (!best || distance < best.distance - 1e-12) best = { id, distance };
  }
  return best?.id ?? null;
}
