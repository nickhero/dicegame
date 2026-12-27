import type * as THREE from 'three';

/** A cube as the calculation sees it. */
export interface Cube {
  p: THREE.Vector3;
  /** Its three axes, one after the other. */
  axes: Float64Array;
  /** Half an edge. */
  h: number;
}

export function turnAxes(axes: Float64Array, { x, y, z, w }: THREE.Quaternion): void {
  axes[0] = 1 - 2 * (y * y + z * z);
  axes[1] = 2 * (x * y + z * w);
  axes[2] = 2 * (x * z - y * w);
  axes[3] = 2 * (x * y - z * w);
  axes[4] = 1 - 2 * (x * x + z * z);
  axes[5] = 2 * (y * z + x * w);
  axes[6] = 2 * (x * z + y * w);
  axes[7] = 2 * (y * z - x * w);
  axes[8] = 1 - 2 * (x * x + y * y);
}

/** How far a cube reaches from its middle along an axis of the world (0, 1, 2 = x, y, z). */
export const extent = (c: Cube, axis: 0 | 1 | 2): number =>
  c.h * (Math.abs(c.axes[axis]) + Math.abs(c.axes[3 + axis]) + Math.abs(c.axes[6 + axis]));

const R = new Float64Array(9),
  A = new Float64Array(9),
  TA = new Float64Array(3),
  TB = new Float64Array(3);

/**
 * How deep two cubes are inside each other, 0 if they are apart. `n` becomes the shortest way out, from `a` to `b`.
 * Two cubes are apart exactly when one of 15 directions shows a gap: the sides of both and what stands square on two edges.
 */
export function overlap(a: Cube, b: Cube, n: THREE.Vector3): number {
  const dx = b.p.x - a.p.x,
    dy = b.p.y - a.p.y,
    dz = b.p.z - a.p.z,
    far = (a.h + b.h) * 1.7321;
  if (dx * dx + dy * dy + dz * dz >= far * far) return 0;
  const p = a.axes,
    q = b.axes;
  let least = Infinity,
    kind = -1;
  for (let i = 0; i < 3; i++) {
    TA[i] = dx * p[i * 3] + dy * p[i * 3 + 1] + dz * p[i * 3 + 2];
    TB[i] = dx * q[i * 3] + dy * q[i * 3 + 1] + dz * q[i * 3 + 2];
    for (let j = 0; j < 3; j++) {
      const r = p[i * 3] * q[j * 3] + p[i * 3 + 1] * q[j * 3 + 1] + p[i * 3 + 2] * q[j * 3 + 2];
      R[i * 3 + j] = r;
      A[i * 3 + j] = Math.abs(r);
    }
  }
  for (let i = 0; i < 3; i++) {
    const u = a.h + b.h * (A[i * 3] + A[i * 3 + 1] + A[i * 3 + 2]) - Math.abs(TA[i]);
    if (u <= 0) return 0;
    if (u < least) {
      least = u;
      kind = i;
    }
    const v = b.h + a.h * (A[i] + A[3 + i] + A[6 + i]) - Math.abs(TB[i]);
    if (v <= 0) return 0;
    if (v < least) {
      least = v;
      kind = 3 + i;
    }
  }
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const l = 1 - R[i * 3 + j] ** 2;
      if (l < 1e-4) continue;
      const i1 = (i + 1) % 3,
        i2 = (i + 2) % 3,
        j1 = (j + 1) % 3,
        j2 = (j + 2) % 3,
        o =
          (a.h * (A[i1 * 3 + j] + A[i2 * 3 + j]) +
            b.h * (A[i * 3 + j1] + A[i * 3 + j2]) -
            Math.abs(TA[i2] * R[i1 * 3 + j] - TA[i1] * R[i2 * 3 + j])) /
          Math.sqrt(l);
      if (o <= 0) return 0;
      // when in doubt it is a side: cubes that lie against each other stay calm
      if (o < least * 0.95) {
        least = o;
        kind = 6 + i * 3 + j;
      }
    }
  if (kind < 3) n.set(p[kind * 3], p[kind * 3 + 1], p[kind * 3 + 2]);
  else if (kind < 6) n.set(q[kind * 3 - 9], q[kind * 3 - 8], q[kind * 3 - 7]);
  else {
    const i = Math.floor((kind - 6) / 3) * 3,
      j = ((kind - 6) % 3) * 3;
    n.set(
      p[i + 1] * q[j + 2] - p[i + 2] * q[j + 1],
      p[i + 2] * q[j] - p[i] * q[j + 2],
      p[i] * q[j + 1] - p[i + 1] * q[j],
    ).normalize();
  }
  if (n.x * dx + n.y * dy + n.z * dz < 0) n.negate();
  return least;
}

/** Where two cubes touch that are `overlap`ping along `n`: the middle of the corners that reach farthest. */
export function touch(a: Cube, b: Cube, n: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  const na = reach(a, n, 1, out),
    ax = out.x / na,
    ay = out.y / na,
    az = out.z / na;
  out.set(0, 0, 0);
  const nb = reach(b, n, -1, out);
  out.divideScalar(nb);
  // a corner on a side: the corner says where
  if (na < nb) return out.set(ax, ay, az);
  return na > nb ? out : out.set((out.x + ax) / 2, (out.y + ay) / 2, (out.z + az) / 2);
}
/** Adds up the corners of a cube that lie farthest along `n` (or against it), and says how many there are. */
function reach(c: Cube, n: THREE.Vector3, s: number, sum: THREE.Vector3): number {
  const { axes: m, h, p } = c;
  let far = -Infinity;
  for (let pass = 0, k = 0; pass < 2; pass++)
    for (let i = 0; i < 8; i++) {
      const u = i & 1 ? h : -h,
        v = i & 2 ? h : -h,
        w = i & 4 ? h : -h,
        x = m[0] * u + m[3] * v + m[6] * w,
        y = m[1] * u + m[4] * v + m[7] * w,
        z = m[2] * u + m[5] * v + m[8] * w,
        d = (x * n.x + y * n.y + z * n.z) * s;
      if (!pass) far = Math.max(far, d);
      else if (d > far - 0.04) {
        sum.x += p.x + x;
        sum.y += p.y + y;
        sum.z += p.z + z;
        k++;
      }
      if (pass && i === 7) return k;
    }
  return 1;
}
