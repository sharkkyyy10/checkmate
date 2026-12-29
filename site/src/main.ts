import "./style.css";
import { loadSampleIndex } from "./samples.ts";
import { h } from "./ui/dom.ts";
import { intake, openSample } from "./ui/intake.ts";
import { createStore } from "./ui/state.ts";
import { transcript } from "./ui/transcript.ts";

async function coach(main: HTMLElement): Promise<void> {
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
  await openSample(store, samples[0]?.id ?? "");
  const plain = (state: ReturnType<typeof store.get>) =>
    state.messages.map((m) => ({ body: [m.text], below: [] }));
  main.append(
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
        { class: "stack" },
        h("h2", {}, "Conversation"),
        intake(store, samples),
        transcript(store, plain),
      ),
    ),
  );
}

const main = document.querySelector<HTMLElement>("#main");
if (main)
  coach(main).catch((error: Error) => {
    main.append(h("p", { class: "alert" }, `Checkmate could not start: ${error.message}`));
  });
