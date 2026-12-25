import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SeededRandom, generateMap, type MapShape } from '@dicewars/shared';
import { WorldLayout } from '../../src/world/core/layout';
import { CameraRig, type Inset, type Shot } from '../../src/world/core/camera';
import {
  MIN_HEIGHT,
  battleShot,
  boardPoints,
  curve,
  fitBoard,
  glide,
  groundAt,
  limitView,
  maxZoom,
  zoomAt,
} from '../../src/world/atmosphere/shots';

const SHAPES: MapShape[] = ['rectangle', 'diamond', 'ring', 'continent', 'islands'];
const OPEN: Inset = { left: 0, top: 0, right: 0, bottom: 0 },
  HUD: Inset = { left: 0.04, top: 0.09, right: 0.22, bottom: 0.12 };
const layouts = new Map<string, WorldLayout>();
const layoutOf = (shape: MapShape, grid: 'square' | 'hex' = 'square'): WorldLayout => {
  const key = shape + grid;
  let l = layouts.get(key);
  if (!l) layouts.set(key, (l = new WorldLayout(generateMap(28, new SeededRandom(7), grid, shape).territories)));
  return l;
};

/** The real camera looking at a shot. */
function look(shot: Shot, inset: Inset, aspect: number) {
  const rig = new CameraRig();
  rig.aspect = aspect;
  Object.assign(rig.inset, inset);
  rig.cut(shot);
  rig.update(0, 0, true);
  return (x: number, y: number, z: number) => {
    const v = new THREE.Vector3(x, y, z).project(rig.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  };
}

describe('overview', () => {
  for (const shape of SHAPES)
    for (const aspect of [4 / 3, 16 / 9, 21 / 9])
      for (const inset of [OPEN, HUD]) {
        it(`contains all land and is tight: ${shape} ${aspect.toFixed(2)} ${inset === HUD ? 'with interface' : 'open'}`, () => {
          const layout = layoutOf(shape, aspect > 2 ? 'hex' : 'square'),
            at = look(fitBoard(boardPoints(layout), inset, aspect), inset, aspect);
          let x0 = 1,
            x1 = 0,
            y0 = 1,
            y1 = 0;
          const see = (x: number, y: number, z: number) => {
            const p = at(x, y, z);
            x0 = Math.min(x0, p.x);
            x1 = Math.max(x1, p.x);
            y0 = Math.min(y0, p.y);
            y1 = Math.max(y1, p.y);
          };
          for (let x = -14.95; x < 15; x += 0.15)
            for (let z = -12.95; z < 13; z += 0.15) if (layout.territoryAt(x, z) >= 0) see(x, 0.6, z);
          for (const s of layout.seats) see(s.x, 3.1, s.z);
          expect(x0).toBeGreaterThanOrEqual(inset.left);
          expect(x1).toBeLessThanOrEqual(1 - inset.right);
          expect(y0).toBeGreaterThanOrEqual(inset.top);
          expect(y1).toBeLessThanOrEqual(1 - inset.bottom);
          const fillW = (x1 - x0) / (1 - inset.left - inset.right),
            fillH = (y1 - y0) / (1 - inset.top - inset.bottom);
          expect(Math.max(fillW, fillH)).toBeGreaterThan(0.88);
        });
      }
});

describe('battle', () => {
  it('shows both towers and the front, whoever fights', () => {
    for (const shape of ['rectangle', 'islands'] as const) {
      const layout = layoutOf(shape);
      for (const t of layout.territories)
        for (const n of t.neighbors.slice(0, 1)) {
          const at = look(battleShot(layout, t.id, n, HUD, 16 / 9), HUD, 16 / 9),
            f = layout.front(t.id, n);
          for (const s of [layout.seats[t.id], layout.seats[n], f])
            for (const y of [0.4, s === f ? 1 : 3]) {
              const p = at(s.x, y, s.z);
              expect(p.x).toBeGreaterThan(HUD.left);
              expect(p.x).toBeLessThan(1 - HUD.right);
              expect(p.y).toBeGreaterThan(HUD.top);
              expect(p.y).toBeLessThan(1 - HUD.bottom);
            }
        }
    }
  });
  it('leaves room for towers that stand on a hill', () => {
    const layout = layoutOf('ring'),
      hill = () => 1.4,
      t = layout.territories[0],
      n = t.neighbors[0];
    const board = look(fitBoard(boardPoints(layout, hill), OPEN, 16 / 9), OPEN, 16 / 9),
      near = look(battleShot(layout, t.id, n, OPEN, 16 / 9, hill), OPEN, 16 / 9);
    for (const s of layout.seats) expect(board(s.x, 1.4 + 2.9, s.z).y).toBeGreaterThan(0);
    for (const s of [layout.seats[t.id], layout.seats[n]]) expect(near(s.x, 1.4 + 2.9, s.z).y).toBeGreaterThan(0);
  });
  it('is much nearer than the overview', () => {
    const layout = layoutOf('continent'),
      all = fitBoard(boardPoints(layout), OPEN, 16 / 9),
      t = layout.territories[0];
    expect(battleShot(layout, t.id, t.neighbors[0], OPEN, 16 / 9).height).toBeLessThan(all.height * 0.75);
  });
});

describe('the view of the player', () => {
  const home = fitBoard(boardPoints(layoutOf('rectangle')), HUD, 16 / 9);
  const start = { x: home.x, z: home.z, zoom: 1 };
  it('zooms between the overview and a single territory', () => {
    expect(zoomAt(start, 0.2, start, home).zoom).toBe(1);
    expect(home.height / zoomAt(start, 99, start, home).zoom).toBeCloseTo(MIN_HEIGHT);
    expect(maxZoom(home)).toBeGreaterThan(2);
  });
  it('keeps the ground under the pointer while zooming', () => {
    const g = groundAt(home, HUD, 16 / 9, 0.3, 0.4),
      v = zoomAt(start, 1.8, g, home),
      p = look({ ...home, x: v.x, z: v.z, height: home.height / v.zoom }, HUD, 16 / 9)(g.x, 0, g.z);
    expect(p.x).toBeCloseTo(0.3);
    expect(p.y).toBeCloseTo(0.4);
  });
  it('does not lose the land', () => {
    const far = limitView({ x: 90, z: -70, zoom: 2 }, home, 16 / 9),
      soft = limitView({ x: 90, z: -70, zoom: 2 }, home, 16 / 9, 0.3);
    expect(Math.hypot(far.x - home.x, far.z - home.z)).toBeLessThan(home.height * 1.5);
    expect(Math.hypot(soft.x - home.x, soft.z - home.z)).toBeGreaterThan(Math.hypot(far.x - home.x, far.z - home.z));
    expect(limitView({ ...start, zoom: 2 }, home, 16 / 9)).toEqual({
      x: expect.closeTo(home.x),
      z: expect.closeTo(home.z),
      zoom: 2,
    });
  });
});

describe('movement', () => {
  it('starts and ends the curve exactly', () => {
    const a = { x: 0, y: 0, z: 9, height: 8, yaw: -0.4, pitch: 0.3 },
      b = { x: 1, y: 0, z: 4, height: 12, yaw: 0, pitch: 0.4 },
      c = { x: 2, y: 0, z: 1, height: 17, yaw: 0.3, pitch: 0.72 };
    for (const [t, want] of [
      [0, a],
      [1, c],
    ] as const)
      for (const k of Object.keys(want) as (keyof typeof want)[])
        expect(curve(a, b, c, glide(t))[k]).toBeCloseTo(want[k]);
  });
  it('never swings past its goal and never jumps in speed', () => {
    const rig = new CameraRig();
    rig.cut({ x: 0, z: 0, y: 0, height: 20, yaw: 0, pitch: 0.7 });
    rig.to({ x: 10, z: 0, height: 10 });
    let last = 0,
      speed = 0;
    for (let i = 0; i < 240; i++) {
      rig.update(1 / 60, i / 60, true);
      const v = rig.now.x - last;
      expect(rig.now.x).toBeLessThanOrEqual(10.0001);
      expect(v).toBeGreaterThanOrEqual(-1e-6);
      expect(Math.abs(v - speed)).toBeLessThan(0.2);
      last = rig.now.x;
      speed = v;
    }
    expect(rig.now.x).toBeCloseTo(10, 3);
    expect(rig.now.height).toBeCloseTo(10, 3);
  });
  it('goes on at the speed of a path that ends early', () => {
    const rig = new CameraRig();
    rig.cut({ x: 0, z: 0, height: 20 });
    for (let i = 1; i <= 10; i++) {
      rig.steer({ x: i * 0.1, z: 0 }, 1 / 60);
      rig.update(1 / 60, 0, true);
    }
    rig.to({ x: 1, z: 0 });
    rig.update(1 / 60, 0, true);
    expect(rig.now.x).toBeGreaterThan(1.05);
  });
});
