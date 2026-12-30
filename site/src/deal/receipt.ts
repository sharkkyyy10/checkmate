import { sha256Hex } from "./bytes.ts";
import { propose, type Rankings, type Rule } from "./fairpick.ts";
import { fingerprint, type readFacts } from "./flow.ts";
import { type Reveal, type Role, verifyReveal } from "./seal.ts";
import { capOf, checkIssues, describePackage, isPackage, type PackageId } from "./space.ts";

export const RECEIPT_FORMAT = "checkmate-receipt-v2";
export const PROOF_FORMAT = "checkmate-proof-v2";

export type Facts = Awaited<ReturnType<typeof readFacts>>;
/** Everything a mediator needs to redo the pick. Both sides build exactly the same one. */
export interface Receipt extends Facts {
  readonly format: typeof RECEIPT_FORMAT;
  readonly rule: Rule;
  readonly pick: PackageId;
  readonly pickText: string;
}
/** One side's private list, order and seed. Its owner decides who sees it. */
export interface Proof extends Reveal {
  readonly format: typeof PROOF_FORMAT;
}

export function createReceipt(facts: Facts): Receipt {
  const { pick, rule } = propose(facts.overlap, facts.rankings, facts.issues);
  if (!pick) throw new Error("Without an overlap there is nothing to put on a receipt.");
  return normal({
    ...facts,
    format: RECEIPT_FORMAT,
    rule,
    pick,
    pickText: describePackage(pick, facts.issues),
  });
}

/** Rebuilds the receipt with its fields in one fixed order, so equal receipts have equal hashes. */
function normal(r: Receipt): Receipt {
  return {
    format: r.format,
    rule: r.rule,
    issues: r.issues.map(({ name, values }) => ({ name, values })),
    nonce: r.nonce,
    space: r.space,
    commitments: { a: r.commitments.a, b: r.commitments.b },
    overlap: r.overlap,
    rankings: { a: r.rankings.a, b: r.rankings.b },
    pick: r.pick,
    pickText: r.pickText,
    transcript: r.transcript,
  };
}

export const receiptHash = (receipt: Receipt) => sha256Hex(JSON.stringify(normal(receipt)));
export const createProof = (reveal: Reveal): Proof => ({ format: PROOF_FORMAT, ...reveal });

export interface Check {
  readonly ok: boolean;
  readonly text: string;
}

const SIDE: Readonly<Record<Role, string>> = {
  a: "The side that opened the deal",
  b: "The side that answered",
};
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

const isReceipt = (value: unknown): value is Receipt => {
  const r = value as Receipt | null;
  if (r?.format !== RECEIPT_FORMAT || !Array.isArray(r.issues)) return false;
  const { issues, rankings } = r;
  const packages = (list: unknown) => strings(list) && list.every((id) => isPackage(id, issues));
  return (
    issues.every((i) => typeof i?.name === "string" && strings(i.values)) &&
    checkIssues(issues) === null &&
    strings([r.nonce, r.space, r.pick, r.pickText, r.transcript, r.commitments?.a, r.commitments?.b]) &&
    packages(r.overlap) &&
    [rankings?.a, rankings?.b].every((list) => list === null || packages(list))
  );
};
const isProof = (value: unknown): value is Proof => {
  const p = value as Proof | null;
  return (
    p?.format === PROOF_FORMAT &&
    (p.role === "a" || p.role === "b") &&
    typeof p.ranked === "boolean" &&
    strings([p.space, p.seed]) &&
    strings(p.packages)
  );
};

const same = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

function redo(overlap: readonly PackageId[], rankings: Rankings, receipt: Receipt): boolean {
  const lists = [rankings.a, rankings.b].filter((l) => l !== null);
  if (!lists.every((l) => same(l.toSorted(), overlap.toSorted()))) return false;
  const { pick, rule } = propose(overlap, rankings, receipt.issues);
  return pick === receipt.pick && rule === receipt.rule;
}

async function checkReceipt(receipt: Receipt): Promise<Check> {
  const { rankings, overlap, issues, nonce, space, pick, pickText } = receipt;
  const ok =
    redo(overlap, rankings, receipt) &&
    pickText === describePackage(pick, issues) &&
    (await fingerprint(issues, nonce)) === space;
  return {
    ok,
    text: ok
      ? `The pick follows from the overlap and the rankings: ${pickText}.`
      : "The pick doesn't follow from this receipt. Someone changed it, or it uses another rule.",
  };
}

async function checkProof(receipt: Receipt, proof: Proof): Promise<Check> {
  const who = SIDE[proof.role];
  if (proof.space !== receipt.space)
    return { ok: false, text: `${who}: this proof belongs to another deal.` };
  if (!(await verifyReveal(proof, receipt.commitments[proof.role], capOf(receipt.issues))))
    return { ok: false, text: `${who}: this list is not the one sealed at the start.` };
  if (!receipt.overlap.every((id) => proof.packages.includes(id)))
    return { ok: false, text: `${who}: the overlap contains packages that are not on their sealed list.` };
  const ranking = proof.ranked ? proof.packages.filter((id) => receipt.overlap.includes(id)) : null;
  if (JSON.stringify(ranking) !== JSON.stringify(receipt.rankings[proof.role]))
    return { ok: false, text: `${who}: the ranking on the receipt is not the order they sealed.` };
  return {
    ok: true,
    text: `${who} sealed exactly this list of ${proof.packages.length} packages, in this order, and the pick is on it.`,
  };
}

/** What a mediator runs: any mix of one receipt and up to two proofs. */
export async function checkFiles(files: readonly unknown[]): Promise<Check[]> {
  const receipts = files.filter(isReceipt);
  const proofs = files.filter(isProof);
  const [receipt] = receipts;
  if (!receipt || receipts.length > 1)
    return [{ ok: false, text: "Choose exactly one receipt, and any proofs with it." }];
  const checks = [await checkReceipt(receipt)];
  for (const proof of proofs) checks.push(await checkProof(receipt, proof));
  const [a, b] = [proofs.find((p) => p.role === "a"), proofs.find((p) => p.role === "b")];
  if (a && b) {
    const ok = same(
      a.packages.filter((id) => b.packages.includes(id)).toSorted(),
      receipt.overlap.toSorted(),
    );
    checks.push({
      ok,
      text: ok
        ? "The overlap is complete: nothing was left out."
        : "The overlap doesn't match the two sealed lists.",
    });
  }
  if (receipts.length + proofs.length < files.length)
    checks.push({ ok: false, text: "One of the files is not a receipt or a proof." });
  return checks;
}
