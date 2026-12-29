import { describe, expect, it } from "vitest";
import { fairPick, rankBy } from "../src/deal/fairpick.ts";
import {
  createAnswer,
  createOffer,
  createRanks,
  createResult,
  findOverlap,
  readFacts,
} from "../src/deal/flow.ts";
import { checkFiles, createProof, createReceipt, receiptHash } from "../src/deal/receipt.ts";
import type { Issue } from "../src/deal/space.ts";
import { rng } from "../src/engine/random.ts";

describe("fair pick", () => {
  it.each([
    ["agreement wins", ["x", "y", "z"], ["x", "y", "z"], "x"],
    ["opposites meet in the middle", ["x", "y", "z"], ["z", "y", "x"], "y"],
    ["never someone's last choice if avoidable", ["w", "x", "y", "z"], ["z", "x", "y", "w"], "x"],
    // y and z both leave someone with a score of 1; y's product is 1 × 3, z's 2 × 1.
    ["product breaks ties", ["x", "z", "y", "w"], ["y", "w", "z", "x"], "y"],
    ["then the smallest id", ["b", "a"], ["a", "b"], "a"],
    ["one package", ["x"], ["x"], "x"],
    ["no package", [], [], null],
  ])("%s", (_, a, b, expected) => {
    expect(fairPick(a, b)).toBe(expected);
  });

  it("gives the same pick when the sides swap roles, and no package treats the worse-off side better", () => {
    const random = rng("symmetry");
    for (let round = 0; round < 500; round++) {
      const ids = Array.from({ length: 1 + Math.floor(random() * 9) }, (_, i) => `0${i}`);
      const mixed = () =>
        ids
          .map((id) => ({ id, key: random() }))
          .toSorted((x, y) => x.key - y.key)
          .map(({ id }) => id);
      const [a, b] = [mixed(), mixed()];
      const pick = fairPick(a, b) as string;
      expect(fairPick(b, a)).toBe(pick);
      const worst = (id: string) => Math.max(a.indexOf(id), b.indexOf(id));
      expect(worst(pick)).toBe(Math.min(...ids.map(worst)));
    }
  });

  it("refuses rankings of different packages", () => {
    expect(() => fairPick(["x"], ["y"])).toThrow(/same packages/);
    expect(() => fairPick(["x", "x"], ["x", "y"])).toThrow(/same packages/);
  });
});

const ISSUES: Issue[] = [
  { name: "Amount", values: ["100", "200", "300", "400", "500"] },
  { name: "Cleaning", values: ["you", "me"] },
];

it("turns simple preferences into a ranking", () => {
  const overlap = ["00.00", "02.01", "04.00", "04.01"];
  const amount = { best: 4, weight: 4 };
  expect(rankBy(overlap, ISSUES, [amount, { best: 1, weight: 1 }])).toEqual([
    "04.01",
    "04.00",
    "02.01",
    "00.00",
  ]);
  expect(rankBy(overlap, ISSUES, [])).toEqual(overlap);
});

const offer = await createOffer(ISSUES, ["01.00", "02.00", "03.00", "04.01"]);
const answer = await createAnswer(offer.secrets.key, offer.blob1, ["00.00", "01.00", "02.00", "03.00"]);
const two = { blob1: offer.blob1, blob2: answer.blob2 };
const overlap = await findOverlap(offer.secrets, two);
const three = {
  ...two,
  blob3: await createResult(offer.secrets, two, overlap, ["03.00", "02.00", "01.00"]),
};
const four = { ...three, blob4: await createRanks(answer.secrets, three, ["01.00", "02.00", "03.00"]) };
const receipt = createReceipt(await readFacts(offer.secrets, four));
const [proofA, proofB] = [createProof(offer.secrets.reveal), createProof(answer.secrets.reveal)];
const verdict = async (...files: unknown[]) => (await checkFiles(files)).map((c) => c.ok);

describe("receipts", () => {
  it("are identical on both sides", async () => {
    const other = createReceipt(await readFacts(answer.secrets, four));
    expect(receipt.pick).toBe("02.00");
    expect(receipt.pickText).toBe("Amount: 300, Cleaning: you");
    expect(await receiptHash(other)).toBe(await receiptHash(receipt));
    // The order of fields in a file doesn't matter, but any content does.
    expect(await receiptHash(JSON.parse(JSON.stringify(receipt)))).toBe(await receiptHash(receipt));
    expect(await receiptHash({ ...receipt, pick: "01.00" })).not.toBe(await receiptHash(receipt));
  });

  it("pass a mediator's check with none, one or both proofs", async () => {
    expect(await verdict(receipt)).toEqual([true]);
    expect(await verdict(proofB, receipt)).toEqual([true, true]);
    expect(await verdict(receipt, proofA, proofB)).toEqual([true, true, true, true]);
  });

  it("fail when anything was changed", async () => {
    expect(await verdict({ ...receipt, pick: "01.00" })).toEqual([false]);
    expect(
      await verdict({ ...receipt, issues: [{ name: "Price", values: ISSUES[0]?.values }, ISSUES[1]] }),
    ).toEqual([false]);
    expect(await verdict(receipt, { ...proofA, packages: ["02.00"] })).toEqual([true, false]);
    expect(await verdict(receipt, { ...proofA, salt: "0" })).toEqual([true, false]);
    expect(await verdict(receipt, { ...proofA, space: "0" })).toEqual([true, false]);
    expect(await verdict(proofA)).toEqual([false]);
    expect(await verdict(receipt, { hello: 1 })).toEqual([true, false]);
    expect(await verdict(null, 3, "x")).toEqual([false]);
  });

  it("show when the opener left part of the overlap out", async () => {
    const short = { ...two, blob3: await createResult(offer.secrets, two, ["01.00"], ["01.00"]) };
    const end = { ...short, blob4: await createRanks(answer.secrets, short, ["01.00"]) };
    const partial = createReceipt(await readFacts(answer.secrets, end));
    expect(await verdict(partial, proofA, proofB)).toEqual([true, true, true, false]);
  });
});
