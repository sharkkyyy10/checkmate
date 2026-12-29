import { describe, expect, it } from "vitest";
import { fromBase64Url, hex, toBase64Url, utf8 } from "../src/deal/bytes.ts";
import { commitTo, verifyReveal } from "../src/deal/commit.ts";
import { newKey, open, seal } from "../src/deal/crypto.ts";
import {
  createAnswer,
  createOffer,
  createRanks,
  createResult,
  findOverlap,
  readOffer,
  readRanks,
  readResult,
} from "../src/deal/flow.ts";
import { decoy, hashAndRaise, POINT_BYTES, raise, randomScalar } from "../src/deal/group.ts";
import { blindSet, join, readPoints } from "../src/deal/psi.ts";
import {
  allPackages,
  capOf,
  checkIssues,
  type Issue,
  MAX_PACKAGES,
  midpoint,
  parseValues,
} from "../src/deal/space.ts";
import { rng } from "../src/engine/random.ts";

const ISSUES: Issue[] = [
  { name: "Deposit returned", values: parseValues("€100..€500 step 100") },
  { name: "Cleaning", values: ["tenant", "landlord", "shared"] },
];
const ALL = allPackages(ISSUES);

describe("space", () => {
  it("lists packages in order and caps choices at 40%", () => {
    expect(ALL).toHaveLength(15);
    expect(ALL[0]).toBe("00.00");
    expect(ALL).toEqual(ALL.toSorted());
    expect(capOf(ISSUES)).toBe(6);
  });

  it("reads ranges and lists", () => {
    expect(parseValues("€100..€1200 step 100")).toHaveLength(12);
    expect(parseValues("€100..€1200 step 100").at(-1)).toBe("€1200");
    expect(parseValues("1 May, 15 May ,, 1 June")).toEqual(["1 May", "15 May", "1 June"]);
    expect(parseValues("0.5 h..1.5 h step 0.5")).toEqual(["0.5 h", "1 h", "1.5 h"]);
  });

  it("explains what is wrong with a set of issues", () => {
    const wide = (n: number) => ({ name: `n${n}`, values: Array.from({ length: 12 }, (_, i) => `${i}`) });
    expect(checkIssues(ISSUES)).toBeNull();
    expect(checkIssues([])).toMatch(/at least one/);
    expect(checkIssues([1, 2, 3, 4, 5].map(wide))).toMatch(/up to 4/);
    expect(checkIssues([1, 2, 3, 4].map(wide))).toMatch(/20,736 packages/);
    expect(checkIssues([1, 2, 3].map(wide))).toBeNull();
    expect(checkIssues([{ name: "x", values: parseValues("0..1200 step 100") }])).toMatch(/13 values/);
    expect(checkIssues([{ name: "x", values: ["a", "b"] }])).toMatch(/only 2/);
    expect(checkIssues([{ name: "x", values: ["a", "a", "b", "c", "d"] }])).toMatch(/twice/);
  });

  it("proposes the package nearest the middle of the overlap", () => {
    expect(midpoint(["00.00", "02.01", "04.02"], ISSUES)).toBe("02.01");
    expect(midpoint(["03.01"], ISSUES)).toBe("03.01");
    expect(midpoint(["00.00", "04.00"], ISSUES)).toBe("00.00");
    expect(midpoint([], ISSUES)).toBeNull();
  });
});

describe("group", () => {
  it("commutes: (H(p)^a)^b equals (H(p)^b)^a for 1,000 random packages", () => {
    const [a, b] = [randomScalar(), randomScalar()];
    const random = rng("commute");
    for (let i = 0; i < 1000; i++) {
      const message = utf8(`package ${random()} ${i}`);
      expect(hex(raise(hashAndRaise(message, a), b))).toBe(hex(raise(hashAndRaise(message, b), a)));
    }
  });

  it("rejects the zero point and anything that isn't a point", () => {
    expect(() => raise(new Uint8Array(POINT_BYTES), 5n)).toThrow(/zero point/);
    expect(() => raise(new Uint8Array(POINT_BYTES).fill(255), 5n)).toThrow(/valid point/);
  });

  it("pads to a fixed size, so the number of points says nothing", async () => {
    const one = await blindSet(["00.00"], "ctx", randomScalar(), 6);
    const six = await blindSet(ALL.slice(0, 6), "ctx", randomScalar(), 6);
    expect(one.points).toHaveLength(6);
    expect(six.points).toHaveLength(6);
    expect(one.order.filter(Boolean)).toEqual(["00.00"]);
  });

  it("refuses more points than the cap, and repeated points", () => {
    const points = Array.from({ length: 7 }, decoy);
    expect(() => readPoints(join(points, POINT_BYTES), 6)).toThrow(/40% limit/);
    const repeated = [...points.slice(0, 5), points[0] as Uint8Array];
    expect(() => readPoints(join(repeated, POINT_BYTES), 6)).toThrow(/repeated/);
  });
});

describe("encryption", () => {
  it("opens its own messages and rejects tampering, other steps and other keys", async () => {
    const key = newKey();
    const blob = await seal(key, "step 1", utf8("hello"));
    expect(new TextDecoder().decode(await open(key, "step 1", blob))).toBe("hello");
    const bytes = fromBase64Url(blob);
    bytes[20] = (bytes[20] as number) ^ 1;
    await expect(open(key, "step 1", toBase64Url(bytes))).rejects.toThrow(/changed on the way/);
    await expect(open(key, "step 2", blob)).rejects.toThrow(/changed on the way/);
    await expect(open(newKey(), "step 1", blob)).rejects.toThrow(/changed on the way/);
    await expect(open("short", "step 1", blob)).rejects.toThrow(/link is damaged/);
  });
});

async function run(a: string[], b: string[]) {
  const offer = await createOffer(ISSUES, a);
  const answer = await createAnswer(offer.secrets.key, offer.blob1, b);
  const blobs = { blob1: offer.blob1, blob2: answer.blob2 };
  return { offer, answer, blobs, overlap: await findOverlap(offer.secrets, blobs) };
}

describe("a whole deal", () => {
  it.each([
    [
      ["00.00", "01.01", "02.02"],
      ["01.01", "02.02", "03.00"],
      ["01.01", "02.02"],
    ],
    [["00.00"], ["04.02"], []],
    [["03.01"], ["03.01"], ["03.01"]],
    [ALL.slice(0, 6), ALL.slice(3, 9), ALL.slice(3, 6)],
  ])("intersects %j and %j", async (a, b, expected) => {
    expect((await run(a, b)).overlap).toEqual(expected);
  });

  it("enforces the cap in both clients", async () => {
    await expect(createOffer(ISSUES, ALL.slice(0, 7))).rejects.toThrow(/up to 6/);
    const { blob1, secrets } = await createOffer(ISSUES, ALL.slice(0, 6));
    await expect(createAnswer(secrets.key, blob1, ALL.slice(0, 7))).rejects.toThrow(/up to 6/);
    await expect(createAnswer(secrets.key, blob1, [])).rejects.toThrow(/at least one/);
  });

  it("carries the result and both rankings, and checks them", async () => {
    const { offer, answer, blobs, overlap } = await run(["00.00", "01.01", "02.02"], ["01.01", "02.02"]);
    const blob3 = await createResult(offer.secrets, blobs, overlap, ["02.02", "01.01"]);
    const three = { ...blobs, blob3 };
    expect(await readResult(answer.secrets, three)).toEqual({ overlap, ranking: ["02.02", "01.01"] });
    const blob4 = await createRanks(answer.secrets, three, ["01.01", "02.02"]);
    expect(await readRanks(offer.secrets, { ...three, blob4 })).toEqual(["01.01", "02.02"]);
    await expect(createRanks(answer.secrets, three, ["01.01"])).rejects.toThrow(/exactly once/);
    // A relay that swaps an earlier message breaks every later one.
    const swapped = {
      ...three,
      blob2: (await createAnswer(offer.secrets.key, offer.blob1, ["01.01"])).blob2,
    };
    await expect(readResult(answer.secrets, swapped)).rejects.toThrow(/changed on the way/);
  });

  it("notices a result with a package the responder never accepted", async () => {
    const { offer, answer, blobs } = await run(["00.00", "01.01"], ["01.01"]);
    const blob3 = await createResult(offer.secrets, blobs, ["00.00", "01.01"], null);
    await expect(readResult(answer.secrets, { ...blobs, blob3 })).rejects.toThrow(/never accepted/);
  });

  it("fits the largest space into the relay's limit", () => {
    const cap = Math.floor(0.4 * MAX_PACKAGES);
    const labels = 4 * (60 + 12 * 60) * 3;
    expect(((cap * (32 + 10) + 400 + 28) * 4) / 3).toBeLessThan(96 * 1024);
    expect(((cap * 32 + labels + 400 + 28) * 4) / 3).toBeLessThan(96 * 1024);
  });

  it("never shows packages or issue names outside the encryption", async () => {
    const { blobs, offer } = await run(["00.00"], ["00.00"]);
    const wire = [blobs.blob1, blobs.blob2]
      .flatMap((b) => [b, Buffer.from(b, "base64url").toString("latin1")])
      .join();
    for (const secret of ["00.00", "Deposit", "tenant", offer.secrets.key])
      expect(wire).not.toContain(secret);
    expect((await readOffer(offer.secrets.key, blobs.blob1)).issues).toEqual(ISSUES);
  });
});

describe("commitments", () => {
  it("verify with the right salt and set only", async () => {
    const reveal = { role: "a" as const, space: "s", packages: ["01.01", "00.00"], salt: "abc" };
    const commitment = await commitTo(reveal);
    expect(await verifyReveal({ ...reveal, packages: ["00.00", "01.01"] }, commitment)).toBe(true);
    expect(await verifyReveal({ ...reveal, packages: ["00.00"] }, commitment)).toBe(false);
    expect(await verifyReveal({ ...reveal, salt: "abd" }, commitment)).toBe(false);
    expect(await verifyReveal({ ...reveal, role: "b" }, commitment)).toBe(false);
  });
});
