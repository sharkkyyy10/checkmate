import { describe, expect, it } from "vitest";
import { asMove, bestEdits, possibleEdits } from "../src/engine/edits.ts";
import { rng } from "../src/engine/random.ts";
import { randomModel, SHIFT, STRETCH, stressTest, UNCHANGED, valueIn } from "../src/engine/stress.ts";
import { explore, readPosition, suggest } from "../src/engine/tree.ts";
import { SAMPLES } from "./samples.ts";

const analysed = SAMPLES.map((s) => {
  const position = readPosition(s.messages, s.goal, s.names.them, s.lang);
  return { ...s, position, lines: suggest(position, s.names.them) };
});
const sample = (id: string) => analysed.find((s) => s.id === id) as (typeof analysed)[0];

describe("stress test", () => {
  it("rebuilds every line's value exactly when nothing is changed", () => {
    for (const { lines, goal } of analysed)
      for (const line of lines) expect(valueIn(UNCHANGED, line.tree, goal)).toBeCloseTo(line.value, 9);
  });

  it("only changes numbers within the stated range, and keeps one value per number", () => {
    const random = rng("range");
    for (let i = 0; i < 500; i++) {
      const model = randomModel(random);
      const weight = model.weight("blame");
      expect(weight).toBeGreaterThanOrEqual(1 / STRETCH);
      expect(weight).toBeLessThanOrEqual(STRETCH);
      expect(Math.abs(model.shift("ask", "agree"))).toBeLessThanOrEqual(SHIFT);
      expect(model.weight("blame")).toBe(weight);
    }
  });

  it("gives shares that add up to 1 and never change between runs", () => {
    for (const { lines, goal } of analysed) {
      const shares = stressTest(lines, goal, 50);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(stressTest(lines, goal, 50)).toEqual(shares);
    }
  });

  it("splits the win between equal lines", () => {
    const { lines, goal } = sample("deposit-en");
    const [first] = lines as [(typeof lines)[0]];
    expect(stressTest([first, first], goal, 20)).toEqual([0.5, 0.5]);
    expect(stressTest([], goal, 5)).toEqual([]);
  });
});

describe("smallest changes", () => {
  it("offers softer words, calmer punctuation and shorter messages", () => {
    const edits = possibleEdits("You ALWAYS ignore me!! Could you return the £950 by 12 March?", "en").map(
      (e) => e.text,
    );
    expect(edits).toContain("You often ignore me!! Could you return the £950 by 12 March?");
    expect(edits).toContain("You always ignore me. Could you return the £950 by 12 March?");
    expect(edits).toContain("Could you return the £950 by 12 March?");
  });

  it("follows French spelling and spacing", () => {
    const edits = possibleEdits("Toujours en retard !! Tu peux venir samedi à 10h ?", "fr").map(
      (e) => e.text,
    );
    expect(edits).toContain("Souvent en retard !! Tu peux venir samedi à 10h ?");
    expect(edits).toContain("Toujours en retard. Tu peux venir samedi à 10h ?");
  });

  it("leaves a calm message, short capitals and amounts alone", () => {
    expect(possibleEdits("Thanks. Could you send the VAT invoice for £950 by 12 March?", "en")).toEqual([]);
  });

  it("only suggests changes that really help, best first", () => {
    const { position } = sample("deposit-en");
    const draft = "You always ignore me!! It's your fault. Could you return the £950 by 12 March?";
    const line = explore(position, asMove(draft, "en"));
    const edits = bestEdits(position, line);
    expect(edits.length).toBe(3);
    expect(edits.map((e) => e.gain)).toEqual(edits.map((e) => e.gain).toSorted((a, b) => b - a));
    for (const edit of edits) {
      const after = explore(position, asMove(edit.text, "en"));
      expect(after.value - line.value).toBeCloseTo(edit.gain, 9);
      expect(edit.tension).toBeLessThanOrEqual(0);
    }
  });
});
