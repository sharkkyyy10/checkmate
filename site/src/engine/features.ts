import { CATEGORIES, type Category, findHits, type Hit } from "./lexicon.ts";
import { detectLang, fold, type Token, tokenize } from "./text.ts";
import type { Lang, Message, Span } from "./types.ts";

export type Detail = "money" | "date" | "time" | "reference" | "number" | "placeholder";
export interface DetailHit extends Span {
  readonly kind: Detail;
}

export interface Features {
  readonly lang: Lang;
  readonly words: number;
  readonly hits: readonly Hit[];
  /** Weighted hit totals per category. */
  readonly counts: Readonly<Record<Category, number>>;
  readonly details: readonly DetailHit[];
  /** Share of sentences that end in a question mark, 0–1. */
  readonly questionRatio: number;
  /** Repeated punctuation, shouting in capitals and hostile emoji. */
  readonly intensity: number;
  /** Minutes since the other side's previous message, when both have a time. */
  readonly delay: number | null;
}

/** Turns an open-ended count into 0–1. It only ever rises with the count, whatever the message length. */
export function saturate(count: number, scale = 1.5): number {
  return 1 - Math.exp(-count / scale);
}

const MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre";
const DETAIL_PATTERNS: ReadonlyArray<readonly [Detail, RegExp]> = [
  ["placeholder", /\[[^\][\n]{2,40}\]/g],
  [
    "money",
    // A space or a comma only continues a number before a group of three digits: "38 000 €", not "£950 12 March".
    /[€$£]\s?\d+(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?(?:\s?k\b)?|\b\d+(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?\s?(?:€|£|\$|k\b|euros?\b|eur\b|dollars?\b|pounds?\b|quid\b|balles\b)/g,
  ],
  [
    "date",
    new RegExp(
      `\\b\\d{1,2}(?:st|nd|rd|th|er)?\\s(?:of\\s)?(?:${MONTHS})\\b|\\b(?:${MONTHS})\\s\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`,
      "g",
    ),
  ],
  ["time", /\b\d{1,2}(?::|h)\d{2}\b|\b\d{1,2}\s?(?:am|pm|h|o'clock)\b/g],
  ["reference", /#\s?[a-z]*-?\d{2,}|\b[a-z]{1,4}-?\d{3,}\b/g],
  ["number", /\b\d+(?:[.,]\d+)?\s?%?/g],
];

/** `fold` can change string length, so details are matched on a same-length lower-case copy. */
function sameLengthFold(text: string): string {
  let out = "";
  for (const unit of text) {
    const folded = fold(unit);
    out +=
      folded.length === unit.length
        ? folded
        : unit.toLowerCase().length === unit.length
          ? unit.toLowerCase()
          : unit;
  }
  return out;
}

export function findDetails(text: string): DetailHit[] {
  const folded = sameLengthFold(text);
  const taken = new Uint8Array(folded.length);
  const found: DetailHit[] = [];
  for (const [kind, pattern] of DETAIL_PATTERNS)
    for (const match of folded.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].trimEnd().length;
      if (taken.subarray(start, end).some(Boolean)) continue;
      taken.fill(1, start, end);
      found.push({ kind, start, end });
    }
  return found.sort((a, b) => a.start - b.start);
}

const HOSTILE_EMOJI = /[🙄😒😤😡🤬👎🖕]/gu;
const SECOND_PERSON: Record<Lang, ReadonlySet<string>> = {
  en: new Set(["you", "your", "u", "ur", "youre"]),
  fr: new Set(["tu", "te", "t", "toi", "ton", "ta", "tes", "vous", "votre", "vos"]),
};

function intensityOf(text: string): number {
  const runs = text.match(/[!?]{2,}/g)?.length ?? 0;
  const single = text.match(/(?<![!?])!(?![!?])/g)?.length ?? 0;
  const shouted = (text.match(/\p{Lu}[\p{Lu}'’]{3,}/gu) ?? []).length;
  const emoji = text.match(HOSTILE_EMOJI)?.length ?? 0;
  return runs + shouted * 0.8 + emoji + Math.max(0, single - 1) * 0.3;
}

/** "You always …" is an attack; "I'll always love you" is not. */
function scaleAbsolutes(hits: readonly Hit[], tokens: readonly Token[], lang: Lang): Hit[] {
  const sentenceAt = (start: number) => tokens.find((t) => t.start >= start)?.sentence;
  return hits.map((hit) => {
    if (hit.category !== "absolute") return hit;
    const sentence = sentenceAt(hit.start);
    const friendly = hits.some((h) => h.category === "warmth" && sentenceAt(h.start) === sentence);
    const aimed = tokens.some((t) => t.sentence === sentence && SECOND_PERSON[lang].has(t.word));
    return { ...hit, weight: hit.weight * (friendly ? 0.2 : aimed ? 1 : 0.5) };
  });
}

function compute(text: string, lang: Lang): Omit<Features, "delay"> {
  // Placeholders are instructions to the user, not words of the message.
  const tokens = tokenize(text.replace(/\[[^\][\n]*\]/g, (hole) => ",".padEnd(hole.length)));
  const hits = scaleAbsolutes(findHits(tokens, lang), tokens, lang);
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  for (const hit of hits) counts[hit.category] += hit.weight;
  const sentences = text.split(/[.!?…\n]+/).filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
  const questions = text.match(/\?+/g)?.length ?? 0;
  return {
    lang,
    words: tokens.length,
    hits,
    counts,
    details: findDetails(text),
    questionRatio: sentences ? Math.min(1, questions / sentences) : 0,
    intensity: intensityOf(text),
  };
}

const cache = new Map<string, Omit<Features, "delay">>();

/** Features of one message. Pure; repeated texts come from a small cache because the tree reuses them. */
export function messageFeatures(text: string, lang: Lang): Omit<Features, "delay"> {
  const key = `${lang}${text}`;
  const known = cache.get(key);
  if (known) return known;
  if (cache.size > 4000) cache.clear();
  const fresh = compute(text, lang);
  cache.set(key, fresh);
  return fresh;
}

export function threadLang(messages: readonly Message[]): Lang {
  return detectLang(messages.map((m) => m.text).join("\n"));
}

export function threadFeatures(messages: readonly Message[], lang = threadLang(messages)): Features[] {
  return messages.map((message, i) => {
    let delay: number | null = null;
    for (let j = i - 1; j >= 0 && message.time !== undefined; j--) {
      const before = messages[j];
      if (!before || before.speaker === message.speaker) continue;
      if (before.time !== undefined) delay = Math.max(0, message.time - before.time);
      break;
    }
    return { ...messageFeatures(message.text, lang), delay };
  });
}
