/** The letters of the logo as pixel shapes: Jacquard 24, set at a whole multiple of its own grid. */
export interface Letter {
  x: number;
  width: number;
  height: number;
  on: Uint8Array;
}
export interface Lettering {
  letters: Letter[];
  width: number;
  height: number;
  /** Middle of the "i" and the row above its stem, where the die sits. */ dot: { x: number; y: number };
}

/** Units of the font in one em; at this many pixels its smallest detail is one pixel. */
const GRID = 43;

export function setLetters(text: string, k: number): Lettering | null {
  const c = document.createElement('canvas'),
    g = c.getContext?.('2d', { willReadFrequently: true });
  if (!g) return null;
  const font = `400 ${GRID * k}px "Jacquard 24"`,
    height = 34 * k,
    base = 27 * k;
  g.font = font;
  let x = 0;
  const letters: Letter[] = [],
    dot = { x: 0, y: 0 };
  for (const ch of text) {
    const advance = Math.round(g.measureText(ch).width / k) * k,
      pad = 2 * k,
      width = advance + pad * 2;
    c.width = width;
    c.height = height;
    g.font = font;
    g.fillText(ch, pad, base);
    const data = g.getImageData(0, 0, width, height).data,
      on = new Uint8Array(width * height);
    for (let i = 0; i < on.length; i++) on[i] = data[i * 4 + 3] > 127 ? 1 : 0;
    if (ch === 'i') dot.y = cutDot(on, width, height);
    if (ch === 'i') dot.x = x + Math.round(advance / 2);
    letters.push({ x: x - pad, width, height, on });
    x += advance;
  }
  return { letters, width: x, height, dot };
}

/** Takes the dot off the i and tells where the stem begins. */
function cutDot(on: Uint8Array, w: number, h: number): number {
  const filled = (y: number) => on.subarray(y * w, (y + 1) * w).some(Boolean);
  let y = 0;
  while (y < h && !filled(y)) y++;
  const top = y;
  while (y < h && filled(y)) y++;
  const gap = y;
  while (y < h && !filled(y)) y++;
  if (y === h) return top;
  on.fill(0, 0, gap * w);
  return y;
}
