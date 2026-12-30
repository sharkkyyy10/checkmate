import { readFileSync } from "node:fs";
import { detectTactics, type Tactic } from "../src/engine/manipulation.ts";
import type { Lang } from "../src/engine/types.ts";

export interface Phrase {
  /**
   * "tuning" phrases guided the rules. "heldOut" phrases tested the first version and have guided the rules since.
   * "exam" phrases were written after the rules were frozen. Never tune on them: write a new exam instead.
   */
  readonly split: "tuning" | "heldOut" | "exam";
  readonly lang: Lang;
  readonly text: string;
  readonly tactic: Tactic | null;
}

export const PHRASES = JSON.parse(
  readFileSync(new URL("./fixtures/manipulation.json", import.meta.url), "utf8"),
) as Phrase[];

const round = (value: number) => Math.round(value * 1000) / 1000;

/** A flag is right when it names the labelled tactic; every other flag counts as a false alarm. */
function score(phrases: readonly Phrase[]) {
  let right = 0;
  let wrong = 0;
  let missed = 0;
  for (const { text, lang, tactic } of phrases) {
    const flags = detectTactics(text, lang);
    if (tactic && flags.some((f) => f.tactic === tactic)) right++;
    else if (tactic) missed++;
    wrong += flags.filter((f) => f.tactic !== tactic).length;
  }
  return {
    phrases: phrases.length,
    precision: round(right / (right + wrong)),
    recall: round(right / (right + missed)),
  };
}

export function measureDetector() {
  return {
    tuning: score(PHRASES.filter((p) => p.split === "tuning")),
    heldOut: score(PHRASES.filter((p) => p.split === "heldOut")),
    exam: score(PHRASES.filter((p) => p.split === "exam")),
  };
}
