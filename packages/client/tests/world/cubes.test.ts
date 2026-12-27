import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { extent, overlap, touch, turnAxes, type Cube } from '../../src/world/battle/cubes';
import { seeded } from '../../src/world/battle/tumble';

const cube = (x: number, y: number, z: number, h = 0.5, q = new THREE.Quaternion()): Cube => {
  const axes = new Float64Array(9);
  turnAxes(axes, q);
  return { p: new THREE.Vector3(x, y, z), axes, h };
};
const n = new THREE.Vector3();
/** Looks for a point of `a` that is inside `b`, without any of the clever directions. */
const shared = (a: Cube, b: Cube): boolean => {
  const N = 9,
    p = new THREE.Vector3();
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++)
      for (let k = 0; k <= N; k++) {
        const w = [i, j, k].map((v) => ((v / N) * 2 - 1) * a.h * 0.999);
        p.copy(a.p).sub(b.p);
        for (let c = 0; c < 3; c++) {
          p.x += a.axes[c * 3] * w[c];
          p.y += a.axes[c * 3 + 1] * w[c];
          p.z += a.axes[c * 3 + 2] * w[c];
        }
        if ([0, 3, 6].every((c) => Math.abs(p.x * b.axes[c] + p.y * b.axes[c + 1] + p.z * b.axes[c + 2]) < b.h * 0.999))
          return true;
      }
  return false;
};

describe('two cubes', () => {
  it('are apart when they only touch, and know the shortest way out when they do not', () => {
    expect(overlap(cube(0, 0, 0), cube(1.001, 0, 0), n)).toBe(0);
    expect(overlap(cube(0, 0, 0), cube(0.8, 0.1, 0.3), n)).toBeCloseTo(0.2);
    expect(n.toArray()).toEqual([1, 0, 0]);
    expect(overlap(cube(0.8, 0.1, 0.3), cube(0, 0, 0), n)).toBeCloseTo(0.2);
    expect(n.x).toBeCloseTo(-1);
  });
  it('see the gap between two edges that no side shows', () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 4)),
      r = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 4, 0, 0));
    expect(overlap(cube(0, 0, 0, 0.5, q), cube(0, 1.42, 0, 0.5, r), n)).toBe(0);
    expect(overlap(cube(0, 0, 0, 0.5, q), cube(0, 1.4, 0, 0.5, r), n)).toBeCloseTo(0.0142, 3);
    expect(Math.abs(n.y)).toBeCloseTo(1);
  });
  it('agree with a search for a shared point, whatever way they are turned', () => {
    const rnd = seeded(3),
      turned = () =>
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)).normalize();
    let hits = 0;
    for (let k = 0; k < 300; k++) {
      const a = cube(0, 0, 0, 0.5, turned()),
        b = cube(rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8, 0.3 + rnd() * 0.3, turned()),
        deep = overlap(a, b, n);
      if (deep === 0) expect(shared(a, b) || shared(b, a)).toBe(false);
      else {
        hits++;
        if (deep > 0.12) expect(shared(a, b) || shared(b, a)).toBe(true);
        // moved out along the way it names, they are apart
        b.p.addScaledVector(n, deep + 1e-4);
        expect(overlap(a, b, n)).toBeLessThan(1e-3);
      }
    }
    expect(hits).toBeGreaterThan(80);
  });
  it('touch where the corner of one meets the side of the other', () => {
    const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(1, 1, 1).normalize(),
        new THREE.Vector3(0, -1, 0),
      ),
      a = cube(0, 0, 0),
      b = cube(0.2, 1.3, 0.1, 0.5, q);
    expect(overlap(a, b, n)).toBeGreaterThan(0);
    const at = touch(a, b, n, new THREE.Vector3());
    expect(at.x).toBeCloseTo(0.2);
    expect(at.z).toBeCloseTo(0.1);
    expect(at.y).toBeCloseTo(1.3 - 0.5 * Math.sqrt(3));
    expect(extent(b, 1)).toBeCloseTo(0.5 * Math.sqrt(3));
  });
});
