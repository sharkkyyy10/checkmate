/** A recognised word with its box, in image pixels. */
export interface Word {
  readonly text: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly confidence?: number;
}

export interface Line {
  readonly words: readonly Word[];
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface Bubble {
  readonly lines: readonly Line[];
  readonly side: "left" | "right" | "centre";
  readonly text: string;
  /** Minutes after midnight, when a clock time was printed in or under the bubble. */
  readonly clock?: number;
}

const CLOCK = /^\(?(\d{1,2})[:.h](\d{2})\)?(?:\s?([ap])\.?m\.?)?$/i;
const TICKS = /^[^\p{L}\p{N}?!.…]{1,3}$|^[vVwW/\\]{1,3}$/u;
/** Interface text that is never part of the conversation. */
const CHROME =
  /^(?:read|seen|delivered|sent|edited|lu|vu|distribué|envoyé|modifié|today|yesterday|aujourd'hui|hier|i?message|type a message|(?:écrire|écrivez) un message|online|en ligne|typing…?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:lun|mar|mercre|jeu|vendre|same)di|dimanche)(?:[\s,]+\d{1,2}[:.h]\d{2}(?:\s?[ap]m)?)?$/i;

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function toLine(words: readonly Word[]): Line {
  const sorted = words.toSorted((a, b) => a.x0 - b.x0);
  return {
    words: sorted,
    x0: Math.min(...words.map((w) => w.x0)),
    x1: Math.max(...words.map((w) => w.x1)),
    y0: Math.min(...words.map((w) => w.y0)),
    y1: Math.max(...words.map((w) => w.y1)),
  };
}

/** Words whose vertical middles overlap form a line. */
export function groupLines(words: readonly Word[]): Line[] {
  const rows: Word[][] = [];
  for (const word of words.filter((w) => w.text.trim()).toSorted((a, b) => a.y0 + a.y1 - (b.y0 + b.y1))) {
    const row = rows.at(-1);
    const middle = (word.y0 + word.y1) / 2;
    const box = row ? toLine(row) : null;
    if (row && box && middle >= box.y0 && middle <= box.y1) row.push(word);
    else rows.push([word]);
  }
  return rows.map(toLine);
}

function clockMinutes(text: string): number | undefined {
  const match = text.match(CLOCK);
  if (!match) return undefined;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (match[3]) hour = (hour % 12) + (match[3].toLowerCase() === "p" ? 12 : 0);
  return hour < 24 && minute < 60 ? hour * 60 + minute : undefined;
}

/**
 * Removes a clock time (and the delivery ticks after it) from the end of a line. "See you at 14:30" keeps its
 * time: the printed clock is either alone, set apart by a wide gap, or in smaller type.
 */
function stripClock(line: Line, height: number): { line: Line | null; clock?: number } {
  const words = [...line.words];
  while (words.length > 1 && TICKS.test((words.at(-1) as Word).text)) words.pop();
  const last = words.at(-1) as Word;
  const suffix = /^[ap]\.?m\.?$/i.test(last.text) && words.length > 1 ? words.pop() : undefined;
  const time = words.at(-1) as Word;
  const clock = clockMinutes(suffix ? `${time.text} ${suffix.text}` : time.text);
  if (clock === undefined) return { line };
  const before = words.at(-2);
  if (before) {
    const gap = time.x0 - before.x1;
    const smaller = time.y1 - time.y0 < 0.8 * (before.y1 - before.y0);
    if (gap < 0.9 * height && !smaller) return { line };
  }
  words.pop();
  return { line: words.length ? toLine(words) : null, clock };
}

function sideOf(lines: readonly Line[], width: number): Bubble["side"] {
  const left = Math.min(...lines.map((l) => l.x0));
  const right = width - Math.max(...lines.map((l) => l.x1));
  if (Math.abs(left - right) < 0.08 * width && Math.min(left, right) > 0.12 * width) return "centre";
  return right < left ? "right" : "left";
}

const joinWords = (line: Line) => line.words.map((w) => w.text).join(" ");

/**
 * Turns word boxes into message bubbles. A new bubble starts at a vertical gap of at least `gapRatio` line
 * heights, or where the left edge jumps (lines inside one bubble share their left edge).
 */
export function findBubbles(words: readonly Word[], width: number, gapRatio = 1.5): Bubble[] {
  const lines = groupLines(words);
  if (lines.length === 0) return [];
  const height = median(lines.map((l) => median(l.words.map((w) => w.y1 - w.y0))));
  const groups: Array<{ lines: Line[]; clock?: number }> = [];
  for (const raw of lines) {
    const { line, clock } = stripClock(raw, height);
    const group = groups.at(-1);
    if (!line) {
      // A clock on its own row belongs to the bubble just above it.
      const above = group?.lines.at(-1);
      if (group && above && clock !== undefined && raw.y0 - above.y1 < gapRatio * height) group.clock = clock;
      continue;
    }
    const above = group?.lines.at(-1);
    const near = above && line.y0 - above.y1 < gapRatio * height;
    const aligned = above && Math.abs(line.x0 - above.x0) < Math.max(0.025 * width, 0.8 * height);
    if (group && near && aligned) {
      group.lines.push(line);
      if (clock !== undefined) group.clock = clock;
    } else groups.push(clock === undefined ? { lines: [line] } : { lines: [line], clock });
  }
  return groups
    .map(({ lines: own, clock }) => ({
      lines: own,
      side: sideOf(own, width),
      text: own.map(joinWords).join(" ").trim(),
      ...(clock === undefined ? {} : { clock }),
    }))
    .filter((b) => /[\p{L}\p{N}]/u.test(b.text) && !CHROME.test(b.text));
}
