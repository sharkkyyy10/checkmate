import { tensionOf } from "./eval.ts";
import { type Features, messageFeatures, threadFeatures, threadLang } from "./features.ts";
import { MOVE_KINDS, type MoveKind, type Tone } from "./moves.ts";
import type { Lang, Message } from "./types.ts";

export const RESPONSES = ["agree", "concede", "deflect", "escalate", "question", "stall"] as const;
export type ResponseClass = (typeof RESPONSES)[number];
export type Distribution = Readonly<Record<ResponseClass, number>>;

type BareFeatures = Omit<Features, "delay">;

const fromEach = (value: (r: ResponseClass) => number): Record<ResponseClass, number> =>
  Object.fromEntries(RESPONSES.map((r) => [r, value(r)])) as Record<ResponseClass, number>;

/** How strongly a message reads as each kind of response. */
export function responseScores(f: BareFeatures): Record<ResponseClass, number> {
  const c = f.counts;
  return {
    agree: c.agree + 0.3 * c.gratitude,
    concede: c.acknowledge + c.apology + 0.8 * c.offer + 0.3 * c.warmth,
    deflect: c.deflect + c.minimise + 0.8 * c.gaslight + 0.6 * c.refuse,
    escalate:
      1.2 * c.blame +
      1.5 * c.ultimatum +
      c.guilt +
      c.sarcasm +
      c.pressure +
      0.6 * c.gaslight +
      0.8 * f.intensity,
    question: 0.7 * c.question + 0.9 * f.questionRatio,
    stall: c.stall + 0.3 * c.hedge,
  };
}

/** The strongest reading, or null when the message gives no signal. */
export function classifyResponse(f: BareFeatures): ResponseClass | null {
  const scores = responseScores(f);
  const best = RESPONSES.reduce((a, b) => (scores[b] > scores[a] ? b : a));
  return scores[best] > 0 ? best : null;
}

/** Reads one of my messages as the closest move in the library. */
export function classifyMove(f: BareFeatures): { kind: MoveKind; tone: Tone } {
  const c = f.counts;
  const score: Record<MoveKind, number> = {
    acknowledge: 1.1 * c.acknowledge,
    clarify: f.questionRatio > 0 && c.acknowledge > 0 ? c.acknowledge + 0.6 : 0.3 * c.question,
    propose: 1.2 * c.offer,
    boundary: c.refuse > 0 && c.iStatement > 0 ? c.refuse + c.iStatement + 0.2 : 0,
    deescalate: c.warmth + 0.3 * c.apology,
    ask: 0.6 * c.question + 0.7 * c.demand + 0.5 * c.iStatement + 0.4 * f.questionRatio,
    apologise: 1.2 * c.apology,
    decline: c.refuse,
    close: 0.7 * c.gratitude,
  };
  const kind = MOVE_KINDS.reduce((a, b) => (score[b] > score[a] ? b : a));
  const softness = c.warmth + c.gratitude + c.apology + c.acknowledge + 0.5 * c.hedge;
  const hardness = c.demand + c.refuse + c.ultimatum + c.blame + f.intensity;
  return { kind, tone: softness > hardness ? "warm" : hardness > softness ? "firm" : "neutral" };
}

export interface StyleProfile {
  readonly lang: Lang;
  /** Their messages that could be classified. */
  readonly observed: number;
  readonly totals: Distribution;
  /** What followed each kind of move I made. */
  readonly after: Readonly<Partial<Record<MoveKind, Distribution>>>;
  /** Share of their messages that escalate, pulled towards 0.2 when there are few. */
  readonly escalation: number;
  /** Average minutes they take to answer, or null without timestamps. */
  readonly averageDelay: number | null;
  readonly averageWords: number;
  readonly lowerCase: boolean;
}

export function readStyle(messages: readonly Message[], lang = threadLang(messages)): StyleProfile {
  const features = threadFeatures(messages, lang);
  const totals = fromEach(() => 0);
  const after: Partial<Record<MoveKind, Record<ResponseClass, number>>> = {};
  const delays: number[] = [];
  let words = 0;
  let count = 0;
  let lower = 0;
  messages.forEach((message, i) => {
    const f = features[i];
    if (message.speaker !== "them" || !f) return;
    count++;
    words += f.words;
    if (/^\p{Ll}/u.test(message.text.trim())) lower++;
    const response = classifyResponse(f);
    if (response) totals[response]++;
    const before = messages[i - 1];
    const mine = features[i - 1];
    if (before?.speaker !== "me" || !mine) return;
    if (f.delay !== null) delays.push(f.delay);
    if (!response) return;
    const { kind } = classifyMove(mine);
    const row = after[kind] ?? fromEach(() => 0);
    row[response]++;
    after[kind] = row;
  });
  const observed = RESPONSES.reduce((sum, r) => sum + totals[r], 0);
  return {
    lang,
    observed,
    totals,
    after,
    escalation: (totals.escalate + 0.8) / (observed + 4),
    averageDelay: delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null,
    averageWords: count ? words / count : 8,
    lowerCase: count > 0 && lower / count > 0.5,
  };
}

/** Starting log-odds of each response to each move. Higher means more likely; only differences matter. */
export const BASE: Readonly<Record<MoveKind, Distribution>> = {
  acknowledge: { agree: 0.4, concede: 1.0, deflect: -0.2, escalate: -0.8, question: 0.0, stall: 0.0 },
  clarify: { agree: 0.0, concede: 0.6, deflect: 0.2, escalate: -0.6, question: 0.4, stall: 0.2 },
  propose: { agree: 0.9, concede: 0.4, deflect: -0.1, escalate: -0.7, question: 0.6, stall: 0.5 },
  boundary: { agree: 0.1, concede: 0.5, deflect: 0.5, escalate: 0.4, question: 0.0, stall: -0.2 },
  deescalate: { agree: 0.6, concede: 0.8, deflect: 0.0, escalate: -1.0, question: -0.2, stall: 0.3 },
  ask: { agree: 0.6, concede: 0.3, deflect: 0.3, escalate: -0.3, question: 0.3, stall: 0.7 },
  apologise: { agree: 0.7, concede: 1.2, deflect: -0.4, escalate: -0.9, question: -0.2, stall: -0.1 },
  decline: { agree: 0.3, concede: 0.4, deflect: 0.3, escalate: 0.1, question: 0.6, stall: -0.2 },
  close: { agree: 1.0, concede: 0.3, deflect: -0.2, escalate: -0.8, question: 0.0, stall: 0.2 },
};
export const TONE: Readonly<Record<Tone, Partial<Record<ResponseClass, number>>>> = {
  warm: { escalate: -0.3, concede: 0.2, agree: 0.1 },
  neutral: {},
  firm: { escalate: 0.35, agree: -0.1, concede: -0.1, stall: -0.2 },
};

export interface Prediction {
  readonly probabilities: Distribution;
  /** The rule model before their history is taken into account. */
  readonly model: Distribution;
  /** Weight given to their history, 0–1. */
  readonly historyWeight: number;
}

function softmax(logits: Record<ResponseClass, number>): Record<ResponseClass, number> {
  const sum = RESPONSES.reduce((total, r) => total + Math.exp(logits[r]), 0);
  return fromEach((r) => Math.exp(logits[r]) / sum);
}

const mix = (a: Distribution, b: Distribution, weight: number) =>
  fromEach((r) => (1 - weight) * a[r] + weight * b[r]);

function frequencies(counts: Distribution): { share: Distribution; n: number } {
  const n = RESPONSES.reduce((sum, r) => sum + counts[r], 0);
  return { share: fromEach((r) => (n ? counts[r] / n : 1 / RESPONSES.length)), n };
}

/**
 * P(response | move). A softmax over the table above, shifted by tone, by how heated the message and the
 * thread are, and by how often they escalate; then mixed with what they actually did earlier.
 */
export function predictResponse(
  profile: StyleProfile,
  move: { kind: MoveKind; tone: Tone; text: string },
  threadTension: number,
): Prediction {
  const f = messageFeatures(move.text, profile.lang);
  const heat = tensionOf([{ ...f, delay: null }]).score / 100;
  const tension = threadTension / 100;
  const logits = fromEach((r) => BASE[move.kind][r] + (TONE[move.tone][r] ?? 0));
  logits.escalate += 4 * heat + 0.8 * tension + 1.5 * (profile.escalation - 0.2);
  logits.deflect += 1.5 * heat + 0.3 * tension;
  logits.agree -= 2.5 * heat + 0.6 * tension;
  logits.concede -= 2 * heat + 0.3 * tension;
  const model = softmax(logits);
  const all = frequencies(profile.totals);
  const similar = frequencies(profile.after[move.kind] ?? fromEach(() => 0));
  // A heated message is new information, so past calm replies count for less.
  const trust = 1 - heat;
  const w1 = (trust * all.n) / (all.n + 12);
  const w2 = (trust * similar.n) / (similar.n + 6);
  return {
    model,
    probabilities: mix(mix(model, all.share, w1), similar.share, w2),
    historyWeight: 1 - (1 - w1) * (1 - w2),
  };
}
