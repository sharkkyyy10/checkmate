import { evaluate } from "../engine/eval.ts";
import { applyRephrase, detectTactics } from "../engine/manipulation.ts";
import { answer, type RehearsalTurn } from "../engine/rehearsal.ts";
import { RESPONSES } from "../engine/style.ts";
import { analyse } from "./analysis.ts";
import { RESPONSE_NAMES } from "./board.ts";
import { flagNote } from "./decorate.ts";
import { field, h } from "./dom.ts";
import type { Store } from "./state.ts";

export function rehearsal(store: Store): { root: HTMLElement; start: (draft: string) => void } {
  let turns: RehearsalTurn[] = [];
  let attempt = 0;
  const log = h("ol", { class: "thread", attrs: { "aria-live": "polite" } });
  const side = h("div", { class: "stack" });
  const flags = h("div", { class: "stack" });
  const input = h("textarea", { rows: 2, on: { input: () => showFlags() } });
  const root = h("div", { class: "split rehearsal" });

  const showFlags = () => {
    flags.replaceChildren(
      ...detectTactics(input.value, store.get().lang).map((flag) =>
        flagNote(flag, () => {
          input.value = applyRephrase(input.value, flag);
          showFlags();
          input.focus();
        }),
      ),
    );
  };

  const draw = () => {
    const state = store.get();
    const them = state.names.them || "Them";
    log.replaceChildren(
      ...turns.flatMap((turn, i) => [
        h(
          "li",
          { class: "msg me" },
          h(
            "div",
            { class: "who" },
            h("span", {}, "You"),
            h(
              "button",
              {
                type: "button",
                class: "quiet",
                attrs: { "aria-label": `Rewind to before your message ${i + 1}` },
                on: {
                  click: () => {
                    input.value = turn.mine.text;
                    turns = turns.slice(0, i);
                    attempt = 0;
                    draw();
                    input.focus();
                  },
                },
              },
              "Rewind",
            ),
          ),
          h("p", { class: "bubble" }, turn.mine.text),
        ),
        h(
          "li",
          { class: "msg them" },
          h("div", { class: "who" }, h("span", {}, `${them} (rehearsal): ${RESPONSE_NAMES[turn.response]}`)),
          h("p", { class: "bubble" }, turn.theirs.text),
        ),
      ]),
    );
    showFlags();
    const last = turns.at(-1);
    if (!last) {
      side.replaceChildren(
        h(
          "p",
          {},
          `Send a message to hear how ${state.names.them || "the other side"} might answer. Nothing leaves this page.`,
        ),
      );
      return;
    }
    const thread = [...state.messages, ...turns.flatMap((t) => [t.mine, t.theirs])];
    const { tension, progress } = evaluate(thread, state.goal, state.lang);
    const chances = RESPONSES.toSorted(
      (a, b) => last.prediction.probabilities[b] - last.prediction.probabilities[a],
    );
    side.replaceChildren(
      h("p", {}, `Now: tension ${Math.round(tension.score)}, goal progress ${Math.round(progress.score)}.`),
      h("h3", {}, "How likely was each answer?"),
      h(
        "ul",
        { class: "chances" },
        ...chances.map((r) => {
          const share = Math.round(last.prediction.probabilities[r] * 100);
          const bar = h("i", { class: r === last.response ? "picked" : "" });
          bar.style.width = `${share}%`;
          return h(
            "li",
            {},
            h("span", {}, RESPONSE_NAMES[r]),
            h("span", { class: "chance" }, bar),
            h("span", {}, `${share}%`),
          );
        }),
      ),
      h(
        "p",
        { class: "note" },
        `Rule model estimate, in percent. ${Math.round(last.prediction.historyWeight * 100)}% of it comes from how they answered earlier in this thread.`,
      ),
      h(
        "button",
        {
          type: "button",
          on: {
            click: () => {
              attempt++;
              turns = [
                ...turns.slice(0, -1),
                answer(analyse(state).position, turns.slice(0, -1), last.mine.text, attempt),
              ];
              draw();
            },
          },
        },
        "Another outcome",
      ),
    );
  };

  const send = (text: string) => {
    const draft = text.trim();
    if (!draft) return;
    attempt = 0;
    turns = [...turns, answer(analyse(store.get()).position, turns, draft)];
    input.value = "";
    draw();
  };
  root.append(
    h(
      "div",
      { class: "stack" },
      log,
      field("Your message", input),
      flags,
      h(
        "div",
        { class: "row" },
        h(
          "button",
          { type: "button", class: "primary", on: { click: () => send(input.value) } },
          "Send in rehearsal",
        ),
        h(
          "button",
          {
            type: "button",
            on: {
              click: () => {
                turns = [];
                attempt = 0;
                draw();
              },
            },
          },
          "Start over",
        ),
      ),
    ),
    side,
  );
  store.subscribe((state, previous) => {
    if (state.messages === previous.messages && state.goal === previous.goal) return;
    turns = [];
    input.value = "";
    draw();
  });
  draw();
  return {
    root,
    start: (draft) => {
      turns = [];
      send(draft);
      root.scrollIntoView({
        behavior: document.documentElement.dataset.motion === "off" ? "auto" : "smooth",
      });
    },
  };
}
