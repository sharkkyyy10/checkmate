import { findDetails, threadLang } from "./features.ts";
import { fold, tokenize } from "./text.ts";
import type { GoalId, Lang, Message } from "./types.ts";

export type Register = "tu" | "vous";

/** What the templates can say about this particular conversation. Unknown facts become [placeholders]. */
export interface Slots {
  readonly lang: Lang;
  readonly register: Register;
  /** ", Sam" or "" when the name is unknown or only a role such as "Support". */
  readonly name: string;
  /** "the deposit" / "la caution". */
  readonly topic: string;
  readonly amount: string;
  readonly date: string;
}

const ROLES =
  /^(?:me|them|you|moi|lui|elle|eux|support|seller|vendeur|vendeuse|service|customer|client|landlord|boss|agent|unknown|other|person|speaker)\b/i;

const TOPICS: Record<Lang, ReadonlyArray<readonly [word: string, phrase: string]>> = {
  en: [
    ["deposit", "the deposit"],
    ["refund", "the refund"],
    ["parcel", "the parcel"],
    ["package", "the parcel"],
    ["order", "the order"],
    ["rent", "the rent"],
    ["repair", "the repair"],
    ["salary", "my salary"],
    ["pay", "my pay"],
    ["raise", "the raise"],
    ["budget", "the budget"],
    ["budgets", "the budget"],
    ["dinner", "dinner"],
    ["party", "the party"],
    ["birthday", "the birthday"],
    ["boxes", "the move"],
    ["moving", "the move"],
    ["van", "the move"],
    ["phone", "the calls"],
    ["called", "the calls"],
    ["loan", "the loan"],
    ["car", "the car"],
    ["trip", "the trip"],
    ["project", "the project"],
    ["meeting", "the meeting"],
    ["invoice", "the invoice"],
    ["noise", "the noise"],
    ["kids", "the kids"],
    ["wedding", "the wedding"],
    ["holiday", "the holiday"],
    ["schedule", "the schedule"],
  ],
  fr: [
    ["garantie", "le dépôt de garantie"],
    ["caution", "la caution"],
    ["remboursement", "le remboursement"],
    ["colis", "le colis"],
    ["commande", "la commande"],
    ["loyer", "le loyer"],
    ["reparation", "la réparation"],
    ["menage", "le ménage"],
    ["salaire", "mon salaire"],
    ["augmentation", "l'augmentation"],
    ["budget", "le budget"],
    ["budgets", "le budget"],
    ["diner", "le dîner"],
    ["fete", "la fête"],
    ["anniversaire", "l'anniversaire"],
    ["fichier", "le fichier"],
    ["pret", "le prêt"],
    ["preter", "le prêt"],
    ["velo", "le vélo"],
    ["frein", "le vélo"],
    ["voiture", "la voiture"],
    ["projet", "le projet"],
    ["reunion", "la réunion"],
    ["facture", "la facture"],
    ["bruit", "le bruit"],
    ["enfants", "les enfants"],
    ["mariage", "le mariage"],
    ["vacances", "les vacances"],
    ["planning", "le planning"],
    ["message", "les messages"],
  ],
};
/** Only used when nothing more specific is mentioned anywhere. */
const GENERIC_TOPICS: typeof TOPICS = { en: [["money", "the money"]], fr: [["argent", "l'argent"]] };
const FALLBACK_TOPIC: Record<Lang, string> = { en: "this", fr: "ce sujet" };
export const PLACEHOLDER: Record<Lang, { amount: string; date: string }> = {
  en: { amount: "[amount]", date: "[date]" },
  fr: { amount: "[montant]", date: "[date]" },
};

/** Their latest message counts most, then the rest of the thread from the end. */
function findTopic(messages: readonly Message[], lang: Lang): string {
  const lastTheirs = messages.findLast((m) => m.speaker === "them");
  const order = [...(lastTheirs ? [lastTheirs] : []), ...messages.toReversed()];
  for (const topics of [TOPICS[lang], GENERIC_TOPICS[lang]])
    for (const message of order) {
      const words = new Set(tokenize(message.text).map((t) => t.word));
      const topic = topics.find(([word]) => words.has(word));
      if (topic) return topic[1];
    }
  return FALLBACK_TOPIC[lang];
}

const REFUND = /refund|deposit|repay|back|rembours|garantie|caution|devis/;

function findAmount(messages: readonly Message[], goal: GoalId): string | undefined {
  const mine = messages.filter((m) => m.speaker === "me").toReversed();
  const amounts = (m: Message) =>
    findDetails(m.text)
      .filter((d) => d.kind === "money")
      .map((d) => m.text.slice(d.start, d.end));
  const pool = goal === "refund" ? [...mine.filter((m) => REFUND.test(fold(m.text))), ...mine] : mine;
  for (const message of pool) {
    const last = amounts(message).at(-1);
    if (last) return last;
  }
  return undefined;
}

const DAY: Record<Lang, RegExp> = {
  en: /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)\b/gi,
  fr: /\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain)\b/gi,
};

/** Only a day named in the last three messages: older dates are usually history, not a plan. */
function findDate(messages: readonly Message[], lang: Lang): string | undefined {
  for (const { text } of messages.slice(-3).toReversed()) {
    const date = findDetails(text).findLast((d) => d.kind === "date");
    if (date) return text.slice(date.start, date.end);
    const day = text.match(DAY[lang])?.at(-1);
    if (day)
      return lang === "fr"
        ? day.toLowerCase()
        : (day[0] as string).toUpperCase() + day.slice(1).toLowerCase();
  }
  return undefined;
}

function findRegister(messages: readonly Message[]): Register {
  let vous = 0;
  let tu = 0;
  for (const { word } of messages.flatMap((m) => tokenize(m.text))) {
    if (word === "vous" || word === "votre" || word === "vos") vous++;
    if (word === "tu" || word === "toi" || word === "ton" || word === "ta" || word === "te" || word === "t")
      tu++;
  }
  return vous > tu ? "vous" : "tu";
}

export function readSlots(
  messages: readonly Message[],
  goal: GoalId,
  theirName = "",
  lang = threadLang(messages),
): Slots {
  const name = theirName.trim();
  return {
    lang,
    register: findRegister(messages),
    name: name && !ROLES.test(name) && name.length <= 30 ? `, ${name}` : "",
    topic: findTopic(messages, lang),
    amount: findAmount(messages, goal) ?? PLACEHOLDER[lang].amount,
    date: findDate(messages, lang) ?? PLACEHOLDER[lang].date,
  };
}
