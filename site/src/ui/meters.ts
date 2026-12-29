import type { Evaluation, GoalScore, Score } from "../engine/eval.ts";
import { h } from "./dom.ts";

const signed = (value: number) => `${value > 0 ? "+" : "−"}${Math.abs(Math.round(value))}`;
const listMessages = (at: readonly number[]) =>
  at.length === 0 ? "" : ` (message${at.length > 1 ? "s" : ""} ${at.map((i) => i + 1).join(", ")})`;

function reasons(score: Score | GoalScore): HTMLElement {
  const rows = score.contributions
    .filter((c) => Math.abs(c.points) >= 0.5)
    .map((c) => h("li", {}, h("b", {}, signed(c.points)), ` ${c.label}${listMessages(c.messages)}`));
  const missing =
    "missing" in score
      ? score.missing.map((m) => h("li", { class: "missing" }, h("b", {}, `0 of ${m.points}`), ` ${m.label}`))
      : [];
  return h(
    "ul",
    { class: "reasons" },
    ...(rows.length + missing.length ? [...rows, ...missing] : [h("li", {}, "Nothing raises it so far.")]),
  );
}

/** One rank of eight squares, filled up to the score. The outlined marker shows where the draft would take it. */
function meter(
  name: string,
  now: Score | GoalScore,
  next: Score | null,
  colour: "good" | "bad",
): HTMLElement {
  const value = Math.round(now.score);
  const after = next ? Math.round(next.score) : value;
  const change = after === value ? "" : ` → ${after} with your draft`;
  const fill = h("span", { class: `fill ${colour}` });
  fill.style.width = `${value}%`;
  const marker = h("span", { class: "marker" });
  marker.style.left = `${after}%`;
  marker.hidden = after === value;
  return h(
    "div",
    { class: "meter" },
    h("div", { class: "meter-head" }, h("h3", {}, name), h("span", {}, h("b", {}, String(value)), change)),
    h(
      "div",
      {
        class: "track",
        attrs: {
          role: "meter",
          "aria-label": name,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": value,
          "aria-valuetext": `${value} of 100${change}`,
        },
      },
      fill,
      marker,
    ),
    h("details", {}, h("summary", {}, `Why ${value}?`), reasons(now)),
  );
}

export function evaluationBar(now: Evaluation, next: Evaluation | null): HTMLElement {
  return h(
    "div",
    { class: "meters" },
    meter("Tension", now.tension, next?.tension ?? null, "bad"),
    meter("Clarity", now.clarity, next?.clarity ?? null, "good"),
    meter("Goal progress", now.progress, next?.progress ?? null, "good"),
  );
}
