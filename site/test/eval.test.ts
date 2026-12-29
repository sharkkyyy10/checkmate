import { describe, expect, it } from "vitest";
import { clarityOf, evaluate, tensionOf } from "../src/engine/eval.ts";
import { findDetails, messageFeatures, threadFeatures } from "../src/engine/features.ts";
import { ENTRIES } from "../src/engine/lexicon.ts";
import { rng } from "../src/engine/random.ts";
import type { Lang, Message } from "../src/engine/types.ts";
import { SAMPLES } from "./samples.ts";

const LANGS: Lang[] = ["en", "fr"];
const tension = (m: readonly Message[], lang: Lang) => tensionOf(threadFeatures(m, lang)).score;
const clarity = (m: readonly Message[], lang: Lang) => clarityOf(threadFeatures(m, lang)).score;

/** Random threads built from sample messages and raw lexicon phrases. */
function threads(lang: Lang, count: number): Message[][] {
  const random = rng(`threads-${lang}`);
  const pool = [
    ...SAMPLES.filter((s) => s.lang === lang).flatMap((s) => s.messages.map((m) => m.text)),
    ...ENTRIES[lang].map((e) => `${e.phrase}.`),
  ];
  return Array.from({ length: count }, () =>
    Array.from({ length: 1 + Math.floor(random() * 10) }, () => ({
      speaker: random() < 0.5 ? ("me" as const) : ("them" as const),
      text: pool[Math.floor(random() * pool.length)] as string,
    })),
  );
}

function variants(thread: Message[], extra: string): Message[][] {
  const last = thread.at(-1) as Message;
  return [
    [...thread, { speaker: "me", text: extra }],
    [...thread, { speaker: "them", text: extra }],
    [...thread.slice(0, -1), { ...last, text: `${last.text}\n${extra}` }],
  ];
}

describe.each(LANGS)("monotonicity (%s)", (lang) => {
  const bases = threads(lang, 60);

  it("adding an ultimatum never lowers tension", () => {
    const ultimatums = ENTRIES[lang].filter((e) => e.category === "ultimatum");
    for (const base of bases) {
      const before = tension(base, lang);
      for (const { phrase } of ultimatums)
        for (const after of variants(base, phrase))
          expect(tension(after, lang), phrase).toBeGreaterThanOrEqual(before - 1e-9);
    }
  });

  it("adding a concrete date never lowers clarity", () => {
    const dates =
      lang === "en"
        ? ["14 March", "By 3 October.", "On 12/04/2027", "Friday 2 May", "Tomorrow at 14:30"]
        : ["Le 14 mars", "Avant le 3 octobre.", "Le 12/04/2027", "Vendredi 2 mai", "Demain à 14h30"];
    for (const base of bases) {
      const before = clarity(base, lang);
      for (const date of dates)
        for (const after of variants(base, date))
          expect(clarity(after, lang), date).toBeGreaterThanOrEqual(before - 1e-9);
    }
  });

  it("keeps every score within 0–100 and its explanation adds up", () => {
    for (const base of bases) {
      const result = evaluate(base, "deal", lang);
      for (const part of [result.tension, result.clarity, result.progress]) {
        expect(part.score).toBeGreaterThanOrEqual(0);
        expect(part.score).toBeLessThanOrEqual(100);
        expect(part.contributions.reduce((sum, c) => sum + c.points, 0)).toBeCloseTo(part.score, 6);
      }
    }
  });
});

describe("features", () => {
  it("finds amounts, dates, times, references and placeholders", () => {
    const kinds = (text: string) => findDetails(text).map((d) => d.kind);
    expect(kinds("Refund £950 for order #48213 by 3 October")).toEqual(["money", "reference", "date"]);
    expect(kinds("38 000 € au 1er mars à 14h30")).toEqual(["money", "date", "time"]);
    expect(kinds("I can do [date] at 5pm, 18%")).toEqual(["placeholder", "time", "number"]);
    expect(kinds("Nothing concrete here")).toEqual([]);
  });

  it("reports spans in the original text", () => {
    const text = "Désolée ! Virement de 60 € le 5 août";
    expect(findDetails(text).map((d) => text.slice(d.start, d.end))).toEqual(["60 €", "5 août"]);
    expect(messageFeatures(text, "fr").hits.map((h) => text.slice(h.start, h.end))).toContain("Désolée");
  });

  it("treats shouting as intensity and a loving 'always' as harmless", () => {
    expect(messageFeatures("WHERE ARE THEY?!!", "en").intensity).toBeGreaterThan(1);
    const hostile = messageFeatures("You are always late", "en").counts.absolute;
    expect(messageFeatures("I love you, always", "en").counts.absolute).toBeLessThan(hostile / 2);
  });

  it("measures the reply delay across speakers", () => {
    const thread: Message[] = [
      { speaker: "me", text: "Hello?", time: 0 },
      { speaker: "me", text: "Still there?", time: 10 },
      { speaker: "them", text: "Yes", time: 3000 },
    ];
    expect(threadFeatures(thread, "en").map((f) => f.delay)).toEqual([null, null, 2990]);
  });
});

describe("goal progress", () => {
  const me = (text: string): Message => ({ speaker: "me", text });
  const them = (text: string): Message => ({ speaker: "them", text });

  it("does not count a greeting as an agreement", () => {
    const opening = [me("Hi, do you have a minute?"), them("Sure.")];
    const missing = evaluate(opening, "deal").progress.missing.map((r) => r.id);
    expect(missing).toContain("agreement");
    const closed = [...opening, me("I propose $500, paid on 3 May."), them("Deal.")];
    expect(evaluate(closed, "deal").progress.score).toBe(100);
  });

  it("scores a boundary with a consequence and no blame", () => {
    const clear = [
      me("I won't answer work messages on Sunday. If it's urgent, I'll reply on Monday at 9am."),
    ];
    expect(evaluate(clear, "boundary").progress.score).toBe(80);
    const blaming = [me("You never respect me and I won't answer.")];
    expect(evaluate(blaming, "boundary").progress.missing.map((r) => r.id)).toContain("no-blame");
  });

  it("scores a kind no", () => {
    const text = "Thank you for asking. I can't help on Saturday. How about I lend you my trolley instead?";
    expect(evaluate([me(text)], "decline").progress.score).toBeGreaterThanOrEqual(70);
    const fr = "Merci d'avoir pensé à moi. Je ne peux pas samedi. Je te propose de passer dimanche.";
    expect(evaluate([me(fr)], "decline", "fr").progress.score).toBe(100);
  });
});
