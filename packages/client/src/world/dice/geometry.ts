import * as THREE from 'three';

/** A cube with rounded edges. Flat faces keep exact normals, so the shader can tell a face from an edge. */
export function dieGeometry(size: number, radius: number): THREE.BufferGeometry {
  const h = size / 2,
    a = h - radius,
    m = a + radius * 0.414,
    line = [-h, -m, -a, a, m, h];
  const pos: number[] = [],
    nor: number[] = [],
    idx: number[] = [],
    p = new THREE.Vector3(),
    q = new THREE.Vector3();
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [-1, 1]) {
      const start = pos.length / 3;
      for (const v of line)
        for (const u of line) {
          p.setComponent(axis, sign * h)
            .setComponent((axis + 1) % 3, u)
            .setComponent((axis + 2) % 3, v);
          q.copy(p).clampScalar(-a, a);
          const n = p.clone().sub(q).normalize();
          q.addScaledVector(n, radius);
          pos.push(q.x, q.y, q.z);
          nor.push(n.x, n.y, n.z);
        }
      const n = line.length;
      for (let j = 0; j < n - 1; j++)
        for (let i = 0; i < n - 1; i++) {
          const k = start + j * n + i,
            t = sign > 0 ? [k, k + 1, k + n, k + 1, k + n + 1, k + n] : [k, k + n, k + 1, k + 1, k + n, k + n + 1];
          idx.push(...t);
        }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
