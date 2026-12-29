import { EN } from "./lexicon.en.ts";
import { FR } from "./lexicon.fr.ts";
import { fold, type Token, tokenize } from "./text.ts";
import type { Lang, Span } from "./types.ts";

export const CATEGORIES = [
  "hedge",
  "absolute",
  "blame",
  "iStatement",
  "apology",
  "acknowledge",
  "gratitude",
  "demand",
  "question",
  "ultimatum",
  "sarcasm",
  "minimise",
  "guilt",
  "gaslight",
  "pressure",
  "specific",
  "agree",
  "refuse",
  "stall",
  "deflect",
  "offer",
  "warmth",
] as const;
export type Category = (typeof CATEGORIES)[number];
export type LexiconSource = Readonly<Record<Category, string>>;

export interface Entry {
  readonly phrase: string;
  readonly category: Category;
  readonly weight: number;
}

export interface Hit extends Span {
  readonly category: Category;
  readonly phrase: string;
  readonly weight: number;
}

function parse(source: LexiconSource): Entry[] {
  return CATEGORIES.flatMap((category) =>
    source[category].split("|").map((cell) => {
      const [phrase = "", weight] = cell.trim().split("=");
      return { phrase, category, weight: weight ? Number(weight) : 1 };
    }),
  );
}

export const ENTRIES: Readonly<Record<Lang, readonly Entry[]>> = { en: parse(EN), fr: parse(FR) };

/** Words that would change meaning if an entry's apostrophe were dropped ("we're" → "were"). */
const AMBIGUOUS = new Set([
  "were",
  "ill",
  "id",
  "well",
  "hell",
  "shell",
  "shed",
  "wed",
  "its",
  "lets",
  "cant",
]);

/** People often type "dont" or "jai"; index those spellings next to the correct ones. */
function spellings(phrase: string): string[] {
  const joined = fold(phrase).replace(/\b(\p{L}+)['’](\p{L}+)\b/gu, (whole, a: string, b: string) =>
    AMBIGUOUS.has(a + b) ? whole : a + b,
  );
  return [...new Set([fold(phrase), joined])];
}

/** Everyday phrases that contain an entry but mean something else. They match first and score nothing. */
const NEUTRAL: Readonly<Record<Lang, readonly string[]>> = {
  en: [
    "make sure",
    "making sure",
    "to say yes",
    "say yes or no",
    "in no time",
    "no longer",
    "right now i",
    "for sure",
  ],
  fr: [
    "pour dire oui",
    "dire oui ou non",
    "au moins une personne",
    "une personne",
    "la personne",
    "tout de suite après",
  ],
};

interface TrieNode {
  readonly next: Map<string, TrieNode>;
  entry?: Entry | "neutral";
}

function build(lang: Lang): TrieNode {
  const root: TrieNode = { next: new Map() };
  const all = [
    ...ENTRIES[lang].map((entry) => [entry.phrase, entry] as const),
    ...NEUTRAL[lang].map((phrase) => [phrase, "neutral"] as const),
  ];
  for (const [phrase, entry] of all)
    for (const spelling of spellings(phrase)) {
      let node = root;
      for (const { word } of tokenize(spelling)) {
        let child = node.next.get(word);
        if (!child) {
          child = { next: new Map() };
          node.next.set(word, child);
        }
        node = child;
      }
      node.entry ??= entry;
    }
  return root;
}

const TRIES: Readonly<Record<Lang, TrieNode>> = { en: build("en"), fr: build("fr") };

const NEGATORS = new Set([
  "not",
  "never",
  "dont",
  "cant",
  "wont",
  "isnt",
  "without",
  "pas",
  "jamais",
  "sans",
]);
const DETERMINERS = new Set(["no", "aucun", "aucune"]);
/** Categories that flip when negated: "not sorry", "it's not your fault", "I don't agree". */
const FLIPS: ReadonlySet<Category> = new Set<Category>([
  "apology",
  "acknowledge",
  "gratitude",
  "agree",
  "offer",
  "warmth",
  "blame",
]);

function negated(tokens: readonly Token[], at: number, category: Category, lang: Lang): boolean {
  if (!FLIPS.has(category)) return false;
  const clause = tokens[at]?.clause;
  for (let i = at - 1; i >= Math.max(0, at - 2); i--) {
    const token = tokens[i];
    if (!token || token.clause !== clause) break;
    // "t" is what remains of "don't" and "isn't" once the apostrophe splits the word.
    if (lang === "en" && token.word === "t") return true;
    if (NEGATORS.has(token.word) || (category !== "blame" && DETERMINERS.has(token.word))) return true;
  }
  return false;
}

/** Leftmost-longest, non-overlapping phrase matches. */
export function findHits(tokens: readonly Token[], lang: Lang): Hit[] {
  const hits: Hit[] = [];
  for (let i = 0; i < tokens.length; ) {
    const first = tokens[i] as Token;
    let node: TrieNode | undefined = TRIES[lang];
    let best: { entry: Entry | "neutral"; last: number } | undefined;
    for (let j = i; j < tokens.length; j++) {
      const token = tokens[j] as Token;
      if (token.sentence !== first.sentence) break;
      node = node.next.get(token.word);
      if (!node) break;
      if (node.entry) best = { entry: node.entry, last: j };
    }
    if (!best) {
      i++;
      continue;
    }
    const { entry, last } = best;
    if (entry !== "neutral" && !negated(tokens, i, entry.category, lang))
      hits.push({ ...entry, start: first.start, end: (tokens[last] as Token).end });
    i = last + 1;
  }
  return hits;
}
