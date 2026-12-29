import type { Message, Speaker } from "../engine/types.ts";
import type { Bubble } from "./bubbles.ts";

/** Which side of the screenshot shows the user's own messages. Nearly every chat app uses the right. */
export type MySide = "left" | "right";

/** Centred text is a date or a notice, so it is dropped. Clock times that run backwards start a new day. */
export function assignSpeakers(
  bubbles: readonly Bubble[],
  mySide: MySide = "right",
  startDay = 0,
): Message[] {
  let day = startDay;
  let previous = -1;
  const messages: Message[] = [];
  for (const { side, text, clock } of bubbles) {
    if (side === "centre") continue;
    const speaker: Speaker = side === mySide ? "me" : "them";
    if (clock === undefined) {
      messages.push({ speaker, text });
      continue;
    }
    if (clock < previous) day++;
    previous = clock;
    messages.push({ speaker, text, time: day * 1440 + clock });
  }
  return messages;
}
