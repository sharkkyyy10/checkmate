import "./style.css";
import { evaluate } from "./engine/eval.ts";
import { loadSampleIndex } from "./samples.ts";
import { analyse, exploreDraft } from "./ui/analysis.ts";
import { futuresBoard } from "./ui/board.ts";
import { composer, moveCards } from "./ui/composer.ts";
import { decorate } from "./ui/decorate.ts";
import { h } from "./ui/dom.ts";
import { goalPicker } from "./ui/goal.ts";
import { intake, openSample } from "./ui/intake.ts";
import { evaluationBar } from "./ui/meters.ts";
import { rehearsal } from "./ui/rehearsal.ts";
import { createStore, type Store } from "./ui/state.ts";
import { transcript } from "./ui/transcript.ts";

/** Fills an empty draft with the best suggestion, so there is always a line on the board. */
function keepDraft(store: Store): void {
  store.subscribe((state, previous) => {
    const fresh =
      state.messages !== previous.messages ||
      state.goal !== previous.goal ||
      state.editing !== previous.editing;
    if (fresh && !state.editing && state.draft === "") {
      const best = analyse(state).lines[0];
      if (best) store.set({ draft: best.move.text });
    }
  });
}

function live(store: Store, render: () => HTMLElement | null): HTMLElement {
  const root = h("div", {});
  const draw = () => {
    if (store.get().editing) return;
    const next = render();
    root.replaceChildren(...(next ? [next] : []));
  };
  store.subscribe((state, previous) => {
    if (state.draft !== previous.draft || state.editing !== previous.editing) draw();
  });
  draw();
  return root;
}

async function coach(root: HTMLElement): Promise<void> {
  const { samples } = await loadSampleIndex();
  const store = createStore({
    messages: [],
    names: { me: "", them: "" },
    goal: "refund",
    notes: [],
    lang: "en",
    editing: false,
    draft: "",
  });
  keepDraft(store);
  await openSample(store, samples[0]?.id ?? "");

  const meters = live(store, () => {
    const state = store.get();
    const draft = state.draft.trim();
    const next = draft
      ? evaluate([...state.messages, { speaker: "me", text: draft }], state.goal, state.lang)
      : null;
    return evaluationBar(analyse(state).now, next);
  });
  const board = live(store, () => {
    const analysis = analyse(store.get());
    const line = exploreDraft(analysis, store.get().draft);
    return line
      ? futuresBoard(line, !analysis.lines.includes(line))
      : h("p", {}, "Write a draft or pick a move to see its futures.");
  });
  const practice = rehearsal(store);
  const results = h(
    "div",
    { class: "stack results" },
    h(
      "section",
      { class: "stack", attrs: { "aria-labelledby": "moves" } },
      h("h2", { id: "moves" }, "Your move"),
      h("div", { class: "split moves" }, moveCards(store), composer(store, practice.start)),
    ),
    h(
      "section",
      { class: "stack", attrs: { "aria-labelledby": "futures" } },
      h("h2", { id: "futures" }, "The futures of your draft"),
      board,
    ),
    h(
      "section",
      { class: "stack", attrs: { "aria-labelledby": "rehearse" } },
      h("h2", { id: "rehearse" }, "Rehearse it"),
      practice.root,
    ),
  );
  const evaluation = h(
    "section",
    { class: "stack", attrs: { "aria-labelledby": "position" } },
    h("h2", { id: "position" }, "Position"),
    goalPicker(store),
    meters,
  );
  const waiting = h("p", { class: "note" }, "Press Analyse when the transcript is right.");
  const toggle = () => {
    const { editing } = store.get();
    results.hidden = editing;
    evaluation.hidden = editing;
    waiting.hidden = !editing;
  };
  store.subscribe(toggle);
  toggle();

  root.replaceChildren(
    h(
      "div",
      { class: "intro" },
      h("h1", {}, "See three moves ahead in a hard conversation."),
      h(
        "p",
        {},
        "Paste it, say what you want, and compare the likely futures of each reply before you send one.",
      ),
    ),
    h(
      "div",
      { class: "table" },
      h(
        "section",
        { class: "stack", attrs: { "aria-labelledby": "conversation" } },
        h("h2", { id: "conversation" }, "Conversation"),
        intake(store, samples),
        transcript(store, decorate),
      ),
      h("div", { class: "stack" }, waiting, evaluation),
    ),
    results,
  );
}

async function start(root: HTMLElement): Promise<void> {
  if (!location.pathname.startsWith("/deal")) return coach(root);
  document.title = "Checkmate deal room: agree without showing your limits";
  for (const section of document.querySelectorAll<HTMLElement>("#how, #limits")) section.hidden = true;
  const { dealRoom } = await import("./ui/deal/room.ts");
  dealRoom(root);
}

const root = document.querySelector<HTMLElement>("#coach");
if (root)
  start(root).catch((error: Error) => {
    root.append(h("p", { class: "alert" }, `Checkmate could not start: ${error.message}`));
  });
