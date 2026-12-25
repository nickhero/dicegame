import * as THREE from 'three';
import type { TerritoryField } from '../../core/field';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import { airLayer } from './screen';

type Layer = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

/** Mist lying low, shafts of light, rain. Each is one layer over the picture and is left out when it is not there. */
export class Air {
  private readonly mist: Layer;
  private readonly rays: Layer;
  private readonly rain: Layer;
  private readonly u = {
    uMist: { value: 0 },
    uMistColor: { value: new THREE.Vector3() },
    uRays: { value: 0 },
    uRayColor: { value: new THREE.Vector3() },
    uRayFrom: { value: new THREE.Vector2() },
    uRain: { value: 0 },
    uRainColor: { value: new THREE.Vector3() },
    uSlant: { value: 0.3 },
  };

  constructor(
    private readonly stage: Stage,
    field: TerritoryField | null,
  ) {
    this.mist = airLayer(stage, {
      field,
      order: -20,
      uniforms: this.u,
      declarations: 'uniform float uMist; uniform vec3 uMistColor;',
      fragment: /* glsl */ `
        vec3 p = behind(); float shore = shoreAt(p.xz), low = 1. - smoothstep(.35, 1.5, p.y);
        if (low <= 0.) discard;
        vec2 q = vec2(vView.x * .3 - uTime * .035, vView.y * .8);
        float bank = fbm(q) * .72 + fbm(q * vec2(2.6, 2.1) + 20. + uTime * .03) * .28;
        // thick along the coast, thin on land: borders must stay readable
        float place = shore > 0. ? smoothstep(6., .8, shore) : .62; float m = (bank - .72 + .3 * uMist * place) * 5. + bayer(gl_FragCoord.xy) * .3;
        float a = clamp(floor(m * 3.) / 3., 0., 1.) * low; if (a <= 0.) discard;
        color = vec4(uMistColor, a * (shore > 0. ? .55 : .3) * min(1., uMist * 2.));`,
    });
    this.rays = airLayer(stage, {
      field: null,
      additive: true,
      order: 6,
      uniforms: this.u,
      declarations: 'uniform float uRays; uniform vec3 uRayColor; uniform vec2 uRayFrom;',
      fragment: /* glsl */ `
        vec2 at = vNdc * vec2(uResolution.x / uResolution.y, 1.) - uRayFrom; float far = length(at), a = atan(at.y, at.x);
        float shaft = vnoise(vec2(a * 9. + uTime * .035, uTime * .05)) * .6 + vnoise(vec2(a * 23. - uTime * .05, 4. + uTime * .07)) * .4;
        float v = smoothstep(.5, .78, shaft) * smoothstep(4.2, 1., far) * uRays;
        v = floor(v * 5. + bayer(gl_FragCoord.xy) * .8 + .5) / 5.; if (v <= 0.) discard;
        color = vec4(uRayColor * v * .24, 1.);`,
    });
    this.rain = airLayer(stage, {
      field: null,
      order: 16,
      uniforms: this.u,
      declarations: 'uniform float uRain, uSlant; uniform vec3 uRainColor;',
      fragment: /* glsl */ `
        for (int i = 0; i < 3; i++) {
          float k = float(i), lane = 6. + k * 5., speed = 330. + k * 130., len = 6. + k * 6.;
          float x = floor(px.x + px.y * uSlant + k * 17.), col = floor(x / lane), r = hash21(vec2(col, k * 9. + 1.));
          float y = px.y + uTime * speed * (.85 + r * .3) + r * 900., gap = 70. + 90. * r, drop = floor(y / gap);
          vec2 s = hash22(vec2(col * 1.7 + drop * 3.1, drop + k)); if (s.x > uRain * .85) continue;
          if (x - col * lane == floor(s.y * lane) && mod(y, gap) < len) { color = vec4(uRainColor, .34 + .18 * k); }
        }
        if (color.a <= 0.) discard;`,
    });
  }

  update(m: Mood, wind: THREE.Vector3): void {
    const { u, stage } = this,
      e = stage.rig.camera.matrixWorld.elements,
      yaw = THREE.MathUtils.degToRad(m.roadYaw),
      x = Math.sin(yaw),
      z = -Math.cos(yaw);
    const side = x * e[0] + z * e[2];
    u.uMist.value = m.mist;
    u.uMistColor.value.set(...m.haze).lerp(new THREE.Vector3(1, 1, 1), 0.35);
    u.uRays.value = m.rays;
    u.uRayColor.value.set(...m.glint);
    u.uRayFrom.value.set(side * stage.rig.aspect * 1.25, 1.9);
    u.uRain.value = m.rain;
    u.uRainColor.value.set(0.75, 0.86, 0.95);
    u.uSlant.value = 0.12 + 0.3 * m.wind * (wind.x * e[0] + wind.y * e[2]);
    this.mist.visible = m.mist > 0.02;
    this.rays.visible = m.rays > 0.02;
    this.rain.visible = m.rain > 0.02;
  }
  dispose(): void {
    for (const l of [this.mist, this.rays, this.rain]) {
      l.geometry.dispose();
      l.material.dispose();
      l.removeFromParent();
    }
  }
}
