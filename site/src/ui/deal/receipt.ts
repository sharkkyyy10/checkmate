import { type Check, checkFiles, type Proof, type Receipt } from "../../deal/receipt.ts";
import { field, h } from "../dom.ts";

function download(name: string, data: unknown): void {
  const url = URL.createObjectURL(
    new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: "application/json" }),
  );
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function receiptPanel(receipt: Receipt, hash: string, proof: Proof): HTMLElement {
  const name = `checkmate-${receipt.space.slice(0, 8)}`;
  return h(
    "div",
    { class: "stack" },
    h("h3", {}, "Receipt"),
    h("p", {}, "Compare this code with the other side. If it is the same, you both hold the same receipt."),
    h("code", { class: "hash" }, hash),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { type: "button", on: { click: () => download(`${name}-receipt.json`, receipt) } },
        "Download receipt",
      ),
      h(
        "button",
        { type: "button", on: { click: () => download(`${name}-private-proof.json`, proof) } },
        "Download my proof",
      ),
    ),
    h(
      "p",
      { class: "note" },
      "Your proof contains everything you ticked and the order you put it in. Keep it private, and show it only to a mediator who needs to check that you fixed both before seeing any result.",
    ),
  );
}

/** For a mediator, or anyone holding a receipt. Files are read in the browser and go nowhere. */
export function receiptChecker(): HTMLElement {
  const results = h("ul", { attrs: { role: "status" } });
  const files = h("input", { type: "file", multiple: true, accept: ".json,application/json" });
  files.addEventListener("change", async () => {
    let checks: Check[];
    try {
      checks = await checkFiles(
        await Promise.all([...(files.files ?? [])].map(async (f) => JSON.parse(await f.text()))),
      );
    } catch {
      checks = [{ ok: false, text: "One of the files can't be read." }];
    }
    results.replaceChildren(
      ...checks.map(({ ok, text }) =>
        h("li", { class: ok ? "" : "alert" }, `${ok ? "Correct" : "Problem"}: ${text}`),
      ),
    );
  });
  return h(
    "details",
    {},
    h("summary", {}, "Check a receipt"),
    h(
      "div",
      { class: "stack" },
      field(
        "Receipt and proof files",
        files,
        "Choose one receipt, plus the proof of one or both sides if you have them. They are not uploaded.",
      ),
      results,
    ),
  );
}
