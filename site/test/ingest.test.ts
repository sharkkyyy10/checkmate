import { describe, expect, it } from "vitest";
import { findBubbles, type Word } from "../src/ingest/bubbles.ts";
import { checkImages } from "../src/ingest/ocr.ts";
import { parsePaste, toMessages } from "../src/ingest/paste.ts";
import { assignSpeakers } from "../src/ingest/speakers.ts";

describe("paste", () => {
  it("reads 'Name: text' lines and keeps continuation lines", () => {
    const thread = parsePaste(
      "Sam: Hi, any news?\nMr Hale: Not yet.\nNote: the office is closed.\nSam: Ok\nMr Hale: Bye",
    );
    expect(thread).toMatchObject({ format: "names", speakers: ["Sam", "Mr Hale"], me: 0 });
    expect(thread.drafts.map((d) => [d.who, d.text])).toEqual([
      [0, "Hi, any news?"],
      [1, "Not yet.\nNote: the office is closed."],
      [0, "Ok"],
      [1, "Bye"],
    ]);
  });

  it("reads French spacing, names with accents, and finds 'Moi'", () => {
    const thread = parsePaste("Léa-Rose : Tu viens ?\nMoi : Oui à 14:30\nLéa-Rose : Super");
    expect(thread.speakers).toEqual(["Léa-Rose", "Moi"]);
    expect(thread.me).toBe(1);
    expect(thread.drafts[1]?.text).toBe("Oui à 14:30");
  });

  it("reads chat exports with timestamps", () => {
    const thread = parsePaste(
      "[03/10/2026, 09:15:10] Sam: Hello\n[03/10/2026, 21:15:00] Jo: Hi\n04/10/2026, 9:15 pm - Sam: See https://example.org: nice",
    );
    const times = thread.drafts.map((d) => d.time as number);
    expect(times.map((t) => t - (times[0] as number))).toEqual([0, 720, 2160]);
    expect(thread.drafts[2]?.text).toBe("See https://example.org: nice");
  });

  it("alternates blocks separated by blank lines", () => {
    const thread = parsePaste("Are you there?\nHello?\n\nYes, sorry.\r\n\r\nNo worries");
    expect(thread.format).toBe("blocks");
    expect(toMessages(thread.drafts, 1).map((m) => m.speaker)).toEqual(["them", "me", "them"]);
    expect(parsePaste("  \n ").format).toBe("empty");
  });
});

const word = (text: string, x0: number, y0: number, width = text.length * 10, height = 20): Word => ({
  text,
  x0,
  y0,
  x1: x0 + width,
  y1: y0 + height,
});

describe("bubble clustering", () => {
  it("splits on gaps of 1.5 line heights and on a shifted left edge", () => {
    const bubbles = findBubbles(
      [
        word("one", 20, 0),
        word("two", 20, 28),
        word("three", 20, 78),
        word("four", 300, 106),
        word("five", 300, 134),
      ],
      400,
    );
    expect(bubbles.map((b) => [b.side, b.text])).toEqual([
      ["left", "one two"],
      ["left", "three"],
      ["right", "four five"],
    ]);
  });

  it("removes printed clocks but keeps a time that belongs to the sentence", () => {
    const bubbles = findBubbles(
      [
        word("See", 20, 0),
        word("you", 60, 0),
        word("at", 100, 0),
        word("14:30", 130, 0),
        word("10:05", 160, 30, 34, 13),
        word("Ok", 340, 100),
        word("10:06", 372, 104, 24, 12),
      ],
      400,
    );
    expect(bubbles.map((b) => [b.text, b.clock])).toEqual([
      ["See you at 14:30", 605],
      ["Ok", 606],
    ]);
  });

  it("drops centred notices and interface text, and can swap sides", () => {
    const bubbles = findBubbles(
      [word("Yesterday", 155, 0), word("Hello", 20, 60), word("Hi", 360, 120), word("Delivered", 300, 180)],
      400,
    );
    expect(assignSpeakers(bubbles)).toEqual([
      { speaker: "them", text: "Hello" },
      { speaker: "me", text: "Hi" },
    ]);
    expect(assignSpeakers(bubbles, "left").map((m) => m.speaker)).toEqual(["me", "them"]);
  });

  it("starts a new day when the clock runs backwards", () => {
    const at = (clock: number) => ({ lines: [], side: "left" as const, text: "x", clock });
    expect(assignSpeakers([at(1430), at(10)]).map((m) => m.time)).toEqual([1430, 1450]);
  });
});

describe("image limits", () => {
  const image = (type = "image/png", size = 1000) => ({ name: "shot", type, size });
  it("accepts up to ten PNG or JPEG files", () => {
    expect(checkImages([image(), image("image/jpeg")])).toBeNull();
    expect(checkImages(Array.from({ length: 11 }, () => image()))).toMatch(/Up to 10/);
    expect(checkImages([image("image/gif")])).toMatch(/PNG or JPEG/);
    expect(checkImages([image("image/png", 3e7)])).toMatch(/20 MB/);
    expect(checkImages([])).toMatch(/at least one/);
  });
});
