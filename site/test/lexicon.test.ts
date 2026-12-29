import { describe, expect, it } from "vitest";
import { messageFeatures } from "../src/engine/features.ts";
import { CATEGORIES, ENTRIES, findHits } from "../src/engine/lexicon.ts";
import { detectLang, fold, tokenize } from "../src/engine/text.ts";
import type { Lang } from "../src/engine/types.ts";

const LANGS: Lang[] = ["en", "fr"];
const key = (phrase: string) =>
  tokenize(phrase)
    .map((t) => t.word)
    .join(" ");

describe.each(LANGS)("lexicon %s", (lang) => {
  it("has at least 600 entries and no duplicates once normalised", () => {
    const keys = ENTRIES[lang].map((e) => key(e.phrase));
    expect(keys.length).toBeGreaterThanOrEqual(600);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });

  it("covers every category with at least 20 entries and sane weights", () => {
    for (const category of CATEGORIES)
      expect(ENTRIES[lang].filter((e) => e.category === category).length, category).toBeGreaterThanOrEqual(
        20,
      );
    for (const entry of ENTRIES[lang]) {
      expect(entry.weight, entry.phrase).toBeGreaterThan(0);
      expect(entry.weight, entry.phrase).toBeLessThanOrEqual(2);
      expect(key(entry.phrase), entry.phrase).not.toBe("");
    }
  });

  it("finds every entry when it is typed on its own, with its category", () => {
    for (const entry of ENTRIES[lang]) {
      const [hit] = findHits(tokenize(entry.phrase), lang);
      expect(hit, entry.phrase).toMatchObject({
        category: entry.category,
        start: 0,
        end: entry.phrase.length,
      });
    }
  });
});

const categories = (text: string, lang: Lang) => messageFeatures(text, lang).hits.map((h) => h.category);

describe("matching", () => {
  it("normalises French accents and typographic apostrophes", () => {
    expect(fold("DÉSOLÉE, mon œil")).toBe("desolee, mon oeil");
    for (const text of ["Je suis désolée", "je suis desolee", "JE SUIS DÉSOLÉE"])
      expect(categories(text, "fr")).toEqual(["apology"]);
    expect(categories("C’est ta faute", "fr")).toEqual(["blame"]);
    expect(categories("cest ta faute", "fr")).toEqual(["blame"]);
  });

  it("understands missing apostrophes without confusing other words", () => {
    expect(categories("youre right", "en")).toEqual(["acknowledge"]);
    expect(categories("we were done by noon", "en")).toEqual([]);
  });

  it("drops negated apologies, agreement and blame", () => {
    expect(categories("I'm not sorry", "en")).toEqual([]);
    expect(categories("It's not your fault", "en")).toEqual([]);
    expect(categories("Ce n'est pas ta faute", "fr")).toEqual([]);
    expect(categories("No, you're right", "en")).toEqual(["refuse", "acknowledge"]);
  });

  it("never matches across a sentence end", () => {
    expect(categories("It was you. Always late trains", "en")).toEqual(["absolute"]);
  });

  it("detects the language", () => {
    expect(detectLang("Can you send me the invoice, please?")).toBe("en");
    expect(detectLang("Est-ce que tu peux m'envoyer la facture ?")).toBe("fr");
  });
});
