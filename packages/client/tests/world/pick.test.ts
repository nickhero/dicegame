import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SeededRandom, assignTerritories, generateMap } from '@dicewars/shared';
import { boardPoints, fitBoard } from '../../src/world/atmosphere/shots';
import type { BoardContext, TerritoryView } from '../../src/world/contract';
import { CameraRig } from '../../src/world/core/camera';
import { TerritoryField } from '../../src/world/core/field';
import { WorldLayout } from '../../src/world/core/layout';
import { Stage } from '../../src/world/core/stage';
import { DiceTowers } from '../../src/world/dice/dice';
import { H, INK, NOBODY, NOTHING, SHADE, SIZE, W, drawPlates, plateRow } from '../../src/world/dice/plates';
import { World } from '../../src/world/world';

const WINDOWS = [
  [1024, 640],
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
] as const;
const art = drawPlates(),
  texel = (glyph: number, line: number, x: number, y: number) =>
    x < 0 || x >= W || y < 0 || y >= H ? NOTHING : art[(line * H + y) * SIZE.width + glyph * W + x];
const solid = (v: number) => v !== NOTHING && v !== SHADE;

/** The board as the overview shows it in a window of this size; everything but the drawing itself is the real thing. */
function board(seed: number, layout: WorldLayout, width: number, height: number) {
  const scale = Math.max(height >= 600 ? 2 : 1, Math.round(height / 440)),
    rng = new SeededRandom(seed + 1),
    solidScene = new THREE.Scene(),
    rig = new CameraRig(),
    shift = { x: 0.37, y: -0.21 };
  const stage = {
    solid: solidScene,
    glow: new THREE.Scene(),
    overlay: new THREE.Scene(),
    rig,
    lamps: [],
    options: { calm: false },
    scale,
    shift,
    width: Math.ceil(width / scale) + 2,
    height: Math.ceil(height / scale) + 2,
    particles: { emit() {}, burst() {} },
    add: (o: THREE.Object3D) => {
      solidScene.add(o);
      return o;
    },
    canvas: {
      width,
      height,
      getBoundingClientRect: () => ({ left: 0, top: 0, right: width, bottom: height, width, height }),
    },
    ray: Stage.prototype.ray,
    pixel: Stage.prototype.pixel,
  };
  const ctx = {
      stage: stage as unknown as Stage,
      layout,
      field: new TerritoryField(layout),
      heightAt: () => 0.4,
    } satisfies BoardContext,
    dice = new DiceTowers(ctx);
  rig.aspect = stage.width / stage.height;
  rig.cut(fitBoard(boardPoints(layout), rig.inset, rig.aspect));
  rig.update(1 / 60, 0, true);
  rig.camera.updateMatrixWorld();
  dice.sync(
    layout.territories.map((t): TerritoryView => ({ owner: t.owner, dice: rng.nextInt(1, 8), visible: true })),
    true,
  );
  for (let i = 0; i < 40; i++) dice.update({ time: i / 60, dt: 1 / 60 });
  // the plates as they go to the graphics card, in the order they are drawn in
  const mesh = stage.overlay.children[0] as THREE.InstancedMesh,
    spot = mesh.geometry.getAttribute('aSpot'),
    shape = mesh.geometry.getAttribute('aShape'),
    p = new THREE.Vector3();
  const plates = Array.from({ length: mesh.count }, (_, i) => {
    p.fromBufferAttribute(spot, i).project(rig.camera);
    return {
      x: Math.floor((p.x * 0.5 + 0.5) * stage.width + 0.5) + shape.getX(i) - W / 2,
      y: Math.floor((p.y * 0.5 + 0.5) * stage.height + 0.5) + shape.getY(i) - Math.floor(H / 2),
      glyph: shape.getZ(i),
      line: shape.getW(i),
    };
  });
  const page = (x: number, y: number) => [(x - 1 - shift.x) * scale, height - (y - 1 - shift.y) * scale] as const;
  return {
    plates,
    pick: (x: number, y: number) =>
      World.prototype.pick.call({ board: { ctx, dice }, stage } as unknown as World, ...page(x, y)),
  };
}

describe('pointing at the number of a tower', () => {
  const maps = new Map<number, WorldLayout>();
  beforeAll(() => {
    for (const seed of [42, 7, 1234]) {
      const rng = new SeededRandom(seed),
        { territories } = generateMap(42, rng, 'square', 'rectangle');
      assignTerritories(territories, 6, rng);
      maps.set(seed, new WorldLayout(territories));
    }
  }, 30000);

  for (const seed of [42, 7, 1234])
    it(`means its own land in windows of every size (map ${seed})`, () => {
      for (const [width, height] of WINDOWS) {
        const { plates, pick } = board(seed, maps.get(seed)!, width, height),
          missed: string[] = [];
        expect(plates).toHaveLength(42);
        const on = (p: (typeof plates)[number], x: number, y: number) =>
          solid(texel(p.glyph, p.line, x - p.x, H - 1 - (y - p.y)));
        plates.forEach((p, id) => {
          const above = plates.slice(id + 1),
            cx = p.x + W / 2,
            cy = p.y + Math.floor(H / 2);
          expect(
            above.some((q) => on(q, cx, cy)),
            `middle of number ${id} is covered in ${width}x${height}`,
          ).toBe(false);
          for (let y = p.y; y < p.y + H; y++)
            for (let x = p.x; x < p.x + W; x++)
              if (on(p, x, y) && !above.some((q) => on(q, x, y)) && pick(x + 0.5, y + 0.5) !== id)
                missed.push(`${id} at ${x},${y}`);
        });
        expect(missed, `${width}x${height}`).toEqual([]);
      }
    }, 30000);
});

describe('plates', () => {
  const outline = (owner: number, large: boolean) => {
    const line = plateRow(owner, large);
    let s = '';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) s += solid(texel(8, line, x, y)) ? '#' : '.';
    return s;
  };
  it('differ in their outline for every player, not only in colour', () => {
    for (const large of [false, true])
      for (let a = -1; a < NOBODY; a++)
        for (let b = a + 1; b < NOBODY; b++) {
          const p = outline(a, large),
            q = outline(b, large);
          let apart = 0;
          for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) apart++;
          expect(apart, `${a} and ${b}`).toBeGreaterThanOrEqual(20);
        }
  });
  it('have a dark line all around and the same digit in the same place for everybody', () => {
    for (const large of [false, true])
      for (let owner = -1; owner < NOBODY; owner++)
        for (let digit = 1; digit < 9; digit++) {
          const line = plateRow(owner, large),
            fill: number[] = [],
            plain: number[] = [];
          for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
              const v = texel(digit, line, x, y);
              if (v === 1) fill.push(y * W + x);
              if (texel(digit, plateRow(0, large), x, y) === 1) plain.push(y * W + x);
              if (solid(v) && v !== INK)
                for (const [i, j] of [
                  [1, 0],
                  [-1, 0],
                  [0, 1],
                  [0, -1],
                ])
                  expect(solid(texel(digit, line, x + i, y + j))).toBe(true);
            }
          expect(fill.length).toBeGreaterThan(12);
          expect(fill).toEqual(plain);
        }
  });
  it('are at least 12x14 pixels, the large ones 14x17', () => {
    for (const large of [false, true])
      for (let owner = -1; owner < NOBODY; owner++) {
        const rows = outline(owner, large).match(new RegExp(`.{${W}}`, 'g'))!,
          tall = rows.filter((r) => r.includes('#')).length,
          wide = Math.max(...rows.map((r) => r.lastIndexOf('#') - r.indexOf('#') + 1));
        expect(wide).toBeGreaterThanOrEqual(large ? 14 : 12);
        expect(tall).toBeGreaterThanOrEqual(large ? 17 : 14);
      }
  });
});
