import { checkIssues, type Issue, MAX_ISSUES, packageCount, parseValues } from "../../deal/space.ts";
import { field, h } from "../dom.ts";

const EXAMPLE = [
  { name: "Deposit returned", values: "€100..€1200 step 100" },
  { name: "Move-out date", values: "31 January, 15 February, 28 February" },
  { name: "Cleaning", values: "tenant pays, landlord pays, shared" },
];

/** Lists the issues and their values. `done` gets a checked list. */
export function issueEditor(done: (issues: Issue[]) => void): HTMLElement {
  const rows: Array<{ root: HTMLElement; name: HTMLInputElement; values: HTMLInputElement }> = [];
  const list = h("div", { class: "stack" });
  const summary = h("p", { attrs: { role: "status" } });
  const next = h("button", { class: "primary", type: "submit" }, "Choose what you would accept");
  const add = h("button", { type: "button", on: { click: () => addRow().name.focus() } }, "Add an issue");

  const read = (): Issue[] =>
    rows.map(({ name, values }) => ({ name: name.value.trim(), values: parseValues(values.value) }));
  const refresh = () => {
    const issues = read();
    const problem = checkIssues(issues);
    summary.textContent = problem ?? `${packageCount(issues).toLocaleString("en")} possible packages.`;
    summary.classList.toggle("alert", problem !== null);
    add.hidden = rows.length >= MAX_ISSUES;
    next.disabled = problem !== null;
  };
  function addRow(name = "", values = "") {
    const row = {
      root: h("div", { class: "issue" }),
      name: h("input", { type: "text", value: name, maxLength: 60, on: { input: refresh } }),
      values: h("input", { type: "text", value: values, on: { input: refresh } }),
    };
    row.root.append(
      field("Issue", row.name),
      field("Values", row.values),
      h(
        "button",
        {
          type: "button",
          class: "quiet",
          on: {
            click: () => {
              rows.splice(rows.indexOf(row), 1);
              row.root.remove();
              refresh();
              add.focus();
            },
          },
        },
        "Remove",
      ),
    );
    rows.push(row);
    list.append(row.root);
    refresh();
    return row;
  }
  for (const { name, values } of EXAMPLE) addRow(name, values);

  return h(
    "form",
    {
      class: "stack",
      on: {
        submit: (event) => {
          event.preventDefault();
          if (!checkIssues(read())) done(read());
        },
      },
    },
    h("h2", {}, "What needs settling?"),
    h(
      "p",
      {},
      "Change this example to fit yours. The other side will see the issues and values, but not your choices.",
    ),
    h("p", { class: "note" }, "Separate values with commas, or write a range like “€100..€1200 step 100”."),
    list,
    h("div", { class: "row" }, add),
    summary,
    h("div", { class: "row" }, next),
  );
}
