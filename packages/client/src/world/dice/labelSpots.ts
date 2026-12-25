import { DIE } from './slots';

export interface Standing {
  x: number;
  y: number;
  z: number;
  dice: number;
  crowned: boolean;
  /** size of its dice, 1 = `DIE` */ size?: number;
}
export interface View {
  yaw: number;
  pitch: number;
  /** world units per picture pixel */ unit: number;
  /** half of a label, in pixels */ half: { readonly w: number; readonly h: number };
}

interface Box {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
const shared = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0)) * Math.max(0, Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0));

/**
 * Where the number of each tower goes, in pixels from the foot of the tower: in front of the foot if that is free,
 * otherwise beside it or above. A number must never lie on somebody else's dice, nor on what else is in the way (`others`).
 */
export function labelSpots(
  towers: readonly Standing[],
  view: View,
  others: readonly Standing[] = [],
): { dx: number; dy: number }[] {
  const c = Math.cos(view.yaw),
    s = Math.sin(view.yaw),
    cp = Math.cos(view.pitch),
    sp = Math.sin(view.pitch),
    px = view.unit,
    { w: halfW, h: halfH } = view.half;
  const all = [...towers, ...others],
    seen = all.map((t) => {
      const k = t.size ?? 1,
        wide = (t.dice > 4 ? 0.84 : 0.44) * k,
        u = t.x * c - t.z * s,
        near = t.x * s + t.z * c,
        v = t.y * cp - near * sp,
        top = k * (Math.min(4, t.dice) * DIE * cp + 0.44 * sp + (t.crowned ? 0.45 : 0));
      return { u, v, near, wide, top, box: { u0: u - wide, u1: u + wide, v0: v - 0.44 * sp * k, v1: v + top } };
    });
  const placed: Box[] = [];
  return towers.map((t, i) => {
    if (!t.dice) return { dx: 0, dy: 0 };
    const me = seen[i],
      foot = -0.44 * sp * (t.size ?? 1) - (halfH + 1) * px,
      beside = me.wide + (halfW + 1) * px;
    const tries: [number, number][] = [
      [0, foot],
      [-0.5 * me.wide, foot],
      [0.5 * me.wide, foot],
      [-beside, 0],
      [beside, 0],
      [0, foot - 0.3],
      [0, me.top + halfH * px],
      [-beside, 0.5 * me.top],
      [beside, 0.5 * me.top],
    ];
    let best = tries[0],
      least = 1e9;
    for (const [k, at] of tries.entries()) {
      const b: Box = {
        u0: me.u + at[0] - halfW * px,
        u1: me.u + at[0] + halfW * px,
        v0: me.v + at[1] - halfH * px,
        v1: me.v + at[1] + halfH * px,
      };
      let bad = k * 0.012;
      for (let j = 0; j < seen.length; j++)
        if (j !== i && all[j].dice) bad += shared(b, seen[j].box) * (seen[j].near > me.near ? 2 : 1);
      for (const p of placed) bad += shared(b, p) * 2;
      if (bad < least) {
        least = bad;
        best = at;
      }
    }
    placed.push({
      u0: me.u + best[0] - halfW * px,
      u1: me.u + best[0] + halfW * px,
      v0: me.v + best[1] - halfH * px,
      v1: me.v + best[1] + halfH * px,
    });
    return { dx: Math.round(best[0] / px), dy: Math.round(best[1] / px) };
  });
}
