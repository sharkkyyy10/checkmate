import type { Lang, Span } from "./types.ts";

export interface Token extends Span {
  /** Lower-case, accents removed. */
  readonly word: string;
  /** Sentence number: phrases never match across a sentence end. */
  readonly sentence: number;
  /** Clause number: negation does not reach across a comma. */
  readonly clause: number;
}

/** Lower-cases and strips accents: "Désolée" → "desolee", "œil" → "oeil". */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase();
}

const PIECE = /[\p{L}\p{N}\p{M}]+|[.!?…\n;]+|[,:()–—]/gu;

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let sentence = 0;
  let clause = 0;
  for (const match of text.matchAll(PIECE)) {
    const piece = match[0];
    if (/^[.!?…\n;]/.test(piece)) {
      // "3.50" and "14.03" are one number, not two sentences.
      const next = text[match.index + piece.length];
      const previous = text[match.index - 1];
      if (piece === "." && /\d/.test(previous ?? "") && /\d/.test(next ?? "")) continue;
      sentence++;
      clause++;
    } else if (/^[,:()–—]/.test(piece)) {
      clause++;
    } else {
      tokens.push({
        word: fold(piece),
        start: match.index,
        end: match.index + piece.length,
        sentence,
        clause,
      });
    }
  }
  return tokens;
}

const COMMON: Record<Lang, ReadonlySet<string>> = {
  en: new Set(
    "the and you to of is it that for this have with was are be not but what my your we can do if me just will so at about they would there been i m ll don when how please".split(
      " ",
    ),
  ),
  fr: new Set(
    "le la les de des du et est que qui pas je tu vous nous un une pour dans ce ca c j mais sur avec il elle on ne au aux mon ma mes ton ta tes votre vos se suis sont ai as avez etait bien quand si".split(
      " ",
    ),
  ),
};

/** Picks the language with more everyday function words. Ties go to English. */
export function detectLang(text: string): Lang {
  let en = 0;
  let fr = 0;
  for (const { word } of tokenize(text)) {
    if (COMMON.en.has(word)) en++;
    if (COMMON.fr.has(word)) fr++;
  }
  return fr > en ? "fr" : "en";
}
