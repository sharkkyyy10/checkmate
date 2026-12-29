import type { Slots } from "./slots.ts";
import type { ResponseClass } from "./style.ts";
import type { Lang } from "./types.ts";

/** Typical lines for each response class. The first one is used in the futures tree, all of them in rehearsal. */
const LINES: Record<Lang, Record<ResponseClass, readonly string[]>> = {
  en: {
    agree: [
      "Okay, that works for me.",
      "Agreed. Let's do it.",
      "Yes, sounds good.",
      "Deal. I'll take care of it.",
    ],
    concede: [
      "Fair point. I hadn't looked at it that way.",
      "You're right, I could have handled {topic} better.",
      "I hear you. I'm sorry it came to this.",
      "That makes sense. I understand why it matters.",
    ],
    deflect: [
      "That's not the point.",
      "It's not my fault, there's nothing I can do.",
      "I don't see the problem with {topic}.",
      "It's not a big deal. Everyone does it.",
    ],
    escalate: [
      "You always do this!! I'm done with this conversation.",
      "How dare you. You only care about yourself.",
      "Oh please. You're impossible!!",
      "This is your last chance to drop it.",
    ],
    question: [
      "What exactly do you want me to do about {topic}?",
      "Why does this matter so much to you?",
      "What would that look like?",
      "And how would that work?",
    ],
    stall: [
      "I'll think about it. We'll see.",
      "I'm busy, I'll get back to you.",
      "Not now. Let me check first.",
      "I don't know yet. It depends.",
    ],
  },
  fr: {
    agree: [
      "D'accord, ça me va.",
      "Ça marche. On fait comme ça.",
      "Oui, parfait.",
      "Entendu, je m'en occupe.",
    ],
    concede: [
      "C'est vrai. Je n'avais pas vu ça comme ça.",
      "<Tu as|Vous avez> raison, j'aurais pu mieux gérer {topic}.",
      "Je comprends. Mes excuses pour tout ça.",
      "Je reconnais que ça compte pour <toi|vous>.",
    ],
    deflect: [
      "Ce n'est pas la question.",
      "Ce n'est pas ma faute, je n'y peux rien.",
      "Je ne vois pas le problème avec {topic}.",
      "C'est pas si grave. Tout le monde le fait.",
    ],
    escalate: [
      "C'est toujours pareil avec <toi|vous> !! J'en ai fini avec cette discussion.",
      "<Tu ne penses qu'à toi|Vous mentez>, et <tu exagères|vous exagérez> !!",
      "Mais bien sûr. C'est <ta|votre> faute, point final !!",
      "C'est <ta|votre> dernière chance d'arrêter avec ça.",
    ],
    question: [
      "<Tu veux|Vous voulez> que je fasse quoi, au juste, pour {topic} ?",
      "Pourquoi est-ce si important pour <toi|vous> ?",
      "Ça donnerait quoi, concrètement ?",
      "Et comment ça se passerait ?",
    ],
    stall: [
      "Je vais y réfléchir. On verra.",
      "J'ai pas le temps, je <te|vous> redis.",
      "Pas maintenant. Je vérifie d'abord.",
      "Je ne sais pas encore. Ça dépend.",
    ],
  },
};

export function replyLines(response: ResponseClass, slots: Slots): string[] {
  return LINES[slots.lang][response].map((line) =>
    line
      .replace(/<([^|>]*)\|([^>]*)>/g, (_, tu: string, vous: string) => (slots.register === "tu" ? tu : vous))
      .replaceAll("{topic}", slots.topic),
  );
}
