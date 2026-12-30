import { HEAT, utility } from "./eval.ts";
import { messageFeatures } from "./features.ts";
import type { Move } from "./moves.ts";
import { classifyMove } from "./style.ts";
import { fold } from "./text.ts";
import { explore, type Line, type Position } from "./tree.ts";
import type { Lang } from "./types.ts";

/** One small change to a draft. */
export interface Edit {
  readonly label: string;
  readonly text: string;
}
export interface ScoredEdit extends Edit {
  /** Change in the value of the whole line. Positive is better. */
  readonly gain: number;
  /** Change in tension right after sending it. Negative is calmer. */
  readonly tension: number;
}

/** Only sentences with at least this much heat are worth leaving out: absolutes, blame, threats and so on. */
const HOT = 0.8;

/** Words that claim “every time”, with a claim that is easier to stand behind. */
const SOFTER: Readonly<Record<Lang, ReadonlyArray<readonly [RegExp, string]>>> = {
  en: [
    [/\balways\b/giu, "often"],
    [/\bnever\b/giu, "rarely"],
    [/\bconstantly\b/giu, "often"],
    [/\bevery (?:single )?time\b/giu, "often"],
    [/\ball the time\b/giu, "often"],
  ],
  fr: [
    [/(?<!\p{L})toujours(?!\p{L})/giu, "souvent"],
    [/(?<!\p{L})jamais(?!\p{L})/giu, "rarement"],
    [/(?<!\p{L})tout le temps(?!\p{L})/giu, "souvent"],
    [/(?<!\p{L})à chaque fois(?!\p{L})/giu, "souvent"],
  ],
};

const sameCase = (word: string, like: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(like) ? `${word[0]?.toUpperCase()}${word.slice(1)}` : word;

const tidy = (text: string) =>
  text
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();

/** Every small change worth trying: softer words, calmer punctuation, or leaving out one heated sentence. */
export function possibleEdits(text: string, lang: Lang): Edit[] {
  const edits: Edit[] = [];
  const add = (label: string, next: string) => {
    const clean = tidy(next);
    if (clean && clean !== tidy(text) && !edits.some((e) => e.text === clean))
      edits.push({ label, text: clean });
  };
  for (const [pattern, softer] of SOFTER[lang])
    for (const match of text.matchAll(pattern)) {
      const word = match[0];
      const swap = sameCase(softer, word);
      add(
        `Change “${word}” to “${swap}”`,
        text.slice(0, match.index) + swap + text.slice(match.index + word.length),
      );
    }
  const calm = text
    .replace(/([^\S\n]*)[!?]{2,}/g, (run, space: string) => (run.includes("?") ? `${space}?` : "."))
    .replace(/(?<!\p{L})\p{Lu}{4,}(?:\s+\p{Lu}{2,})*(?!\p{L})/gu, (run) => run.toLowerCase());
  add("Drop the shouting: one mark, no capitals", calm);

  const { hits } = messageFeatures(text, lang);
  const heated = hits.filter((hit) => (HEAT[hit.category] ?? 0) >= HOT);
  for (const match of text.matchAll(/[^.!?…\n]+[.!?…]*/g)) {
    const [start, end] = [match.index, match.index + match[0].length];
    if (!heated.some((hit) => hit.start >= start && hit.start < end)) continue;
    const sentence = match[0].trim();
    const short = sentence.length > 60 ? `${sentence.slice(0, 57).trimEnd()}…` : sentence;
    // A message that is only a greeting says nothing, so keep at least four words.
    const rest = tidy(text.slice(0, start) + text.slice(end));
    if ((fold(rest).match(/\p{L}+/gu)?.length ?? 0) >= 4) add(`Leave out “${short}”`, rest);
  }
  return edits;
}

/** The library's idea of what a free-form draft is. */
export function asMove(text: string, lang: Lang): Move {
  const { kind, tone } = classifyMove(messageFeatures(text, lang));
  return { id: `${kind}-${tone}`, kind, tone, text, placeholders: text.match(/\[[^\][]+\]/g) ?? [] };
}

/** The single changes that help the most, best first. `line` is the search already done for the draft. */
export function bestEdits(position: Position, line: Line, count = 3): ScoredEdit[] {
  const { evaluation } = line.tree;
  return possibleEdits(line.move.text, position.lang)
    .slice(0, 12)
    .map((edit) => {
      const next = explore(position, asMove(edit.text, position.lang));
      return {
        ...edit,
        gain: next.value - line.value,
        now: utility(next.tree.evaluation) - utility(evaluation),
        tension: next.tree.evaluation.tension.score - evaluation.tension.score,
      };
    })
    .filter((e) => e.gain >= 0.5 && e.tension <= 0)
    .sort((a, b) => b.gain - a.gain || b.now - a.now)
    .slice(0, count)
    .map(({ now: _, ...edit }) => edit);
}
