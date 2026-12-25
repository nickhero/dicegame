import * as THREE from 'three';
import { SIGILS } from '../../ui/kit/sigils';
import { PLAYER_ROW } from '../core/ramps';
import { propMaterial, Copies } from './model';

/** All signs side by side, 9 x 9 dots each. */
function sigilTexture(): THREE.DataTexture {
  const n = SIGILS.length,
    d = new Uint8Array(n * 9 * 9);
  SIGILS.forEach((rows, k) =>
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        d[(8 - y) * n * 9 + k * 9 + x] = c === '#' ? 255 : 0;
      }),
    ),
  );
  const t = new THREE.DataTexture(d, n * 9, 9, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** GLSL: the sign of the player `who` at `uv` 0..1. */
const SIGIL_GLSL = /* glsl */ `uniform sampler2D uSigils; bool signAt(float who, vec2 uv) { if (any(lessThan(uv, vec2(0.))) || any(greaterThanEqual(uv, vec2(1.)))) return false; return texelFetch(uSigils, ivec2(int(mod(who, ${SIGILS.length}.)) * 9 + int(uv.x * 9.), int(uv.y * 9.)), 0).r > .5; }`;

/**
 * Sails and banners in the colours of their player, with the sign on them. The sheet hangs in the xy plane, 1 x 1,
 * upper edge at y = 0; per copy `seed` = player and `extra` = 1 for a sail (fixed below, bellied), 0 for a banner (free below).
 */
export class Cloths extends Copies {
  private readonly signs: THREE.DataTexture;
  constructor(max: number, { torn = false } = {}) {
    const signs = sigilTexture(),
      g = new THREE.PlaneGeometry(1, 1, 8, 10);
    g.translate(0, -0.5, 0);
    super(
      g,
      propMaterial(
        /* glsl */ `
      s.row = ${PLAYER_ROW}. + mod(vSeed, 8.); vec2 q = vec2(vL.x + .5, -vL.y); s.bias = -.02 + (fract(q.x * 4.) - .5) * .1; s.line = .8; s.group = 6.;
      if (vTerr < .5 && q.y > .86 + .14 * abs(q.x * 2. - 1.) * step(.0, 1.)) discard;
      ${torn ? 'if (q.y > .45 + vnoise(vec2(q.x * 7., 2.)) * .6 || vnoise(q * vec2(6., 9.) + 3.) > .82) discard;' : ''}
      bool mark = signAt(vSeed, (vec2(q.x, 1. - q.y) - vec2(.18, vTerr > .5 ? .22 : .3)) / vec2(.64, vTerr > .5 ? .64 : .5));
      if (mark) s.bias += .42; else if (min(q.x, 1. - q.x) < .07 || q.y < .05) s.bias += .26;`,
        {
          side: THREE.DoubleSide,
          fragment: SIGIL_GLSL,
          uniforms: { uSigils: { value: signs } },
          displace: /* glsl */ `float free = 1. - step(.5, aTerr), down = -p.y;
        p.z += mix(sin(down * 3.1416) * .3 * (1. - pow(abs(p.x * 2.), 3.) * .5) * (.85 + .15 * sin(uTime * 1.3 + aSeed)), (sin(down * 5. - uTime * 3.2 + aSeed * 2. + p.x * 2.) * .11 + .06) * down * (.5 + uWind.z), free);
        p.x += free * sin(down * 4. - uTime * 2.6 + aSeed) * .05 * down;`,
        },
      ),
      max,
    );
    this.signs = signs;
  }
  dispose(): void {
    this.signs.dispose();
  }
}
