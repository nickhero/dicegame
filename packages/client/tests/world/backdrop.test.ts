import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { BackdropName } from '../../src/world/contract';
import type { Stage } from '../../src/world/core/stage';
import type { Atmosphere } from '../../src/world/atmosphere/atmosphere';
import { MOODS, copyMood } from '../../src/world/atmosphere/moods';
import { CameraRig } from '../../src/world/core/camera';
import { PLAYER_ROW } from '../../src/world/core/ramps';
import { Sculpt } from '../../src/world/core/sculpt';
import { Backdrops } from '../../src/world/backdrop/backdrop';
import { Frame, Land, inland } from '../../src/world/backdrop/land';
import { Model } from '../../src/world/backdrop/model';

const NAMES: BackdropName[] = ['title', 'lobby', 'victory', 'defeat'];

/** A stage that draws nothing but counts what stands on it. */
function bench(calm = false) {
  const solid = new THREE.Scene(),
    glow = new THREE.Scene(),
    rig = new CameraRig(),
    sparks: { life: number }[] = [],
    emit = (s: { life: number }) => {
      sparks.push(s);
    };
  rig.aspect = 16 / 9;
  const stage = {
    solid,
    glow,
    rig,
    height: 440,
    width: 782,
    time: 0,
    lamps: [] as unknown[],
    options: { calm },
    canvas: document.createElement('canvas'),
    shadowArea: { x: 0, z: 0, radius: 17 },
    particles: {
      emit,
      burst: (n: number, make: (i: number) => { life: number }) => {
        for (let i = 0; i < n; i++) emit(make(i));
      },
      clear: () => {
        sparks.length = 0;
      },
    },
    add: (o: THREE.Object3D) => {
      solid.add(o);
      return o;
    },
  };
  const atmosphere = {
    current: copyMood(MOODS.day),
    sea: { heightAt: () => 0, ring: vi.fn(), wakes: [] as unknown[] },
    strike: vi.fn(),
    openSea: vi.fn(),
    setMood: vi.fn(),
  };
  const backdrops = new Backdrops({
    stage: stage as unknown as Stage,
    atmosphere: atmosphere as unknown as Atmosphere,
  });
  const run = (seconds: number) => {
    let most = 0;
    for (let t = 0; t < seconds; t += 1 / 20) {
      stage.time += 1 / 20;
      stage.lamps.length = atmosphere.sea.wakes.length = 0;
      backdrops.update({ dt: 1 / 20, time: stage.time } as Parameters<Backdrops['update']>[0]);
      most = Math.max(most, stage.lamps.length);
    }
    return most;
  };
  return { stage, atmosphere, backdrops, sparks, run };
}
const meshes = (...roots: THREE.Object3D[]): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  for (const r of roots)
    r.traverse((o) => {
      if (o instanceof THREE.Mesh) out.push(o);
    });
  return out;
};

describe('Backdrops', () => {
  for (const name of NAMES)
    it(`${name}: stands, moves, and leaves nothing behind`, () => {
      const { stage, backdrops, run } = bench();
      backdrops.show(name, 2);
      expect(run(4)).toBeLessThanOrEqual(256);
      const all = meshes(stage.solid, stage.glow),
        freed = new Set<unknown>();
      expect(all.length).toBeGreaterThan(3);
      expect(all.length).toBeLessThan(40);
      for (const m of all) {
        m.geometry.addEventListener('dispose', () => freed.add(m.geometry));
        (m.material as THREE.Material).addEventListener('dispose', () => freed.add(m.material));
        m.geometry.computeBoundingBox();
        expect(Number.isFinite(m.geometry.boundingBox!.max.length())).toBe(true);
      }
      backdrops.show(null);
      for (const m of all) {
        expect(freed.has(m.geometry)).toBe(true);
        expect(freed.has(m.material)).toBe(true);
      }
      expect(stage.solid.children).toHaveLength(0);
      expect(stage.glow.children).toHaveLength(0);
      expect(stage.shadowArea.radius).toBe(17);
    });

  it('goes on with the scene that already stands, and builds anew for another player', () => {
    const { stage, backdrops } = bench();
    backdrops.show('victory', 1);
    const first = meshes(stage.solid)[0];
    backdrops.show('victory', 1);
    expect(meshes(stage.solid)[0]).toBe(first);
    backdrops.show('victory', 2);
    expect(meshes(stage.solid)[0]).not.toBe(first);
  });

  it('holds the camera still and spares fireworks when calm', () => {
    const views = [false, true].map((calm) => {
      const b = bench(calm);
      b.backdrops.show('victory', 0);
      b.run(1);
      const a = { ...b.stage.rig.now };
      b.run(6);
      const moved = Math.abs(b.stage.rig.now.yaw - a.yaw) + Math.abs(b.stage.rig.now.height - a.height);
      return { moved, sparks: b.sparks.length };
    });
    expect(views[0].moved).toBeGreaterThan(0.001);
    expect(views[1].moved).toBe(0);
    expect(views[1].sparks).toBeLessThan(views[0].sparks * 0.6);
  });
});

describe('Land', () => {
  it('ends where the sea puts its coast, whichever way the scene is turned', () => {
    const frame = new Frame(1.04),
      shores = [{ x: 2, z: 1, radius: 4, rough: 1 }].map((s) => frame.shore(s));
    const land = new Land({ frame, shores, bounds: { x0: -4, x1: 8, z0: -5, z1: 7 }, relief: () => 1 });
    for (let a = 0; a < 6.28; a += 0.3)
      for (const r of [2, 3, 5, 6]) {
        const x = 2 + Math.sin(a) * r,
          z = 1 + Math.cos(a) * r,
          p = frame.world(x, z),
          d = inland(shores, p.x, p.z);
        if (d > 0.4) expect(land.heightAt(x, z)).toBeGreaterThan(0.5);
        else if (d < 0) expect(land.heightAt(x, z)).toBeLessThanOrEqual(0);
      }
  });
});

describe('Model', () => {
  it('pours pieces into one geometry and dresses the parts of an owner', () => {
    const piece = () => new Sculpt().box(1, 1, 1, { ramp: 'owner' }).build(),
      n = piece().getAttribute('position').count;
    const g = new Model().add(piece(), { x: 0, y: 0, z: 0 }, 1).add(piece(), { x: 10, y: 0, z: 0 }, 3).build(),
      row = g.getAttribute('aRamp');
    expect(g.getAttribute('position').count).toBe(2 * n);
    expect(row.getX(0)).toBe(PLAYER_ROW + 1);
    expect(row.getX(n)).toBe(PLAYER_ROW + 3);
    expect(g.getAttribute('position').getX(n)).toBeGreaterThan(9);
  });
});
