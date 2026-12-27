import * as THREE from 'three';
import type { BoardContext } from '../contract';
import { glowMaterial } from '../core/material';

const MAX = 64;

/** Light or darkness over whole territories with everything that stands on them: it is laid over the finished picture and asks its depth where it is. */
export class LandLight {
  /** Per territory, 0..1. They fade by themselves unless held up. */
  readonly dark = new Float32Array(MAX);
  readonly glow = new Float32Array(MAX);
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private warm = 2;

  constructor(private readonly ctx: BoardContext) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      glowMaterial({
        additive: false,
        field: ctx.field,
        uniforms: {
          uDark: { value: this.dark },
          uGlow: { value: this.glow },
          uTint: { value: new THREE.Color(1, 0.8, 0.4) },
          uWorld: { value: new THREE.Matrix4() },
          uHeart: { value: new THREE.Vector3() },
        },
        declarations: `uniform float uDark[${MAX}]; uniform float uGlow[${MAX}]; uniform vec3 uTint, uHeart; uniform mat4 uWorld;`,
        fragment: /* glsl */ `
        vec4 w = uWorld * vec4(gl_FragCoord.xy / uResolution * 2. - 1., texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r * 2. - 1., 1.);
        float id = territoryAt(w.xz); if (id < 0. || w.y < .02) discard; int k = int(id + .5); float dark = floor(uDark[k] * 8. + .5) / 8., glow = floor(uGlow[k] * 8. + .5) / 8.;
        float wave = abs(distance(w.xz, uHeart.xy) - uHeart.z), veins = step(.64, vnoise(w.xz * 2.2 + vec2(0., -uTime * .5)));
        if (dark > 0.) color = vec4(vec3(.045, .035, .1) + uTint * .12 * veins, dark * .74); else color = vec4(uTint, glow * .2);
        if (wave < .24 && w.y < 1.1 && glow + dark > .05) color = vec4(uTint * 1.35, wave < .09 ? .62 : .3);`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    ctx.stage.glow.add(this.mesh);
  }

  /** Colour of the light and the veins in the dark; a ring of it runs outwards from a point. */
  tint(rgb: readonly [number, number, number]): void {
    this.mesh.material.uniforms.uTint.value.setRGB(...rgb);
  }
  ring(x: number, z: number, radius: number): void {
    this.mesh.material.uniforms.uHeart.value.set(x, z, radius);
  }

  update(): void {
    let any = this.warm-- > 0;
    for (let i = 0; i < this.ctx.layout.count; i++) any ||= this.dark[i] > 0.02 || this.glow[i] > 0.02;
    this.mesh.visible = any;
    if (!any) return;
    const { rig } = this.ctx.stage,
      cam = rig.camera,
      h = rig.now.height * 1.1,
      u = this.mesh.material.uniforms;
    u.uWorld.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
    this.mesh.quaternion.copy(cam.quaternion);
    this.mesh.scale.set(h * rig.aspect, h, 1);
    this.mesh.position.copy(cam.position).addScaledVector(cam.getWorldDirection(new THREE.Vector3()), 3);
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
