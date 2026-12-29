// Draws six chat screenshots, so the OCR test always sees the same pixels.
import { fileURLToPath } from "node:url";
import { type Canvas, createCanvas, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";
import type { Lang, Speaker } from "../src/engine/types.ts";

for (const weight of [400, 600])
  GlobalFonts.registerFromPath(
    fileURLToPath(
      new URL(`../node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff2`, import.meta.url),
    ),
    `Chat${weight}`,
  );

interface Theme {
  page: string;
  mine: string;
  myInk: string;
  theirs: string;
  theirInk: string;
  muted: string;
}
const THEMES = {
  blue: {
    page: "#ffffff",
    mine: "#0a7cff",
    myInk: "#ffffff",
    theirs: "#e9e9eb",
    theirInk: "#000000",
    muted: "#8a8a8e",
  },
  green: {
    page: "#efe7de",
    mine: "#d9fdd3",
    myInk: "#111b21",
    theirs: "#ffffff",
    theirInk: "#111b21",
    muted: "#667781",
  },
  dark: {
    page: "#0b141a",
    mine: "#005c4b",
    myInk: "#e9edef",
    theirs: "#202c33",
    theirInk: "#e9edef",
    muted: "#8696a0",
  },
  violet: {
    page: "#ffffff",
    mine: "#7b3ff2",
    myInk: "#ffffff",
    theirs: "#f0f0f0",
    theirInk: "#050505",
    muted: "#65676b",
  },
} satisfies Record<string, Theme>;

export interface Screenshot {
  readonly name: string;
  readonly lang: Lang;
  readonly theme: keyof typeof THEMES;
  readonly width: number;
  readonly font: number;
  readonly clocks?: boolean;
  readonly avatars?: boolean;
  readonly header?: string;
  readonly messages: ReadonlyArray<readonly [speaker: Speaker, text: string, clock?: string]>;
}

export const SCREENSHOTS: readonly Screenshot[] = [
  {
    name: "blue-short",
    lang: "en",
    theme: "blue",
    width: 780,
    font: 32,
    header: "Today 9:41",
    messages: [
      ["them", "Are you coming tonight?"],
      ["me", "Not tonight, sorry"],
      ["them", "You said that last week"],
      ["them", "And the week before"],
      ["me", "I know. Work is a lot right now and I should have told you earlier."],
      ["them", "Ok"],
    ],
  },
  {
    name: "green-clocks",
    lang: "en",
    theme: "green",
    width: 720,
    font: 30,
    clocks: true,
    messages: [
      ["me", "Hello, did you get the photos of the flat?", "09:12"],
      ["them", "Yes, but I still need to check the inventory before I return the deposit.", "09:40"],
      ["me", "When can you do that?", "09:41"],
      ["them", "Friday at 14:30", "10:05"],
      ["me", "Great, thank you", "10:06"],
    ],
  },
  {
    name: "dark-mode",
    lang: "en",
    theme: "dark",
    width: 750,
    font: 31,
    clocks: true,
    messages: [
      ["them", "The invoice is wrong again", "18:02"],
      ["me", "Which line do you mean?", "18:03"],
      ["them", "Line four. We agreed on 450 euros, not 540 euros.", "18:07"],
      ["me", "You are right, that was my mistake. I will send a new one tomorrow morning.", "18:15"],
    ],
  },
  {
    name: "french-accents",
    lang: "fr",
    theme: "blue",
    width: 800,
    font: 33,
    header: "Aujourd'hui 14:05",
    messages: [
      ["me", "Bonjour, avez-vous reçu ma demande de remboursement ?"],
      ["them", "Oui, elle est en cours de traitement."],
      ["me", "Merci. Quand est-ce que ce sera réglé ?"],
      ["them", "D'ici la fin du mois, désolé pour le délai."],
      ["me", "D'accord"],
    ],
  },
  {
    name: "avatars-long",
    lang: "en",
    theme: "violet",
    width: 760,
    font: 30,
    avatars: true,
    messages: [
      [
        "them",
        "I feel like you never listen when I talk about the wedding, and it makes me want to stop planning.",
      ],
      ["me", "That was not my intention at all. Can we sit down on Sunday and go through the list together?"],
      ["them", "Fine"],
      ["them", "Bring the budget"],
      ["me", "Yes"],
    ],
  },
  {
    name: "small-screen",
    lang: "en",
    theme: "green",
    width: 540,
    font: 23,
    clocks: true,
    messages: [
      ["them", "Can you lend me 200 pounds until March?", "21:15"],
      ["me", "I can't this time, money is tight", "21:20"],
      ["me", "I can help you with the form though", "21:21"],
      ["them", "Thanks, that would help", "21:22"],
    ],
  },
];

function wrap(g: SKRSContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

export function draw(shot: Screenshot): Canvas {
  const { width, font } = shot;
  const theme: Theme = THEMES[shot.theme];
  const pad = Math.round(font * 0.7);
  const pitch = Math.round(font * 1.32);
  const margin = Math.round(width * 0.03);
  const inset = shot.avatars ? Math.round(font * 2) : 0;
  const measure = createCanvas(8, 8).getContext("2d");
  measure.font = `${font}px Chat400`;
  const boxes = shot.messages.map(([speaker, text, clock]) => {
    const lines = wrap(measure, text, width * 0.62);
    const clockRow = shot.clocks && clock ? Math.round(font * 0.9) : 0;
    const inner = Math.max(...lines.map((l) => measure.measureText(l).width), clockRow ? font * 3 : 0);
    return {
      speaker,
      lines,
      clock,
      clockRow,
      w: inner + 2 * pad,
      h: lines.length * pitch + clockRow + 2 * pad * 0.8,
    };
  });
  const top = shot.header ? font * 3 : font;
  const gap = Math.round(font * 0.45);
  const canvas = createCanvas(width, Math.round(top + boxes.reduce((sum, b) => sum + b.h + gap, 0) + font));
  const g = canvas.getContext("2d");
  g.fillStyle = theme.page;
  g.fillRect(0, 0, width, canvas.height);
  g.textBaseline = "alphabetic";
  if (shot.header) {
    g.font = `${Math.round(font * 0.75)}px Chat600`;
    g.fillStyle = theme.muted;
    g.fillText(shot.header, (width - g.measureText(shot.header).width) / 2, font * 1.6);
  }
  let y = top;
  for (const { speaker, lines, clock, clockRow, w, h } of boxes) {
    const mine = speaker === "me";
    const x = mine ? width - margin - w : margin + inset;
    if (!mine && inset) {
      g.fillStyle = "#c9b8a8";
      g.beginPath();
      g.arc(margin + inset * 0.4, y + h - inset * 0.4, inset * 0.36, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = mine ? theme.mine : theme.theirs;
    g.beginPath();
    g.roundRect(x, y, w, h, font * 0.6);
    g.fill();
    g.fillStyle = mine ? theme.myInk : theme.theirInk;
    g.font = `${font}px Chat400`;
    lines.forEach((line, i) => {
      g.fillText(line, x + pad, y + pad * 0.8 + font * 0.95 + i * pitch);
    });
    if (clockRow && clock) {
      g.font = `${Math.round(font * 0.68)}px Chat400`;
      g.fillStyle = theme.muted;
      g.fillText(clock, x + w - pad - g.measureText(clock).width, y + h - pad * 0.7);
    }
    y += h + gap;
  }
  return canvas;
}
