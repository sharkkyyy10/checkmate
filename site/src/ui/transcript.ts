import type { Message, Speaker } from "../engine/types.ts";
import { field, h } from "./dom.ts";
import type { AppState, Store } from "./state.ts";

const other = (speaker: Speaker): Speaker => (speaker === "me" ? "them" : "me");

/** Extra content the coach adds to a message: highlighted words, a chess-style mark, and lines under it. */
export interface Decoration {
  readonly body: ReadonlyArray<Node | string>;
  readonly mark?: { readonly glyph: string; readonly label: string; readonly good: boolean };
  readonly below: readonly HTMLElement[];
}
export type Decorate = (state: AppState) => readonly Decoration[];

function reader(state: AppState, store: Store, decorate: Decorate): HTMLElement {
  const decorations = decorate(state);
  const names = { me: "You", them: state.names.them || "Them" };
  return h(
    "div",
    { class: "stack" },
    h(
      "ol",
      { class: "thread" },
      ...state.messages.map((message, i) => {
        const extra = decorations[i];
        return h(
          "li",
          { class: `msg ${message.speaker}` },
          h(
            "div",
            { class: "who" },
            h("span", {}, `${i + 1}. ${names[message.speaker]}`),
            extra?.mark &&
              h(
                "span",
                { class: `glyph ${extra.mark.good ? "good" : "bad"}`, title: extra.mark.label },
                extra.mark.glyph,
                h("span", { class: "sr" }, ` ${extra.mark.label}`),
              ),
          ),
          h("p", { class: "bubble" }, ...(extra?.body ?? [message.text])),
          ...(extra?.below ?? []),
        );
      }),
    ),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { type: "button", on: { click: () => store.set({ editing: true }) } },
        "Edit the transcript",
      ),
    ),
  );
}

function editor(state: AppState, store: Store): HTMLElement {
  let rows: Message[] = [...state.messages];
  const list = h("ol", { class: "thread edit" });
  const name = h("input", { type: "text", value: state.names.them, maxLength: 30, autocomplete: "off" });
  const draw = () => {
    list.replaceChildren(
      ...rows.map((message, i) => {
        const text = h("textarea", {
          rows: Math.min(6, Math.max(1, Math.ceil(message.text.length / 42))),
          value: message.text,
          attrs: { "aria-label": `Message ${i + 1}` },
          on: {
            input: () => {
              rows[i] = { ...(rows[i] as Message), text: text.value };
            },
          },
        });
        return h(
          "li",
          { class: `msg ${message.speaker}` },
          h(
            "div",
            { class: "who" },
            h(
              "button",
              {
                type: "button",
                attrs: {
                  "aria-label": `Message ${i + 1} is from ${message.speaker === "me" ? "you" : "them"}. Change`,
                },
                on: {
                  click: () => {
                    rows[i] = { ...(rows[i] as Message), speaker: other(message.speaker) };
                    draw();
                  },
                },
              },
              message.speaker === "me" ? "You" : "Them",
            ),
            h(
              "button",
              {
                type: "button",
                class: "quiet",
                attrs: { "aria-label": `Remove message ${i + 1}` },
                on: {
                  click: () => {
                    rows.splice(i, 1);
                    draw();
                  },
                },
              },
              "Remove",
            ),
          ),
          text,
        );
      }),
    );
  };
  draw();
  const done = () => {
    const messages = rows.map((m) => ({ ...m, text: m.text.trim() })).filter((m) => m.text);
    if (messages.length === 0) return;
    const same = messages.length === state.messages.length;
    store.set({
      messages,
      names: { ...state.names, them: name.value.trim() },
      notes: same ? state.notes : [],
      editing: false,
      draft: "",
    });
  };
  return h(
    "div",
    { class: "stack" },
    h("p", { class: "note" }, "Check who said what, and fix any word that was read wrongly."),
    field("Their name (optional)", name),
    list,
    h(
      "div",
      { class: "row" },
      h("button", { type: "button", class: "primary", on: { click: done } }, "Analyse"),
      h(
        "button",
        {
          type: "button",
          on: {
            click: () => {
              rows = rows.map((m) => ({ ...m, speaker: other(m.speaker) }));
              draw();
            },
          },
        },
        "Swap everyone",
      ),
      h(
        "button",
        {
          type: "button",
          on: {
            click: () => {
              rows.push({ speaker: other(rows.at(-1)?.speaker ?? "me"), text: "" });
              draw();
              list.querySelector<HTMLTextAreaElement>("li:last-child textarea")?.focus();
            },
          },
        },
        "Add a message",
      ),
    ),
  );
}

export function transcript(store: Store, decorate: Decorate): HTMLElement {
  const root = h("div", { class: "transcript" });
  const draw = () => {
    const state = store.get();
    root.replaceChildren(state.editing ? editor(state, store) : reader(state, store, decorate));
  };
  store.subscribe((state, previous) => {
    if (
      state.messages !== previous.messages ||
      state.editing !== previous.editing ||
      state.names !== previous.names
    )
      draw();
  });
  draw();
  return root;
}
