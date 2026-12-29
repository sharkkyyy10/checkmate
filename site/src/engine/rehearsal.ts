import { evaluate } from "./eval.ts";
import { messageFeatures } from "./features.ts";
import { rng } from "./random.ts";
import { replyLines } from "./replies.ts";
import {
  classifyMove,
  type Prediction,
  predictResponse,
  RESPONSES,
  type ResponseClass,
  readStyle,
} from "./style.ts";
import type { Position } from "./tree.ts";
import type { Message } from "./types.ts";

export interface RehearsalTurn {
  readonly mine: Message;
  readonly theirs: Message;
  readonly response: ResponseClass;
  readonly prediction: Prediction;
}

/** Picks from a distribution with one random number in 0–1. */
export function sample(probabilities: Prediction["probabilities"], roll: number): ResponseClass {
  let left = roll;
  for (const response of RESPONSES) {
    left -= probabilities[response];
    if (left < 0) return response;
  }
  return "stall";
}

/**
 * The other side's answer to a draft. The same thread, draft and attempt always give the same answer;
 * a new attempt shows another likely outcome.
 */
export function answer(
  position: Position,
  turns: readonly RehearsalTurn[],
  draft: string,
  attempt = 0,
): RehearsalTurn {
  const thread = [...position.messages, ...turns.flatMap((t) => [t.mine, t.theirs])];
  const profile = readStyle(thread, position.lang);
  const move = { ...classifyMove(messageFeatures(draft, position.lang)), text: draft };
  const tension = evaluate(thread, position.goal, position.lang).tension.score;
  const prediction = predictResponse(profile, move, tension);
  const random = rng(`${attempt}|${draft}|${thread.map((m) => m.text).join("|")}`);
  const response = sample(prediction.probabilities, random());
  const said = new Set(turns.map((t) => t.theirs.text.toLowerCase()));
  const lines = replyLines(response, position.slots);
  const fresh = lines.filter((l) => !said.has(l.toLowerCase()));
  const pool = fresh.length ? fresh : lines;
  let text = pool[Math.floor(random() * pool.length)] as string;
  if (profile.lowerCase) text = text.toLowerCase();
  return { mine: { speaker: "me", text: draft }, theirs: { speaker: "them", text }, response, prediction };
}
