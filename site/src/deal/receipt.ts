import { sha256Hex } from "./bytes.ts";
import { type Reveal, type Role, verifyReveal } from "./commit.ts";
import { fairPick, RULE } from "./fairpick.ts";
import { fingerprint } from "./flow.ts";
import { checkIssues, describePackage, type Issue, isPackage, type PackageId } from "./space.ts";

export const RECEIPT_FORMAT = "checkmate-receipt-v1";
export const PROOF_FORMAT = "checkmate-proof-v1";

/** Everything a mediator needs to redo the pick. Both sides build exactly the same one. */
export interface Receipt {
  readonly format: typeof RECEIPT_FORMAT;
  readonly rule: typeof RULE;
  readonly issues: readonly Issue[];
  readonly nonce: string;
  readonly space: string;
  readonly commitments: { readonly a: string; readonly b: string };
  readonly rankings: { readonly a: readonly PackageId[]; readonly b: readonly PackageId[] };
  readonly pick: PackageId;
  readonly pickText: string;
  /** Hash of the four encrypted messages. */
  readonly transcript: string;
}
/** One side's private list and salt. Its owner decides who sees it. */
export interface Proof extends Reveal {
  readonly format: typeof PROOF_FORMAT;
}

export type Facts = Pick<Receipt, "issues" | "nonce" | "space" | "commitments" | "rankings" | "transcript">;

export function createReceipt(facts: Facts): Receipt {
  const pick = fairPick(facts.rankings.a, facts.rankings.b);
  if (!pick) throw new Error("Without an overlap there is nothing to put on a receipt.");
  return normal({
    ...facts,
    format: RECEIPT_FORMAT,
    rule: RULE,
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

const isReceipt = (value: unknown): value is Receipt => {
  const r = value as Receipt | null;
  const lists = [r?.rankings?.a, r?.rankings?.b];
  return (
    r?.format === RECEIPT_FORMAT &&
    Array.isArray(r.issues) &&
    r.issues.every(
      (i) =>
        typeof i?.name === "string" &&
        Array.isArray(i.values) &&
        i.values.every((v: unknown) => typeof v === "string"),
    ) &&
    checkIssues(r.issues) === null &&
    [r.nonce, r.space, r.pick, r.pickText, r.transcript, r.commitments?.a, r.commitments?.b].every(
      (s) => typeof s === "string",
    ) &&
    lists.every((list) => Array.isArray(list) && list.every((id) => isPackage(id, r.issues)))
  );
};
const isProof = (value: unknown): value is Proof => {
  const p = value as Proof | null;
  return (
    p?.format === PROOF_FORMAT &&
    (p.role === "a" || p.role === "b") &&
    typeof p.space === "string" &&
    typeof p.salt === "string" &&
    Array.isArray(p.packages) &&
    p.packages.every((id) => typeof id === "string")
  );
};

async function checkReceipt(receipt: Receipt): Promise<Check> {
  const { rankings, issues, nonce, space, pick, pickText, rule } = receipt;
  let expected: PackageId | null = null;
  try {
    expected = fairPick(rankings.a, rankings.b);
  } catch {
    expected = null;
  }
  const ok =
    rule === RULE &&
    expected === pick &&
    pickText === describePackage(pick, issues) &&
    (await fingerprint(issues, nonce)) === space;
  return {
    ok,
    text: ok
      ? `The pick follows from the two rankings: ${pickText}.`
      : "The pick doesn't follow from this receipt. Someone changed it, or it uses another rule.",
  };
}

async function checkProof(receipt: Receipt, proof: Proof): Promise<Check> {
  const who = SIDE[proof.role];
  if (proof.space !== receipt.space)
    return { ok: false, text: `${who}: this proof belongs to another deal.` };
  if (!(await verifyReveal(proof, receipt.commitments[proof.role])))
    return { ok: false, text: `${who}: this list is not the one sealed at the start.` };
  if (!receipt.rankings[proof.role].every((id) => proof.packages.includes(id)))
    return { ok: false, text: `${who}: the overlap contains packages that are not on their sealed list.` };
  return {
    ok: true,
    text: `${who} sealed exactly this list of ${proof.packages.length} packages, and the pick is on it.`,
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
    const both = a.packages.filter((id) => b.packages.includes(id)).toSorted();
    const ok = both.join() === receipt.rankings.a.toSorted().join();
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
