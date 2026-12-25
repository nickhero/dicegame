import type { Inset, Shot } from '../core/camera';
import type { WorldLayout } from '../core/layout';

/** Framing as plain arithmetic: which picture shows what. Angles in radians, lengths in units. */

/** Turned only a little, so the long side of the map lies along the window and the land fills it. */
export const YAW = 0.3;
export const PITCH = 0.72;
/** A narrow window may look from higher above: that fills its height and hides less behind the towers. */
const MAX_PITCH = 0.9;
/** Top of trees and roofs above the water, and of a full tower above its ground. */
const LAND_TOP = 1.4;
const TOWER = 3.1;
/** Nearer than this a single territory no longer fits. */
export const MIN_HEIGHT = 6;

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
export function boardPoints(layout: WorldLayout, heightAt: GroundHeight = FLAT): Point[] {
  const { cols, rows, width, depth, ids, coast } = layout,
    out: Point[] = [];
  for (let j = 0; j < rows; j += 2)
    for (let i = 0; i < cols; i += 2) {
      const k = j * cols + i;
      if (ids[k] < 0 || coast[k] > 0.3) continue;
      const x = ((i + 0.5) / cols) * width - width / 2,
        z = ((j + 0.5) / rows) * depth - depth / 2;
      out.push({ x, y: 0, z }, { x, y: LAND_TOP, z });
    }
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
  let best = fitPoints(points, yaw, pitch, inset, aspect, margin);
  for (let p = pitch + 0.03; p <= pitch + MAX_PITCH - PITCH; p += 0.03) {
    const next = fitPoints(points, yaw, p, inset, aspect, margin);
    if (next.height > best.height * 1.0001) break;
    best = next;
  }
  return best;
}

/** Close to a fight: both towers, the front between them and some air for flying dice. */
export function battleShot(
  layout: WorldLayout,
  from: number,
  to: number,
  inset: Inset,
  aspect: number,
  heightAt: GroundHeight = FLAT,
): FullShot {
  const a = layout.seats[from],
    b = layout.seats[to],
    f = layout.front(from, to),
    pts: Point[] = [];
  for (const p of [a, b, f])
    for (const [dx, dz] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const y = heightAt(p.x, p.z);
      pts.push(
        { x: p.x + dx, y, z: p.z + dz },
        { x: p.x + dx * 0.8, y: y + (p === f ? 1.3 : TOWER), z: p.z + dz * 0.8 },
      );
    }
  // turn a little so that the two stand side by side
  const axis = Math.atan2(-(b.z - a.z), b.x - a.x),
    side = Math.atan(Math.tan(axis - YAW));
  const shot = fitPoints(pts, YAW + Math.max(-0.24, Math.min(0.24, side * 0.35)), 0.62, inset, aspect, 1.12);
  return { ...shot, height: Math.max(shot.height, 7.5) };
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
