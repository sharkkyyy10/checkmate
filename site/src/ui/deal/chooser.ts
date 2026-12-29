import { capOf, describePackage, type Issue, type PackageId, packageCount, toId } from "../../deal/space.ts";
import { h } from "../dom.ts";

/** One set of ticks: every mix of the ticked values is acceptable. */
type Mix = Array<Set<number>>;

function expand(mix: Mix): PackageId[] {
  let rows: number[][] = [[]];
  for (const picks of mix) rows = rows.flatMap((row) => [...picks].map((v) => [...row, v]));
  return rows.map(toId);
}

/** Lets someone tick hundreds of packages in a few clicks, and add trade-offs as further mixes. */
export function packageChooser(
  issues: readonly Issue[],
  action: string,
  done: (accepted: PackageId[]) => void,
): HTMLElement {
  const cap = capOf(issues);
  const mixes: Mix[] = [];
  const list = h("div", { class: "stack" });
  const summary = h("p", { attrs: { role: "status" } });
  const preview = h("ol", {
    class: "packages",
    tabIndex: 0,
    attrs: { "aria-label": "Packages you would accept" },
  });
  const next = h("button", { class: "primary", type: "submit" }, action);
  const accepted = () => [...new Set(mixes.flatMap(expand))].toSorted();

  const refresh = () => {
    const ids = accepted();
    const over = ids.length > cap;
    summary.textContent =
      ids.length === 0
        ? "Tick at least one value for every issue."
        : over
          ? `That is ${ids.length} packages. The limit is ${cap}, so untick ${ids.length - cap} or more.`
          : `You would accept ${ids.length} of ${packageCount(issues)} packages. The limit is ${cap}.`;
    summary.classList.toggle("alert", over);
    next.disabled = over || ids.length === 0;
    preview.replaceChildren(...ids.slice(0, cap).map((id) => h("li", {}, describePackage(id, issues))));
  };

  const addMix = () => {
    const mix: Mix = issues.map(() => new Set());
    mixes.push(mix);
    const number = mixes.length;
    const root = h(
      "div",
      { class: "rule", attrs: { role: "group", "aria-label": `Mix ${number}` } },
      number > 1 && h("p", {}, "Or any mix of these:"),
      ...issues.map((issue, i) =>
        h(
          "fieldset",
          {},
          h("legend", {}, issue.name),
          h(
            "div",
            { class: "checks" },
            ...issue.values.map((value, v) =>
              h(
                "label",
                { class: "check" },
                h("input", {
                  type: "checkbox",
                  on: {
                    change: () => {
                      const picks = mix[i];
                      if (!picks?.delete(v)) picks?.add(v);
                      refresh();
                    },
                  },
                }),
                value,
              ),
            ),
          ),
        ),
      ),
      number > 1 &&
        h(
          "div",
          { class: "row" },
          h(
            "button",
            {
              type: "button",
              class: "quiet",
              on: {
                click: () => {
                  mixes.splice(mixes.indexOf(mix), 1);
                  root.remove();
                  refresh();
                },
              },
            },
            "Remove this mix",
          ),
        ),
    );
    list.append(root);
    refresh();
    return root;
  };
  addMix();

  return h(
    "form",
    {
      class: "stack",
      on: {
        submit: (event) => {
          event.preventDefault();
          done(accepted());
        },
      },
    },
    h("h2", {}, "What would you accept?"),
    h(
      "p",
      {},
      "Tick every value you could live with. Any mix of the ticked values counts as acceptable. The other side only learns about packages they accept too.",
    ),
    list,
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { type: "button", on: { click: () => addMix().querySelector("input")?.focus() } },
        "Add a trade-off",
      ),
      h(
        "span",
        { class: "note" },
        "For example: a lower amount, but only if the other side pays for cleaning.",
      ),
    ),
    summary,
    h("details", {}, h("summary", {}, "See the full list"), preview),
    h("div", { class: "row" }, next),
  );
}
