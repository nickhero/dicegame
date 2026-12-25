import * as THREE from 'three';
import { SIGILS } from '../../ui/kit/sigils';
import type { TerritoryField } from '../core/field';
import { PLAYER_ROW, rampRow } from '../core/ramps';
import { scatter } from '../core/sculpt';
import type { Standard } from './plan';
import { objectMaterial } from './objectShader';
import { FACING } from './sight';
import { rngOf } from './random';

/** Height of the beam the cloth hangs from, and the size of the cloth. */
export const BEAM = 1.24;
const CLOTH = { w: 0.5, h: 0.72 };

function sigilTexture(): THREE.DataTexture {
  const n = SIGILS.length,
    data = new Uint8Array(n * 9 * 9);
  SIGILS.forEach((rows, q) =>
    rows.forEach((line, y) =>
      [...line].forEach((c, x) => {
        data[y * n * 9 + q * 9 + x] = c === '#' ? 255 : 0;
      }),
    ),
  );
  const t = new THREE.DataTexture(data, n * 9, 9, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/**
 * The cloth on every standard, with the sign of the ruler. When a conquest comes near it slides down the pole, and
 * once the front has passed, the new one goes up.
 */
export class Banners {
  readonly mesh: THREE.InstancedMesh;
  private readonly sigils = sigilTexture();

  constructor(standards: readonly Standard[], field: TerritoryField) {
    const cloth = new THREE.PlaneGeometry(CLOTH.w, CLOTH.h, 6, 8).translate(0, -CLOTH.h / 2, 0),
      rng = rngOf(5);
    const mat = objectMaterial(field, {
      vertex: 'out vec2 vCloth;',
      fragment: 'in vec2 vCloth; uniform sampler2D uSigils;',
      uniforms: { uSigils: { value: this.sigils } },
      displace: /* glsl */ `
        vCloth = uv; vec3 at = vFoot; float front = frontAt(aTerr, at.xz), way = max(.4, distance(at.xz, standing(aTerr, 2).yz));
        float down = front > 8. ? 0. : front < 0. ? smoothstep(-way, 0., front) : 1. - smoothstep(.3, 3.6, front), hang = 1. - uv.y;
        float wind = .35 + uWind.z, k = uTime * (2. + uWind.z) + aSeed * 6.3, fold = hang * 5. - k, side = p.x * 5.;
        p.z += (sin(fold + side) * .035 + .05 * hang) * wind * (.3 + hang); n = normalize(vec3(-cos(fold + side) * .3 * wind, .1, 1.));
        p.x += sin(k * .6 + hang * 2.) * .03 * hang * wind; p.y = p.y * (1. - down * .7) - down * .95; p *= presence(aTerr);`,
      surface: /* glsl */ `
        vec2 cell = floor(vec2(vCloth.x, 1. - vCloth.y) * vec2(11., 15.)); float own = ownerRow(vTerr, s.P.xz); s.row = own; s.bias = -.13; s.glow = 0.;
        if (cell.y > 12. && abs(cell.x - 5.) < (cell.y - 12.) * 1.6) discard;
        if (cell.x < .5 || cell.x > 9.5 || cell.y < .5) { s.row = ${rampRow('gold')}.; s.bias = -.1; }
        ivec2 m = ivec2(cell) - ivec2(1, 2);
        if (own > ${PLAYER_ROW}. - .5 && m.x >= 0 && m.x < 9 && m.y >= 0 && m.y < 9 && texelFetch(uSigils, ivec2(int(own - ${PLAYER_ROW}. + .5) * 9 + m.x, m.y), 0).r > .5) { s.row = ${rampRow('bone')}.; s.bias = .04; }`,
    });
    mat.side = THREE.DoubleSide;
    this.mesh = scatter(
      cloth,
      mat,
      standards.map((s) => ({
        x: s.x + Math.sin(FACING) * 0.045,
        y: s.y + BEAM,
        z: s.z + Math.cos(FACING) * 0.045,
        yaw: FACING,
        territory: s.territory,
        seed: rng(),
      })),
    );
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.sigils.dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
