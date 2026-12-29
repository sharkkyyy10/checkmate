import type { Message } from "../engine/types.ts";

/** One pasted or recognised message before the user confirms who is who. */
export interface Draft {
  /** Index into `speakers`. */
  readonly who: number;
  readonly text: string;
  readonly time?: number;
}

export interface ParsedThread {
  readonly format: "names" | "blocks" | "empty";
  readonly speakers: readonly string[];
  readonly drafts: readonly Draft[];
  /** Best guess for which speaker is the user. */
  readonly me: number;
}

const STAMP =
  /^\[?(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2})[:h](\d{2})(?::\d{2})?(?:\s?([ap])\.?m\.?)?\]?\s*(?:[-–]\s*)?/i;
const NAME = /^([\p{L}][\p{L}\p{M}.'’ -]{0,39}?)\s?:(?!\/\/)\s*(.*)$/u;
const ME = /^(?:me|moi|i|myself|you|vous|je)$/i;

/** Minutes since year 0 on a simplified calendar: enough to compare two messages of one thread. */
function stampMinutes(match: RegExpMatchArray): number {
  const [, day, month, year, hour, minute, half] = match;
  let h = Number(hour);
  if (half) h = (h % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  const y = Number(year) < 100 ? 2000 + Number(year) : Number(year);
  return Math.floor(Date.UTC(y, Number(month) - 1, Number(day), h, Number(minute)) / 60_000);
}

function splitLine(line: string): { name?: string; text: string; time?: number } {
  const stamp = line.match(STAMP);
  const rest = stamp ? line.slice(stamp[0].length) : line;
  const named = rest.match(NAME);
  const words = named?.[1]?.trim().split(/\s+/).length ?? 0;
  const out: { name?: string; text: string; time?: number } = { text: rest.trim() };
  if (stamp) out.time = stampMinutes(stamp);
  if (named && words <= 4) {
    out.name = (named[1] as string).trim();
    out.text = (named[2] as string).trim();
  }
  return out;
}

function guessMe(speakers: readonly string[]): number {
  return Math.max(
    0,
    speakers.findIndex((s) => ME.test(s)),
  );
}

/**
 * Reads "Name: text" lines (chat exports with timestamps included), or blocks separated by blank lines that
 * alternate between two people. Lines without a name continue the message above.
 */
export function parsePaste(input: string): ParsedThread {
  const lines = input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .split("\n");
  const parsed = lines.map(splitLine);
  const counts = new Map<string, number>();
  for (const { name } of parsed)
    if (name) counts.set(name.toLowerCase(), (counts.get(name.toLowerCase()) ?? 0) + 1);
  const firstLine = parsed.find((p) => p.text || p.name);
  if (!firstLine) return { format: "empty", speakers: [], drafts: [], me: 0 };

  if (firstLine.name) {
    // "Note: bring the keys" inside a message is not a speaker: with two regular voices, ignore one-off names.
    const regular = [...counts].filter(([, n]) => n > 1).map(([name]) => name);
    const first = firstLine.name.toLowerCase();
    const known = regular.length >= 2 ? new Set([...regular, first]) : new Set(counts.keys());
    const speakers: string[] = [];
    const drafts: Array<{ who: number; text: string; time?: number }> = [];
    parsed.forEach((line, i) => {
      if (line.name && known.has(line.name.toLowerCase())) {
        const name = line.name.toLowerCase();
        let who = speakers.findIndex((s) => s.toLowerCase() === name);
        if (who < 0) who = speakers.push(line.name) - 1;
        drafts.push(
          line.time === undefined ? { who, text: line.text } : { who, text: line.text, time: line.time },
        );
        return;
      }
      const last = drafts.at(-1);
      const raw = (lines[i] as string).trim();
      if (last && raw) last.text = last.text ? `${last.text}\n${raw}` : raw;
    });
    return { format: "names", speakers, drafts: drafts.filter((d) => d.text), me: guessMe(speakers) };
  }

  const blocks = lines
    .join("\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  return {
    format: "blocks",
    speakers: ["First person", "Second person"].slice(0, Math.max(1, Math.min(2, blocks.length))),
    drafts: blocks.map((text, i) => ({ who: i % 2, text })),
    me: 0,
  };
}

export function toMessages(drafts: readonly Draft[], me: number): Message[] {
  return drafts.map(({ who, text, time }) => ({
    speaker: who === me ? "me" : "them",
    text,
    ...(time === undefined ? {} : { time }),
  }));
}
