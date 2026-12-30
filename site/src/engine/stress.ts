import { TENSION_PENALTY, tensionScore } from "./eval.ts";
import { GOALS } from "./goals.ts";
import type { MoveKind } from "./moves.ts";
import { rng } from "./random.ts";
import { RESPONSES, type ResponseClass } from "./style.ts";
import type { Line, TreeNode } from "./tree.ts";
import type { GoalId } from "./types.ts";

export const TRIALS = 200;
/** Weights are multiplied by something between 1/1.5 and 1.5. */
export const STRETCH = 1.5;
/** Starting log-odds of each answer move by up to this much, which changes the odds by a factor of up to e^0.5 ≈ 1.6. */
export const SHIFT = 0.5;

/** Lines this close share the win: nobody could tell them apart. */
const TIE = 0.05;

/** One altered version of the engine's hand-set numbers. */
export interface Model {
  /** Factor for one heat, cooling or goal weight, or for the tension penalty. */
  weight(id: string): number;
  /** Added to the log-odds of an answer to a kind of move. */
  shift(kind: MoveKind, response: ResponseClass): number;
}

export const UNCHANGED: Model = { weight: () => 1, shift: () => 0 };

export function randomModel(random: () => number): Model {
  const known = new Map<string, number>();
  const once = (id: string, make: () => number) => {
    const value = known.get(id) ?? make();
    known.set(id, value);
    return value;
  };
  return {
    weight: (id) => once(id, () => STRETCH ** (2 * random() - 1)),
    shift: (kind, response) => once(`${kind}/${response}`, () => SHIFT * (2 * random() - 1)),
  };
}

function utilityIn(model: Model, { tension, progress }: TreeNode["evaluation"], goal: GoalId): number {
  const heat = tension.raw.reduce((sum, [id, value]) => sum + value * model.weight(id), 0);
  // Goal points are rescaled so that a finished checklist is still worth the same.
  const { rules } = GOALS[goal];
  const [before, after] = rules.reduce(
    ([a, b], r) => [a + r.points, b + r.points * model.weight(`goal/${r.id}`)],
    [0, 0],
  );
  const met = progress.contributions.reduce((sum, c) => sum + c.points * model.weight(`goal/${c.id}`), 0);
  const score = Math.min(100, (met * before) / after);
  return score - TENSION_PENALTY * model.weight("penalty") * tensionScore(heat);
}

/** The value of a line under an altered model. The moves and answers in the tree stay the same. */
export function valueIn(model: Model, node: TreeNode, goal: GoalId): number {
  if (node.children.length === 0) return utilityIn(model, node.evaluation, goal);
  if (node.by === "them") return Math.max(...node.children.map((c) => valueIn(model, c, goal)));
  const {
    model: base,
    probabilities,
    historyWeight,
  } = node.prediction as NonNullable<TreeNode["prediction"]>;
  const odds = (r: ResponseClass) => base[r] * Math.exp(model.shift(node.kind as MoveKind, r));
  const total = RESPONSES.reduce((sum, r) => sum + odds(r), 0);
  let [mass, value] = [0, 0];
  for (const child of node.children) {
    const r = child.response as ResponseClass;
    // What they did before is evidence, not a hand-set number, so that part stays.
    const p = probabilities[r] + (1 - historyWeight) * (odds(r) / total - base[r]);
    mass += p;
    value += p * valueIn(model, child, goal);
  }
  return value / mass;
}

/**
 * How often each line comes first when every hand-set number is changed at random. A low share means that the
 * advice depends on numbers nobody has measured.
 */
export function stressTest(lines: readonly Line[], goal: GoalId, trials = TRIALS): number[] {
  const wins = new Array<number>(lines.length).fill(0);
  const random = rng(`stress/${goal}`);
  for (let t = 0; t < trials; t++) {
    const model = randomModel(random);
    const values = lines.map((line) => valueIn(model, line.tree, goal));
    const top = Math.max(...values);
    const first = values.flatMap((value, i) => (value >= top - TIE ? [i] : []));
    for (const i of first) wins[i] = (wins[i] as number) + 1 / first.length;
  }
  return wins.map((n) => n / trials);
}
