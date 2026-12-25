import * as THREE from 'three';
import { G, GLSL_COMMON } from '../core/globals';
import { playerRow, rampRow } from '../core/ramps';
import type { Stage } from '../core/stage';
import { BARE, EDGE, FILL, H, INK, NOTHING, PLATE, SHADE, SIZE, W, drawPlates, plateRow } from './plates';

/** The middle of a cell, in whole pixels from its lower left. */
const MID_X = Math.floor(W / 2),
  MID_Y = Math.floor(H / 2);

/** Digits in the world, always whole pixels: how many dice a tower has, and "+2" where new ones arrive. */
export class Labels {
  private readonly mesh: THREE.InstancedMesh;
  private readonly spot: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly art = drawPlates();
  private readonly tex: THREE.DataTexture;
  /** Whose land each of them speaks of, -1 = none. */
  private readonly lands: Int16Array;
  private n = 0;

  constructor(
    private readonly stage: Stage,
    private readonly capacity: number,
  ) {
    this.lands = new Int16Array(capacity);
    const t = (this.tex = new THREE.DataTexture(
      this.art,
      SIZE.width,
      SIZE.height,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    ));
    t.unpackAlignment = 1;
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    const g = new THREE.PlaneGeometry(1, 1),
      make = () =>
        new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
          THREE.DynamicDrawUsage,
        ) as THREE.InstancedBufferAttribute;
    g.setAttribute('aSpot', (this.spot = make()));
    g.setAttribute('aShape', (this.shape = make()));
    g.setAttribute('aTone', (this.tone = make()));
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...G, uAtlas: { value: this.tex } },
      vertexShader: /* glsl */ `
        in vec4 aSpot; in vec4 aShape; in vec4 aTone; flat out vec4 vTone; flat out vec2 vCell; out vec2 vPx; uniform vec2 uResolution;
        void main() {
          vec4 c = projectionMatrix * viewMatrix * vec4(aSpot.xyz, 1.); vec2 corner = uv * vec2(${W}., ${H}.);
          vec2 px = floor((c.xy * .5 + .5) * uResolution + .5) + aShape.xy + (corner - vec2(${MID_X}., ${MID_Y}.)) * aSpot.w;
          vPx = corner; vCell = aShape.zw * vec2(${W}., ${H}.); vTone = aTone;
          gl_Position = vec4(px / uResolution * 2. - 1., 0., 1.);
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        uniform sampler2D uAtlas; flat in vec4 vTone; flat in vec2 vCell; in vec2 vPx; out vec4 o;
        void main() {
          ivec2 p = ivec2(vCell) + ivec2(int(vPx.x), ${H - 1} - int(vPx.y)); int v = int(texelFetch(uAtlas, p, 0).r * 255. + .5);
          if (v == ${NOTHING}) discard;
          vec3 ink = ramp(${rampRow('ink')}., .1); if (v == ${SHADE}) { o = vec4(ink, .5 * vTone.w); return; }
          vec3 fill = mix(ramp(${rampRow('bone')}., .94), vec3(1.25), vTone.y);
          vec3 c = v == ${FILL} ? (vTone.z > .5 ? ramp(vTone.x, .9) * 1.05 : fill) : v == ${INK} ? ink : v == ${PLATE} ? ramp(vTone.x, .16 + vTone.y * .3) : ramp(vTone.x, .62 + vTone.y * .3);
          o = vec4(c, vTone.w);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    stage.overlay.add(this.mesh);
  }

  begin(): void {
    this.n = 0;
  }
  private put(
    land: number,
    at: THREE.Vector3,
    dx: number,
    dy: number,
    size: number,
    glyph: number,
    line: number,
    row: number,
    flash: number,
    bare: number,
    alpha: number,
  ): void {
    if (this.n >= this.capacity) return;
    const i = this.n++;
    this.lands[i] = land;
    this.spot.setXYZW(i, at.x, at.y, at.z, size);
    this.shape.setXYZW(i, Math.round(dx), Math.round(dy), glyph, line);
    this.tone.setXYZW(i, row, flash, bare, alpha);
  }
  /** The number of a tower on the plate of its owner. `dx`, `dy` in pixels of the picture, up is positive. */
  plate(
    land: number,
    at: THREE.Vector3,
    dx: number,
    dy: number,
    digit: number,
    owner: number,
    large: boolean,
    flash = 0,
  ): void {
    this.put(land, at, dx, dy, 1, digit, plateRow(owner, large), playerRow(owner), flash, 0, 1);
  }
  /** A sign without a plate, twice as big, in the colour of `row`. */
  bare(at: THREE.Vector3, dx: number, dy: number, glyph: number, row: number, alpha: number): void {
    this.put(-1, at, dx, dy, 2, glyph, BARE, row, 0, 1, alpha);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.spot.needsUpdate = this.shape.needsUpdate = this.tone.needsUpdate = true;
  }

  /** The land whose plate covers a pixel of the picture (from the lower left), or null: read from the very cells that are drawn, the uppermost first. */
  at(x: number, y: number): number | null {
    const { spot, shape, art, stage } = this,
      p = new THREE.Vector3();
    for (let i = this.n - 1; i >= 0; i--) {
      if (this.lands[i] < 0) continue;
      p.set(spot.getX(i), spot.getY(i), spot.getZ(i)).project(stage.rig.camera);
      const cx = Math.floor(x) - Math.floor((p.x * 0.5 + 0.5) * stage.width + 0.5) - shape.getX(i) + MID_X,
        cy = Math.floor(y) - Math.floor((p.y * 0.5 + 0.5) * stage.height + 0.5) - shape.getY(i) + MID_Y;
      if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;
      const v = art[(shape.getW(i) * H + H - 1 - cy) * SIZE.width + shape.getZ(i) * W + cx];
      if (v !== NOTHING && v !== SHADE) return this.lands[i];
    }
    return null;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
    this.mesh.dispose();
  }
}
