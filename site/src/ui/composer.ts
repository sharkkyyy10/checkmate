import { forgetEndpoint, loadEndpoint, saveEndpoint } from "../byo/endpoint.ts";
import { lostPlaceholders, rephrase } from "../byo/rephrase.ts";
import { applyRephrase, detectTactics } from "../engine/manipulation.ts";
import { MOVE_NAMES } from "../engine/moves.ts";
import { principalLine } from "../engine/tree.ts";
import { analyse } from "./analysis.ts";
import { RESPONSE_NAMES } from "./board.ts";
import { flagNote } from "./decorate.ts";
import { field, h } from "./dom.ts";
import type { Store } from "./state.ts";

const SHOWN = 6;

/** Suggested moves, best line first. Choosing one copies it into the draft. */
export function moveCards(store: Store): HTMLElement {
  const root = h("ol", { class: "cards" });
  const draw = () => {
    const state = store.get();
    if (state.editing) return;
    root.replaceChildren(
      ...analyse(state)
        .lines.slice(0, SHOWN)
        .map(({ move, tree, value }, i) => {
          const answer = principalLine(tree)[1];
          return h(
            "li",
            {},
            h(
              "button",
              {
                type: "button",
                class: "card",
                attrs: { "aria-pressed": String(state.draft === move.text) },
                on: { click: () => store.set({ draft: move.text }) },
              },
              h(
                "span",
                { class: "card-head" },
                h("b", {}, `${i + 1}. ${MOVE_NAMES[move.kind]}`),
                h("span", {}, move.tone),
              ),
              h("span", { class: "card-text" }, move.text),
              h(
                "span",
                { class: "card-foot" },
                answer?.response
                  ? `Likeliest answer: ${RESPONSE_NAMES[answer.response].toLowerCase()}. Line value ${value.toFixed(0)}`
                  : "",
              ),
            ),
          );
        }),
    );
  };
  store.subscribe(draw);
  draw();
  return root;
}

function endpointSettings(): HTMLElement {
  const current = loadEndpoint();
  const url = h("input", {
    type: "url",
    value: current.url,
    placeholder: "https://example.org/v1",
    autocomplete: "off",
  });
  const model = h("input", { type: "text", value: current.model, autocomplete: "off" });
  const key = h("input", { type: "password", value: current.key, autocomplete: "off" });
  const status = h("p", { class: "alert", attrs: { role: "alert" } });
  return h(
    "details",
    { class: "byo" },
    h("summary", {}, `Rephrase with your own endpoint (optional, ${current.enabled ? "on" : "off"})`),
    h(
      "div",
      { class: "stack" },
      h(
        "p",
        { class: "note" },
        "Works with any chat-completions-compatible address. Your draft and your last three messages go straight from this browser to that address when you press Rephrase. The other person's messages are never sent. The address and key are kept only in this browser.",
      ),
      h("div", { class: "row" }, field("Address", url), field("Model", model), field("Key", key)),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            type: "button",
            on: {
              click: () => {
                const problem = saveEndpoint({
                  enabled: true,
                  url: url.value,
                  model: model.value,
                  key: key.value,
                });
                status.textContent = problem ?? "";
                // The connection policy is fixed when the page loads, so it needs a reload to allow the address.
                if (!problem) location.reload();
              },
            },
          },
          "Save and reload",
        ),
        h(
          "button",
          {
            type: "button",
            on: {
              click: () => {
                forgetEndpoint();
                location.reload();
              },
            },
          },
          "Forget key",
        ),
      ),
      status,
    ),
  );
}

export function composer(store: Store, onRehearse: (draft: string) => void): HTMLElement {
  const endpoint = loadEndpoint();
  const notes = h("div", { class: "stack", attrs: { "aria-live": "polite" } });
  const holes = h("p", { class: "note" });
  const status = h("p", { class: "note", attrs: { role: "status" } });
  const input = h("textarea", { rows: 4 });
  let timer = 0;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => store.set({ draft: input.value }), 200);
  });
  const draw = () => {
    const { draft, lang } = store.get();
    if (input.value !== draft) input.value = draft;
    const placeholders = [...new Set(draft.match(/\[[^\][]+\]/g) ?? [])];
    holes.textContent = placeholders.length ? `Fill in before you send: ${placeholders.join(", ")}` : "";
    notes.replaceChildren(
      ...detectTactics(draft, lang).map((flag) =>
        flagNote(flag, () => store.set({ draft: applyRephrase(draft, flag) })),
      ),
    );
  };
  store.subscribe(draw);
  draw();
  const copy = h("button", { type: "button" }, "Copy");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = "Copied.";
    } catch {
      input.select();
      status.textContent = "Press Ctrl+C or ⌘C to copy.";
    }
  });
  const reword = h("button", { type: "button" }, "Rephrase in my voice");
  reword.addEventListener("click", async () => {
    const { draft, messages, lang } = store.get();
    if (!draft.trim()) return;
    reword.disabled = true;
    status.textContent = "Asking your endpoint…";
    try {
      const text = await rephrase(endpoint, draft, messages, lang);
      const lost = lostPlaceholders(draft, text);
      store.set({ draft: text });
      status.textContent = lost.length
        ? `Rephrased. It dropped ${lost.join(", ")}, so check the facts.`
        : "Rephrased.";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Rephrasing failed.";
    } finally {
      reword.disabled = false;
    }
  });
  return h(
    "div",
    { class: "stack composer" },
    field("Your draft", input, "Edit freely. The scores, warnings and futures follow what you type."),
    holes,
    notes,
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { type: "button", class: "primary", on: { click: () => onRehearse(input.value) } },
        "Rehearse this",
      ),
      copy,
      endpoint.enabled && reword,
    ),
    status,
    endpointSettings(),
  );
}
