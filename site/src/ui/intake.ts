import { threadLang } from "../engine/features.ts";
import type { Lang } from "../engine/types.ts";
import { checkImages, MAX_IMAGES, readScreenshots } from "../ingest/ocr.ts";
import { parsePaste, toMessages } from "../ingest/paste.ts";
import type { MySide } from "../ingest/speakers.ts";
import { loadSample, type SampleInfo } from "../samples.ts";
import { field, h } from "./dom.ts";
import type { Store } from "./state.ts";

type Source = "sample" | "paste" | "screenshots";

function option(value: string, label: string): HTMLOptionElement {
  return h("option", { value }, label);
}

function samplePanel(
  store: Store,
  samples: readonly SampleInfo[],
  fail: (message: string) => void,
): HTMLElement {
  const select = h("select", {
    on: {
      change: () => {
        openSample(store, select.value).catch((error: Error) => fail(error.message));
      },
    },
  });
  for (const [lang, label] of [
    ["en", "English"],
    ["fr", "Français"],
  ] as const)
    select.append(
      h("optgroup", { label }, ...samples.filter((s) => s.lang === lang).map((s) => option(s.id, s.title))),
    );
  return field("Sample conversation", select, "Twelve invented conversations with coach notes.");
}

export async function openSample(store: Store, id: string): Promise<void> {
  const sample = await loadSample(id);
  store.set({
    messages: sample.messages,
    names: sample.names,
    goal: sample.goal,
    notes: sample.annotations,
    lang: sample.lang,
    editing: false,
    draft: "",
  });
}

function pastePanel(store: Store, fail: (message: string) => void): HTMLElement {
  const input = h("textarea", {
    rows: 8,
    placeholder: "Sam: Hi, any news about the deposit?\nMr Hale: I'll look into it.",
  });
  const who = h("div", { class: "row" });
  const read = () => {
    const thread = parsePaste(input.value);
    who.replaceChildren();
    if (thread.drafts.length === 0) return fail("There is nothing to read yet. Paste a few messages first.");
    const choose = (me: number) => {
      const messages = toMessages(thread.drafts, me);
      const others = thread.speakers.filter((_, i) => i !== me);
      store.set({
        messages,
        names: { me: thread.speakers[me] ?? "Me", them: thread.format === "names" ? (others[0] ?? "") : "" },
        notes: [],
        lang: threadLang(messages),
        editing: true,
        draft: "",
      });
    };
    choose(thread.me);
    fail("");
    if (thread.speakers.length < 2) return;
    const select = h("select", { on: { change: () => choose(Number(select.value)) } });
    thread.speakers.forEach((name, i) => {
      select.append(option(String(i), name));
    });
    select.value = String(thread.me);
    who.append(field("Which one is you?", select));
  };
  return h(
    "div",
    { class: "stack" },
    field(
      "Text of the conversation",
      input,
      "One message per line as “Name: text”, or messages separated by blank lines.",
    ),
    h(
      "div",
      { class: "row" },
      h("button", { type: "button", class: "primary", on: { click: read } }, "Read the conversation"),
    ),
    who,
  );
}

function screenshotPanel(store: Store, fail: (message: string) => void): HTMLElement {
  const files = h("input", { type: "file", multiple: true, accept: "image/png,image/jpeg" });
  const lang = h("select", {}, option("en", "English"), option("fr", "Français"));
  const side = h("select", {}, option("right", "Right side"), option("left", "Left side"));
  const progress = h("progress", {
    max: 1,
    value: 0,
    hidden: true,
    attrs: { "aria-label": "Reading screenshots" },
  });
  const status = h("p", { class: "note", attrs: { role: "status" } });
  const button = h("button", { type: "button", class: "primary" }, "Read the screenshots");
  button.addEventListener("click", async () => {
    const chosen = [...(files.files ?? [])];
    const problem = checkImages(chosen);
    fail(problem ?? "");
    if (problem) return;
    button.disabled = true;
    progress.hidden = false;
    status.textContent = "Loading the reader…";
    try {
      const messages = await readScreenshots(
        chosen,
        lang.value as Lang,
        side.value as MySide,
        ({ image, images, share }) => {
          progress.value = (image + share) / images;
          status.textContent = `Reading screenshot ${image + 1} of ${images}…`;
        },
      );
      if (messages.length === 0)
        throw new Error("No messages found. Try a sharper screenshot, or paste the text.");
      store.set({
        messages,
        names: { me: "Me", them: "" },
        notes: [],
        lang: lang.value as Lang,
        editing: true,
        draft: "",
      });
      status.textContent = `Found ${messages.length} messages. Check them below, because recognition can slip.`;
    } catch (error) {
      status.textContent = "";
      fail(error instanceof Error ? error.message : "The screenshots could not be read.");
    } finally {
      button.disabled = false;
      progress.hidden = true;
    }
  });
  return h(
    "div",
    { class: "stack" },
    field("Screenshots", files, `Up to ${MAX_IMAGES} PNG or JPEG images, oldest first.`),
    h("div", { class: "row" }, field("Language", lang), field("My messages are on the", side)),
    h("p", { class: "note" }, "Images are read on this device and are never uploaded."),
    h("div", { class: "row" }, button, progress),
    status,
  );
}

export function intake(store: Store, samples: readonly SampleInfo[]): HTMLElement {
  const alert = h("p", { class: "alert", attrs: { role: "alert" } });
  const fail = (message: string) => {
    alert.textContent = message;
  };
  const panels: Record<Source, HTMLElement> = {
    sample: samplePanel(store, samples, fail),
    paste: pastePanel(store, fail),
    screenshots: screenshotPanel(store, fail),
  };
  const labels: Record<Source, string> = {
    sample: "Sample",
    paste: "Paste text",
    screenshots: "Screenshots",
  };
  const buttons = (Object.keys(panels) as Source[]).map((source) =>
    h("button", { type: "button", on: { click: () => show(source) } }, labels[source]),
  );
  const show = (source: Source) => {
    fail("");
    (Object.keys(panels) as Source[]).forEach((key, i) => {
      panels[key].hidden = key !== source;
      buttons[i]?.setAttribute("aria-pressed", String(key === source));
    });
  };
  show("sample");
  return h(
    "div",
    { class: "intake stack" },
    h(
      "div",
      { class: "switch", attrs: { role: "group", "aria-label": "Where the conversation comes from" } },
      ...buttons,
    ),
    ...Object.values(panels),
    alert,
  );
}
