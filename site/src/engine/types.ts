export type Speaker = "me" | "them";
export type Lang = "en" | "fr";
export type GoalId = "refund" | "repair" | "boundary" | "deal" | "decline";

export interface Message {
  readonly speaker: Speaker;
  readonly text: string;
  /** Minutes on any fixed clock; only differences are used. */
  readonly time?: number;
}

/** Character range in the original text. */
export interface Span {
  readonly start: number;
  readonly end: number;
}
