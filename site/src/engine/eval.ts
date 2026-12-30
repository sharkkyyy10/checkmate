import { type Features, saturate, threadFeatures } from "./features.ts";
import { GOALS } from "./goals.ts";
import type { Category } from "./lexicon.ts";
import type { GoalId, Lang, Message } from "./types.ts";

export interface Contribution {
  readonly id: string;
  readonly label: string;
  /** Points added to (or taken from) the 0–100 score. */
  readonly points: number;
  /** Messages the contribution comes from, oldest first. */
  readonly messages: readonly number[];
}

export interface Score {
  readonly score: number;
  readonly contributions: readonly Contribution[];
}

export interface GoalScore extends Score {
  readonly missing: ReadonlyArray<{ id: string; label: string; points: number }>;
}

export interface TensionScore extends Score {
  /** Heat (positive) and cooling (negative) per reason, before they become a 0–100 score. */
  readonly raw: ReadonlyArray<readonly [id: string, value: number]>;
}

export interface Evaluation {
  readonly tension: TensionScore;
  readonly clarity: Score;
  readonly progress: GoalScore;
}

type Weights = Partial<Record<Category | "intensity" | "delay" | "ask", number>>;

/** Heat a message adds. Everything is a sum of non-negative terms. */
export const HEAT: Weights = {
  ultimatum: 2.2,
  gaslight: 1.8,
  blame: 1.6,
  guilt: 1.2,
  intensity: 1,
  sarcasm: 1,
  pressure: 1,
  absolute: 0.8,
  minimise: 0.8,
  demand: 0.5,
  deflect: 0.4,
  refuse: 0.3,
  delay: 0.2,
};
/** What cools a thread down. */
export const COOL: Weights = { apology: 1, acknowledge: 0.8, gratitude: 0.5, warmth: 0.5, agree: 0.4 };
export const CLEAR: Weights = { specific: 1, ask: 0.8, iStatement: 0.8, offer: 0.5 };
export const FOG: Weights = { hedge: 1, stall: 0.4 };

export const DECAY = 0.75;
export const WINDOW = 6;
const COOLING_SHARE = 0.5;
const CLARITY_BASE = 35;

const LABELS: Record<string, string> = {
  ultimatum: "ultimatums",
  gaslight: "denying the other person's reality",
  blame: "“you” blame",
  guilt: "guilt",
  intensity: "shouting and repeated punctuation",
  sarcasm: "sarcasm",
  pressure: "time pressure",
  absolute: "absolutes such as “always” and “never”",
  minimise: "brushing feelings aside",
  demand: "demands",
  deflect: "deflection",
  refuse: "refusals",
  delay: "a reply that took more than a day",
  apology: "apologies",
  acknowledge: "acknowledgement",
  gratitude: "thanks",
  warmth: "warmth",
  agree: "agreement",
  specific: "dates, amounts and named items",
  ask: "a concrete ask",
  iStatement: "“I” statements",
  offer: "proposals",
  hedge: "hedging",
  stall: "stalling",
};

function amount(features: Features, key: string): number {
  switch (key) {
    case "intensity":
      return features.intensity;
    case "delay":
      return features.delay !== null && features.delay > 24 * 60 ? 1 : 0;
    case "specific":
      return features.counts.specific + features.details.length;
    case "ask": {
      const asks = features.counts.question + features.counts.demand + (features.questionRatio > 0 ? 1 : 0);
      return asks > 0 && features.counts.specific + features.details.length > 0 ? 1.5 : asks > 0 ? 0.5 : 0;
    }
    default:
      return features.counts[key as Category];
  }
}

/**
 * How many times each message has aged. A later message ages it by one step, unless that message
 * "holds": an ultimatum never lets a thread cool, and a concrete detail never makes older ones fade.
 */
function ages(features: readonly Features[], holds: (f: Features) => boolean): number[] {
  const out = new Array<number>(features.length).fill(0);
  for (let i = features.length - 2; i >= 0; i--) {
    out[i] = (out[i + 1] as number) + (holds(features[i + 1] as Features) ? 0 : 1);
  }
  return out;
}

interface Sum {
  total: number;
  parts: Map<string, { value: number; messages: number[] }>;
}

function weigh(features: readonly Features[], age: readonly number[], weights: Weights): Sum {
  const sum: Sum = { total: 0, parts: new Map() };
  features.forEach((f, i) => {
    const steps = age[i] as number;
    if (steps >= WINDOW) return;
    for (const [key, weight] of Object.entries(weights)) {
      const count = amount(f, key);
      if (count <= 0) continue;
      const value = weight * saturate(count) * DECAY ** steps;
      const part = sum.parts.get(key) ?? { value: 0, messages: [] };
      part.value += value;
      part.messages.push(i);
      sum.parts.set(key, part);
      sum.total += value;
    }
  });
  return sum;
}

function share(sum: Sum, points: number): Contribution[] {
  return [...sum.parts].map(([id, part]) => ({
    id,
    label: LABELS[id] ?? id,
    points: sum.total > 0 ? (points * part.value) / sum.total : 0,
    messages: part.messages,
  }));
}

const bySize = (a: Contribution, b: Contribution) =>
  Math.abs(b.points) - Math.abs(a.points) || (a.id < b.id ? -1 : 1);
/** Heat minus cooling as a score. It approaches 100 but never gets there. */
export const tensionScore = (raw: number) => 100 * saturate(Math.max(0, raw), 3);
const clamp = (value: number) => Math.min(100, Math.max(0, value));

export function tensionOf(features: readonly Features[]): TensionScore {
  const age = ages(features, (f) => f.counts.ultimatum > 0);
  const heat = weigh(features, age, HEAT);
  const cool = weigh(features, age, COOL);
  const hot = tensionScore(heat.total);
  const score = tensionScore(heat.total - COOLING_SHARE * cool.total);
  return {
    score,
    contributions: [...share(heat, hot), ...share(cool, score - hot)].sort(bySize),
    raw: [
      ...[...heat.parts].map(([id, part]) => [id, part.value] as const),
      ...[...cool.parts].map(([id, part]) => [id, -COOLING_SHARE * part.value] as const),
    ],
  };
}

export function clarityOf(features: readonly Features[]): Score {
  const age = ages(features, (f) => f.details.length > 0 || f.counts.specific > 0);
  const clear = weigh(features, age, CLEAR);
  const fog = weigh(features, age, FOG);
  const up = (100 - CLARITY_BASE) * saturate(clear.total, 1.6);
  const down = CLARITY_BASE * saturate(fog.total);
  return {
    score: clamp(CLARITY_BASE + up - down),
    contributions: [
      { id: "base", label: "starting value", points: CLARITY_BASE, messages: [] },
      ...[...share(clear, up), ...share(fog, -down)].sort(bySize),
    ],
  };
}

export function progressOf(
  messages: readonly Message[],
  features: readonly Features[],
  goal: GoalId,
): GoalScore {
  // Tension after each of the last messages; older history cannot change a rule's outcome.
  const from = Math.max(0, features.length - 10);
  const tension = () => features.map((_, i) => (i < from ? 0 : tensionOf(features.slice(0, i + 1)).score));
  const contributions: Contribution[] = [];
  const missing: Array<{ id: string; label: string; points: number }> = [];
  for (const { id, label, points, test } of GOALS[goal].rules) {
    const at = test({ messages, features, tension });
    if (at >= 0) contributions.push({ id, label, points, messages: [at] });
    else missing.push({ id, label, points });
  }
  return { score: clamp(contributions.reduce((sum, c) => sum + c.points, 0)), contributions, missing };
}

export function evaluate(messages: readonly Message[], goal: GoalId, lang?: Lang): Evaluation {
  const features = threadFeatures(messages, lang);
  return {
    tension: tensionOf(features),
    clarity: clarityOf(features),
    progress: progressOf(messages, features, goal),
  };
}

/** The single number the futures tree maximises. */
export const TENSION_PENALTY = 0.6;
export function utility(evaluation: Evaluation): number {
  return evaluation.progress.score - TENSION_PENALTY * evaluation.tension.score;
}
