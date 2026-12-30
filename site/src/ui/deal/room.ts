import { propose } from "../../deal/fairpick.ts";
import {
  type Choice,
  createAnswer,
  createConfirmation,
  createOffer,
  createResult,
  findOverlap,
  readFacts,
  readOffer,
  readResult,
} from "../../deal/flow.ts";
import { createProof, createReceipt, receiptHash } from "../../deal/receipt.ts";
import {
  type DealState,
  forgetDeal,
  loadDeal,
  RelayError,
  relay,
  type SavedDeal,
  saveDeal,
} from "../../deal/relay.ts";
import { describePackage, type Issue, type PackageId, toIndices } from "../../deal/space.ts";
import { field, h } from "../dom.ts";
import { packageChooser } from "./chooser.ts";
import { issueEditor } from "./issues.ts";
import { ranker } from "./ranker.ts";
import { receiptChecker, receiptPanel } from "./receipt.ts";

const STEPS = ["Opened", "Answered", "Compared", "Confirmed"];
const FAST_POLL_MS = 3000;
const SLOW_POLL_MS = 15_000;
const FAST_FOR_MS = 120_000;

/** The package as a list of terms. */
export function terms(id: PackageId, issues: readonly Issue[]): HTMLElement {
  return h(
    "dl",
    { class: "terms" },
    ...toIndices(id).flatMap((v, i) => [
      h("dt", {}, issues[i]?.name ?? ""),
      h("dd", {}, issues[i]?.values[v] ?? ""),
    ]),
  );
}

function readLink(): { id: string; key: string } | null {
  const parts = new URLSearchParams(location.hash.slice(1));
  const [id, key] = [parts.get("d"), parts.get("k")];
  return id && key ? { id, key } : null;
}

const linkTo = (id: string, key: string) =>
  `${location.origin}/deal#${new URLSearchParams({ d: id, k: key })}`;

export function dealRoom(root: HTMLElement): void {
  const stage = h("section", { class: "stack", attrs: { "aria-label": "Your deal" } });
  const steps = h("ol", { class: "steps", attrs: { "aria-label": "Progress" } });
  const status = h("p", { class: "note", attrs: { role: "status" } });
  const error = h("p", { class: "alert", attrs: { role: "alert" } });
  const controls = h("div", { class: "row" });
  /** Grows with every link opened, so work for an earlier deal stops drawing. */
  let visit = 0;

  const drawSteps = (step: number) =>
    steps.replaceChildren(
      ...STEPS.map((name, i) =>
        h("li", { class: i < step ? "done" : "", attrs: i === step ? { "aria-current": "step" } : {} }, name),
      ),
    );
  /** Replaces the current step. Every step after the first moves focus to its heading, which also scrolls to it. */
  const show = (...nodes: Node[]) => {
    const first = !stage.hasChildNodes();
    stage.replaceChildren(...nodes);
    const heading = stage.querySelector("h2");
    if (!heading || first) return;
    heading.tabIndex = -1;
    heading.focus();
  };

  /** Runs one slow or fallible action with a progress bar, and puts the form back if it fails. */
  const attempt = async (label: string, work: (progress: (share: number) => void) => Promise<void>) => {
    const before = [...stage.childNodes];
    const bar = h("progress", { max: 1, value: 0 });
    error.textContent = "";
    show(h("h2", {}, label), h("div", { class: "row" }, bar));
    try {
      await work((share) => {
        bar.value = share;
      });
    } catch (problem) {
      if (before.length === 0) throw problem;
      show(...(before as Node[]));
      error.textContent = (problem as Error).message;
    }
  };

  /** Asks what someone accepts and, if there is something to rank, in which order. */
  const choose = (issues: readonly Issue[], action: string, done: (choice: Choice) => void) =>
    show(
      packageChooser(issues, __MOONSHOT__ ? "Next: put them in order" : action, (packages) => {
        if (!__MOONSHOT__ || packages.length < 2) done({ packages, ranked: __MOONSHOT__ });
        else
          show(
            ranker(
              packages,
              issues,
              action,
              (ranking) => done({ packages: ranking, ranked: true }),
              () => done({ packages, ranked: false }),
            ),
          );
      }),
    );

  const open = () => {
    drawSteps(0);
    status.textContent = "";
    controls.replaceChildren();
    show(
      issueEditor((issues) =>
        choose(issues, "Seal and get a link", (choice) =>
          attempt("Sealing your choices…", async (progress) => {
            const { blob1, secrets } = await createOffer(issues, choice, progress);
            const { id, writeKey, expiresAt } = await relay.create(blob1);
            saveDeal({ id, writeKey, expiresAt, secrets });
            history.pushState(null, "", linkTo(id, secrets.key));
            void enter();
          }),
        ),
      ),
      ...(__MOONSHOT__ ? [receiptChecker()] : []),
    );
  };

  const drawControls = (deal: SavedDeal) => {
    controls.replaceChildren(
      h(
        "button",
        {
          type: "button",
          class: "quiet",
          on: {
            click: async () => {
              if (!confirm("Delete this deal for both sides? This can't be undone.")) return;
              visit++;
              try {
                await relay.remove(deal.id, deal.writeKey);
              } catch (problem) {
                error.textContent = (problem as Error).message;
                return;
              }
              forgetDeal(deal.id);
              controls.replaceChildren();
              status.textContent = "";
              show(
                h("h2", {}, "Deal deleted"),
                h("p", {}, "The relay and this browser have forgotten it."),
                h("p", {}, h("a", { href: "/deal" }, "Open a new deal")),
              );
            },
          },
        },
        "Delete this deal",
      ),
      h(
        "span",
        { class: "note" },
        `Expires ${new Date(deal.expiresAt * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.`,
      ),
    );
  };

  const waitForAnswer = (id: string, key: string) => {
    const link = h("input", {
      type: "text",
      readOnly: true,
      value: linkTo(id, key),
      on: { focus: () => link.select() },
    });
    const copied = h("span", { class: "note", attrs: { role: "status" } });
    show(
      h("h2", {}, "Send this link to the other side"),
      h(
        "p",
        {},
        "It contains the key, so send it only to them, in a private message. The first person to answer takes the seat.",
      ),
      field("Deal link", link),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            type: "button",
            class: "primary",
            on: {
              click: async () => {
                try {
                  await navigator.clipboard.writeText(link.value);
                  copied.textContent = "Copied.";
                } catch {
                  link.select();
                  copied.textContent = "Press Ctrl+C or ⌘C to copy.";
                }
              },
            },
          },
          "Copy link",
        ),
        copied,
      ),
      h(
        "p",
        {},
        "Come back to this page in the same browser to see the result. Your half of the deal is stored here.",
      ),
    );
    status.textContent = "Waiting for their answer.";
  };

  const showNoOverlap = () => {
    status.textContent = "Both sides see this same page.";
    show(
      h("h2", {}, "No overlap"),
      h(
        "p",
        {},
        "There is no package you both accept. Neither side learns anything else about the other's choices.",
      ),
      h("p", {}, "If you can move on one issue, ", h("a", { href: "/deal" }, "open a new deal"), "."),
    );
  };

  const showProposal = async (deal: SavedDeal, state: DealState) => {
    const { issues } = deal.secrets;
    const { matches, rankings } = await readResult(deal.secrets, state);
    const overlap = matches.map((m) => m.id);
    const { pick, rule } = propose(overlap, rankings, issues);
    if (!pick) return showNoOverlap();
    const confirmed = state.step === 4;
    const receipt = confirmed && createReceipt(await readFacts(deal.secrets, state));
    status.textContent = confirmed
      ? "Both browsers have checked each other's proof. Both sides see this same proposal."
      : "The other side's browser hasn't confirmed this yet.";
    const reason =
      rule === "fair-pick-v1"
        ? "This one is the fairest by your two rankings: it does best for whoever likes it less."
        : "This one is nearest the middle:";
    show(
      h("h2", {}, "You have a deal to propose"),
      h(
        "p",
        {},
        overlap.length === 1
          ? "This is the only package you both accept:"
          : `You both accept ${overlap.length} packages. ${reason}`,
      ),
      terms(pick, issues),
      h(
        "details",
        {},
        h("summary", {}, `Everything you both accept (${overlap.length})`),
        h("ol", { class: "packages" }, ...overlap.map((id) => h("li", {}, describePackage(id, issues)))),
      ),
      ...(__MOONSHOT__ && receipt
        ? [receiptPanel(receipt, await receiptHash(receipt), createProof(deal.secrets.reveal))]
        : []),
      h(
        "p",
        { class: "note" },
        "This is a proposal, not a contract. Write it down and confirm it with each other.",
      ),
    );
  };

  /** Runs a step the browser takes on its own. Nothing is put back on failure: the caller tries again. */
  const automatic = (label: string, work: (progress: (share: number) => void) => Promise<void>) => {
    stage.replaceChildren();
    return attempt(label, work);
  };

  const compare = (deal: SavedDeal, state: DealState) =>
    automatic("Comparing the sealed choices…", async (progress) => {
      const found = await findOverlap(deal.secrets, state, progress);
      await relay.result(deal.id, await createResult(deal.secrets, state, found), deal.writeKey);
      void enter();
    });

  /** Step 3 or later. Returns true once there is nothing left to wait for. */
  const conclude = async (deal: SavedDeal, state: DealState): Promise<boolean> => {
    const settled = state.step === 4 || (await readResult(deal.secrets, state)).matches.length === 0;
    if (settled || deal.secrets.reveal.role === "a") await showProposal(deal, state);
    else
      await automatic("Checking the result…", async () => {
        await relay.confirm(deal.id, await createConfirmation(deal.secrets, state), deal.writeKey);
        void enter();
      });
    return settled;
  };

  /** Draws the current step for whoever holds this browser. Returns true once the deal is settled. */
  const draw = async (key: string, state: DealState & { id: string }): Promise<boolean> => {
    const deal = loadDeal(state.id);
    drawSteps(state.step);
    if (deal) drawControls(deal);
    if (!deal) {
      if (state.step > 1)
        throw new Error(
          "This deal already has an answer, and it wasn't sent from this browser. Ask for a new link if it wasn't you.",
        );
      const { issues } = await readOffer(key, state.blob1);
      status.textContent = "Someone wants to settle something with you.";
      choose(issues, "Seal and answer", (choice) =>
        attempt("Sealing your choices…", async (progress) => {
          const { blob2, secrets } = await createAnswer(key, state.blob1, choice, progress);
          const { writeKey } = await relay.respond(state.id, blob2);
          saveDeal({ id: state.id, writeKey, expiresAt: state.expiresAt, secrets });
          void enter();
        }),
      );
      return false;
    }
    if (state.step >= 3) return conclude(deal, state);
    if (deal.secrets.reveal.role === "b") {
      show(
        h("h2", {}, "Your answer is sealed"),
        h(
          "p",
          {},
          "The result appears here once the other side's browser has compared the two. It has to be open for that.",
        ),
      );
      status.textContent = "Waiting for the other side to come back.";
    } else if (state.step === 1) waitForAnswer(state.id, key);
    else await compare(deal, state);
    return false;
  };

  /** Follows the deal in the link until it is settled. */
  const enter = async () => {
    const mine = ++visit;
    const link = readLink();
    error.textContent = "";
    if (!link) return open();
    const started = Date.now();
    let shown = 0;
    while (mine === visit) {
      if (!document.hidden) {
        try {
          const state = await relay.read(link.id, shown);
          if (mine !== visit) return;
          error.textContent = "";
          if (state.step !== shown) {
            shown = state.step;
            if (await draw(link.key, { ...state, id: link.id })) return;
          }
          if (!loadDeal(link.id)) return;
        } catch (problem) {
          if (mine !== visit) return;
          error.textContent = (problem as Error).message;
          // The next round starts over after a lost connection. A failed check stays on the page.
          const retry = problem instanceof RelayError && problem.retry;
          if (loadDeal(link.id) && retry) shown = 0;
          else if (loadDeal(link.id) && shown > 0 && !(problem instanceof RelayError)) return;
          else {
            controls.replaceChildren();
            show(
              h("h2", {}, "This deal can't be opened"),
              h("p", {}, h("a", { href: "/deal" }, "Open a new deal")),
            );
            return;
          }
        }
      }
      await new Promise((resolve) =>
        setTimeout(resolve, Date.now() - started < FAST_FOR_MS ? FAST_POLL_MS : SLOW_POLL_MS),
      );
    }
  };

  root.replaceChildren(
    h(
      "div",
      { class: "intro" },
      h("h1", {}, "Agree without showing your limits."),
      h(
        "p",
        {},
        "You each tick what you could accept and put it in order. Checkmate shows only what you both ticked, and proposes the fairest.",
      ),
    ),
    h(
      "div",
      { class: "split moves" },
      h("div", { class: "stack" }, steps, status, error, stage, controls),
      h(
        "aside",
        { class: "stack", attrs: { "aria-labelledby": "deal-how" } },
        h("h2", { id: "deal-how" }, "How it stays private"),
        h(
          "ul",
          {},
          h(
            "li",
            {},
            "Your choices are scrambled with a secret that never leaves this browser, then encrypted.",
          ),
          h(
            "li",
            {},
            "The key is in the part of the link that browsers don't send, so the relay only stores text it can't read.",
          ),
          h(
            "li",
            {},
            "Nobody can tick more than 40% of all packages. That stops one side from ticking everything to read the other's list.",
          ),
          h("li", {}, "The other side can't tell how many packages you ticked."),
          h(
            "li",
            {},
            "Your order is sealed with your choices. Nobody can change it after seeing the overlap, and each browser checks the other's proof of that.",
          ),
          h("li", {}, "Deals disappear after 48 hours, and either side can delete one sooner."),
        ),
        h("h3", {}, "Limits"),
        h(
          "ul",
          {},
          h(
            "li",
            {},
            "Both sides should want a deal. Someone can still tick things they don't mean, to test you.",
          ),
          h(
            "li",
            {},
            "The side that opened the deal sees the overlap first and could walk away without sharing it.",
          ),
          h("li", {}, "Opening the same deal several times reveals a little more each time."),
        ),
        h(
          "p",
          {},
          h(
            "a",
            { href: "https://github.com/sharkkyyy10/checkmate/blob/main/docs/DEAL_ROOM.md" },
            "Read the full protocol",
          ),
        ),
      ),
    ),
  );
  window.addEventListener("hashchange", () => void enter());
  window.addEventListener("popstate", () => void enter());
  void enter();
}
