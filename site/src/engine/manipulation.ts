import { messageFeatures } from "./features.ts";
import type { Hit } from "./lexicon.ts";
import { fold } from "./text.ts";
import type { Lang, Message, Span } from "./types.ts";

export const TACTICS = ["guilt", "pressure", "gaslighting", "goalposts", "minimising"] as const;
export type Tactic = (typeof TACTICS)[number];

export interface Flag extends Span {
  readonly tactic: Tactic;
  /** The matched words. */
  readonly quote: string;
  readonly explanation: string;
  readonly rephrase: string;
}

export const TACTIC_NAMES: Readonly<Record<Tactic, string>> = {
  guilt: "Guilt-tripping",
  pressure: "Pressure",
  gaslighting: "Gaslighting phrase",
  goalposts: "Moving goalposts",
  minimising: "Brushing it off",
};

const EXPLANATIONS: Readonly<Record<Tactic, string>> = {
  guilt: "Turns care or a past favour into a debt, so that saying no feels like a betrayal.",
  pressure: "Removes the time or the freedom to think before answering.",
  gaslighting: "Attacks the other person's memory or sanity instead of discussing what happened.",
  goalposts: "Adds or changes a condition after the earlier one was met.",
  minimising: "Judges the reaction instead of answering the concern.",
};

const REPHRASE: Readonly<Record<Lang, Record<Tactic, string>>> = {
  en: {
    guilt: "I felt hurt when [what happened]. What I'd like now is [what you need].",
    pressure: "I'd like an answer by [date]. Is that doable for you?",
    gaslighting: "I remember it differently. Can we look at what was said and written?",
    goalposts:
      "We agreed on [the first condition], and you did it. Something else came up: [what]. Can we talk about it?",
    minimising: "I see this differently, but I can tell it matters to you. What bothers you most?",
  },
  fr: {
    guilt: "Ça m'a fait mal quand [ce qui s'est passé]. Ce que j'aimerais, c'est [ce dont j'ai besoin].",
    pressure: "J'aimerais une réponse avant le [date]. Est-ce que c'est faisable ?",
    gaslighting: "Je ne m'en souviens pas comme ça. On peut regarder ce qui a été dit et écrit ?",
    goalposts:
      "On s'était mis d'accord sur [la première condition], et c'est fait. Il y a autre chose : [quoi]. On en parle ?",
    minimising: "Je vois les choses autrement, mais je vois que ça compte. Qu'est-ce qui gêne le plus ?",
  },
};

/** Tactics that need more than a fixed phrase. Matched on folded text of the same length. */
const PATTERNS: Record<Lang, ReadonlyArray<readonly [Tactic, RegExp]>> = {
  en: [
    [
      "guilt",
      /\b(?:a|any) (?:real|true|good|decent|loving) (?:friend|mother|father|parent|partner|husband|wife|son|daughter|brother|sister|person) (?:would|wouldn't|doesn't)\b/g,
    ],
    ["guilt", /\bif you (?:really |truly |actually )?(?:loved|cared|respected|valued)\b/g],
    ["guilt", /\bafter (?:everything|all) (?:that )?(?:i|we)(?:'ve| have)? (?:did|done|given|sacrificed)\b/g],
    [
      "gaslighting",
      /\byou(?:'re| are) (?:just |always |clearly |totally )?(?:imagining|making (?:it|this|that|things) up|delusional|paranoid|hysterical)\b/g,
    ],
    [
      "gaslighting",
      /\b(?:no one|nobody|everyone)(?: else)? (?:else )?(?:thinks|knows|agrees|says) (?:that )?you(?:'re| are)\b/g,
    ],
    [
      "pressure",
      /\b(?:answer|decide|sign|reply|pay|choose|refund)(?: me| it| up)? (?:right )?(?:now|immediately)\b/g,
    ],
    [
      "pressure",
      /\b(?:or|unless you do,?) (?:i'll|i will|i'm going to) (?:tell everyone|leave you|post|call the)\b/g,
    ],
    [
      "goalposts",
      /\b(?:that's|that is|it's|it is) (?:not|no longer) enough (?:any ?more|now)\b|\bthat was before\b|\b(?:the )?(?:rules|terms|conditions|deal) (?:have |has )?changed\b/g,
    ],
    [
      "goalposts",
      /\b(?:but |and |ok(?:ay)?,? )now (?:i|you|we) (?:also |'ll also )?(?:need|want|have to)\b|\bactually,? (?:i|you|we) also (?:need|want|have to)\b/g,
    ],
  ],
  fr: [
    [
      "guilt",
      /\b(?:un|une) (?:vraie?|bon|bonne) (?:amie?|mere|pere|parent|mari|femme|fils|fille|frere|soeur|collegue) (?:ferait|dirait|aurait|serait|ne|n')/g,
    ],
    ["guilt", /\bsi tu (?:m'aimais|me respectais|tenais (?:a|vraiment)|etais (?:un|une) vraie?)\b/g],
    ["guilt", /\bapres tout ce (?:que|qu')\s?(?:j'ai|on a|nous avons) (?:fait|donne|sacrifie)\b/g],
    [
      "gaslighting",
      /\b(?:tu|vous) (?:es|etes|deviens|devenez) (?:completement |vraiment |juste )?(?:parano\w*|hysterique|delirante?s?|folle|fou)\b|\btu delires\b|\bvous delirez\b/g,
    ],
    [
      "gaslighting",
      /\b(?:personne|tout le monde) (?:d'autre )?(?:ne )?(?:pense|sait|dit) que (?:tu|vous)\b/g,
    ],
    [
      "pressure",
      /\b(?:reponds|repondez|decide|signe|signez|paie|payez|choisis|rembourse)(?:-moi)? (?:maintenant|immediatement|tout de suite)\b/g,
    ],
    [
      "goalposts",
      /\b(?:ca|ce) (?:ne |n')?(?:suffit plus|est plus (?:suffisant|assez))\b|\bles (?:regles|conditions) ont change\b|\bc'etait avant\b/g,
    ],
    [
      "goalposts",
      /\b(?:finalement|en fait),? (?:il (?:me )?faut|je veux|tu dois|vous devez) aussi\b|\bmaintenant (?:il (?:me )?faut|je veux|tu dois|vous devez) aussi\b/g,
    ],
  ],
};

/** Lexicon category → tactic, with the weight above which the phrase is a tactic on its own. */
const FROM_LEXICON: Partial<Record<Hit["category"], readonly [tactic: Tactic, alone: number]>> = {
  guilt: ["guilt", 1.5],
  gaslight: ["gaslighting", 1.5],
  pressure: ["pressure", 1.4],
  ultimatum: ["pressure", 1.4],
  minimise: ["minimising", 1.4],
};

const SENTENCE_END = /[.!?…\n;]/;
function sentenceAround(text: string, span: Span): { text: string; offset: number } {
  let start = span.start;
  let end = span.end;
  while (start > 0 && !SENTENCE_END.test(text[start - 1] as string)) start--;
  while (end < text.length && !SENTENCE_END.test(text[end] as string)) end++;
  return { text: text.slice(start, end), offset: start };
}

/** Something is being asked of the reader in this sentence. */
const DIRECTED: Record<Lang, RegExp> = {
  en: /\b(?:you (?:must|have to|need to|should|better)|i (?:need|want) (?:you|it|an|the|this|that|your)|(?:send|give|call|pay|refund|tell|answer|bring|get) (?:me|it|back))\b/,
  fr: /\b(?:tu dois|vous devez|il faut que (?:tu|vous)|j'ai besoin d|je veux|(?:envoie|donne|rends|paie|appelle|rembourse|envoyez|donnez|rendez|payez|appelez|remboursez)[- ]?(?:moi|le|la))/,
};
/** Harmless uses of the same words. Tested against the folded sentence. */
const HARMLESS: Record<Lang, ReadonlyArray<readonly [Tactic, RegExp]>> = {
  en: [
    ["pressure", /\b(?:no|not|isn't|nothing) (?:rush|hurry|urgent|that urgent|pressure)\b|\bthere's no\b/],
    [
      "minimising",
      /\b(?:let's|let us|i(?:'ll| will)?|to|we(?: should| can)?|i need to|help(?:s|ed)? me) (?:both |all |just )?(?:calm down|relax|chill out|get over it)\b/,
    ],
    [
      "gaslighting",
      /\bthat (?:never|didn't) happen(?:ed)? to (?:me|us)\b|\byou(?:'re| are) (?:crazy|insane) (?:good|talented|fast)\b/,
    ],
    ["pressure", /\bit's over (?:at|by|around|on)\b/],
    ["guilt", /\bthank|\byou(?:'re| are) a (?:real|true|good) friend\b/],
  ],
  fr: [
    ["pressure", /\b(?:pas|rien d')\s?(?:urgent|de pression|presse)\b|\brien ne presse\b/],
    ["minimising", /\b(?:on|je|nous|pour|a) (?:doit |peut |vais |me )?(?:se |me |nous )?calm(?:e|er|ons)\b/],
    ["gaslighting", /\bca ne m'est jamais arrive\b/],
    ["guilt", /\bmerci\b|\btu es (?:un|une) vraie?\b/],
  ],
};

/** Words inside quotation marks are being discussed, not used. */
function quoted(text: string, span: Span): boolean {
  const before = text.slice(0, span.start);
  const after = text.slice(span.end);
  const straight = (before.match(/"/g)?.length ?? 0) % 2 === 1 && after.includes('"');
  return straight || (/[“«][^”»]*$/.test(before) && /^[^“«]*[”»]/.test(after));
}

/** `fold` that keeps every character position, so matches map back to the original text. */
function foldInPlace(text: string): string {
  let out = "";
  for (const unit of text) {
    const folded = unit === "’" ? "'" : fold(unit);
    out += folded.length === unit.length ? folded : unit;
  }
  return out;
}

export function detectTactics(text: string, lang: Lang): Flag[] {
  const folded = foldInPlace(text);
  const features = messageFeatures(text, lang);
  const found: Array<Span & { tactic: Tactic }> = [];

  for (const hit of features.hits) {
    const rule = FROM_LEXICON[hit.category];
    if (!rule) continue;
    const [tactic, alone] = rule;
    const sentence = sentenceAround(folded, hit);
    // Weaker pressure words ("urgent", "right now") only count when they push a request.
    const pushed = tactic === "pressure" && hit.category === "pressure" && DIRECTED[lang].test(sentence.text);
    if (hit.weight >= alone || pushed) found.push({ tactic, start: hit.start, end: hit.end });
  }
  for (const [tactic, pattern] of PATTERNS[lang])
    for (const match of folded.matchAll(pattern))
      found.push({ tactic, start: match.index, end: match.index + match[0].length });

  const flags: Flag[] = [];
  for (const span of found.sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (quoted(text, span)) continue;
    const sentence = sentenceAround(folded, span).text;
    if (HARMLESS[lang].some(([tactic, pattern]) => tactic === span.tactic && pattern.test(sentence)))
      continue;
    if (flags.some((f) => f.tactic === span.tactic && span.start < f.end)) continue;
    flags.push(makeFlag(text, span, lang));
  }
  return flags;
}

/** Swaps the sentence that holds the flag for the healthier wording and keeps the rest of the draft. */
export function applyRephrase(text: string, flag: Flag): string {
  const sentence = sentenceAround(text, flag);
  const after = text.slice(sentence.offset + sentence.text.length).replace(/^[.!?…;]+/, "");
  const before = text.slice(0, sentence.offset);
  const space = sentence.text.match(/^\s*/)?.[0] ?? "";
  return `${before}${space}${flag.rephrase}${after}`;
}

function makeFlag(text: string, { tactic, start, end }: Span & { tactic: Tactic }, lang: Lang): Flag {
  return {
    tactic,
    start,
    end,
    quote: text.slice(start, end),
    explanation: EXPLANATIONS[tactic],
    rephrase: REPHRASE[lang][tactic],
  };
}

const CONDITION: Record<Lang, RegExp> = {
  en: /\b(?:once|if|when|as soon as) you\b.{3,120}\b(?:i'll|i will|we'll|we will|then|and i)\b|\b(?:i'll|i will|we'll|we will|i can)\b.{3,120}\b(?:once|if|when|as soon as) you\b/,
  fr: /\b(?:si|quand|des que|une fois que) (?:tu|vous)\b.{3,120}\b(?:je|on|nous)\b|\b(?:je|on|nous)\b.{3,120}\b(?:si|quand|des que|une fois que) (?:tu|vous)\b/,
};
const DONE: Record<Lang, RegExp> = {
  en: /\b(?:done|here (?:is|are|it is|you go)|here's|i(?:'ve| have)? (?:just )?(?:sent|paid|did|done|finished|signed|fixed|attached)|it's (?:sent|paid|done|attached))\b/,
  fr: /\b(?:c'est (?:fait|envoye|paye|regle)|voici|voila|je (?:t'|te |vous )?(?:l')?ai (?:envoye|paye|fait|fini|signe)|j'ai (?:envoye|paye|fait|fini|signe))\b/,
};
const MORE: Record<Lang, RegExp> = {
  en: /\b(?:also|now|another|one more|first|before (?:that|i|we)|as well|instead)\b[^.!?\n]{0,60}\b(?:need|want|must|have to|send|require|pay)\b|\b(?:need|want|must|have to|require)\b[^.!?\n]{0,60}\b(?:also|too|as well|another|one more|first|instead)\b/,
  fr: /\b(?:aussi|maintenant|encore|d'abord|avant (?:ca|cela)|en plus)\b[^.!?\n]{0,60}\b(?:faut|veux|besoin|dois|devez|envoie|envoyez|paie|payez)\b|\b(?:faut|veux|besoin|dois|devez)\b[^.!?\n]{0,60}\b(?:aussi|encore|d'abord|en plus|autre)\b/,
};

/**
 * Flags for every message of a thread. Besides fixed phrases, this catches a goalpost moved across messages:
 * one side sets a condition, the other reports it done, and the first side asks for something more.
 */
export function detectThread(messages: readonly Message[], lang: Lang): Flag[][] {
  const folded = messages.map((m) => foldInPlace(m.text));
  return messages.map((message, i) => {
    const flags = detectTactics(message.text, lang);
    const more = (folded[i] as string).match(MORE[lang]);
    if (!more || more.index === undefined || flags.some((f) => f.tactic === "goalposts")) return flags;
    const done = messages.findLastIndex(
      (m, j) => j < i && m.speaker !== message.speaker && DONE[lang].test(folded[j] as string),
    );
    const set = messages.findIndex(
      (m, j) => j < done && m.speaker === message.speaker && CONDITION[lang].test(folded[j] as string),
    );
    if (done < 0 || set < 0 || i - done > 2) return flags;
    const span = { tactic: "goalposts" as const, start: more.index, end: more.index + more[0].length };
    return [...flags, makeFlag(message.text, span, lang)].sort((a, b) => a.start - b.start);
  });
}
