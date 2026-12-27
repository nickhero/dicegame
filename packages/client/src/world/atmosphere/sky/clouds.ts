import * as THREE from 'three';
import type { TerritoryField } from '../../core/field';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import { airLayer } from './screen';

/**
 * Low clouds passing in front, built of lit balls. They stay over the open sea at the rim of the picture;
 * only `cover` brings them over everything, for flights through the clouds.
 */
export class Clouds {
  /** 0 = only at the rim, 1 = the whole picture is closed. */
  cover = 0;
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u = {
    uLit: { value: new THREE.Vector3() },
    uDark: { value: new THREE.Vector3() },
    uAmount: { value: 0 },
    uCover: { value: 0 },
    uDrift: { value: new THREE.Vector2() },
    uSun: { value: new THREE.Vector3() },
    uHalf: { value: new THREE.Vector2(1, 1) },
    uKeep: { value: new THREE.Vector2(999, 999) },
  };

  /** `keep`: a place besides the land that shall stay in sight. */
  constructor(
    private readonly stage: Stage,
    field: TerritoryField | null,
    keep?: { x: number; z: number },
  ) {
    if (keep) this.u.uKeep.value.set(keep.x, keep.z);
    this.mesh = airLayer(stage, {
      field,
      order: 30,
      uniforms: this.u,
      declarations: /* glsl */ `
        uniform vec3 uLit, uDark, uSun; uniform vec2 uDrift; uniform float uAmount, uCover; uniform vec2 uHalf, uKeep;
        /** 0..1, how free a place is for clouds: far from land and its towers, near the rim of the picture. */
        float roomAt(vec2 view) {
          vec2 ground = groundUnder(view), n = vNdc + (view - vView) / uHalf; float edge = max(abs(n.x), abs(n.y));
          vec2 below = ground - up.xz / length(up.xz) * 2.6; float clear = min(min(shoreAt(ground), shoreAt(below)), length((ground + below) * .5 - uKeep) - 1.2);
          return smoothstep(1.6, 4.4, clear) * smoothstep(.45, 1., edge + .3 * smoothstep(5., 9., clear) + .16 * abs(n.x * n.y));
        }
        /** Balls of one size melted into one shape. Returns the tone of the light on it (0..3), or -1 beside it. */
        float puffs(vec2 at, float size, float more) {
          vec2 q = at / size, i = floor(q), f = q - i; float tone = -1.;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(x, y), r = hash22(i + g + size * 11.), c = g + .15 + r * .7, there = (i + c) * size;
            float here = vnoise(there * .3 + 5.) * .72 + vnoise(there * .85 + 50.) * .28;
            float grown = (here - 1.02 + more + uAmount * .62 * roomAt(there - uDrift)) * 3.2 + uCover * 1.8; if (grown <= .32) continue;
            float radius = min(grown, 1.) * (.66 + .3 * r.x) * (1. + .05 * sin(uTime * .35 + r.y * 40.));
            for (float k = tone + 1.; k < 4.; k++) { if (length(f - c - uSun.xy * radius * .15 * k) < radius * (1. - k * .17)) tone = k; else break; }
          }
          return tone;
        }`,
      fragment: /* glsl */ `
        if (uCover <= 0. && roomAt(vView) <= 0. && roomAt(vView + uSun.xy) <= 0.) discard;
        vec2 at = vView + uDrift; vec2 torn = at + (vec2(vnoise(at * 4.3), vnoise(at * 4.3 + 9.)) - .5) * .2 + (vec2(vnoise(at * 11.), vnoise(at * 11. + 5.)) - .5) * .09;
        float back = puffs(torn, 2.4, 0.), front = puffs(torn + vec2(.4, .55), 1.3, -.05);
        if (front < 0. && back < 0.) {
          if (puffs(torn + vec2(uSun.x * 1.3, 1.5), 2.4, 0.) < 0.) discard;
          color = vec4(uDark * .25, .24);
        } else {
          float tone = front >= 0. ? front * .28 + .16 : back * .24; if (front < 0. && puffs(torn + vec2(.4 + uSun.x * .22, .75), 1.3, -.05) >= 0.) tone = max(tone - .24, 0.);
          color = vec4(mix(uDark, uLit, tone) * (1. + uFlash * .7), 1.);
        }`,
    });
  }

  update(m: Mood, dt: number, windX: number, windZ: number): void {
    const { u } = this,
      near = THREE.MathUtils.smoothstep(this.stage.rig.now.height, 8, 15),
      e = this.stage.rig.camera.matrixWorld.elements;
    u.uAmount.value = m.clouds * near;
    u.uCover.value = this.cover;
    u.uLit.value.set(...m.cloudLit);
    u.uDark.value.set(...m.cloudDark);
    u.uHalf.value.set(this.stage.rig.camera.right, this.stage.rig.camera.top);
    const speed = (0.12 + 0.55 * m.wind) * dt;
    u.uDrift.value.x -= (windX * e[0] + windZ * e[2]) * speed;
    u.uDrift.value.y -= (windX * e[4] + windZ * e[6]) * speed * 0.6;
    const yaw = THREE.MathUtils.degToRad(m.roadYaw),
      x = Math.sin(yaw),
      z = -Math.cos(yaw);
    u.uSun.value.set(x * e[0] + z * e[2], Math.max(0.5, x * e[4] + z * e[6]), 0).normalize();
    this.mesh.visible = u.uAmount.value > 0.02 || this.cover > 0;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
