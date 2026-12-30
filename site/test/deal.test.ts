import { describe, expect, it } from "vitest";
import { fromBase64Url, hex, join, sha256Hex, toBase64Url, utf8 } from "../src/deal/bytes.ts";
import { newKey, open, seal } from "../src/deal/crypto.ts";
import { pack, SIZES, unpack } from "../src/deal/envelope.ts";
import {
  createAnswer,
  createConfirmation,
  createOffer,
  createResult,
  findOverlap,
  readConfirmation,
  readOffer,
  readResult,
} from "../src/deal/flow.ts";
import {
  decoy,
  hashAndRaise,
  POINT_BYTES,
  prove,
  publicKey,
  raise,
  randomScalar,
  verify,
} from "../src/deal/group.ts";
import { readPoints } from "../src/deal/psi.ts";
import { arrange, commitTo, newSeed, type Reveal, sealList, verifyReveal } from "../src/deal/seal.ts";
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
    expect(checkIssues([1, 2, 3, 4].map(wide))).toBeNull();
    expect(
      checkIssues([1, 2, 3].map(wide).concat({ name: "x", values: parseValues("0..12 step 1") })),
    ).toMatch(/22,464 packages/);
    expect(checkIssues([{ name: "x", values: parseValues("€0..€1200 step 100") }])).toBeNull();
    expect(checkIssues([{ name: "x", values: parseValues("0..31 step 1") }])).toMatch(/32 values/);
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

  it("proves one secret for many points, and nothing else passes", () => {
    const secret = randomScalar();
    const key = publicKey(secret);
    const pairs = ["x", "y", "z"].map((m) => ({ message: utf8(m), point: hashAndRaise(utf8(m), secret) }));
    const proof = prove(secret, pairs);
    expect(verify(key, pairs, proof)).toBe(true);
    const [x, y, z] = pairs as [(typeof pairs)[0], (typeof pairs)[0], (typeof pairs)[0]];
    const other = randomScalar();
    const wrong = { ...x, point: hashAndRaise(x.message, other) };
    expect(verify(key, [wrong, y, z], proof)).toBe(false);
    expect(verify(key, [wrong, y, z], prove(secret, [wrong, y, z]))).toBe(false);
    expect(verify(key, [{ ...x, point: y.point }, { ...y, point: x.point }, z], proof)).toBe(false);
    expect(verify(key, [x, y], proof)).toBe(false);
    expect(verify(publicKey(other), pairs, proof)).toBe(false);
    for (const at of [0, 31, 32, 63]) {
      const bent = proof.slice();
      bent[at] = (bent[at] as number) ^ 1;
      expect(verify(key, pairs, bent)).toBe(false);
    }
    expect(verify(key, pairs, new Uint8Array(64).fill(255))).toBe(false);
    expect(verify(key, [], proof)).toBe(false);
  });

  it("refuses more points than the cap, and repeated points", () => {
    const points = Array.from({ length: 7 }, (_, i) => decoy(utf8(`${i}`)));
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

const reveal = (over: Partial<Reveal> = {}): Reveal => ({
  role: "a",
  space: "s",
  ranked: true,
  packages: ["01.01", "00.00", "04.02"],
  seed: newSeed(),
  ...over,
});

describe("sealed lists", () => {
  it("have a fixed size, keep the order, and place packages at random", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const slots = arrange(reveal(), 6);
      expect(slots).toHaveLength(6);
      expect(slots.filter(Boolean)).toEqual(["01.01", "00.00", "04.02"]);
      seen.add(slots.map((s) => (s ? 1 : 0)).join(""));
    }
    // All 20 ways to place 3 packages in 6 slots turn up.
    expect(seen.size).toBe(20);
  });

  it("shuffle a list without a ranking", () => {
    const orders = new Set(
      Array.from({ length: 100 }, () =>
        arrange(reveal({ ranked: false }), 6)
          .filter(Boolean)
          .join(),
      ),
    );
    expect(orders.size).toBe(6);
  });

  it("rebuild exactly from the seed, and from nothing else", async () => {
    const original = reveal();
    const sealed = await sealList(original, 6);
    expect(sealed.points).toHaveLength(6);
    expect(new Set(sealed.points.map(hex)).size).toBe(6);
    const commitment = await commitTo("a", "s", true, sealed);
    expect(await verifyReveal(original, commitment, 6)).toBe(true);
    for (const change of [
      { packages: ["00.00", "01.01", "04.02"] },
      { packages: ["01.01", "00.00"] },
      { ranked: false },
      { role: "b" as const },
      { space: "t" },
      { seed: newSeed() },
    ])
      expect(await verifyReveal({ ...original, ...change }, commitment, 6)).toBe(false);
  });
});

describe("envelopes", () => {
  it("round-trip, and only come in a few sizes", () => {
    for (const n of [0, 1, 4000, 5000, 70_000]) {
      const body = new Uint8Array(n).fill(7);
      const packed = pack({ n }, body);
      expect(SIZES).toContain(packed.length);
      expect(unpack(packed)).toEqual({ header: { n }, body });
    }
    expect(() => pack({}, new Uint8Array(400_000))).toThrow(/too large/);
    expect(() => unpack(new Uint8Array(4))).toThrow(/can't read/);
    expect(() => unpack(new Uint8Array(20).fill(255))).toThrow(/can't read/);
  });

  it("fit the relay's limit after encryption", () => {
    expect(Math.ceil(((SIZES.at(-1) as number) + 28) * 4) / 3).toBeLessThanOrEqual(512 * 1024);
    // The largest messages: points and long issue names, tags and points, and an overlap of everything.
    const cap = Math.floor(0.4 * MAX_PACKAGES);
    const long = { name: "語".repeat(60), values: Array.from({ length: 31 }, () => "語".repeat(60)) };
    const matches = Array.from({ length: cap }, () => ["00.00.00.00", cap - 1, cap - 1]);
    expect(() => pack({ issues: [long, long, long, long] }, new Uint8Array(cap * 32))).not.toThrow();
    expect(() => pack({}, new Uint8Array(cap * (32 + 10)))).not.toThrow();
    expect(() => pack({ matches })).not.toThrow();
  });
});

const pick = (packages: string[], ranked = true) => ({ packages, ranked });

async function run(a: string[], b: string[]) {
  const offer = await createOffer(ISSUES, pick(a));
  const answer = await createAnswer(offer.secrets.key, offer.blob1, pick(b));
  const blobs = { blob1: offer.blob1, blob2: answer.blob2 };
  return { offer, answer, blobs, found: await findOverlap(offer.secrets, blobs) };
}

/** What a modified client could send: any header, sealed correctly for its step. */
async function forge(
  key: string,
  step: number,
  blobs: { blob1: string; blob2?: string; blob3?: string },
  header: unknown,
) {
  const before = [blobs.blob1, blobs.blob2, blobs.blob3].slice(0, step - 1).join("|");
  return seal(key, `checkmate-deal-v2|step ${step}|${await sha256Hex(before)}`, pack(header));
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
    expect((await run(a, b)).found.map((m) => m.id)).toEqual(expected);
  });

  it("enforces the cap in both clients", async () => {
    await expect(createOffer(ISSUES, pick(ALL.slice(0, 7)))).rejects.toThrow(/up to 6/);
    const { blob1, secrets } = await createOffer(ISSUES, pick(ALL.slice(0, 6)));
    await expect(createAnswer(secrets.key, blob1, pick(ALL.slice(0, 7)))).rejects.toThrow(/up to 6/);
    await expect(createAnswer(secrets.key, blob1, pick([]))).rejects.toThrow(/at least one/);
  });

  it("gives both sides the overlap and the rankings sealed at the start", async () => {
    const { offer, answer, blobs, found } = await run(
      ["02.02", "00.00", "01.01"],
      ["01.01", "03.00", "02.02"],
    );
    const three = { ...blobs, blob3: await createResult(offer.secrets, blobs, found) };
    const expected = { a: ["02.02", "01.01"], b: ["01.01", "02.02"] };
    expect((await readResult(answer.secrets, three)).rankings).toEqual(expected);
    expect((await readResult(offer.secrets, three)).rankings).toEqual(expected);
    const four = { ...three, blob4: await createConfirmation(answer.secrets, three) };
    await expect(readConfirmation(offer.secrets, four)).resolves.toBeUndefined();
    // A relay that swaps an earlier message breaks every later one.
    const swapped = {
      ...three,
      blob2: (await createAnswer(offer.secrets.key, offer.blob1, pick(["01.01"]))).blob2,
    };
    await expect(readResult(answer.secrets, swapped)).rejects.toThrow(/changed on the way/);
  });

  it("says so when a side has no preference", async () => {
    const offer = await createOffer(ISSUES, pick(["00.00", "01.01"], false));
    const answer = await createAnswer(offer.secrets.key, offer.blob1, pick(["01.01", "00.00"]));
    const two = { blob1: offer.blob1, blob2: answer.blob2 };
    const three = {
      ...two,
      blob3: await createResult(offer.secrets, two, await findOverlap(offer.secrets, two)),
    };
    expect((await readResult(answer.secrets, three)).rankings).toEqual({ a: null, b: ["01.01", "00.00"] });
  });

  describe("with a modified client on the other side", () => {
    it("notices a package the responder never accepted", async () => {
      const { offer, answer, blobs, found } = await run(["00.00", "01.01"], ["01.01"]);
      const a = arrange(offer.secrets.reveal, 6).indexOf("00.00");
      const b = ((found[0]?.b ?? 0) + 1) % 6;
      const blob3 = await createResult(offer.secrets, blobs, [...found, { id: "00.00", a, b }]);
      await expect(readResult(answer.secrets, { ...blobs, blob3 })).rejects.toThrow(/never accepted/);
    });

    it("notices an opener who changes their ranking after seeing the overlap", async () => {
      const { offer, answer, blobs, found } = await run(["01.01", "02.02"], ["01.01", "02.02"]);
      const [x, y] = found as [(typeof found)[0], (typeof found)[0]];
      const swapped = [
        { ...x, a: y.a },
        { ...y, a: x.a },
      ];
      const blob3 = await createResult(offer.secrets, blobs, swapped);
      await expect(readResult(answer.secrets, { ...blobs, blob3 })).rejects.toThrow(/proof is wrong/);
    });

    it("notices a missing or borrowed proof on either side", async () => {
      const { offer, answer, blobs, found } = await run(["01.01", "02.02"], ["01.01", "02.02"]);
      const { key } = offer.secrets;
      const rows = found.map((m) => [m.id, m.a, m.b]);
      for (const proof of [null, "", "AAAA", toBase64Url(new Uint8Array(64))]) {
        const blob3 = await forge(key, 3, blobs, { matches: rows, proof });
        await expect(readResult(answer.secrets, { ...blobs, blob3 })).rejects.toThrow(
          /proof is wrong|incomplete/,
        );
      }
      const three = { ...blobs, blob3: await createResult(offer.secrets, blobs, found) };
      const { header } = unpack(
        await open(
          key,
          `checkmate-deal-v2|step 3|${await sha256Hex(`${blobs.blob1}|${blobs.blob2}`)}`,
          three.blob3,
        ),
      );
      const blob4 = await forge(key, 4, three, { proof: header.proof });
      await expect(readConfirmation(offer.secrets, { ...three, blob4 })).rejects.toThrow(/proof is wrong/);
    });

    it.each([
      ["no list", { matches: "x" }],
      ["a bad package", { matches: [["99.99", 0, 0]] }],
      ["a slot out of range", { matches: [["01.01", 0, 6]] }],
      ["a fraction", { matches: [["01.01", 0.5, 0]] }],
      [
        "the same package twice",
        {
          matches: [
            ["01.01", 0, 0],
            ["01.01", 1, 1],
          ],
        },
      ],
      [
        "the same slot twice",
        {
          matches: [
            ["01.01", 0, 0],
            ["02.02", 0, 1],
          ],
        },
      ],
      ["nothing", {}],
    ])("refuses a result with %s", async (_, header) => {
      const { offer, answer, blobs } = await run(["01.01"], ["01.01"]);
      const blob3 = await forge(offer.secrets.key, 3, blobs, header);
      await expect(readResult(answer.secrets, { ...blobs, blob3 })).rejects.toThrow(/can't read|twice/);
    });
  });

  it("never shows packages or issue names outside the encryption, and hides how many were ticked", async () => {
    const { blobs, offer } = await run(["00.00"], ["00.00"]);
    const wire = [blobs.blob1, blobs.blob2]
      .flatMap((b) => [b, Buffer.from(b, "base64url").toString("latin1")])
      .join();
    for (const secret of ["00.00", "Deposit", "tenant", offer.secrets.key])
      expect(wire).not.toContain(secret);
    expect((await readOffer(offer.secrets.key, blobs.blob1)).issues).toEqual(ISSUES);
    const full = await createOffer(ISSUES, pick(ALL.slice(0, 6)));
    expect(full.blob1).toHaveLength(blobs.blob1.length);
  });
});
