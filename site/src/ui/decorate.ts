import { COOL, clarityOf, tensionOf } from "../engine/eval.ts";
import { threadFeatures } from "../engine/features.ts";
import type { Category } from "../engine/lexicon.ts";
import { detectThread, type Flag, TACTIC_NAMES } from "../engine/manipulation.ts";
import { h } from "./dom.ts";
import type { AppState } from "./state.ts";
import type { Decoration } from "./transcript.ts";

/** The text with each flagged passage wrapped in a mark. */
export function highlight(text: string, flags: readonly Flag[]): Array<Node | string> {
  const parts: Array<Node | string> = [];
  let at = 0;
  for (const flag of flags.toSorted((a, b) => a.start - b.start)) {
    if (flag.start < at) continue;
    parts.push(text.slice(at, flag.start), h("mark", {}, text.slice(flag.start, flag.end)));
    at = flag.end;
  }
  return [...parts, text.slice(at)];
}

export function flagNote(flag: Flag, onUse?: () => void): HTMLElement {
  return h(
    "div",
    { class: "flag" },
    h("p", {}, h("strong", {}, TACTIC_NAMES[flag.tactic]), `: “${flag.quote}”. ${flag.explanation}`),
    h("p", {}, "Healthier: ", h("q", {}, flag.rephrase)),
    onUse && h("button", { type: "button", on: { click: onUse } }, "Use this wording"),
  );
}

/** Marks messages that move the evaluation a lot, the way chess notation marks good and bad moves. */
function markFor(tension: number, clarity: number, calming: boolean): Decoration["mark"] {
  const change = Math.round(tension);
  if (tension >= 20) return { glyph: "??", label: `Tension up ${change}`, good: false };
  if (tension >= 10) return { glyph: "?", label: `Tension up ${change}`, good: false };
  // Tension also fades by itself, which is nobody's good move.
  if (tension <= -8 && calming) return { glyph: "!", label: `Tension down ${-change}`, good: true };
  if (clarity >= 15) return { glyph: "!", label: `Clarity up ${Math.round(clarity)}`, good: true };
  return undefined;
}

export function decorate(state: AppState): Decoration[] {
  const features = threadFeatures(state.messages, state.lang);
  const flags = detectThread(state.messages, state.lang);
  const tension = features.map((_, i) => tensionOf(features.slice(0, i + 1)).score);
  const clarity = features.map((_, i) => clarityOf(features.slice(0, i + 1)).score);
  return state.messages.map(({ text }, i) => {
    const own = flags[i] ?? [];
    const mark =
      i === 0
        ? undefined
        : markFor(
            (tension[i] as number) - (tension[i - 1] as number),
            (clarity[i] as number) - (clarity[i - 1] as number),
            Object.keys(COOL).some((key) => (features[i]?.counts[key as Category] ?? 0) > 0),
          );
    const note = state.notes.find((n) => n.message === i);
    return {
      body: highlight(text, own),
      below: [
        ...own.map((flag) =>
          h("details", { class: "flagged" }, h("summary", {}, TACTIC_NAMES[flag.tactic]), flagNote(flag)),
        ),
        ...(note ? [h("p", { class: "coach-note" }, note.note)] : []),
      ],
      ...(mark ? { mark } : {}),
    };
  });
}
