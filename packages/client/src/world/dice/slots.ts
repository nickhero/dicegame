import * as THREE from 'three';
import { lying } from './faces';

export const DIE = 0.62;
/** How the board is usually seen; towers turn their corner to it, so every die shows two sides and its top. */
export const VIEW_YAW = 0.3;
const SIDE = 0.42;

export interface Pose {
  p: THREE.Vector3;
  q: THREE.Quaternion;
}

/** Dice shrink on crowded boards, so towers do not hide each other. 1 where the lands are wide. */
export function crowdSize(seats: readonly { x: number; z: number }[]): number {
  if (seats.length < 2) return 1;
  const near = seats
    .map((a) => Math.min(...seats.map((b) => (a === b ? 99 : Math.hypot(a.x - b.x, a.z - b.z)))))
    .sort((a, b) => a - b);
  return Math.max(0.74, Math.min(1, near[Math.floor(near.length * 0.4)] / 2.3));
}

/** 0..1, the same for the same numbers. */
export const chance = (a: number, b: number, c = 0): number => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Up to four dice are one tower in the middle, more are two side by side. */
export const splitOf = (count: number): number => (count > 4 ? 1 : 0);

/** Where die `i` stands, relative to the seat. `split` 0..1 moves the two towers apart. */
export function slotOf(i: number, split: number): [number, number, number] {
  const side = (i < 4 ? -SIDE : SIDE) * split;
  return [side * Math.cos(VIEW_YAW), (i % 4) * DIE, -side * Math.sin(VIEW_YAW)];
}

/** Heavy faces make noise in a small picture: towers show the sides with few pips. */
const TOPS = [1, 6, 3, 2, 5, 4, 1, 3];

/** The place and the turn of a resting die, relative to the seat; stacked by hand, so never quite straight. */
export function restPose(
  id: number,
  i: number,
  split: number,
  out: Pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() },
): Pose {
  const [x, y, z] = slotOf(i, split),
    r = (k: number) => chance(id + 1, i + 1, k) - 0.5;
  out.p.set(x + r(1) * 0.05, y + DIE / 2, z + r(2) * 0.05);
  out.q.copy(
    lying(
      TOPS[Math.floor(chance(id, i, 3) * TOPS.length)],
      VIEW_YAW + Math.PI / 4 + r(4) * 0.17 + Math.floor(chance(id, i, 5) * 4) * (Math.PI / 2),
    ),
  );
  return out;
}
