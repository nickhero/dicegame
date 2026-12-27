import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import { Sculpt } from '../core/sculpt';

/** What a war leaves behind: crowns and gates for the one, blunt swords and a wreck for the others. */

/** Crown for a die, 1 unit across. */
export function crown(): THREE.BufferGeometry {
  const s = new Sculpt()
    .cylinder(0.5, 0.46, 0.2, 16, { ramp: 'gold', bias: 0.1 })
    .cylinder(0.53, 0.53, 0.06, 16, { ramp: 'gold', at: [0, -0.1, 0], bias: -0.1 })
    .cylinder(0.4, 0.4, 0.22, 12, { ramp: 'owner', at: [0, 0.01, 0] })
    .ball(0.36, 1, { ramp: 'owner', at: [0, 0.14, 0], scale: [1, 0.6, 1] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2,
      x = Math.sin(a) * 0.49,
      z = Math.cos(a) * 0.49;
    s.cone(0.12, 0.42, 4, { ramp: 'gold', at: [x, 0.28, z], rot: [0, a, 0], bias: 0.14 })
      .ball(0.065, 1, { ramp: 'gold', at: [x, 0.52, z], bias: 0.25 })
      .box(0.09, 0.09, 0.05, {
        ramp: i % 2 ? 'crystal' : 'ember',
        at: [x * 1.04, 0, z * 1.04],
        rot: [0, a, Math.PI / 4],
        glow: 0.7,
      });
  }
  return s.build();
}

/** Tall tower of a gate from which a banner hangs, 1.6 wide and 9 high. */
export function bannerTower(): THREE.BufferGeometry {
  const s = new Sculpt()
    .box(1.7, 1, 1.7, { ramp: 'rock', at: [0, 0.5, 0] })
    .box(1.35, 7.4, 1.35, { ramp: 'wall', at: [0, 4, 0] })
    .box(1.75, 0.5, 1.75, { ramp: 'wall', at: [0, 7.5, 0], bias: 0.05 })
    .cone(1.3, 2.3, 4, { ramp: 'owner', at: [0, 9.3, 0], rot: [0, Math.PI / 4, 0] })
    .cylinder(0.04, 0.04, 0.9, 4, { ramp: 'gold', at: [0, 10.7, 0] });
  for (let i = -2; i <= 2; i++)
    for (const q of [-1, 1])
      s.box(0.2, 0.26, 0.2, { ramp: 'wall', at: [i * 0.38, 7.86, q * 0.78] }).box(0.2, 0.26, 0.2, {
        ramp: 'wall',
        at: [q * 0.78, 7.86, i * 0.38],
      });
  for (const y of [1.6, 6.9])
    for (const q of [-1, 1])
      s.box(0.24, 0.5, 0.06, { ramp: 'ember', at: [q * 0.36, y, 0.68], glow: 1 }).box(0.06, 0.5, 0.24, {
        ramp: 'ember',
        at: [-0.68, y, q * 0.36],
        glow: 1,
      });
  s.box(2.9, 0.12, 0.12, { ramp: 'gold', at: [0, 6.6, 0.95] });
  for (const q of [-1, 1])
    s.box(0.1, 0.1, 0.5, { ramp: 'iron', at: [q * 0.5, 6.6, 0.75] }).ball(0.13, 1, {
      ramp: 'gold',
      at: [q * 1.45, 6.6, 0.95],
      bias: 0.15,
    });
  return s.build();
}
/** Curtain wall with battlements along x. */
export function rampart(length: number, height = 1.7): THREE.BufferGeometry {
  const s = new Sculpt()
    .box(length, height, 0.7, { ramp: 'wall', at: [0, height / 2, 0] })
    .box(length, 0.14, 0.9, { ramp: 'wall', at: [0, height, 0], bias: 0.05 });
  for (let x = -length / 2 + 0.2; x < length / 2; x += 0.5)
    s.box(0.26, 0.28, 0.2, { ramp: 'wall', at: [x, height + 0.2, 0.34] });
  return s.build();
}
/** A lantern of paper that rises by itself. */
export const skyLantern = (): THREE.BufferGeometry =>
  new Sculpt()
    .cylinder(0.17, 0.11, 0.34, 7, { ramp: 'ember', glow: 0.84 })
    .cylinder(0.12, 0.11, 0.05, 7, { ramp: 'gold', at: [0, -0.18, 0], glow: 1 })
    .build();

export const sword = (): THREE.BufferGeometry =>
  new Sculpt()
    .box(0.12, 1.15, 0.035, { ramp: 'iron', at: [0, 0.55, 0], bias: 0.12 })
    .box(0.44, 0.08, 0.09, { ramp: 'gold', at: [0, 1.14, 0] })
    .cylinder(0.04, 0.04, 0.3, 5, { ramp: 'wood', at: [0, 1.32, 0] })
    .ball(0.07, 1, { ramp: 'gold', at: [0, 1.5, 0] })
    .build();
export const shield = (): THREE.BufferGeometry =>
  new Sculpt()
    .cylinder(0.42, 0.42, 0.08, 12, { ramp: 'owner', rot: [Math.PI / 2, 0, 0] })
    .cylinder(0.46, 0.46, 0.05, 12, { ramp: 'iron', at: [0, 0, -0.02], rot: [Math.PI / 2, 0, 0] })
    .ball(0.11, 1, { ramp: 'iron', at: [0, 0, 0.06], bias: 0.15 })
    .build();
/** Pole with a yard for a banner to its right, 5.2 high. */
export const bannerPole = (): THREE.BufferGeometry =>
  new Sculpt()
    .cylinder(0.05, 0.08, 5.2, 6, { ramp: 'wood', at: [0, 2.6, 0] })
    .box(1.75, 0.09, 0.09, { ramp: 'wood', at: [0.72, 5.08, 0], bias: 0.06 })
    .ball(0.12, 1, { ramp: 'gold', at: [0, 5.28, 0] })
    .build();
/** Ribs and keel of a stranded ship along x, about 5 long. */
export function wreck(): THREE.BufferGeometry {
  const s = new Sculpt().box(4.8, 0.16, 0.2, { ramp: 'wood', at: [0, 0.05, 0], rot: [0, 0, 0.05] });
  for (let i = 0; i < 8; i++) {
    const x = -2.1 + i * 0.6,
      size = Math.sin(((i + 1) / 9) * Math.PI),
      gone = i === 3 ? 0.5 : i === 5 ? 0.7 : 1;
    for (const q of [-1, 1])
      s.cylinder(0.045, 0.09, 1.5 * size * (q > 0 ? gone : 1), 5, {
        ramp: 'wood',
        at: [x, 0.62 * size, q * (0.34 + 0.4 * size)],
        rot: [q * 0.42, 0, 0],
        bias: -0.05,
      });
  }
  for (let i = 0; i < 3; i++)
    s.box(2.6, 0.18, 0.05, {
      ramp: 'wood',
      at: [-0.9 + i * 0.35, 0.35 + i * 0.24, -0.72 - i * 0.09],
      rot: [-0.42, 0, 0.03],
      bias: 0.04,
    });
  return s.cylinder(0.07, 0.11, 3.1, 6, { ramp: 'wood', at: [0.4, 1.3, 0.1], rot: [0.25, 0, -0.62] }).build();
}

/** Turning rays of light behind something great; faces the viewer as far as the scene does. */
export function rays(color: readonly [number, number, number], size: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    glowMaterial({
      uniforms: { uColor: { value: new THREE.Vector3(...color) } },
      declarations: 'uniform vec3 uColor;',
      fragment: /* glsl */ `
    vec2 q = vUv * 2. - 1.; float d = length(q), a = atan(q.y, q.x); float beam = max(sin(a * 7. + uTime * .22), sin(a * 5. - uTime * .15 + 2.) * .8);
    float v = smoothstep(.25, .9, beam) * smoothstep(1., .1, d) + smoothstep(.5, 0., d) * .6; v = floor(v * 5. + bayer(gl_FragCoord.xy) * .8) / 5.; if (v <= 0.) discard; color = vec4(uColor * v * .5, 1.);`,
    }),
  );
}
