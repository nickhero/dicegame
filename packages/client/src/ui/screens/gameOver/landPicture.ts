import { playerCss, rampCss } from '../../../world/core/ramps';
import { cssUrl, picture } from '../../kit/paint';

/** The colours of some players are hard to tell apart for some people, so every one is woven differently as well. */
const WEAVES: readonly ((x: number, y: number) => boolean)[] = [
  () => false,
  (x, y) => (x + y) % 5 === 0,
  (_, y) => y % 4 === 1,
  (x, y) => x % 5 === 1 && y % 4 === 1,
  (x, y) => (x - y + 5000) % 5 === 0,
  (x) => x % 4 === 1,
  (x, y) => (x + y) % 2 === 0 && y % 3 === 0,
  (x, y) => x % 6 === 0 || y % 6 === 0,
];

/** Which moment stands at a column, and the other way round. */
export const momentAt = (share: number, moments: number): number =>
  Math.max(0, Math.min(moments - 1, Math.round(share * (moments - 1))));

/** Upper edge and height of every player's band at one moment, first player on top. */
export function bandsOf(counts: readonly number[], height: number): { top: number; size: number }[] {
  const total = counts.reduce((n, c) => n + c, 0) || 1;
  let sum = 0;
  return counts.map((c) => {
    const top = Math.round((sum / total) * height);
    sum += c;
    return { top, size: Math.round((sum / total) * height) - top };
  });
}

/** The land of all players over time as bands of cloth, one above the other. */
export function landPicture(counts: readonly (readonly number[])[], w: number, h: number, plain = false): string {
  return cssUrl(
    picture(w, h, (b) => {
      for (let x = 0; x < w; x++)
        bandsOf(counts[momentAt(w > 1 ? x / (w - 1) : 0, counts.length)], h).forEach(({ top, size }, p) => {
          if (!size) return;
          const weave = plain ? WEAVES[0] : WEAVES[p % WEAVES.length],
            last = top + size >= h;
          b.rect(x, top, 1, size, playerCss(p, 4));
          for (let y = top; y < top + size; y++) if (weave(x, y)) b.px(x, y, playerCss(p, 3));
          if (size > 3) b.px(x, top, playerCss(p, 6));
          if (size > 1 && !last) b.px(x, top + size - 1, rampCss('ink', 0));
        });
    }),
  );
}
