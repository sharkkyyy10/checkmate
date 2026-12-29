// Draws the social card. Run `npm run og` after changing the wording; the PNG is committed.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";

const font = (path: string, name: string) =>
  GlobalFonts.registerFromPath(
    fileURLToPath(new URL(`../node_modules/@fontsource/${path}`, import.meta.url)),
    name,
  );
font("playfair-display/files/playfair-display-latin-600-normal.woff2", "Display");
font("inter/files/inter-latin-500-normal.woff2", "UI");

const canvas = createCanvas(1200, 630);
const g = canvas.getContext("2d");
g.fillStyle = "#FAFAF7";
g.fillRect(0, 0, 1200, 630);
const cell = 105;
for (let row = 0; row < 6; row++)
  for (let col = 0; col < 4; col++) {
    g.fillStyle = (row + col) % 2 ? "#111111" : "#ECEBE4";
    g.fillRect(780 + col * cell, row * cell, cell, cell);
  }
const at = (col: number, row: number) => [780 + (col + 0.5) * cell, (row + 0.5) * cell] as const;
const line = (points: Array<readonly [number, number]>, colour: string, width: number) => {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.lineJoin = "round";
  g.beginPath();
  points.forEach(([x, y], i) => {
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  g.stroke();
  for (const [x, y] of points) {
    g.fillStyle = colour;
    g.beginPath();
    g.arc(x, y, width * 1.7, 0, Math.PI * 2);
    g.fill();
  }
};
line([at(0, 3), at(1, 4), at(2, 5)], "#C2410C", 9);
line([at(0, 3), at(1, 2), at(2, 1), at(3, 0)], "#0F9D76", 14);
g.fillStyle = "#111111";
g.font = "600 92px Display";
g.fillText("Checkmate", 72, 220);
g.font = "600 46px Display";
g.fillText("See three moves ahead", 72, 318);
g.fillText("in a hard conversation.", 72, 378);
g.font = "500 26px UI";
g.fillText("Runs on your device. No account.", 72, 540);
writeFileSync(fileURLToPath(new URL("../public/og.png", import.meta.url)), await canvas.encode("png"));
