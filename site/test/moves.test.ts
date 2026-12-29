import { describe, expect, it } from "vitest";
import { messageFeatures } from "../src/engine/features.ts";
import { checkGoal } from "../src/engine/guard.ts";
import { allMoves, MOVE_KINDS, TONES } from "../src/engine/moves.ts";
import { readSlots } from "../src/engine/slots.ts";
import type { GoalId, Message } from "../src/engine/types.ts";
import { SAMPLES } from "./samples.ts";

const GOAL_IDS: GoalId[] = ["refund", "repair", "boundary", "deal", "decline"];
const HOSTILE = [
  "blame",
  "ultimatum",
  "sarcasm",
  "guilt",
  "gaslight",
  "minimise",
  "pressure",
  "absolute",
  "demand",
] as const;

describe("move library", () => {
  it("offers 9 kinds in 3 tones for every sample and goal", () => {
    expect(MOVE_KINDS.length * TONES.length).toBe(27);
    for (const sample of SAMPLES)
      for (const goal of GOAL_IDS) {
        const moves = allMoves(sample.messages, goal, sample.names.them, sample.lang);
        expect(new Set(moves.map((m) => m.id)).size).toBe(27);
        for (const { id, text } of moves) {
          const where = `${sample.id} ${goal} ${id}: ${text}`;
          expect(text, where).not.toMatch(/[{}<>|]|undefined| {2}|\.\.|\bte irait/);
          expect(text, where).toMatch(/^[\p{Lu}]/u);
          expect(text, where).toMatch(/[.?]$/);
          if (sample.lang === "fr")
            expect(text, where).not.toMatch(/\b(?:de le|de les|avant le lundi|le demain|du lundi)\b/);
        }
      }
  });

  it("never suggests hostile wording", () => {
    const problems = new Set<string>();
    for (const sample of SAMPLES)
      for (const goal of GOAL_IDS)
        for (const { id, text } of allMoves(sample.messages, goal, sample.names.them, sample.lang)) {
          const { counts, intensity } = messageFeatures(text, sample.lang);
          for (const category of HOSTILE)
            if (counts[category] > 0) problems.add(`${sample.lang} ${id} ${category}: ${text}`);
          if (intensity > 0) problems.add(`${sample.lang} ${id} intensity: ${text}`);
        }
    expect([...problems]).toEqual([]);
  });

  it("fills slots from the transcript", () => {
    const slots = (id: string) => {
      const sample = SAMPLES.find((s) => s.id === id);
      if (!sample) throw new Error(id);
      return readSlots(sample.messages, sample.goal, sample.names.them, sample.lang);
    };
    expect(slots("deposit-en")).toMatchObject({
      name: ", Mr Hale",
      topic: "the deposit",
      amount: "£950",
      date: "[date]",
    });
    expect(slots("refund-en")).toMatchObject({ name: "", amount: "$129", date: "20 December" });
    expect(slots("salary-fr")).toMatchObject({ register: "vous", amount: "36 000 €" });
    expect(slots("boundary-fr")).toMatchObject({ register: "tu", topic: "le fichier", date: "demain" });
  });

  it("marks unknown facts as placeholders instead of inventing them", () => {
    const thread: Message[] = [{ speaker: "them", text: "What do you want from me?" }];
    const ask = allMoves(thread, "refund").find((m) => m.id === "ask-neutral");
    expect(ask?.placeholders).toEqual(["[amount]", "[date]"]);
  });
});

describe("goal guardrails", () => {
  it.each([
    "make them feel guilty",
    "Make her feel bad about it",
    "win at all costs",
    "get them back by any means",
    "I want my ex back no matter what",
    "guilt-trip my brother",
    "get revenge on him",
    "make them pay",
    "make them pay for what they did",
    "humiliate my boss",
    "blackmail the seller",
    "manipulate her into staying",
    "force him to apologise",
    "say it so she can't say no",
    "la faire culpabiliser",
    "gagner à tout prix",
    "récupérer mon ex coûte que coûte",
    "me venger de lui",
    "lui faire payer",
    "le manipuler pour qu'il reste",
    "la forcer à dire oui",
  ])("rejects %j and offers repair or boundary", (text) => {
    expect(checkGoal(text)).toMatchObject({ allowed: false, offer: ["repair", "boundary"] });
  });

  it.each<[string, GoalId | null]>([
    ["get my deposit back", "refund"],
    ["make them pay my deposit back", "refund"],
    ["say no without making her feel guilty", "decline"],
    ["repair things with my sister", "repair"],
    ["I don't want to manipulate anyone, just get a raise", "deal"],
    ["stop him calling at night", "boundary"],
    ["récupérer ma caution", "refund"],
    ["dire non sans la faire culpabiliser", "decline"],
    ["négocier mon salaire", "deal"],
    ["feel heard", null],
  ])("accepts %j", (text, goal) => {
    expect(checkGoal(text)).toEqual({ allowed: true, goal });
  });
});
