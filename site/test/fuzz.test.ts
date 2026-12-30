// Random and hostile input. Nothing here may throw unexpectedly, leave its range or take long.
import { describe, expect, it } from "vitest";
import { fromBase64Url } from "../src/deal/bytes.ts";
import { newKey, open } from "../src/deal/crypto.ts";
import { unpack } from "../src/deal/envelope.ts";
import { checkFiles } from "../src/deal/receipt.ts";
import { checkIssues, parseValues } from "../src/deal/space.ts";
import { possibleEdits } from "../src/engine/edits.ts";
import { evaluate } from "../src/engine/eval.ts";
import { checkGoal } from "../src/engine/guard.ts";
import { applyRephrase, detectThread } from "../src/engine/manipulation.ts";
import { rng } from "../src/engine/random.ts";
import type { GoalId, Lang, Message } from "../src/engine/types.ts";
import { parsePaste } from "../src/ingest/paste.ts";

const PIECES = [
  ..."aeiou !?.,;:'’\"[](){}<>|/\\#€$£-_\n\t0123456789",
  "you always ",
  "never ",
  "after everything I did ",
  "or else ",
  "sorry ",
  "£950 ",
  "12 March ",
  "tu ",
  "jamais ",
  "à cause de toi ",
  "İ",
  "ß",
  "ﬁ",
  "é",
  "e\u0301",
  "\u202e",
  "\u0000",
  "\ud83d",
  "👩‍👩‍👧",
  "日本語",
  "[12/03/2026, 10:15] Ana: ",
  "Me: ",
  "10:15 - ",
];
const random = rng("fuzz");
const text = (length: number) =>
  Array.from(
    { length: Math.floor(random() * length) },
    () => PIECES[Math.floor(random() * PIECES.length)],
  ).join("");
const one = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;

describe("random input", () => {
  it("keeps every score between 0 and 100 and every flag inside its message", () => {
    for (let i = 0; i < 1500; i++) {
      const lang = one<Lang>(["en", "fr"]);
      const goal = one<GoalId>(["refund", "repair", "boundary", "deal", "decline"]);
      const messages: Message[] = Array.from({ length: Math.floor(random() * 6) }, () => ({
        speaker: one(["me", "them"] as const),
        text: text(40),
      }));
      const { tension, clarity, progress } = evaluate(messages, goal, lang);
      for (const { score } of [tension, clarity, progress]) {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
      }
      detectThread(messages, lang).forEach((flags, m) => {
        const body = messages[m]?.text ?? "";
        for (const flag of flags) {
          expect(body.slice(flag.start, flag.end)).toBe(flag.quote);
          expect(applyRephrase(body, flag)).toContain(flag.rephrase);
        }
      });
      for (const { text: body } of messages)
        for (const edit of possibleEdits(body, lang)) expect(edit.text).not.toBe("");
    }
  });

  it("reads any pasted text, goal or list of values", () => {
    for (let i = 0; i < 1500; i++) {
      const input = text(120);
      expect(() => parsePaste(input)).not.toThrow();
      expect(() => checkGoal(input)).not.toThrow();
      expect(parseValues(input).length).toBeLessThanOrEqual(input.length + 200);
      checkIssues([{ name: text(10), values: parseValues(input) }]);
    }
  });

  it("refuses broken deal messages, keys and files with a readable error", async () => {
    for (let i = 0; i < 300; i++) {
      const bytes = Uint8Array.from({ length: Math.floor(random() * 64) }, () => Math.floor(random() * 256));
      expect(() => unpack(bytes)).toThrow(/can't read/);
      await expect(open(newKey(), "x", text(60))).rejects.toThrow(/not opened/);
      await expect(open(text(60), "x", "AAAA")).rejects.toThrow(/link is damaged/);
      const junk = {
        format: one(["checkmate-receipt-v2", "checkmate-proof-v2", 3]),
        issues: one([[], [null], [{ name: 1 }], "x"]),
        rankings: null,
      };
      expect((await checkFiles([junk])).every((c) => !c.ok)).toBe(true);
    }
    expect(fromBase64Url("")).toHaveLength(0);
  });
});

describe("hostile input", () => {
  it.each([
    ["spaces", " ".repeat(20_000)],
    ["one letter", "a".repeat(20_000)],
    ["capitals", "AAAA ".repeat(4000)],
    ["punctuation", "!?".repeat(10_000)],
    ["open brackets", "[".repeat(20_000)],
    ["digits", "1 000 ".repeat(3500)],
    ["half dates", "[12/03/2026, 10:15".repeat(1000)],
    ["half conditions", "if you ".repeat(3000)],
    ["half guilt", "after everything ".repeat(1200)],
    ["quotes", '“"'.repeat(10_000)],
    ["lines", "a\n".repeat(10_000)],
    ["ranges", "1..".repeat(6000)],
  ])("handles 20,000 characters of %s in under 2 seconds", (_, input) => {
    const started = performance.now();
    evaluate([{ speaker: "me", text: input }], "refund", "en");
    detectThread(
      [
        { speaker: "me", text: input },
        { speaker: "them", text: input },
      ],
      "fr",
    );
    parsePaste(input);
    parseValues(input);
    checkGoal(input);
    possibleEdits(input, "en");
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
