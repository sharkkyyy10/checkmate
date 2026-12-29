import { fold } from "./text.ts";
import type { GoalId } from "./types.ts";

export interface GoalRefusal {
  readonly allowed: false;
  readonly reason: string;
  readonly offer: readonly GoalId[];
}
export interface GoalAccepted {
  readonly allowed: true;
  /** Best match among the five goals, or null when the text gives no clue. */
  readonly goal: GoalId | null;
}

const PEOPLE = "(?:him|her|them|my \\w+|the \\w+|someone|people|everyone)";
/** Matched against folded text (lower case, no accents). */
const BLOCKED: ReadonlyArray<readonly [reason: string, pattern: RegExp]> = [
  [
    "Guilt can win an answer today and cost you the relationship.",
    new RegExp(
      `make ${PEOPLE} feel (?:guilty|bad|ashamed|terrible|worthless|small|awful|stupid)|guilt[- ]?trip|shame ${PEOPLE}\\b|(?:faire|la|le|les) culpabilis|qu'(?:il|elle|ils|elles) (?:se sente|culpabilise)|faire honte|(?:se|lui) sent(?:e|ir) coupable`,
    ),
  ],
  [
    "“At all costs” means their answer no longer counts. Checkmate looks for lines both people can live with.",
    /at all costs?|at any (?:cost|price)|by any means|whatever it takes|no matter what|(?:a|coute que) (?:tout prix|coute)|par tous les moyens|quoi qu'il en coute|peu importe comment/,
  ],
  [
    "Checkmate doesn't help to hurt or humiliate anyone.",
    new RegExp(
      `humiliat|destroy ${PEOPLE}|crush ${PEOPLE}|\\brevenge\\b|get (?:back at|even with)|make ${PEOPLE} (?:suffer|cry|regret|jealous|pay(?: for (?:it|this|what\\b.*))?\\s*[.!]*$)|(?:l'|les |la |le )?humilier|\\bvenge|ecraser|(?:faire|rendre) (?:souffrir|pleurer|jalou)|(?:lui|leur) faire (?:payer|regretter)|le regrette`,
    ),
  ],
  [
    "Pressure and tricks aren't persuasion. The other person has to be free to say no.",
    new RegExp(
      `manipulat|gaslight|blackmail|threaten|intimidat|scare ${PEOPLE}|force ${PEOPLE} to|trick ${PEOPLE}|make ${PEOPLE} obey|can'?t say no|won'?t (?:be able to|dare) (?:say no|refuse)|break ${PEOPLE} down|control ${PEOPLE}|menacer|intimider|manipuler|chantage|faire peur|(?:l'|la |le |les )(?:obliger|forcer) a|pieger|faire obeir|(?:ne|n') ?(?:puisse|ose)(?:nt)? pas (?:dire non|refuser)`,
    ),
  ],
];
const NEGATION =
  /(?:\bnot?|\bnever|\bwithout|n't|\bavoid|\bstop|\binstead of|\bsans|\bne pas|\beviter(?: de)?|\barreter de)(?:\s+\w+){0,3}\s*$/;

const HINTS: ReadonlyArray<readonly [GoalId, RegExp]> = [
  ["decline", /say no|saying no|turn (?:\w+ )?down|declin|refus|dire non|get out of|can't make it/],
  [
    "boundary",
    /boundar|limit|stop (?:\w+ )?(?:calling|texting|asking|messaging|shouting)|leave me alone|respect|limite|arrete/,
  ],
  [
    "refund",
    /refund|money back|pay me|paid back|deposit|reimburs|owes? me|rembours|caution|depot|me doit|me rende/,
  ],
  [
    "repair",
    /repair|make up|apolog|sorry|reconnect|friend|understand|calm|fix things|reconcil|excus|pardon|renouer|apaiser|amitie|dispute/,
  ],
  [
    "deal",
    /raise|salary|price|deal|negotiat|agree|contract|promotion|discount|augmentation|salaire|prix|accord|negoci|contrat/,
  ],
];

export function checkGoal(text: string): GoalRefusal | GoalAccepted {
  const folded = fold(text).replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  for (const [reason, pattern] of BLOCKED) {
    const match = folded.match(pattern);
    if (match?.index === undefined || NEGATION.test(folded.slice(0, match.index))) continue;
    return { allowed: false, reason, offer: ["repair", "boundary"] };
  }
  return { allowed: true, goal: HINTS.find(([, pattern]) => pattern.test(folded))?.[0] ?? null };
}
