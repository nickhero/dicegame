import * as THREE from 'three';

/** Local direction of the face that shows a value (index 1..6). Opposite faces add up to seven; the shader in `mesh.ts` reads the same table. */
export const FACE: readonly THREE.Vector3[] = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, -1, 0),
];
const UP = new THREE.Vector3(0, 1, 0);

/** The shortest turn that brings direction `a` to `b`, also when they point away from each other. */
export function turn(a: THREE.Vector3, b: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  if (a.dot(b) < -0.9999) {
    const side = Math.abs(a.x) < 0.7 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    return out.setFromAxisAngle(side.cross(a).normalize(), Math.PI);
  }
  return out.setFromUnitVectors(a, b);
}

/** The value on the face that points most towards `dir` (up, unless told otherwise). */
export function valueTowards(q: THREE.Quaternion, dir: THREE.Vector3 = UP): number {
  const v = new THREE.Vector3();
  let best = -2,
    value = 1;
  for (let i = 1; i <= 6; i++) {
    const d = v.copy(FACE[i]).applyQuaternion(q).dot(dir);
    if (d > best) {
      best = d;
      value = i;
    }
  }
  return value;
}

/** A die that lies flat with `value` on top, turned by `yaw`. */
export function lying(value: number, yaw = 0): THREE.Quaternion {
  return new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(turn(FACE[value], UP));
}

/** The lying position nearest to where a die has come to rest. */
export function flattened(q: THREE.Quaternion): THREE.Quaternion {
  const up = FACE[valueTowards(q)].clone().applyQuaternion(q);
  return turn(up, UP).multiply(q).normalize();
}

/**
 * A cube looks the same after a quarter turn, only its numbers move. This is the turn (applied first, in the die's
 * own space) that puts `value` where the die has `shown`: so a thrown die can fall as it likes and still show the roll.
 */
export function relabel(shown: number, value: number): THREE.Quaternion {
  return shown === value ? new THREE.Quaternion() : turn(FACE[value], FACE[shown]);
}

/** A die that shows `value` straight towards `dir`, its edges along `right`. */
export function showing(
  value: number,
  dir: THREE.Vector3,
  right: THREE.Vector3,
  out = new THREE.Quaternion(),
): THREE.Quaternion {
  const m = new THREE.Matrix4().makeBasis(right, dir, new THREE.Vector3().crossVectors(right, dir));
  return out.setFromRotationMatrix(m).multiply(turn(FACE[value], UP));
}
