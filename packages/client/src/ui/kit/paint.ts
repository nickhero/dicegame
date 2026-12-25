/**
 * Little pictures for the interface, painted pixel by pixel when the page loads. CSS shows them enlarged by `--px`.
 * Without a canvas (unit tests) every picture is the empty string.
 */
export type Mask = readonly string[];

export interface Brush {
  readonly w: number;
  readonly h: number;
  px(x: number, y: number, color: string): void;
  rect(x: number, y: number, w: number, h: number, color: string): void;
  /** Rows of characters; the palette says which colour a character is. Others stay empty. */
  art(rows: Mask, palette: Record<string, string>, x?: number, y?: number): void;
}

export function picture(w: number, h: number, draw: (b: Brush) => void): string {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext?.('2d');
  if (!g) return '';
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    g.fillStyle = color;
    g.clearRect(x, y, rw, rh);
    g.fillRect(x, y, rw, rh);
  };
  const px = (x: number, y: number, color: string) => rect(x, y, 1, 1, color);
  draw({
    w,
    h,
    px,
    rect,
    art: (rows, palette, ox = 0, oy = 0) =>
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (palette[row[x]]) px(ox + x, oy + y, palette[row[x]]);
      }),
  });
  return canvas.toDataURL();
}
export const cssUrl = (data: string): string => (data ? `url(${data})` : 'none');

/** Always the same grain, so nothing flickers between two visits. 0..1 */
export function grain(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + 7, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(salt + 1, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** A plate with light on its upper left edges, shade on the lower right ones and a dark line around it. */
export function emboss(
  b: Brush,
  has: (x: number, y: number) => boolean,
  c: { base: string; light: string; shade: string; line?: string },
): void {
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (has(x, y))
        b.px(x, y, !has(x, y - 1) || !has(x - 1, y) ? c.light : !has(x, y + 1) || !has(x + 1, y) ? c.shade : c.base);
      else if (c.line && (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1))) b.px(x, y, c.line);
    }
}
export const inMask =
  (mask: Mask, on = '#') =>
  (x: number, y: number): boolean =>
    mask[y]?.[x] === on;

const styles = new Set<string>();
let sheet: HTMLStyleElement | null = null;
/** Adds a CSS rule once. */
export function rule(selector: string, body: () => string): void {
  if (styles.has(selector)) return;
  styles.add(selector);
  if (!sheet) {
    sheet = document.createElement('style');
    document.head.append(sheet);
  }
  sheet.append(`${selector}{${body()}}\n`);
}
