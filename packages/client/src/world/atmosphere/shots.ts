import type { Inset, Shot } from '../core/camera';
import type { WorldLayout } from '../core/layout';
import { PITCH, YAW } from '../core/view';

/** Framing as plain arithmetic: which picture shows what. Angles in radians, lengths in units. */

/** A narrow window may look from higher above: that fills its height and hides less behind the towers. */
const MAX_PITCH = 1.1;
/** Top of the trees above the water, and of a full tower above its ground. */
const LAND_TOP = 0.7;
const TOWER = 1.7;
/** Nearer than this a single territory no longer fits. */
export const MIN_HEIGHT = 6;

/** How a board is looked at. */
export interface Lens {
  yaw: number;
  pitch: number;
  /** Things stand up from the ground and need room above it. */
  relief: boolean;
}
export const TILTED: Lens = { yaw: YAW, pitch: PITCH, relief: true };
export const FROM_ABOVE: Lens = { yaw: 0, pitch: Math.PI / 2, relief: false };

export interface Point {
  x: number;
  y: number;
  z: number;
}
export type FullShot = Required<Shot>;
/** Height of the ground at a point. */
export type GroundHeight = (x: number, z: number) => number;
export const FLAT: GroundHeight = () => 0.3;

/** The outline of the land and the towers on it: everything a picture of the board has to contain. */
export function boardPoints(layout: WorldLayout, heightAt: GroundHeight = FLAT, relief = true): Point[] {
  const { cols, rows, width, depth, ids, coast } = layout,
    out: Point[] = [];
  for (let j = 0; j < rows; j += 2)
    for (let i = 0; i < cols; i += 2) {
      const k = j * cols + i;
      if (ids[k] < 0 || coast[k] > 0.3) continue;
      const x = ((i + 0.5) / cols) * width - width / 2,
        z = ((j + 0.5) / rows) * depth - depth / 2;
      out.push({ x, y: 0, z });
      if (relief) out.push({ x, y: LAND_TOP, z });
    }
  if (!relief) return out;
  for (const s of layout.seats) {
    const y = heightAt(s.x, s.z) + TOWER;
    out.push({ x: s.x - 0.75, y, z: s.z }, { x: s.x + 0.75, y, z: s.z });
  }
  return out;
}

/** The smallest picture that shows all points inside the free part of the window. */
export function fitPoints(
  points: readonly Point[],
  yaw: number,
  pitch: number,
  inset: Inset,
  aspect: number,
  margin: number,
): FullShot {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  let u0 = 1e9,
    u1 = -1e9,
    v0 = 1e9,
    v1 = -1e9;
  for (const { x, y, z } of points) {
    const u = x * c - z * s,
      v = y * cp - (x * s + z * c) * sp;
    if (u < u0) u0 = u;
    if (u > u1) u1 = u;
    if (v < v0) v0 = v;
    if (v > v1) v1 = v;
  }
  const freeW = Math.max(0.2, 1 - inset.left - inset.right),
    freeH = Math.max(0.2, 1 - inset.top - inset.bottom);
  const u = (u0 + u1) / 2,
    w = -(v0 + v1) / 2 / sp;
  return {
    x: u * c + w * s,
    y: 0,
    z: -u * s + w * c,
    yaw,
    pitch,
    height: Math.max((v1 - v0) / freeH, (u1 - u0) / freeW / aspect) * margin,
  };
}

/** The whole board, as large as the free part of the window allows. */
export function fitBoard(
  points: readonly Point[],
  inset: Inset,
  aspect: number,
  yaw = YAW,
  pitch = PITCH,
  margin = 1.04,
): FullShot {
  if (pitch > MAX_PITCH) return fitPoints(points, yaw, pitch, inset, aspect, margin);
  let best = fitPoints(points, yaw, pitch, inset, aspect, margin);
  for (let p = pitch + 0.03; p <= pitch + MAX_PITCH - PITCH; p += 0.03) {
    const next = fitPoints(points, yaw, p, inset, aspect, margin);
    if (next.height > best.height * 1.0001) break;
    best = next;
  }
  return best;
}

/** Ground point (y = 0) under a point of the picture (0..1 from the left and from the top). */
export function groundAt(
  shot: FullShot,
  inset: Inset,
  aspect: number,
  px: number,
  py: number,
): { x: number; z: number } {
  const u = (px * 2 - 1 + inset.right - inset.left) * (shot.height / 2) * aspect,
    v = (1 - py * 2 + inset.top - inset.bottom) * (shot.height / 2);
  const c = Math.cos(shot.yaw),
    s = Math.sin(shot.yaw),
    w = -v / Math.sin(shot.pitch);
  return { x: shot.x + u * c + w * s, z: shot.z - u * s + w * c };
}

/** What the player made of the overview: `zoom` 1 = all land, 2 = twice as near. */
export interface PlayerView {
  x: number;
  z: number;
  zoom: number;
}

/** During a match every field is shown four times as large as on the whole map, unless fewer than `FEW` lands would be left in the picture. */
const NEAR = 2,
  FEW = 7;
export const nearZoom = (lands: number): number => Math.max(1, Math.min(NEAR, Math.sqrt(lands / FEW)));

export const maxZoom = (home: FullShot): number => Math.max(1, home.height / MIN_HEIGHT);

/** Nearer or farther with the ground point `at` staying where it is on the screen. */
export function zoomAt(view: PlayerView, zoom: number, at: { x: number; z: number }, home: FullShot): PlayerView {
  const next = Math.max(1, Math.min(maxZoom(home), zoom)),
    k = view.zoom / next;
  return { x: at.x + (view.x - at.x) * k, z: at.z + (view.z - at.z) * k, zoom: next };
}

/** Keeps land in the picture. `soft` lets the edge give way like rubber while the hand still pulls. */
export function limitView(view: PlayerView, home: FullShot, aspect: number, soft = 0): PlayerView {
  const c = Math.cos(home.yaw),
    s = Math.sin(home.yaw),
    dx = view.x - home.x,
    dz = view.z - home.z;
  const reach = (1 - 1 / view.zoom) * 0.5 + 0.08,
    maxU = home.height * aspect * reach,
    maxW = (home.height / Math.sin(home.pitch)) * reach;
  const hold = (v: number, m: number) => {
    const over = Math.abs(v) - m;
    return over > 0 ? Math.sign(v) * (m + over * soft) : v;
  };
  const u = hold(dx * c - dz * s, maxU),
    w = hold(dx * s + dz * c, maxW);
  return { x: home.x + u * c + w * s, z: home.z - u * s + w * c, zoom: view.zoom };
}

/** Half the size of the ground a view shows. */
export const spanOf = (home: FullShot, zoom: number, inset: Inset, aspect: number): { u: number; w: number } => ({
  u: (home.height / zoom / 2) * aspect * (1 - inset.left - inset.right),
  w: (home.height / zoom / 2 / Math.sin(home.pitch)) * (1 - inset.top - inset.bottom),
});
type Spot = { x: number; z: number };
/** The middle of the picture that holds the most of these places, and of all others as many as it can besides: land is seen, not open sea. */
export function amidst(places: readonly Spot[], others: readonly Spot[], span: { u: number; w: number }): Spot {
  const all = [...places, ...others],
    range = (k: 'x' | 'z') => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))],
    [x0, x1] = range('x'),
    [z0, z1] = range('z');
  let best = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 },
    most = -1;
  for (let x = x0; x <= x1; x += 0.5)
    for (let z = z0; z <= z1; z += 0.5) {
      let worth = 0;
      const count = (list: readonly Spot[], each: number) => {
        for (const p of list) {
          const u = Math.abs(p.x - x) / span.u,
            w = Math.abs(p.z - z) / span.w;
          // the nearer to the middle, the better
          if (u < 0.88 && w < 0.88) worth += each * (1 - 0.1 * (u * u + w * w));
        }
      };
      count(places, 1);
      count(others, 0.2);
      if (worth > most) {
        most = worth;
        best = { x, z };
      }
    }
  return best;
}
/** The shortest way to move a picture until it holds these places, `air` units from its edge. If they do not fit, their middle counts. */
export function reach(at: Spot, places: readonly Spot[], span: { u: number; w: number }, air: number): Spot {
  const along = (k: 'x' | 'z', half: number) => {
    const all = places.map((p) => p[k]),
      lo = Math.max(...all) + air - half,
      hi = Math.min(...all) - air + half;
    return lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, at[k]));
  };
  return places.length ? { x: along('x', span.u), z: along('z', span.w) } : at;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** A curve through three pictures: leaves `a`, is drawn towards `b`, arrives at `c`. */
export function curve(a: FullShot, b: FullShot, c: FullShot, t: number): FullShot {
  const f = (k: keyof FullShot) => mix(mix(a[k], b[k], t), mix(b[k], c[k], t), t);
  const h = mix(mix(Math.log(a.height), Math.log(b.height), t), mix(Math.log(b.height), Math.log(c.height), t), t);
  return { x: f('x'), y: f('y'), z: f('z'), yaw: f('yaw'), pitch: f('pitch'), height: Math.exp(h) };
}
/** 0..1 with rest at both ends, also in its acceleration. */
export const glide = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
