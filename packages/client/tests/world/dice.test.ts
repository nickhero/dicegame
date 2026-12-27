import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FACE, flattened, lying, relabel, showing, valueTowards } from '../../src/world/dice/faces';
import { labelSpots } from '../../src/world/dice/labelSpots';
import { HALF } from '../../src/world/dice/plates';
import { DIE, restPose, slotOf, splitOf } from '../../src/world/dice/slots';
import { Tower, touchdown } from '../../src/world/dice/tower';

const VALUES = [1, 2, 3, 4, 5, 6];
const up = new THREE.Vector3(0, 1, 0);

describe('faces of a die', () => {
  it('has opposite faces that add up to seven', () => {
    for (const v of VALUES)
      expect(
        FACE[v]
          .clone()
          .add(FACE[7 - v])
          .length(),
      ).toBeCloseTo(0);
  });
  it('lies flat with the value on top, whatever the turn', () => {
    for (const v of VALUES)
      for (const yaw of [0, 0.4, 2, -3]) {
        const q = lying(v, yaw);
        expect(valueTowards(q)).toBe(v);
        expect(FACE[v].clone().applyQuaternion(q).dot(up)).toBeCloseTo(1);
      }
  });
  it('can show any value where another one was, without changing how it lies', () => {
    for (const shown of VALUES)
      for (const v of VALUES) {
        const q = lying(shown, 0.7).multiply(relabel(shown, v));
        expect(valueTowards(q)).toBe(v);
        expect(q.length()).toBeCloseTo(1);
        expect(FACE[v].clone().applyQuaternion(q).dot(up)).toBeCloseTo(1);
      }
  });
  it('is laid down on the nearest side', () => {
    const q = lying(4, 0.3).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5)),
      flat = flattened(q);
    expect(valueTowards(flat)).toBe(4);
    expect(FACE[4].clone().applyQuaternion(flat).dot(up)).toBeCloseTo(1);
  });
  it('turns a value towards the camera', () => {
    const dir = new THREE.Vector3(0.3, 0.7, 0.6).normalize(),
      right = new THREE.Vector3(1, 0, -0.5).normalize();
    right.addScaledVector(dir, -right.dot(dir)).normalize();
    for (const v of VALUES) expect(valueTowards(showing(v, dir, right), dir)).toBe(v);
  });
});

describe('places in a tower', () => {
  it('stacks four and starts a second tower beside them', () => {
    expect([1, 4, 5, 8].map(splitOf)).toEqual([0, 0, 1, 1]);
    for (let i = 0; i < 8; i++) expect(slotOf(i, 1)[1]).toBeCloseTo((i % 4) * DIE);
    const gap = Math.hypot(slotOf(0, 1)[0] - slotOf(4, 1)[0], slotOf(0, 1)[2] - slotOf(4, 1)[2]);
    expect(gap).toBeGreaterThan(DIE * 1.2);
    expect(slotOf(2, 0)[0]).toBeCloseTo(0);
  });
  it('is always the same for the same die', () => {
    const a = restPose(7, 3, 1),
      b = restPose(7, 3, 1);
    expect(a.p.equals(b.p)).toBe(true);
    expect(a.q.equals(b.q)).toBe(true);
    expect(Math.abs(FACE[valueTowards(a.q)].clone().applyQuaternion(a.q).y)).toBeCloseTo(1);
  });
  it('comes to rest after touching down', () => {
    expect(touchdown(0.6)).toEqual({ y: 0, press: 0 });
    expect(touchdown(0.1).y).toBeGreaterThan(0);
  });
});

describe('a tower', () => {
  const still = (t: Tower, seconds: number) => {
    let landed = 0;
    for (let k = 0; k < seconds * 60; k++) t.update(1 / 60, k / 60, true, () => landed++);
    return landed;
  };
  it('takes flying dice in, each lands once in its slot', () => {
    const t = new Tower(3, new THREE.Vector3(2, 0.5, 1));
    t.set(1, 2);
    t.receive(
      1,
      [0, 1, 2].map((i) => ({
        from: { p: new THREE.Vector3(5, 3, 1), q: new THREE.Quaternion() },
        delay: i * 0.1,
        dur: 0.4,
        g: 25,
        turns: 1,
      })),
    );
    expect(t.count).toBe(5);
    expect(t.busy).toBe(true);
    expect(still(t, 3)).toBe(3);
    expect(t.busy).toBe(false);
    const rest = restPose(3, 4, 1);
    expect(t.dice[4].p.x).toBeCloseTo(2 + rest.p.x, 2);
    expect(t.dice[4].p.y).toBeCloseTo(0.5 + rest.p.y, 2);
    expect(t.dice[4].p.z).toBeCloseTo(1 + rest.p.z, 2);
  });
  it('never holds more than eight', () => {
    const t = new Tower(0, new THREE.Vector3());
    t.set(0, 7);
    t.receive(
      0,
      Array.from({ length: 4 }, () => ({
        from: { p: new THREE.Vector3(), q: new THREE.Quaternion() },
        delay: 0,
        dur: 0.1,
        g: 1,
        turns: 0,
      })),
    );
    expect(t.count).toBe(8);
  });
  it('gives its upper dice away', () => {
    const t = new Tower(0, new THREE.Vector3());
    t.set(0, 5);
    still(t, 0.1);
    expect(t.take(2)).toHaveLength(2);
    expect(t.count).toBe(3);
    expect(t.take()).toHaveLength(3);
    expect(t.count).toBe(0);
  });
});

describe('numbers at the towers', () => {
  const view = { yaw: 0, pitch: 0.72, unit: 0.04, half: HALF.small };
  it('stand in front of a tower that stands alone', () => {
    const [s] = labelSpots([{ x: 0, y: 0.5, z: 0, dice: 3, crowned: false }], view);
    expect(s.dx).toBe(0);
    expect(s.dy).toBeLessThan(-8);
  });
  it('move aside for a tower in front of them', () => {
    const spots = labelSpots(
      [
        { x: 0, y: 0.5, z: 0, dice: 3, crowned: false },
        { x: 0, y: 0.5, z: 2.2, dice: 4, crowned: false },
      ],
      view,
    );
    expect(spots[0].dx !== 0 || spots[0].dy > 0).toBe(true);
  });
  it('are whole pixels and never missing', () => {
    const towers = Array.from({ length: 30 }, (_, i) => ({
        x: (i % 6) * 1.6,
        y: 0.5,
        z: Math.floor(i / 6) * 1.5,
        dice: 1 + (i % 8),
        crowned: i % 8 === 7,
      })),
      spots = labelSpots(towers, view);
    expect(spots).toHaveLength(30);
    for (const s of spots) {
      expect(Number.isInteger(s.dx)).toBe(true);
      expect(Number.isInteger(s.dy)).toBe(true);
    }
  });
});
