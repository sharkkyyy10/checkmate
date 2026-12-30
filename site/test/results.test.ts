// results/engine.json holds every engine number quoted in the README and on the site.
// `npm run results` rewrites it; the normal run fails if the engine no longer matches it.
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluate } from "../src/engine/eval.ts";
import { ENTRIES } from "../src/engine/lexicon.ts";
import { stressTest, TRIALS } from "../src/engine/stress.ts";
import { readPosition, suggest } from "../src/engine/tree.ts";
import { measureDetector } from "./detector.ts";
import { SAMPLES } from "./samples.ts";

const FILE = new URL("../../results/engine.json", import.meta.url);
const TOLERANCE = 2;
type Scores = { tension: number; clarity: number; progress: number };
interface Results {
  lexicon: { en: number; fr: number };
  samples: Record<string, Scores>;
  /** Share of altered models in which the first suggestion stays first. */
  stability: { trials: number; samples: Record<string, number>; median: number; closeCalls: number };
  manipulation: ReturnType<typeof measureDetector>;
}

const round = (value: number) => Math.round(value * 10) / 10;

function measure(): Results {
  const samples: Record<string, Scores> = {};
  for (const sample of SAMPLES) {
    const { tension, clarity, progress } = evaluate(sample.messages, sample.goal, sample.lang);
    samples[sample.id] = {
      tension: round(tension.score),
      clarity: round(clarity.score),
      progress: round(progress.score),
    };
  }
  const stable: Record<string, number> = {};
  for (const { id, messages, goal, names, lang } of SAMPLES) {
    const lines = suggest(readPosition(messages, goal, names.them, lang), names.them);
    stable[id] = Math.round((stressTest(lines, goal)[0] as number) * 100) / 100;
  }
  const shares = Object.values(stable).toSorted((a, b) => a - b);
  return {
    lexicon: { en: ENTRIES.en.length, fr: ENTRIES.fr.length },
    samples,
    stability: {
      trials: TRIALS,
      samples: stable,
      median: round((((shares[5] as number) + (shares[6] as number)) / 2) * 100) / 100,
      closeCalls: shares.filter((s) => s < 0.6).length,
    },
    manipulation: measureDetector(),
  };
}

const current = measure();
if (process.env.UPDATE_RESULTS) writeFileSync(FILE, `${JSON.stringify(current, null, 2)}\n`);
const stored = JSON.parse(readFileSync(FILE, "utf8")) as Results;

describe("committed results", () => {
  it("has 12 samples, six per language", () => {
    expect(
      SAMPLES.map((s) => s.lang)
        .sort()
        .join(""),
    ).toBe("en".repeat(6) + "fr".repeat(6));
    expect(Object.keys(stored.samples)).toEqual(SAMPLES.map((s) => s.id));
  });

  it.each(SAMPLES.map((s) => s.id))("golden scores for %s stay within ±2", (id) => {
    for (const name of ["tension", "clarity", "progress"] as const) {
      const difference = Math.abs(
        (current.samples[id] as Scores)[name] - (stored.samples[id] as Scores)[name],
      );
      expect(difference, name).toBeLessThanOrEqual(TOLERANCE);
    }
  });

  it("keeps the lexicon counts and detector figures current", () => {
    expect(stored.lexicon).toEqual(current.lexicon);
    expect(stored.stability).toEqual(current.stability);
    expect(stored.manipulation).toEqual(current.manipulation);
  });
});
