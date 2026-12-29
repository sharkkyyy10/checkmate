import { describe, expect, it } from "vitest";
import { messageFeatures } from "../src/engine/features.ts";
import { answer, type RehearsalTurn, sample } from "../src/engine/rehearsal.ts";
import { replyLines } from "../src/engine/replies.ts";
import { readSlots } from "../src/engine/slots.ts";
import {
  classifyMove,
  classifyResponse,
  predictResponse,
  RESPONSES,
  readStyle,
} from "../src/engine/style.ts";
import {
  BEAM,
  bestChild,
  countNodes,
  DEPTH,
  expectimax,
  misfit,
  principalLine,
  readPosition,
  type SearchNode,
  suggest,
  type TreeNode,
} from "../src/engine/tree.ts";
import type { Message } from "../src/engine/types.ts";
import { SAMPLES } from "./samples.ts";

const me = (utility: number, children: SearchNode[] = []): SearchNode => ({
  by: "me",
  probability: 1,
  utility,
  children,
});
const them = (probability: number, utility: number, children: SearchNode[] = []): SearchNode => ({
  by: "them",
  probability,
  utility,
  children,
});

describe("expectimax on hand-built trees", () => {
  it("prefers a safe line over a gamble with a worse average", () => {
    const gamble = me(0, [them(0.5, 100), them(0.5, -60)]);
    const safe = me(0, [them(0.9, 30), them(0.1, 10)]);
    expect(expectimax(gamble)).toBe(20);
    expect(expectimax(safe)).toBe(28);
    expect(bestChild([gamble, safe])).toBe(1);
  });

  it("values an answer by my best follow-up, not by how it looks at first", () => {
    const looksGood = me(50, [them(1, 50, [me(20, [them(1, 20)]), me(10, [them(1, 10)])])]);
    const looksBad = me(-10, [them(1, -10, [me(0, [them(1, -50)]), me(5, [them(0.5, 90), them(0.5, 30)])])]);
    expect(expectimax(looksGood)).toBe(20);
    expect(expectimax(looksBad)).toBe(60);
    expect(bestChild([looksGood, looksBad])).toBe(1);
  });

  it("weighs answers by probability and breaks ties by order", () => {
    const risky = me(0, [them(0.7, 10), them(0.2, 80), them(0.1, -100)]);
    expect(expectimax(risky)).toBeCloseTo(13);
    expect(bestChild([me(13), me(13), me(12)])).toBe(0);
  });
});

function walk(node: TreeNode, visit: (n: TreeNode) => void): void {
  visit(node);
  for (const child of node.children) walk(child, visit);
}

describe("futures tree", () => {
  const lines = SAMPLES.map((s) => ({
    sample: s,
    lines: suggest(readPosition(s.messages, s.goal, s.names.them, s.lang), s.names.them),
  }));

  it("is deterministic", () => {
    const [first] = SAMPLES;
    if (!first) throw new Error("no samples");
    const run = () =>
      JSON.stringify(suggest(readPosition(first.messages, first.goal, first.names.them), first.names.them));
    expect(run()).toBe(run());
  });

  it("bounds the beam and the depth, with probabilities that add up", () => {
    for (const { lines: suggestions } of lines)
      for (const { tree, prediction } of suggestions) {
        expect(RESPONSES.reduce((sum, r) => sum + prediction.probabilities[r], 0)).toBeCloseTo(1);
        expect(countNodes(tree)).toBeLessThanOrEqual(1 + BEAM + BEAM ** 2 + BEAM ** 3);
        walk(tree, (node) => {
          expect(node.depth).toBeLessThanOrEqual(DEPTH);
          expect(node.children.length).toBeLessThanOrEqual(BEAM);
          if (node.by === "me")
            expect(node.children.reduce((sum, c) => sum + c.probability, 0)).toBeCloseTo(1);
          expect(node.value).toBeCloseTo(expectimax(node));
        });
      }
  });

  it("ranks suggestions by value and only offers moves that fit", () => {
    for (const { sample: s, lines: suggestions } of lines) {
      expect(suggestions.length).toBeGreaterThanOrEqual(4);
      const values = suggestions.map((l) => l.value);
      expect(values).toEqual(values.toSorted((a, b) => b - a));
      const { situation } = readPosition(s.messages, s.goal, s.names.them, s.lang);
      for (const { move } of suggestions) expect(misfit(move.kind, situation)).toBeNull();
    }
  });

  it("suggests what a coach would for clear situations", () => {
    const best = (id: string) => lines.find((l) => l.sample.id === id)?.lines[0]?.move.kind;
    expect(best("decline-en")).toBe("decline");
    expect(best("decline-fr")).toBe("decline");
    expect(best("salary-en")).toBe("propose");
    expect(best("deposit-en")).toBe("apologise");
  });

  it("has a principal line that alternates speakers down to full depth", () => {
    for (const { lines: suggestions } of lines) {
      const line = principalLine((suggestions[0] as (typeof suggestions)[number]).tree);
      expect(line.map((n) => n.by)).toEqual(["me", "them", "me", "them"]);
    }
  });
});

describe("style profile", () => {
  const calm: Message[] = [
    { speaker: "me", text: "Could you send the invoice?", time: 0 },
    { speaker: "them", text: "Yes, sounds good.", time: 20 },
    { speaker: "me", text: "Could you add the date?", time: 30 },
    { speaker: "them", text: "Sure, will do.", time: 70 },
  ];
  const stormy: Message[] = calm.map((m) =>
    m.speaker === "me" ? m : { ...m, text: "How dare you. It's your fault!!" },
  );

  it("reads history, delay and escalation", () => {
    const profile = readStyle(calm);
    expect(profile).toMatchObject({ observed: 2, averageDelay: 30, lowerCase: false });
    expect(profile.totals.agree).toBe(2);
    expect(profile.after.ask?.agree).toBe(2);
    expect(readStyle(stormy).escalation).toBeGreaterThan(profile.escalation);
  });

  it("lets their history move the prediction", () => {
    const move = { kind: "ask", tone: "neutral", text: "Could you send it on Monday?" } as const;
    const nice = predictResponse(readStyle(calm), move, 0).probabilities;
    const harsh = predictResponse(readStyle(stormy), move, 0).probabilities;
    expect(harsh.escalate).toBeGreaterThan(nice.escalate);
    expect(nice.agree).toBeGreaterThan(harsh.agree);
  });

  it("expects a heated message to be answered in kind", () => {
    const profile = readStyle(calm);
    const attack = "You always ruin everything!! This is your last chance.";
    const move = classifyMove(messageFeatures(attack, "en"));
    const hot = predictResponse(profile, { ...move, text: attack }, 20).probabilities;
    expect(Math.max(...Object.values(hot))).toBe(hot.escalate);
  });
});

describe("reply lines and rehearsal", () => {
  it("reads every reply line back as the class it stands for", () => {
    for (const s of SAMPLES) {
      const slots = readSlots(s.messages, s.goal, s.names.them, s.lang);
      for (const response of RESPONSES)
        for (const line of replyLines(response, slots))
          expect(classifyResponse(messageFeatures(line, s.lang)), `${s.lang}: ${line}`).toBe(response);
    }
  });

  it("samples in proportion to the probabilities", () => {
    const only = { agree: 0, concede: 0, deflect: 0, escalate: 1, question: 0, stall: 0 };
    expect(sample(only, 0.99)).toBe("escalate");
    const half = { ...only, agree: 0.5, escalate: 0.5 };
    expect([0.1, 0.49, 0.51, 0.9].map((r) => sample(half, r))).toEqual([
      "agree",
      "agree",
      "escalate",
      "escalate",
    ]);
  });

  it("repeats itself for the same draft, varies by attempt, and can be rewound", () => {
    const s = SAMPLES[0];
    if (!s) throw new Error("no samples");
    const position = readPosition(s.messages, s.goal, s.names.them, s.lang);
    const draft = "I understand. Could you send me the invoice by Friday?";
    const first = answer(position, [], draft);
    expect(answer(position, [], draft)).toEqual(first);
    const attempts = new Set(
      Array.from({ length: 12 }, (_, i) => answer(position, [], draft, i).theirs.text),
    );
    expect(attempts.size).toBeGreaterThan(2);
    const turns: RehearsalTurn[] = [first, answer(position, [first], "Thanks for telling me.")];
    expect(answer(position, turns.slice(0, 0), draft)).toEqual(first);
  });
});
