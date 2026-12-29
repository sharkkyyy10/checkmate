import type { Detail, Features } from "./features.ts";
import type { GoalId, Lang, Message, Speaker } from "./types.ts";

export interface GoalContext {
  readonly messages: readonly Message[];
  readonly features: readonly Features[];
  /** Tension score after each message, oldest first. Computed on demand: only one rule needs it. */
  readonly tension: () => readonly number[];
}

export interface GoalRule {
  readonly id: string;
  readonly label: string;
  readonly points: number;
  /** Index of the message that satisfies the rule, or -1. */
  readonly test: (context: GoalContext) => number;
}

export interface Goal {
  readonly id: GoalId;
  readonly name: string;
  readonly summary: string;
  readonly rules: readonly GoalRule[];
}

type Check = (features: Features, text: string) => boolean;

function find(context: GoalContext, speaker: Speaker | "any", check: Check, from = 0): number {
  for (let i = Math.max(0, from); i < context.messages.length; i++) {
    const message = context.messages[i];
    const features = context.features[i];
    if (!message || !features || (speaker !== "any" && message.speaker !== speaker)) continue;
    if (check(features, message.text)) return i;
  }
  return -1;
}

const has =
  (...kinds: Detail[]): Check =>
  (f) =>
    f.details.some((d) => kinds.includes(d.kind));
const either =
  (...checks: Check[]): Check =>
  (f, t) =>
    checks.some((c) => c(f, t));
const both =
  (...checks: Check[]): Check =>
  (f, t) =>
    checks.every((c) => c(f, t));

const WHEN: Record<Lang, RegExp> = {
  en: /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today|by the end of|within \d+|next week|this week)\b/i,
  fr: /\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|ce soir|aujourd'hui|d'ici|avant la fin|sous \d+|la semaine prochaine|cette semaine)/i,
};
const REFUND = /refund|money back|reimburs|repay|deposit|rembours|caution|d[ée]p[ôo]t de garantie|avoir/i;
const CONSEQUENCE =
  /\b(?:if|when)\b.{3,120}\b(?:i will|i'll|i’ll|i'm going to|i’m going to)\b|\b(?:i will|i'll|i’ll)\b.{3,120}\bif\b|\b(?:si|quand)\b.{3,120}\bje (?:vais|ne|n'|\p{L}+rai\b)|\bje (?:vais|\p{L}+rai)\b.{3,120}\bsi\b/iu;

const amount = has("money");
const reference: Check = (f, t) =>
  has("reference")(f, t) ||
  /\[(?:order|reference|num[ée]ro)[^\]]*\]/i.test(t) ||
  /\b(?:invoice|lease|contract|inventory|bail|facture|contrat|[ée]tat des lieux)\b/i.test(t);
const dated: Check = (f, t) =>
  has("date", "time")(f, t) || WHEN[f.lang].test(t) || /\[(?:date|day|jour)[^\]]*\]/i.test(t);
const asks: Check = (f) =>
  f.questionRatio > 0 || f.counts.question > 0 || f.counts.iStatement > 0 || f.counts.demand > 0;
const acknowledges: Check = (f) => f.counts.acknowledge > 0;
const apologises: Check = (f) => f.counts.apology > 0;
const kind: Check = (f) => f.counts.warmth > 0 || f.counts.gratitude > 0;
/** An agreement that isn't also a refusal, a delay or an attack. */
const agrees: Check = (f) =>
  f.counts.agree > 0 &&
  f.counts.agree >= f.counts.refuse + f.counts.stall + f.counts.sarcasm + f.counts.deflect;
const states: Check = (f) => f.counts.iStatement > 0 || f.counts.refuse > 0;
const terms: Check = either(
  has("money", "placeholder"),
  both(has("number"), (f) => f.counts.offer > 0),
);

const asksForMoney = (c: GoalContext) =>
  find(
    c,
    "me",
    both(
      either(asks, (f) => f.counts.offer > 0),
      (_, t) => REFUND.test(t),
    ),
  );
const putsTerms = (c: GoalContext) => find(c, "me", terms);

/** Agreement only counts once there is something on the table: "Sure" after "Hi, got a minute?" is not a deal. */
const theyAgree = (points: number, ask: (c: GoalContext) => number): GoalRule => ({
  id: "agreement",
  label: "They agree after you asked",
  points,
  test: (c) => {
    const at = ask(c);
    return at < 0 ? -1 : find(c, "them", agrees, at + 1);
  },
});

/** The last message where I state a limit, so an early outburst can be repaired later. */
function lastStatement(context: GoalContext): number {
  for (let i = context.messages.length - 1; i >= 0; i--) {
    const features = context.features[i];
    if (features && context.messages[i]?.speaker === "me" && states(features, "")) return i;
  }
  return -1;
}

export const GOALS: Readonly<Record<GoalId, Goal>> = {
  refund: {
    id: "refund",
    name: "Get money back",
    summary: "A refund, a deposit or a debt, with the facts in writing.",
    rules: [
      { id: "amount", label: "You name the amount", points: 15, test: (c) => find(c, "me", amount) },
      {
        id: "reference",
        label: "You cite an order, a lease or an invoice",
        points: 15,
        test: (c) => find(c, "me", reference),
      },
      { id: "deadline", label: "You give a date or deadline", points: 15, test: (c) => find(c, "me", dated) },
      { id: "ask", label: "You ask for the money plainly", points: 15, test: asksForMoney },
      {
        id: "acknowledged",
        label: "They acknowledge the problem",
        points: 15,
        test: (c) => find(c, "them", either(acknowledges, apologises)),
      },
      theyAgree(25, asksForMoney),
    ],
  },
  repair: {
    id: "repair",
    name: "Repair the relationship",
    summary: "Cool things down and understand each other again.",
    rules: [
      {
        id: "my-ack",
        label: "You acknowledge their side",
        points: 20,
        test: (c) => find(c, "me", acknowledges),
      },
      {
        id: "their-ack",
        label: "They acknowledge your side",
        points: 20,
        test: (c) => find(c, "them", acknowledges),
      },
      { id: "apology", label: "Someone apologises", points: 20, test: (c) => find(c, "any", apologises) },
      {
        id: "exchange",
        label: "The other person answers the apology with care",
        points: 15,
        test: (c) => {
          const first = find(c, "any", apologises);
          if (first < 0) return -1;
          const other = c.messages[first]?.speaker === "me" ? "them" : "me";
          return find(c, other, either(apologises, kind, acknowledges, agrees), first + 1);
        },
      },
      {
        id: "cooling",
        label: "Tension is falling",
        points: 25,
        test: (c) => {
          const tension = c.tension();
          const now = tension.at(-1) ?? 0;
          const peak = Math.max(0, ...tension.slice(-9, -1));
          return peak - now >= 5 || (tension.length >= 3 && now <= 10) ? tension.length - 1 : -1;
        },
      },
    ],
  },
  boundary: {
    id: "boundary",
    name: "Set a boundary",
    summary: "Say clearly what you will and won't accept, without an attack.",
    rules: [
      { id: "statement", label: "You state your limit clearly", points: 35, test: lastStatement },
      {
        id: "consequence",
        label: "You say what you will do if it continues",
        points: 25,
        test: (c) => find(c, "me", (_, t) => CONSEQUENCE.test(t)),
      },
      {
        id: "no-blame",
        label: "You state it without blame",
        points: 20,
        test: (c) => {
          const at = lastStatement(c);
          return at >= 0 && (c.features[at]?.counts.blame ?? 0) === 0 ? at : -1;
        },
      },
      {
        id: "acknowledged",
        label: "They acknowledge it",
        points: 20,
        test: (c) =>
          find(
            c,
            "them",
            either(acknowledges, apologises, agrees),
            lastStatement(c) < 0 ? c.messages.length : 0,
          ),
      },
    ],
  },
  deal: {
    id: "deal",
    name: "Reach a deal",
    summary: "A raise, a price or a plan, with terms, a next step and a date.",
    rules: [
      { id: "terms", label: "You put explicit terms on the table", points: 30, test: putsTerms },
      {
        id: "next-step",
        label: "Someone proposes a next step",
        points: 20,
        test: (c) => find(c, "any", (f) => f.counts.offer > 0),
      },
      { id: "date", label: "There is a date", points: 20, test: (c) => find(c, "any", dated) },
      theyAgree(30, putsTerms),
    ],
  },
  decline: {
    id: "decline",
    name: "Say no kindly",
    summary: "A clear no, an alternative if you have one, and warmth.",
    rules: [
      {
        id: "clear-no",
        label: "You say no in plain words",
        points: 40,
        test: (c) => find(c, "me", (f) => f.counts.refuse > 0),
      },
      {
        id: "alternative",
        label: "You offer an alternative",
        points: 30,
        test: (c) => find(c, "me", (f) => f.counts.offer > 0),
      },
      { id: "warmth", label: "You keep it warm", points: 30, test: (c) => find(c, "me", kind) },
    ],
  },
};
