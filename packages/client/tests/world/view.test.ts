import { afterEach, describe, expect, it } from 'vitest';
import { SeededRandom, generateMap } from '@dicewars/shared';
import { Director } from '../../src/world/atmosphere/director';
import { amidst, nearZoom, reach } from '../../src/world/atmosphere/shots';
import { CameraRig } from '../../src/world/core/camera';
import { WorldLayout } from '../../src/world/core/layout';
import type { Stage } from '../../src/world/core/stage';
import { tileSeats } from '../../src/world/flat/tileShape';

const layout = new WorldLayout(generateMap(28, new SeededRandom(5), 'square', 'rectangle').territories, 1.2, tileSeats),
  W = 1600,
  H = 900;
/** The lands in the west of the map, as those of the player. */
const west = layout.seats
  .map((s, id) => ({ id, x: s.x }))
  .sort((a, b) => a.x - b.x)
  .slice(0, 5)
  .map((s) => s.id);
const east = layout.seats.reduce((best, s, id) => (s.x > layout.seats[best].x ? id : best), 0);

let open: Director[] = [];
function table(flat = true, calm = false) {
  const canvas = document.createElement('canvas'),
    rig = new CameraRig();
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: W, bottom: H, width: W, height: H }) as DOMRect;
  canvas.setPointerCapture = () => {};
  rig.aspect = W / H;
  rig.inset.left = 0.23;
  const director = new Director({ canvas, rig, options: { calm } } as unknown as Stage);
  open.push(director);
  director.overview(layout, true, () => 0, flat);
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      director.update({ dt: 1 / 60, time: i / 60 });
      rig.update(1 / 60, i / 60, calm);
    }
  };
  run(0.1);
  const press = (type: string, x: number, y: number, o: PointerEventInit = {}) =>
    canvas.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', bubbles: true, ...o }),
    );
  /** Pulls the view, and tells whether that counted as a click. */
  const drag = (dx: number, dy: number, o: PointerEventInit = {}) => {
    press('pointerdown', 900, 450, o);
    for (let i = 1; i <= 5; i++) press('pointermove', 900 + (dx * i) / 5, 450 + (dy * i) / 5, o);
    press('pointerup', 900 + dx, 450 + dy, o);
    return !director.dragged;
  };
  const inside = (id: number) => {
    const { x0, x1, z0, z1 } = director.seen,
      s = layout.seats[id];
    return s.x > x0 && s.x < x1 && s.z > z0 && s.z < z1;
  };
  return { canvas, rig, director, run, press, drag, inside, whole: rig.now.height };
}
afterEach(() => {
  open.forEach((d) => d.dispose());
  open = [];
});

describe('the view during a match', () => {
  it('shows every field four times as large, but never fewer than a handful of lands', () => {
    expect(nearZoom(28) ** 2).toBeCloseTo(4);
    expect(nearZoom(42) ** 2).toBeCloseTo(4);
    expect(nearZoom(15) ** 2).toBeCloseTo(15 / 7);
    expect(nearZoom(5)).toBe(1);
  });
  for (const flat of [true, false])
    it(`begins with the whole ${flat ? 'map' : 'land'} and comes down to the lands of the player`, async () => {
      const t = table(flat);
      let landed = false;
      void t.director.arrive(west).then(() => (landed = true));
      t.run(0.4);
      if (flat) expect(t.rig.now.height).toBeGreaterThan(t.whole * 0.9);
      t.run(6);
      await Promise.resolve();
      expect(landed).toBe(true);
      expect(t.whole / t.rig.now.height).toBeCloseTo(2, 1);
      expect(west.filter(t.inside).length).toBeGreaterThanOrEqual(3);
      expect(t.inside(east)).toBe(false);
    });
  it('stays with the whole map for those who only watch', () => {
    const t = table();
    void t.director.arrive([]);
    t.run(3);
    expect(t.director.near).toBe(false);
    expect(t.rig.now.height).toBeCloseTo(t.whole, 1);
  });
  it('goes over to the whole map and back to where it was', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    t.drag(-200, -60);
    t.run(2);
    const { x, z, height } = t.rig.now;
    t.director.toggleWhole();
    t.run(3);
    expect(t.director.near).toBe(false);
    expect(t.rig.now.height).toBeCloseTo(t.whole, 1);
    t.director.toggleWhole();
    t.run(3);
    expect(t.rig.now.x).toBeCloseTo(x, 1);
    expect(t.rig.now.z).toBeCloseTo(z, 1);
    expect(t.rig.now.height).toBeCloseTo(height, 1);
  });
  it('comes back to the own lands when the wheel had led to the whole map', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    const { x, z } = t.rig.now;
    t.director.zoomBy(0.2);
    t.run(2);
    expect(t.director.near).toBe(false);
    t.director.toggleWhole();
    t.run(3);
    expect(t.rig.now.x).toBeCloseTo(x, 0);
    expect(t.rig.now.z).toBeCloseTo(z, 0);
  });
  it('moves just as far as needed to show a land, and not at all when it is in sight', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    const { x } = t.rig.goal,
      seen = west.find(t.inside)!;
    t.director.reveal([seen]);
    expect(t.rig.goal.x).toBeCloseTo(x, 0);
    t.director.reveal([east]);
    t.run(3);
    expect(t.inside(east)).toBe(true);
    expect(t.rig.now.x).toBeGreaterThan(x + 1);
    // the shortest way: the land is near the edge, not in the middle
    expect(layout.seats[east].x).toBeGreaterThan(t.rig.now.x + 2);
  });
  it('visits the own lands only when they are out of sight', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    const at = t.rig.goal.x;
    t.director.visit(west);
    expect(t.rig.goal.x).toBe(at);
    t.director.moveTo(layout.seats[east].x, layout.seats[east].z);
    t.run(2);
    t.director.visit(west);
    t.run(4);
    expect(t.rig.now.x).toBeCloseTo(at, 0);
  });
  it('keeps the place when the board is built anew in the other look', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    const { place } = t.director,
      { x } = t.rig.now;
    t.director.leave();
    t.director.overview(layout, true, () => 0.4, false);
    t.director.place = place;
    t.run(0.1);
    expect(t.director.near).toBe(true);
    expect(t.rig.now.x).toBeCloseTo(x, 0);
    t.director.toggleWhole();
    t.director.toggleWhole();
    t.run(3);
    expect(t.rig.now.x).toBeCloseTo(x, 0);
  });
});

describe('the hand on the board', () => {
  it('pulls the ground along with any button or a finger; that is no click', () => {
    for (const o of [{ button: 0 }, { button: 1 }, { button: 2 }, { pointerType: 'touch' }]) {
      const t = table();
      void t.director.arrive([layout.count >> 1]);
      t.run(6);
      const { x, z, height } = t.rig.now;
      expect(t.drag(-160, -90, o)).toBe(false);
      t.run(2);
      // the first few pixels only tell that it is a pull
      expect(t.rig.now.x - x).toBeGreaterThan(((160 - 40) / H) * height);
      expect(t.rig.now.x - x).toBeLessThan(((160 + 5) / H) * height);
      expect(t.rig.now.z).toBeGreaterThan(z);
    }
  });
  it('clicks when it hardly moves', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    const { x } = t.rig.goal;
    expect(t.drag(2, 2)).toBe(true);
    expect(t.rig.goal.x).toBe(x);
  });
  it('comes nearer with the wheel, keeps what is under the pointer, and ends at the whole map', () => {
    const t = table(),
      wheel = (deltaY: number) =>
        t.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX: 900, clientY: 450, cancelable: true }));
    void t.director.arrive(west);
    t.run(6);
    const { height } = t.rig.now;
    wheel(-200);
    t.run(2);
    expect(t.rig.now.height).toBeLessThan(height * 0.8);
    for (let i = 0; i < 12; i++) wheel(240);
    t.run(3);
    expect(t.director.near).toBe(false);
    expect(t.rig.now.height).toBeCloseTo(t.whole, 1);
  });
  it('cannot lose the land', () => {
    const t = table();
    void t.director.arrive(west);
    t.run(6);
    for (let i = 0; i < 12; i++) t.drag(700, 400);
    t.run(3);
    expect(layout.seats.some((_, id) => t.inside(id))).toBe(true);
  });
});

describe('where to look', () => {
  const span = { u: 4, w: 3 };
  it('at most of the own places, and among such pictures at the one with the most land', () => {
    const own = [
      { x: 0, z: 0 },
      { x: 1, z: 1 },
      { x: 9, z: 0 },
    ];
    expect(amidst(own, [], span).x).toBeLessThan(4);
    const beside = amidst(own.slice(0, 2), [{ x: 5, z: 0 }], span);
    expect(beside.x).toBeGreaterThan(amidst(own.slice(0, 2), [{ x: -5, z: 0 }], span).x);
  });
  it('as little to the side as will do', () => {
    expect(reach({ x: 0, z: 0 }, [{ x: 2, z: 1 }], span, 1)).toEqual({ x: 0, z: 0 });
    expect(reach({ x: 0, z: 0 }, [{ x: 6, z: 0 }], span, 1)).toEqual({ x: 3, z: 0 });
    expect(
      reach(
        { x: 0, z: 0 },
        [
          { x: -9, z: 0 },
          { x: 9, z: 0 },
        ],
        span,
        1,
      ),
    ).toEqual({ x: 0, z: 0 });
    expect(reach({ x: 7, z: 2 }, [], span, 1)).toEqual({ x: 7, z: 2 });
  });
});
