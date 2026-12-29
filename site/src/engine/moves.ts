import { readSlots, type Slots } from "./slots.ts";
import type { GoalId, Lang, Message } from "./types.ts";

export const MOVE_KINDS = [
  "acknowledge",
  "clarify",
  "propose",
  "boundary",
  "deescalate",
  "ask",
  "apologise",
  "decline",
  "close",
] as const;
export type MoveKind = (typeof MOVE_KINDS)[number];
export const TONES = ["warm", "neutral", "firm"] as const;
export type Tone = (typeof TONES)[number];

export interface Move {
  readonly id: `${MoveKind}-${Tone}`;
  readonly kind: MoveKind;
  readonly tone: Tone;
  readonly text: string;
  /** Facts the user still has to fill in, such as "[date]". */
  readonly placeholders: readonly string[];
}

export const MOVE_NAMES: Readonly<Record<MoveKind, string>> = {
  acknowledge: "Acknowledge",
  clarify: "Clarify",
  propose: "Propose",
  boundary: "Set a boundary",
  deescalate: "Cool down",
  ask: "Ask",
  apologise: "Apologise",
  decline: "Decline",
  close: "Close",
};

/**
 * Template language: {name} {topic} {amount} {date} come from the transcript, {question} {request} {plan}
 * {alternative} from the goal, and <te|vous> picks the informal or formal French form.
 */
type Phrases = Record<"question" | "request" | "plan" | "alternative", string>;

const PHRASES: Record<Lang, Record<GoalId, Phrases>> = {
  en: {
    refund: {
      question: "what is still missing on your side to return the money",
      request: "a refund of {amount} by {date}",
      plan: "a transfer of {amount} by {date}, with a short confirmation in writing",
      alternative: "[the part you can accept]",
    },
    repair: {
      question: "which part of this has been hardest for you",
      request: "twenty minutes to talk, just us, on {date}",
      plan: "a proper talk on {date}, one of us at a time",
      alternative: "a call on {date}",
    },
    boundary: {
      question: "what is the most important part of this for you",
      request: "a time that suits both of us, such as {date}",
      plan: "{date} for this, and quiet until then",
      alternative: "[a time or a way that works for you]",
    },
    deal: {
      question: "what would you need to see to say yes",
      request: "a decision on {amount} by {date}",
      plan: "{amount} from {date}, with a review after three months",
      alternative: "[a smaller first step]",
    },
    decline: {
      question: "which part of this matters most to you",
      request: "your understanding on this one",
      plan: "[what you can offer] on {date}",
      alternative: "[what you can offer]",
    },
  },
  fr: {
    refund: {
      question: "qu'est-ce qu'il manque de <ton|votre> côté pour me rendre la somme",
      request: "un remboursement de {amount} avant le {date}",
      plan: "un virement de {amount} avant le {date}, avec une confirmation par écrit",
      alternative: "[la part acceptable pour moi]",
    },
    repair: {
      question: "qu'est-ce qui a été le plus dur pour <toi|vous>",
      request: "vingt minutes pour en parler, juste entre nous, le {date}",
      plan: "une vraie discussion le {date}, chacun son tour",
      alternative: "un appel le {date}",
    },
    boundary: {
      question: "est-ce qu'il y a une urgence derrière",
      request: "un moment qui nous convient, par exemple le {date}",
      plan: "un point le {date}, et pas de messages d'ici là",
      alternative: "[un moment ou un moyen qui me convient]",
    },
    deal: {
      question: "de quoi <as-tu|avez-vous> besoin pour dire oui",
      request: "une décision sur {amount} avant le {date}",
      plan: "{amount} à partir du {date}, avec un point après trois mois",
      alternative: "[une première étape plus petite]",
    },
    decline: {
      question: "qu'est-ce qui compte le plus pour <toi|vous> là-dedans",
      request: "un peu de compréhension sur ce point",
      plan: "[ce que je peux offrir] le {date}",
      alternative: "[ce que je peux offrir]",
    },
  },
};

const TEMPLATES: Record<Lang, Record<MoveKind, Record<Tone, string>>> = {
  en: {
    acknowledge: {
      warm: "I hear you{name}. I can see this matters to you, and I want us to sort out {topic} together.",
      neutral: "I understand your point about {topic}. Let me make sure we cover it.",
      firm: "I hear your position on {topic}. Mine still stands, and I'd like us to deal with both.",
    },
    clarify: {
      warm: "I hear you on {topic}. To make sure I get it right: {question}?",
      neutral: "I'd like to understand your side on {topic}. Could you tell me {question}?",
      firm: "Before we go further on {topic}, I need one clear answer: {question}?",
    },
    propose: {
      warm: "Let's find something that works for both of us. How about {plan}?",
      neutral: "Here's what I propose: {plan}. Would that work for you?",
      firm: "My suggestion is {plan}. I'd like your answer in writing.",
    },
    boundary: {
      warm: "I care about you, and I also need to look after myself. I won't [what you won't do]. If it comes up again, I'll [what you will do].",
      neutral:
        "I need to be clear about {topic}: I won't [what you won't do]. If it happens again, I'll [what you will do].",
      firm: "I won't [what you won't do]. If it happens again, I'll [what you will do]. That isn't up for debate.",
    },
    deescalate: {
      warm: "I can hear this is hard{name}. I'm on your side here. Shall we take a breath and pick it up on {date}?",
      neutral: "I'd like us both to slow down. We can come back to {topic} on {date} with clear heads.",
      firm: "I want us to sort out {topic}, and I need us to stay respectful. I'll pick this up on {date}.",
    },
    ask: {
      warm: "It would mean a lot to me to have {request}. Would that be possible?",
      neutral: "I'd like {request}, please. Can you confirm?",
      firm: "I'm asking for {request}. Please confirm in writing.",
    },
    apologise: {
      warm: "I'm sorry{name}. I didn't handle this well, and I can see it affected you. I'd like to do better.",
      neutral: "I'm sorry for my part in this. My tone didn't help. I'd like to go back to {topic}.",
      firm: "I apologise for my tone. My point about {topic} still matters, and I'd like to discuss it calmly.",
    },
    decline: {
      warm: "Thank you for asking me{name}. I can't this time. What I can do is {alternative}. Would that help?",
      neutral: "I've thought about it, and I have to say no. One option is {alternative}.",
      firm: "I have to decline, and my answer won't change. I can offer {alternative}.",
    },
    close: {
      warm: "Thank you for talking this through with me{name}. Next step: {plan}. Take care.",
      neutral: "To sum up, the next step is {plan}. Thanks for your time.",
      firm: "We've covered {topic}. The next step is {plan}. I'll leave it there for today.",
    },
  },
  fr: {
    acknowledge: {
      warm: "Je <te|vous> comprends{name}. Je vois que ça compte pour <toi|vous>, et j'aimerais qu'on règle {topic} ensemble.",
      neutral: "Je comprends <ton|votre> point de vue sur {topic}. Je veux qu'on le traite vraiment.",
      firm: "J'entends bien <ta|votre> position sur {topic}. La mienne reste la même, et j'aimerais qu'on traite les deux.",
    },
    clarify: {
      warm: "Je <te|vous> comprends sur {topic}. Pour bien saisir : {question} ?",
      neutral: "J'aimerais mieux comprendre <ton|votre> point de vue sur {topic} : {question} ?",
      firm: "Avant d'aller plus loin sur {topic}, j'ai besoin d'une réponse claire : {question} ?",
    },
    propose: {
      warm: "Cherchons quelque chose qui nous convient. Et si on disait {plan} ?",
      neutral: "Voici ce que je propose : {plan}. Est-ce que ça <t'|vous >irait ?",
      firm: "Ma proposition : {plan}. J'aimerais <ta|votre> réponse par écrit.",
    },
    boundary: {
      warm: "Je tiens à <toi|vous>, et j'ai aussi besoin de prendre soin de moi. Je refuse de [ce que je n'accepte pas]. Si ça se reproduit, je vais [ce que je ferai].",
      neutral:
        "J'ai besoin de poser une limite sur {topic} : je refuse de [ce que je n'accepte pas]. Si ça se reproduit, je vais [ce que je ferai].",
      firm: "Je refuse de [ce que je n'accepte pas]. Si ça se reproduit, je vais [ce que je ferai]. Ce n'est pas à débattre.",
    },
    deescalate: {
      warm: "Je sens que c'est difficile{name}. Je suis de <ton|votre> côté. On souffle et on en parle le {date} ?",
      neutral: "J'aimerais qu'on ralentisse. On peut revenir sur {topic} le {date}, à tête reposée.",
      firm: "Je veux régler {topic}, et j'ai besoin qu'on se parle avec respect. Je reprends cette conversation le {date}.",
    },
    ask: {
      warm: "Ça m'aiderait beaucoup d'avoir {request}. Est-ce que ce serait possible ?",
      neutral: "J'aimerais {request}, s'il <te|vous> plaît. <Peux-tu|Pouvez-vous> me le confirmer ?",
      firm: "Je demande {request}. Merci de me le confirmer par écrit.",
    },
    apologise: {
      warm: "Je <te|vous> demande pardon{name}. J'ai mal réagi, et je vois l'effet que ça a eu sur <toi|vous>. J'aimerais faire mieux.",
      neutral: "Mes excuses pour ma part dans tout ça. Mon ton n'a pas aidé. J'aimerais revenir sur {topic}.",
      firm: "Je m'excuse pour mon ton. Mon point sur {topic} reste important, et j'aimerais en discuter au calme.",
    },
    decline: {
      warm: "Merci d'avoir pensé à moi{name}. Je ne peux pas cette fois. À la place je peux proposer {alternative}. Est-ce que ça <t'|vous >aiderait ?",
      neutral: "J'y ai pensé, et je dois refuser. Une option : {alternative}.",
      firm: "Je dois refuser, et ma réponse restera la même. Je propose {alternative}.",
    },
    close: {
      warm: "Merci d'en avoir parlé avec moi{name}. Prochaine étape : {plan}. <Prends soin de toi|Prenez soin de vous>.",
      neutral: "Pour résumer, la prochaine étape est {plan}. Merci pour <ton|votre> temps.",
      firm: "On a fait le tour de {topic}. La prochaine étape est {plan}. J'en reste là pour aujourd'hui.",
    },
  },
};

const DAY_NAME = /\b(?:le|du) (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain)\b/g;

/** French says "avant lundi" and "à partir de lundi", but "avant le 3 mai". */
function fixFrench(text: string): string {
  return text
    .replace(DAY_NAME, (whole, day: string) => (whole.startsWith("du") ? `de ${day}` : day))
    .replace(/\b(sur|et|de) (le|les) /g, (whole, lead: string, article: string) =>
      lead === "de" ? (article === "le" ? "du " : "des ") : whole,
    );
}

export function fill(template: string, slots: Slots, goal: GoalId): string {
  const phrases = PHRASES[slots.lang][goal];
  const text = template
    .replace(/\{(question|request|plan|alternative)\}/g, (_, key: keyof Phrases) => phrases[key])
    .replace(/<([^|>]*)\|([^>]*)>/g, (_, tu: string, vous: string) => (slots.register === "tu" ? tu : vous))
    .replace(/\{(name|topic|amount|date)\}/g, (_, key: "name" | "topic" | "amount" | "date") => slots[key]);
  return slots.lang === "fr" ? fixFrench(text) : text.replace(/\bon (tomorrow)\b/g, "$1");
}

export function buildMove(kind: MoveKind, tone: Tone, slots: Slots, goal: GoalId): Move {
  const text = fill(TEMPLATES[slots.lang][kind][tone], slots, goal);
  return {
    id: `${kind}-${tone}`,
    kind,
    tone,
    text,
    placeholders: [...new Set(text.match(/\[[^\]]+\]/g) ?? [])],
  };
}

/** All 27 moves for this conversation, in a fixed order. */
export function allMoves(messages: readonly Message[], goal: GoalId, theirName = "", lang?: Lang): Move[] {
  const slots = readSlots(messages, goal, theirName, lang);
  return MOVE_KINDS.flatMap((kind) => TONES.map((tone) => buildMove(kind, tone, slots, goal)));
}
