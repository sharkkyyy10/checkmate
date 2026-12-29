import { GOALS } from "../engine/goals.ts";
import { checkGoal } from "../engine/guard.ts";
import type { GoalId } from "../engine/types.ts";
import { field, h } from "./dom.ts";
import type { Store } from "./state.ts";

export function goalPicker(store: Store): HTMLElement {
  const ids = Object.keys(GOALS) as GoalId[];
  const summary = h("p", { class: "note" });
  const buttons = ids.map((id) =>
    h("button", { type: "button", on: { click: () => choose(id) } }, GOALS[id].name),
  );
  const reply = h("div", { class: "stack", attrs: { role: "status" } });
  const words = h("input", {
    type: "text",
    maxLength: 200,
    placeholder: "for example: get my deposit back by March",
  });
  const choose = (goal: GoalId) => {
    reply.replaceChildren();
    store.set({ goal, draft: "" });
  };
  const read = () => {
    if (!words.value.trim()) return;
    const result = checkGoal(words.value);
    if (!result.allowed) {
      reply.replaceChildren(
        h("p", { class: "alert" }, result.reason),
        h(
          "div",
          { class: "row" },
          h("span", {}, "Try one of these instead:"),
          ...result.offer.map((id) =>
            h("button", { type: "button", on: { click: () => choose(id) } }, GOALS[id].name),
          ),
        ),
      );
      return;
    }
    if (result.goal) choose(result.goal);
    reply.replaceChildren(
      h(
        "p",
        { class: "note" },
        result.goal
          ? `Read as “${GOALS[result.goal].name}”.`
          : "That could mean several things. Pick the closest goal above.",
      ),
    );
  };
  const draw = () => {
    const { goal } = store.get();
    ids.forEach((id, i) => {
      buttons[i]?.setAttribute("aria-pressed", String(id === goal));
    });
    summary.textContent = GOALS[goal].summary;
  };
  store.subscribe((state, previous) => {
    if (state.goal !== previous.goal) draw();
  });
  draw();
  return h(
    "div",
    { class: "stack" },
    h("div", { class: "switch goals", attrs: { role: "group", "aria-label": "Your goal" } }, ...buttons),
    summary,
    h(
      "form",
      {
        class: "row",
        on: {
          submit: (event) => {
            event.preventDefault();
            read();
          },
        },
      },
      field("Or say it in your own words", words),
      h("button", { type: "submit" }, "Read my goal"),
    ),
    reply,
  );
}
