export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Spot {
  x: number;
  y: number;
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(Math.max(min, max), v));
/** Inside the free area, as near as possible to where it should be. */
export const keepInside = (at: Spot, size: Size, free: Box): Spot => ({
  x: clamp(at.x, free.left, free.right - size.w),
  y: clamp(at.y, free.top, free.bottom - size.h),
});

/** Around a point, best first: right, left, then the corners, above and below. */
const AROUND = [
  [1, 0],
  [-1, 0],
  [1, 0.8],
  [-1, 0.8],
  [1, -0.8],
  [-1, -0.8],
  [0, -1],
  [0, 1],
] as const;

/**
 * Where a card goes that belongs to a point on the board, as the distance of its corner from the point: beside it,
 * inside the free area, and over as few of the other points as possible.
 */
export function besidePoint(at: Spot, size: Size, gap: number, free: Box, avoid: readonly Spot[] = []): Spot {
  let best: Spot = { x: gap, y: -size.h / 2 },
    cost = Infinity;
  for (const [sx, sy] of AROUND) {
    const wish = {
        x: at.x + sx * (gap + size.w / 2) - size.w / 2,
        y: at.y + sy * (sx ? size.h / 2 : gap * 2 + size.h / 2) - size.h / 2,
      },
      p = keepInside(wish, size, free);
    const over = (q: Spot, margin: number) =>
      q.x > p.x - margin && q.x < p.x + size.w + margin && q.y > p.y - margin && q.y < p.y + size.h + margin;
    const c =
      avoid.filter((q) => over(q, gap / 3)).length * 100 +
      (over(at, 0) ? 250 : 0) +
      Math.hypot(p.x - wish.x, p.y - wish.y) / 4;
    if (c < cost - 1) {
      cost = c;
      best = { x: p.x - at.x, y: p.y - at.y };
    }
  }
  return best;
}
