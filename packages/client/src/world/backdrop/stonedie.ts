import * as THREE from 'three';
import { noise2 } from '../core/layout';
import { rampMaterial } from '../core/material';
import { rampRow, type RampName } from '../core/ramps';
import { Copies, matrixOf, type Pose } from './model';

/** Pips of a face value as (u, v) with 1 = half an edge. */
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, 1],
    [1, -1],
  ],
  3: [
    [-1, 1],
    [0, 0],
    [1, -1],
  ],
  4: [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ],
  5: [
    [-1, 1],
    [1, 1],
    [0, 0],
    [-1, -1],
    [1, -1],
  ],
  6: [
    [-1, 1],
    [1, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
  ],
};
const SPREAD = 0.27;
/** Values of the faces +x, -x, +y, -y, +z, -z; opposite ones make seven. */
const FACES = [4, 3, 1, 6, 2, 5];

/** A cube of one unit with worn edges, corners broken off here and there. */
function wornCube(cells: number, wear: number): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1, cells, cells, cells),
    p = box.getAttribute('position'),
    v = new THREE.Vector3(),
    c = new THREE.Vector3(),
    round = 0.035,
    core = 0.5 - round;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.copy(v).clampScalar(-core, core);
    v.sub(c);
    if (v.lengthSq() > 0) v.setLength(round);
    v.add(c);
    const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)].sort((x, y) => y - x),
      edge = Math.max(0, a[1] - 0.36) / 0.14,
      corner = Math.max(0, a[2] - 0.3) / 0.2;
    const n = noise2(v.x * 5 + v.y * 3.1 + 20, v.z * 5 - v.y * 2.3 + 20, 7),
      big = noise2(v.x * 2.2 + 9, v.z * 2.2 + v.y * 2.2 + 9, 3);
    v.multiplyScalar(1 - wear * (edge * edge * Math.max(0, n - 0.35) * 0.16 + corner * Math.max(0, big - 0.42) * 0.75));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const g = box.toNonIndexed();
  box.dispose();
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
}

const pipCode = FACES.map((value, f) => {
  const axis = 'xyz'[f >> 1],
    sign = f % 2 ? '-1.' : '1.',
    uv = axis === 'x' ? 'zy' : axis === 'y' ? 'xz' : 'xy';
  return `if (a.${axis} >= max(a.x, max(a.y, a.z)) - .0001 && vL.${axis} * ${sign} > 0.) { ${PIPS[value].map(([x, y]) => `pip(vL.${uv}, vec2(${(x * SPREAD).toFixed(3)}, ${(y * SPREAD).toFixed(3)}), ${value === 1 ? '.17' : '.098'}, view.${uv} / max(.12, view.${axis} * ${sign}), hole);`).join(' ')} face = v${axis.toUpperCase()} * ${sign}; du = v${uv[0].toUpperCase()}; dv = v${uv[1].toUpperCase()}; }`;
}).join('\n');

/**
 * Colossal dice of weathered stone, half sunk or falling. Pips are deep holes in which an old light still burns.
 * Per copy: `stone` (ramp, or a row of the ramp texture), `heart` (ramp of the light), `glow` 0..1.
 */
export class StoneDice extends Copies {
  private readonly look: THREE.InstancedBufferAttribute;
  constructor(max: number, { wear = 1, cells = 18, moss = true, broken = false } = {}) {
    const g = wornCube(cells, wear),
      look = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('aLook', look);
    super(
      g,
      rampMaterial({
        dither: 0.4,
        side: broken ? THREE.DoubleSide : THREE.FrontSide,
        vertex: 'in vec4 aLook; flat out vec4 vLook; flat out vec3 vX; flat out vec3 vY; flat out vec3 vZ;',
        displace:
          'vLook = aLook; mat3 turn = mat3(modelMatrix * instanceMatrix); vX = normalize(turn[0]); vY = normalize(turn[1]); vZ = normalize(turn[2]);',
        fragment: /* glsl */ `flat in vec4 vLook; flat in vec3 vX; flat in vec3 vY; flat in vec3 vZ;
        struct Hole { float d; float depth; vec2 to; };
        /** One pip as a real hole: where the line of sight, going on behind the surface, meets floor or wall. */
        void pip(vec2 uv, vec2 c, float r, vec2 slant, inout Hole h) {
          vec2 q = uv - c; float d = length(q) / r; if (d > 1.35 || d > h.d) return; h.d = d; h.to = -q / max(length(q), .001);
          if (d < 1.) { float deep = r * .75; vec2 f = q - slant * deep; h.depth = length(f) < r * .93 ? 1. + length(f) / r : .5; if (h.depth < 1.) h.to = -normalize(f); }
        }`,
        surface: /* glsl */ `
        float size = vTerr, seed = vSeed * 37.; vec3 a = abs(vL), q = vL * size + seed, view = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        view = vec3(dot(view, vX), dot(view, vY), dot(view, vZ)); Hole hole = Hole(9., 0., vec2(0.)); vec3 face = s.N, du = vX, dv = vY;
        ${
          broken
            ? /* glsl */ `
        float half_ = floor(vLook.w / 4.); vec3 cut = normalize(vec3(1., .42, .3));
        if (half_ > .5) {
          float side = (dot(vL, cut) + (vnoise(vL.yz * 6.) - .5) * .2 + (vnoise(vL.zx * 17.) - .5) * .05) * (half_ > 1.5 ? -1. : 1.); if (side > 0.) discard;
        }`
            : ''
        }
        ${pipCode}
        s.row = vLook.x; s.group = 4. + mod(vLook.w, 2.);
        vec2 sheet = a.y > max(a.x, a.z) ? q.xz : vec2(q.x + q.z, q.y);
        float grain = fbm(sheet * .8), fine = vnoise(sheet * vec2(2.2, 5.5)), layers = vnoise(vec2(sheet.x * .22, sheet.y * 1.9));
        s.bias = (grain - .5) * .34 + (layers - .5) * .16 - step(.72, fine) * .06; if (s.row == ${rampRow('gold')}.) s.bias = s.bias * .5 + .17;
        float crack = abs(vnoise(sheet * .55 + 5.) + (vnoise(sheet * 2.3) - .5) * .3 - .5); if (crack < .012 + .012 * grain && grain > .47) s.bias -= .3;
        if (hole.d < 1.) {
          float beat = .5 + .5 * sin(uTime * .8 + seed);
          if (hole.depth >= 1.) { float rim = hole.depth - 1.; s.row = vLook.y; s.bias = 0.; s.N = face; s.glow = vLook.z * (1. - rim * .52 + beat * .06 - step(.62, vnoise(sheet * 3. + uTime * .15)) * .1); s.line = 0.; }
          else { s.N = normalize(face * .35 + du * hole.to.x + dv * hole.to.y); s.bias -= .12; s.add = ramp(vLook.y, .55) * vLook.z * .28; }
        } else if (hole.d < 1.2) { s.N = normalize(face - (du * hole.to.x + dv * hole.to.y) * .7); s.bias += .1; s.add = ramp(vLook.y, .6) * vLook.z * .1 * step(1., uNight + .5); }
        ${
          broken
            ? /* glsl */ `
        // through the break one sees the far side from within: painted as the broken face
        if (!gl_FrontFacing) { vec3 c = cut * (half_ > 1.5 ? -1. : 1.), w = vX * c.x + vY * c.y + vZ * c.z; float r = vnoise(q.yz * 1.4) + vnoise(q.zx * 4.) * .5; s.N = normalize(w + (vX * (r - .75) + vY * (vnoise(q.xz * 2.) - .5)) * .9); s.row = vLook.x; s.bias = -.1 + (r - .75) * .3; s.glow = 0.; s.add = vec3(0.); s.line = .5; hole.d = .5; }`
            : ''
        }
        ${
          moss
            ? /* glsl */ `
        float up = s.N.y, tuft = vnoise(s.P.xz * 2.6 + s.P.y), hang = vnoise(vec2((s.P.x - s.P.z) * 1.9, 3.)) * .6 + vnoise(vec2((s.P.x - s.P.z) * 5.3, 9.)) * .4;
        float below = (.5 - vL.y) * size;
        if (mod(vLook.w, 4.) < 1.5 && hole.d > 1.05) {
          if (up > .62 && grain + tuft * .3 > .42) { s.row = tuft > .62 ? ${rampRow('meadow')}. : ${rampRow('grass')}.; s.bias = (vnoise(s.P.xz * 6.) - .5) * .3; }
          else if (vY.y > .5 && below < hang * hang * 3.4 * step(.42, vnoise(vec2((s.P.x - s.P.z) * .35, seed)) + .16)) { s.row = ${rampRow('oak')}.; s.bias = (vnoise(s.P.xy * vec2(7., 5.)) - .5) * .4 + .04; }
        }
        float wet = s.P.y - .25 - vnoise(vec2((s.P.x - s.P.z) * 1.3, 1.)) * .55; if (hole.d > 1.05 && wet < .5) { s.bias -= .1; if (wet < .18) { s.row = ${rampRow('marsh')}.; s.bias -= .04 - (fine - .5) * .2; } }`
            : ''
        }`,
      }),
      max,
    );
    this.look = look;
  }

  put(
    i: number,
    pose: Pose & { size: number },
    look?: {
      stone: RampName | number;
      heart: RampName;
      glow?: number;
      /** Only one part of a broken die (needs `broken`). */ half?: 1 | 2;
      /** Fresh from the sky: nothing grows on it. */ bare?: boolean;
    },
  ): THREE.Matrix4 {
    const m = matrixOf({ ...pose, scale: pose.size });
    this.set(i, m, (i * 0.618) % 1, pose.size);
    if (look) {
      this.look.setXYZW(
        i,
        typeof look.stone === 'number' ? look.stone : rampRow(look.stone),
        rampRow(look.heart),
        look.glow ?? 1,
        (i % 2) + (look.bare ? 2 : 0) + (look.half ?? 0) * 4,
      );
      this.look.needsUpdate = true;
    }
    return m;
  }
  light(i: number, glow: number): void {
    this.look.setZ(i, glow);
    this.look.needsUpdate = true;
  }
}
