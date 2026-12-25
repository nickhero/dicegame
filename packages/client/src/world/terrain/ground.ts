import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import type { TerritoryField } from '../core/field';
import { GROUND_FRAGMENT, GROUND_SURFACE } from './groundShader';
import { GRID, type Land } from './land';
import type { Realm } from './realm';

/** The ground itself: one mesh, everything on it is painted by its shader. */
export function buildGround(
  land: Land,
  field: TerritoryField,
  realm: Realm,
  lands: THREE.IUniform,
  dim: THREE.IUniform,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    shape(land),
    rampMaterial({
      field,
      fogged: false,
      dither: 0.3,
      fragment: GROUND_FRAGMENT,
      surface: GROUND_SURFACE,
      uniforms: {
        ...realm.uniforms,
        uLand: lands,
        uDim: dim,
        uPaint: { value: paint(land) },
        uGridSize: { value: new THREE.Vector2(land.cols, land.rows) },
      },
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

export function disposeGround(mesh: THREE.Mesh): void {
  const mat = mesh.material as THREE.ShaderMaterial;
  (mat.uniforms.uPaint.value as THREE.Texture).dispose();
  mat.dispose();
  mesh.geometry.dispose();
}

function shape({ heights, cols, rows, layout }: Land): THREE.BufferGeometry {
  const at = new Int32Array(heights.length).fill(-1),
    pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    n = new THREE.Vector3();
  const vertex = (k: number) => {
    if (at[k] >= 0) return at[k];
    const i = k % cols,
      j = (k / cols) | 0,
      h = (a: number, b: number) =>
        heights[Math.min(rows - 1, Math.max(0, b)) * cols + Math.min(cols - 1, Math.max(0, a))];
    n.set(h(i - 1, j) - h(i + 1, j), 2 / GRID, h(i, j - 1) - h(i, j + 1)).normalize();
    pos.push(i / GRID - layout.width / 2, heights[k], j / GRID - layout.depth / 2);
    nrm.push(n.x, n.y, n.z);
    return (at[k] = pos.length / 3 - 1);
  };
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i,
        b = a + 1,
        c = a + cols,
        d = c + 1;
      if (Math.max(heights[a], heights[b], heights[c], heights[d]) < -0.02) continue;
      const va = vertex(a),
        vb = vertex(b),
        vc = vertex(c),
        vd = vertex(d);
      // the shorter diagonal in height keeps ridges and cliff edges clean
      if (Math.abs(heights[a] - heights[d]) < Math.abs(heights[b] - heights[c])) idx.push(va, vc, vd, va, vd, vb);
      else idx.push(va, vc, vb, vb, vc, vd);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/** Roads (red, 0..0.6 units away), ponds (green, -1..1), sand at the coast (blue). */
function paint(land: Land): THREE.DataTexture {
  const n = land.heights.length,
    data = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) {
    data[k * 4] = Math.min(1, land.road[k] / 0.6) * 255;
    data[k * 4 + 1] = (Math.max(-1, land.pool[k]) * 0.5 + 0.5) * 255;
    data[k * 4 + 2] = land.beach[k] * 255;
  }
  const t = new THREE.DataTexture(data, land.cols, land.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
