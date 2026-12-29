/** The most common brightness in the 3 × 3 cells around each cell: text never fills most of such a window. */
function backgrounds(luma: Uint8Array, width: number, cell: number, columns: number, rows: number) {
  const bins = 64;
  const counts = new Uint32Array(columns * rows * bins);
  luma.forEach((value, i) => {
    const column = Math.floor((i % width) / cell);
    const row = Math.floor(i / width / cell);
    const at = (row * columns + column) * bins + (value >> 2);
    counts[at] = (counts[at] ?? 0) + 1;
  });
  const out = new Uint8Array(columns * rows);
  const window = new Uint32Array(bins);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      window.fill(0);
      for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++)
        for (let c = Math.max(0, column - 1); c <= Math.min(columns - 1, column + 1); c++) {
          // The cell itself counts most, so a cell inside a thin bubble keeps that bubble's colour.
          const weight = r === row && c === column ? 4 : 1;
          const from = (r * columns + c) * bins;
          for (let b = 0; b < bins; b++) window[b] = (window[b] ?? 0) + weight * (counts[from + b] ?? 0);
        }
      let best = 0;
      window.forEach((n, b) => {
        if (n > (window[best] ?? 0)) best = b;
      });
      out[row * columns + column] = best * 4 + 2;
    }
  return out;
}

/** Erases connected dark shapes too large to be letters: bubble outlines, avatars and pictures. */
function eraseLargeShapes(ink: Uint8Array, width: number, height: number, limit: number): void {
  const seen = new Uint8Array(ink.length);
  const stack: number[] = [];
  for (let start = 0; start < ink.length; start++) {
    if (seen[start] || (ink[start] ?? 0) < 40) continue;
    const shape: number[] = [];
    let [left, right, top, bottom] = [width, 0, height, 0];
    seen[start] = 1;
    stack.push(start);
    for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
      shape.push(i);
      const x = i % width;
      const y = Math.floor(i / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= ink.length || seen[next] || (ink[next] ?? 0) < 40) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (bottom - top > limit || right - left > 2 * limit) for (const i of shape) ink[i] = 0;
  }
}

/**
 * Rewrites an RGBA picture as dark text on white. Each pixel is compared with the background around it, so
 * white-on-blue and dark-mode bubbles become as readable as black-on-white ones.
 */
export function flatten(pixels: Uint8ClampedArray, width: number, height: number, cell = 24): void {
  const luma = new Uint8Array(width * height);
  for (let i = 0; i < luma.length; i++) {
    const [r = 0, g = 0, b = 0] = [pixels[4 * i], pixels[4 * i + 1], pixels[4 * i + 2]];
    luma[i] = (r * 77 + g * 150 + b * 29) >> 8;
  }
  const columns = Math.ceil(width / cell);
  const background = backgrounds(luma, width, cell, columns, Math.ceil(height / cell));
  const ink = luma.map((value, i) => {
    const at = Math.floor(i / width / cell) * columns + Math.floor((i % width) / cell);
    return Math.min(255, Math.abs(value - (background[at] ?? 255)) * 1.6);
  });
  eraseLargeShapes(ink, width, height, Math.max(60, width * 0.055));
  ink.forEach((value, i) => {
    pixels.fill(255 - value, 4 * i, 4 * i + 3);
    pixels[4 * i + 3] = 255;
  });
}
