import { asMove } from "../engine/edits.ts";
import { type Evaluation, evaluate } from "../engine/eval.ts";
import { stressTest } from "../engine/stress.ts";
import { explore, type Line, type Position, readPosition, suggest } from "../engine/tree.ts";
import type { AppState } from "./state.ts";

export interface Analysis {
  readonly now: Evaluation;
  readonly position: Position;
  readonly lines: readonly Line[];
  /** How often each line stays first when the hand-set numbers are changed at random. */
  readonly holds: readonly number[];
}

let last: { key: readonly unknown[]; value: Analysis } | undefined;

/** The analysis of the current conversation and goal. Several panels ask for it, so the last one is kept. */
export function analyse(state: AppState): Analysis {
  const key = [state.messages, state.goal, state.names.them, state.lang];
  if (last?.key.every((part, i) => part === key[i])) return last.value;
  const position = readPosition(state.messages, state.goal, state.names.them, state.lang);
  const lines = suggest(position, state.names.them);
  const value = {
    now: evaluate(state.messages, state.goal, state.lang),
    position,
    lines,
    holds: stressTest(lines, state.goal),
  };
  last = { key, value };
  return value;
}

/** The line for the user's own words: the library move if they left it untouched, otherwise a fresh search. */
export function exploreDraft(analysis: Analysis, draft: string): Line | null {
  const text = draft.trim();
  if (!text) return null;
  const known = analysis.lines.find((l) => l.move.text === text);
  if (known) return known;
  return explore(analysis.position, asMove(text, analysis.position.lang));
}
