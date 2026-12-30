import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectTactics, detectThread, TACTICS } from "../src/engine/manipulation.ts";
import { allMoves } from "../src/engine/moves.ts";
import type { Message } from "../src/engine/types.ts";
import { measureDetector, PHRASES } from "./detector.ts";
import { SAMPLES } from "./samples.ts";

describe("labelled phrases", () => {
  it("covers every tactic in both languages and as many harmless phrases", () => {
    for (const lang of ["en", "fr"] as const)
      for (const tactic of TACTICS)
        expect(PHRASES.some((p) => p.lang === lang && p.tactic === tactic && p.split === "heldOut")).toBe(
          true,
        );
    const harmless = PHRASES.filter((p) => p.tactic === null).length;
    expect(harmless).toBeGreaterThanOrEqual(PHRASES.length * 0.45);
  });

  it("keeps precision at 0.9 or better on both splits", () => {
    const { tuning, heldOut } = measureDetector();
    expect(tuning.precision).toBeGreaterThanOrEqual(0.9);
    expect(heldOut.precision).toBeGreaterThanOrEqual(0.9);
    expect(heldOut.recall).toBeGreaterThanOrEqual(0.7);
  });

  it("raises no false alarms on phrases written after the rules, and says how many it misses", () => {
    const { exam } = measureDetector();
    expect(exam.phrases).toBeGreaterThanOrEqual(90);
    expect(exam.precision).toBeGreaterThanOrEqual(0.9);
    // The README quotes this figure. It is low, and hiding it would mislead people.
    expect(readFileSync(new URL("../../README.md", import.meta.url), "utf8")).toContain(
      `| ${Math.round(exam.recall * 100)}% | the same ${exam.phrases} phrases`,
    );
  });
});

describe("flags", () => {
  it("carries the span, an explanation and a rephrase that is itself clean", () => {
    const text = "Hello. After everything I did for you, answer me now!";
    const flags = detectTactics(text, "en");
    expect(flags.map((f) => f.tactic)).toEqual(["guilt", "pressure"]);
    for (const flag of flags) {
      expect(text.slice(flag.start, flag.end)).toBe(flag.quote);
      expect(flag.explanation.length).toBeGreaterThan(20);
    }
    for (const lang of ["en", "fr"] as const)
      for (const { text: phrase } of PHRASES.filter((p) => p.lang === lang && p.tactic))
        for (const flag of detectTactics(phrase, lang))
          expect(detectTactics(flag.rephrase, lang)).toEqual([]);
  });

  it("maps spans back through accents and curly quotes", () => {
    const text = "Écoute… c’est dans ta tête, d’accord ?";
    expect(detectTactics(text, "fr").map((f) => f.quote)).toEqual(["c’est dans ta tête"]);
  });

  it("ignores phrases that are quoted, not used", () => {
    expect(detectTactics("It hurts when you say “you're overreacting”.", "en")).toEqual([]);
    expect(detectTactics('Please stop saying "it\'s all in your head".', "en")).toEqual([]);
  });

  it("never flags a suggested move", () => {
    for (const s of SAMPLES)
      for (const { text } of allMoves(s.messages, s.goal, s.names.them, s.lang))
        expect(detectTactics(text, s.lang), text).toEqual([]);
  });
});

describe("threads", () => {
  it("works in both directions", () => {
    const thread: Message[] = [
      { speaker: "them", text: "You're imagining things." },
      { speaker: "me", text: "If you really cared you'd listen." },
    ];
    expect(detectThread(thread, "en").map((f) => f[0]?.tactic)).toEqual(["gaslighting", "guilt"]);
  });

  it("catches a goalpost that moves after the condition was met", () => {
    const moved: Message[] = [
      { speaker: "them", text: "If you send me the photos I'll refund you." },
      { speaker: "me", text: "Here are the photos." },
      { speaker: "them", text: "I first need a signed letter from the carrier." },
    ];
    expect(detectThread(moved, "en")[2]?.map((f) => f.tactic)).toEqual(["goalposts"]);
    const kept = [
      ...moved.slice(0, 2),
      { speaker: "them" as const, text: "Thanks, the refund is on its way." },
    ];
    expect(detectThread(kept, "en")[2]).toEqual([]);
    const noCondition = moved.slice(1);
    expect(detectThread(noCondition, "en")[1]).toEqual([]);

    const fr: Message[] = [
      { speaker: "them", text: "Dès que tu envoies le devis, je paie." },
      { speaker: "me", text: "C'est fait, je t'ai envoyé le devis." },
      { speaker: "them", text: "Il faut d'abord une autre facture." },
    ];
    expect(detectThread(fr, "fr")[2]?.map((f) => f.tactic)).toEqual(["goalposts"]);
  });

  it("flags the tactics in the sample conversations", () => {
    const tactics = (id: string) => {
      const s = SAMPLES.find((x) => x.id === id);
      return s ? new Set(detectThread(s.messages, s.lang).flatMap((f) => f.map((x) => x.tactic))) : new Set();
    };
    expect(tactics("boundary-en")).toContain("guilt");
    expect(tactics("boundary-fr")).toContain("pressure");
    expect(tactics("refund-fr")).toContain("gaslighting");
    expect(tactics("salary-fr").size).toBe(0);
  });
});
