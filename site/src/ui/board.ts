import { MOVE_NAMES } from "../engine/moves.ts";
import type { ResponseClass } from "../engine/style.ts";
import { type Line, principalLine, type TreeNode } from "../engine/tree.ts";
import { h, svg } from "./dom.ts";

export const RESPONSE_NAMES: Readonly<Record<ResponseClass, string>> = {
  agree: "Agree",
  concede: "Concede",
  deflect: "Deflect",
  escalate: "Escalate",
  question: "Ask back",
  stall: "Stall",
};

const WIDTH = 1040;
const SQUARE = 130;
const TOP = 44;
const ROW = 26;
const COLUMNS = [
  { x: 12, w: 176, h: 56 },
  { x: 288, w: 156, h: 44 },
  { x: 544, w: 176, h: 36 },
  { x: 812, w: 216, h: 22 },
] as const;
const HEADINGS = ["Your reply", "Their answer (% likely)", "Your follow-up", "Their answer (% likely)"];

/** Emerald when calm, through stone, to red when tense. */
export function tensionColour(tension: number): string {
  const stops = [
    [10, [15, 157, 118]],
    [40, [160, 152, 130]],
    [65, [194, 65, 12]],
  ] as const;
  const [low, middle, high] = stops;
  const [from, to] = tension < middle[0] ? [low, middle] : [middle, high];
  const t = Math.min(1, Math.max(0, (tension - from[0]) / (to[0] - from[0])));
  return `rgb(${from[1].map((c, i) => Math.round(c + t * ((to[1][i] as number) - c))).join(" ")})`;
}

const percent = (node: TreeNode) => `${Math.round(node.probability * 100)}%`;
const title = (node: TreeNode, own = false) =>
  own && node.depth === 0
    ? "Your draft"
    : node.by === "me"
      ? MOVE_NAMES[node.kind ?? "ask"]
      : `${RESPONSE_NAMES[node.response ?? "stall"]} ${percent(node)}`;

interface Placed {
  readonly node: TreeNode;
  readonly parent: Placed | null;
  readonly y: number;
  readonly children: Placed[];
}

/** Leaves get one row each; every other node sits in the middle of its children. */
function place(tree: TreeNode): { all: Placed[]; rows: number } {
  const all: Placed[] = [];
  let rows = 0;
  const visit = (node: TreeNode, parent: Placed | null): Placed => {
    const placed = { node, parent, y: 0, children: [] as Placed[] };
    all.push(placed);
    for (const child of node.children) placed.children.push(visit(child, placed));
    const first = placed.children[0];
    const last = placed.children.at(-1);
    placed.y = first && last ? (first.y + last.y) / 2 : rows++ + 0.5;
    return placed;
  };
  visit(tree, null);
  return { all, rows };
}

function edge(from: Placed, to: Placed, y: (row: number) => number, best: boolean): SVGElement {
  const a = COLUMNS[from.node.depth] ?? COLUMNS[0];
  const b = COLUMNS[to.node.depth] ?? COLUMNS[3];
  const [x1, x2] = [a.x + a.w, b.x];
  const middle = (x1 + x2) / 2;
  return svg("path", {
    d: `M${x1} ${y(from.y)}C${middle} ${y(from.y)} ${middle} ${y(to.y)} ${x2} ${y(to.y)}`,
    class: best ? "edge best" : "edge",
    pathLength: 1,
    stroke: tensionColour(to.node.evaluation.tension.score),
    "stroke-width": best ? 6 : 1.5 + 3 * to.node.probability,
    style: `--depth:${from.node.depth}`,
  });
}

function detail(node: TreeNode, own: boolean): HTMLElement {
  const { tension, clarity, progress } = node.evaluation;
  return h(
    "div",
    { class: "stack" },
    h("h3", {}, `${node.by === "me" ? "You" : "They"}: ${title(node, own)}`),
    h("blockquote", {}, node.text),
    h(
      "p",
      {},
      `Predicted after this line: tension ${Math.round(tension.score)}, clarity ${Math.round(clarity.score)}, goal progress ${Math.round(progress.score)}.`,
    ),
  );
}

/** The futures tree as an SVG board, with the selected line explained underneath. */
export function futuresBoard({ tree, value }: Line, own = false): HTMLElement {
  const { all, rows } = place(tree);
  const best = new Set(principalLine(tree));
  const ranks = Math.max(4, Math.ceil((rows * ROW) / SQUARE));
  const height = ranks * SQUARE;
  const y = (row: number) => TOP + (row * height) / rows;
  const panel = h("div", { class: "detail", attrs: { "aria-live": "polite" } });
  const shapes = new Map<Placed, SVGElement>();
  let current = all[0] as Placed;

  const select = (placed: Placed, focus: boolean) => {
    shapes.get(current)?.setAttribute("tabindex", "-1");
    shapes.get(current)?.removeAttribute("aria-current");
    current = placed;
    const shape = shapes.get(placed);
    shape?.setAttribute("tabindex", "0");
    shape?.setAttribute("aria-current", "true");
    if (focus) shape?.focus();
    panel.replaceChildren(detail(placed.node, own));
  };
  const neighbour = (key: string): Placed | null | undefined => {
    const column = all.filter((p) => p.node.depth === current.node.depth);
    switch (key) {
      case "ArrowLeft":
        return current.parent;
      case "ArrowRight":
        return current.children[0];
      case "ArrowUp":
        return column[column.indexOf(current) - 1];
      case "ArrowDown":
        return column[column.indexOf(current) + 1];
      default:
        return null;
    }
  };

  const squares: SVGElement[] = [];
  for (let rank = 0; rank < ranks; rank++)
    for (let file = 0; file < 8; file++)
      if ((rank + file) % 2)
        squares.push(
          svg("rect", { x: file * SQUARE, y: TOP + rank * SQUARE, width: SQUARE, height: SQUARE }),
        );

  for (const placed of all) {
    const { node } = placed;
    const box = COLUMNS[node.depth] ?? COLUMNS[3];
    const middle = y(placed.y);
    const leaf = node.children.length === 0 && node.depth > 0;
    const label = title(node, own);
    const shape = svg(
      "g",
      {
        class: `node ${node.by}${leaf ? " leaf" : ""}${best.has(node) ? " best" : ""}`,
        role: "button",
        tabindex: "-1",
        "aria-label": `${node.by === "me" ? "You" : "They"}: ${label}. Tension ${Math.round(node.evaluation.tension.score)}.`,
      },
      svg("rect", { x: box.x, y: middle - box.h / 2, width: box.w, height: box.h }),
      svg("rect", {
        class: "swatch",
        x: box.x,
        y: middle - box.h / 2,
        width: 8,
        height: box.h,
        fill: tensionColour(node.evaluation.tension.score),
      }),
      svg("text", { x: box.x + 18, y: middle + 5 }, label),
    );
    shape.addEventListener("click", () => select(placed, true));
    shapes.set(placed, shape);
  }

  const board = svg(
    "svg",
    {
      viewBox: `0 0 ${WIDTH} ${TOP + height}`,
      role: "group",
      "aria-label": "Futures tree. Use the arrow keys to move between answers.",
    },
    svg("g", { class: "squares" }, ...squares),
    svg("rect", { class: "frame", x: 0.5, y: TOP, width: WIDTH - 1, height: height - 0.5 }),
    ...HEADINGS.map((text, i) => svg("text", { class: "axis", x: COLUMNS[i]?.x ?? 0, y: 26 }, text)),
    ...all
      .filter((p) => p.parent)
      .toSorted((a, b) => Number(best.has(a.node)) - Number(best.has(b.node)))
      .map((p) => edge(p.parent as Placed, p, y, best.has(p.node))),
    ...shapes.values(),
  );
  board.addEventListener("keydown", (event) => {
    const { key } = event as KeyboardEvent;
    if (key === "Enter" || key === " " || key.startsWith("Arrow")) event.preventDefault();
    const next = neighbour(key);
    if (next) select(next, true);
  });
  select(current, false);

  return h(
    "div",
    { class: "stack" },
    h(
      "div",
      { class: "scroll", tabIndex: 0, attrs: { role: "region", "aria-label": "Futures board" } },
      board,
    ),
    h(
      "div",
      { class: "legend" },
      h("span", {}, "Predicted tension (0–100 points): ", h("i", { class: "ramp" }), " calm to escalating"),
      h("span", {}, "Thick line: the best line for your goal"),
      h("span", {}, "Source: Checkmate's rule model, not data about real people"),
    ),
    h(
      "div",
      { class: "split" },
      panel,
      h(
        "div",
        { class: "stack" },
        h("h3", {}, "Best line"),
        h(
          "ol",
          { class: "line" },
          ...principalLine(tree).map((node) =>
            h("li", {}, h("b", {}, `${node.by === "me" ? "You" : "They"}: ${title(node, own)}. `), node.text),
          ),
        ),
        h(
          "p",
          { class: "note" },
          `Line value ${value.toFixed(1)} = goal progress − 0.6 × tension, averaged over their likely answers.`,
        ),
      ),
    ),
  );
}
