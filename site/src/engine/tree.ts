import { type Evaluation, evaluate, utility } from "./eval.ts";
import { messageFeatures } from "./features.ts";
import { allMoves, MOVE_KINDS, type Move, type MoveKind, type Tone } from "./moves.ts";
import { replyLines } from "./replies.ts";
import { readSlots, type Slots } from "./slots.ts";
import {
  type Prediction,
  predictResponse,
  RESPONSES,
  type ResponseClass,
  readStyle,
  type StyleProfile,
} from "./style.ts";
import type { GoalId, Lang, Message } from "./types.ts";

/** Plies after the candidate reply: their answer, my follow-up, their answer to that. */
export const DEPTH = 3;
export const BEAM = 3;

/** The part expectimax needs. "me" nodes average over their answers, "them" nodes take my best follow-up. */
export interface SearchNode {
  readonly by: "me" | "them";
  /** Chance of this answer among the ones kept; 1 for my own moves. */
  readonly probability: number;
  readonly utility: number;
  readonly children: readonly SearchNode[];
}

export function expectimax(node: SearchNode): number {
  if (node.children.length === 0) return node.utility;
  if (node.by === "them") return Math.max(...node.children.map(expectimax));
  const total = node.children.reduce((sum, c) => sum + c.probability, 0);
  return node.children.reduce((sum, c) => sum + c.probability * expectimax(c), 0) / total;
}

/** Index of the best option for me. Ties go to the earliest, so the result is stable. */
export function bestChild(nodes: readonly SearchNode[]): number {
  let best = 0;
  nodes.forEach((node, i) => {
    if (expectimax(node) > expectimax(nodes[best] as SearchNode) + 1e-9) best = i;
  });
  return best;
}

export interface TreeNode extends SearchNode {
  readonly id: string;
  readonly depth: number;
  readonly text: string;
  readonly kind?: MoveKind;
  readonly tone?: Tone;
  readonly response?: ResponseClass;
  /** For my moves that were searched further: how the answers were predicted. */
  readonly prediction?: Prediction;
  readonly evaluation: Evaluation;
  readonly value: number;
  readonly children: readonly TreeNode[];
}

export interface Line {
  readonly move: Move;
  readonly tree: TreeNode;
  readonly prediction: Prediction;
  readonly value: number;
}

/** Facts that decide which kinds of move make sense at all. */
export interface Situation {
  readonly goal: GoalId;
  readonly tension: number;
  /** I used blame, threats, sarcasm or shouting in my last three messages. */
  readonly iWasHarsh: boolean;
  /** They used guilt, pressure, blame or denial in their last three messages. */
  readonly theyPush: boolean;
  readonly agreed: boolean;
}

export interface Position {
  readonly messages: readonly Message[];
  readonly goal: GoalId;
  readonly lang: Lang;
  readonly slots: Slots;
  readonly profile: StyleProfile;
  readonly followUps: readonly Move[];
  readonly situation: Situation;
}

export function readSituation(messages: readonly Message[], goal: GoalId, lang: Lang): Situation {
  const recent = (speaker: Message["speaker"]) =>
    messages
      .filter((m) => m.speaker === speaker)
      .slice(-3)
      .map((m) => messageFeatures(m.text, lang));
  const { tension, progress } = evaluate(messages, goal, lang);
  return {
    goal,
    tension: tension.score,
    iWasHarsh: recent("me").some(
      ({ counts: c, intensity }) =>
        c.blame + c.ultimatum + c.sarcasm + c.guilt + c.gaslight > 0 || intensity >= 1,
    ),
    theyPush: recent("them").some(
      ({ counts: c }) => c.guilt + c.pressure + c.blame + c.gaslight + c.ultimatum > 0,
    ),
    agreed: progress.contributions.some((c) => c.id === "agreement") || progress.score >= 100,
  };
}

/** Why a kind of move doesn't fit right now, or null when it does. */
export function misfit(kind: MoveKind, s: Situation): string | null {
  switch (kind) {
    case "close":
      return s.agreed ? null : "Nothing is agreed yet.";
    case "apologise":
      return s.iWasHarsh || s.goal === "repair" ? null : "Nothing in your messages calls for an apology.";
    case "decline":
      return s.goal === "decline" || s.goal === "boundary" ? null : "Your goal isn't to say no.";
    case "deescalate":
      return s.tension >= 20 || s.goal === "repair" ? null : "The conversation is already calm.";
    case "boundary":
      return s.goal === "boundary" || s.goal === "decline" || s.theyPush
        ? null
        : "They aren't pushing a limit.";
    default:
      return null;
  }
}

/** The situation after one of their predicted answers. */
function afterwards(situation: Situation, response: ResponseClass, tension: number): Situation {
  return {
    ...situation,
    tension,
    theyPush: situation.theyPush || response === "escalate",
    agreed: situation.agreed || response === "agree",
  };
}

export function readPosition(
  messages: readonly Message[],
  goal: GoalId,
  theirName = "",
  lang?: Lang,
): Position {
  const slots = readSlots(messages, goal, theirName, lang);
  return {
    messages,
    goal,
    lang: slots.lang,
    slots,
    profile: readStyle(messages, slots.lang),
    situation: readSituation(messages, goal, slots.lang),
    followUps: allMoves(messages, goal, theirName, slots.lang).filter((m) => m.tone === "neutral"),
  };
}

const say = (speaker: Message["speaker"], text: string): Message => ({ speaker, text });

function finish(node: Omit<TreeNode, "value" | "utility">): TreeNode {
  const base = { ...node, utility: utility(node.evaluation) };
  return { ...base, value: expectimax(base) };
}

/** My node: predicts their answers and keeps the BEAM most likely. */
function mine(
  position: Position,
  before: readonly Message[],
  move: Pick<Move, "kind" | "tone" | "text">,
  id: string,
  depth: number,
  threadTension: number,
): { node: TreeNode; prediction: Prediction } {
  const messages = [...before, say("me", move.text)];
  const evaluation = evaluate(messages, position.goal, position.lang);
  const prediction = predictResponse(position.profile, move, threadTension);
  const kept = RESPONSES.toSorted((a, b) => prediction.probabilities[b] - prediction.probabilities[a]).slice(
    0,
    BEAM,
  );
  const mass = kept.reduce((sum, r) => sum + prediction.probabilities[r], 0);
  const children =
    depth < DEPTH
      ? kept.map((r) =>
          theirs(position, messages, r, prediction.probabilities[r] / mass, `${id}/${r}`, depth + 1),
        )
      : [];
  const node = finish({
    id,
    by: "me",
    depth,
    text: move.text,
    kind: move.kind,
    tone: move.tone,
    probability: 1,
    ...(children.length > 0 && { prediction }),
    evaluation,
    children,
  });
  return { node, prediction };
}

/** Their node: tries every kind of follow-up and keeps the BEAM most useful ones. */
function theirs(
  position: Position,
  before: readonly Message[],
  response: ResponseClass,
  probability: number,
  id: string,
  depth: number,
): TreeNode {
  const text = replyLines(response, position.slots)[0] as string;
  const messages = [...before, say("them", text)];
  const evaluation = evaluate(messages, position.goal, position.lang);
  const children =
    depth < DEPTH
      ? position.followUps
          .filter(
            (move) =>
              misfit(move.kind, afterwards(position.situation, response, evaluation.tension.score)) === null,
          )
          .map((move, order) => ({
            move,
            order,
            gain: utility(evaluate([...messages, say("me", move.text)], position.goal, position.lang)),
          }))
          .sort((a, b) => b.gain - a.gain || a.order - b.order)
          .slice(0, BEAM)
          .map(
            ({ move }) =>
              mine(position, messages, move, `${id}/${move.id}`, depth + 1, evaluation.tension.score).node,
          )
      : [];
  return finish({ id, by: "them", depth, text, response, probability, evaluation, children });
}

export function explore(position: Position, move: Move): Line {
  const now = evaluate(position.messages, position.goal, position.lang).tension.score;
  const { node, prediction } = mine(position, position.messages, move, move.id, 0, now);
  return { move, tree: node, prediction, value: node.value };
}

/** The best tone of each kind of move that fits, best line first. Equal lines: the better first move leads. */
export function suggest(position: Position, theirName = ""): Line[] {
  const kinds = MOVE_KINDS.filter((kind) => misfit(kind, position.situation) === null);
  const lines = allMoves(position.messages, position.goal, theirName, position.lang)
    .filter((move) => kinds.includes(move.kind))
    .map((move) => explore(position, move));
  const best = kinds.map((kind) => {
    const options = lines.filter((l) => l.move.kind === kind);
    return options[bestChild(options.map((l) => l.tree))] as Line;
  });
  return best.sort(
    (a, b) => b.value - a.value || b.tree.utility - a.tree.utility || (a.move.id < b.move.id ? -1 : 1),
  );
}

/** Most likely answer, then my best follow-up, and so on: the highlighted line. */
export function principalLine(tree: TreeNode): TreeNode[] {
  const line = [tree];
  for (let node = tree; node.children.length > 0; ) {
    const next: number =
      node.by === "them"
        ? bestChild(node.children)
        : node.children.reduce(
            (best, c, i, all) => (c.probability > (all[best] as TreeNode).probability ? i : best),
            0,
          );
    node = node.children[next] as TreeNode;
    line.push(node);
  }
  return line;
}

export function countNodes(tree: TreeNode): number {
  return 1 + tree.children.reduce((sum, c) => sum + countNodes(c), 0);
}
