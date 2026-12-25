import * as THREE from 'three';
import { rampRow, type RampName } from './ramps';

export interface PartOptions {
  /** 'owner' = colour of whoever holds the territory of this instance. */
  ramp: RampName | 'owner';
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  bias?: number;
  glow?: number;
  sway?: number;
  /** Sway grows with height above this y (after placing). Default: the same everywhere. */
  swayFrom?: number;
  /** Soft normals (round things). Default: flat faces. */
  smooth?: boolean;
  /** Moves the vertices before normals are made. */
  bend?: (v: THREE.Vector3) => void;
}

/** Builds one geometry for `rampMaterial` out of simple pieces: houses, trees, towers, ships. */
export class Sculpt {
  private p: number[] = [];
  private n: number[] = [];
  private r: number[] = [];
  private b: number[] = [];
  private g: number[] = [];
  private s: number[] = [];

  add(geometry: THREE.BufferGeometry, o: PartOptions): this {
    let geo = geometry.index && !o.smooth ? geometry.toNonIndexed() : geometry.clone();
    const pos = geo.getAttribute('position') as THREE.BufferAttribute,
      v = new THREE.Vector3();
    if (o.bend)
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        o.bend(v);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    const sc = typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : (o.scale ?? [1, 1, 1]);
    geo.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...(o.at ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
        new THREE.Vector3(...(sc as [number, number, number])),
      ),
    );
    geo.computeVertexNormals();
    if (geo.index) geo = geo.toNonIndexed();
    const q = geo.getAttribute('position'),
      m = geo.getAttribute('normal'),
      row = o.ramp === 'owner' ? -1 : rampRow(o.ramp);
    for (let i = 0; i < q.count; i++) {
      this.p.push(q.getX(i), q.getY(i), q.getZ(i));
      this.n.push(m.getX(i), m.getY(i), m.getZ(i));
      this.r.push(row);
      this.b.push(o.bias ?? 0);
      this.g.push(o.glow ?? 0);
      this.s.push((o.sway ?? 0) * (o.swayFrom === undefined ? 1 : Math.max(0, q.getY(i) - o.swayFrom)));
    }
    geo.dispose();
    return this;
  }
  box(w: number, h: number, d: number, o: PartOptions): this {
    return this.add(new THREE.BoxGeometry(w, h, d), o);
  }
  cylinder(top: number, bottom: number, h: number, sides: number, o: PartOptions): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), o);
  }
  cone(r: number, h: number, sides: number, o: PartOptions): this {
    return this.add(new THREE.ConeGeometry(r, h, sides), o);
  }
  ball(r: number, detail: number, o: PartOptions): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), o);
  }
  /** Gable roof: ridge along x. */
  roof(w: number, h: number, d: number, o: PartOptions): this {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    return this.add(g, o);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(),
      f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3));
    g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('aRamp', f(this.r, 1));
    g.setAttribute('aBias', f(this.b, 1));
    g.setAttribute('aGlow', f(this.g, 1));
    g.setAttribute('aSway', f(this.s, 1));
    return g;
  }
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  scale?: number | [number, number, number];
  territory?: number;
  seed?: number;
}

/** Many copies of one geometry in one draw call. */
export function scatter(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  places: readonly Placement[],
): THREE.InstancedMesh {
  const g = geo.clone(),
    m = new THREE.InstancedMesh(g, mat, Math.max(1, places.length)),
    o = new THREE.Object3D();
  const terr = new Float32Array(places.length || 1),
    seed = new Float32Array(places.length || 1);
  places.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z);
    o.rotation.set(0, p.yaw ?? 0, 0);
    if (Array.isArray(p.scale)) o.scale.set(...p.scale);
    else o.scale.setScalar(p.scale ?? 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    terr[i] = p.territory ?? -1;
    seed[i] = p.seed ?? (i * 0.618) % 1;
  });
  g.setAttribute('aTerr', new THREE.InstancedBufferAttribute(terr, 1));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  m.count = places.length;
  m.frustumCulled = false;
  return m;
}
