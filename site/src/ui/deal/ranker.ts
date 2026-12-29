import { type Preference, rankBy } from "../../deal/fairpick.ts";
import { describePackage, type Issue, type PackageId, toIndices } from "../../deal/space.ts";
import { field, h } from "../dom.ts";

const WEIGHTS = [
  ["1", "A little"],
  ["2", "Quite a bit"],
  ["4", "A lot"],
] as const;

/** Orders the overlap: a quick sort by preference, then fine-tuning by hand. */
export function ranker(
  overlap: readonly PackageId[],
  issues: readonly Issue[],
  done: (ranking: PackageId[]) => void,
  skip?: () => void,
): HTMLElement {
  let order = [...overlap];
  const list = h("ol", { class: "packages ranking", attrs: { "aria-label": "Your ranking, best first" } });
  const status = h("p", { class: "sr", attrs: { role: "status" } });

  const move = (id: PackageId, by: -1 | 1) => {
    const from = order.indexOf(id);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    draw();
    list.children[to]?.querySelectorAll("button")[by < 0 ? 0 : 1]?.focus();
    status.textContent = `${describePackage(id, issues)}: now number ${to + 1}.`;
  };
  const arrow = (id: PackageId, by: -1 | 1) =>
    h(
      "button",
      {
        type: "button",
        class: "arrow",
        attrs: { "aria-label": `Move ${by < 0 ? "up" : "down"}: ${describePackage(id, issues)}` },
        on: { click: () => move(id, by) },
      },
      by < 0 ? "↑" : "↓",
    );
  const draw = () =>
    list.replaceChildren(
      ...order.map((id) =>
        h(
          "li",
          {},
          h(
            "div",
            {},
            h("span", {}, describePackage(id, issues)),
            h("span", {}, arrow(id, -1), arrow(id, 1)),
          ),
        ),
      ),
    );

  // Only issues that still differ inside the overlap are worth asking about.
  const questions = issues.map((issue, i) => {
    const open = [...new Set(overlap.map((id) => toIndices(id)[i] as number))].toSorted((x, y) => x - y);
    if (open.length < 2) return null;
    const sort = () => {
      order = rankBy(overlap, issues, preferences());
      draw();
    };
    const best = h(
      "select",
      { on: { change: sort } },
      h("option", { value: "" }, "No preference"),
      ...open.map((v) => h("option", { value: String(v) }, issue.values[v])),
    );
    const weight = h(
      "select",
      { on: { change: sort } },
      ...WEIGHTS.map(([value, label]) => h("option", { value, selected: value === "2" }, label)),
    );
    return {
      best,
      weight,
      root: h(
        "div",
        { class: "row" },
        field(`Best for you: ${issue.name}`, best),
        field(`How much ${issue.name} matters`, weight),
      ),
    };
  });
  const preferences = (): Preference[] =>
    questions.map((q) =>
      q && q.best.value !== ""
        ? { best: Number(q.best.value), weight: Number(q.weight.value) }
        : { best: 0, weight: 0 },
    );
  draw();

  return h(
    "form",
    {
      class: "stack",
      on: {
        submit: (event) => {
          event.preventDefault();
          done(order);
        },
      },
    },
    h("h2", {}, `You both accept ${overlap.length} packages`),
    h(
      "p",
      {},
      "Put the ones you like best at the top. The fair pick is the package that does best for whoever likes it less.",
    ),
    ...questions.map((q) => q?.root ?? "").filter((node) => node !== ""),
    list,
    status,
    h(
      "div",
      { class: "row" },
      h("button", { type: "submit", class: "primary" }, "Seal my ranking"),
      skip && h("button", { type: "button", on: { click: skip } }, "Skip and propose the middle one"),
    ),
  );
}
