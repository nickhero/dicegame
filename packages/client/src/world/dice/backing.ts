import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import type { Stage } from '../core/stage';
import { slotOf } from './slots';
import type { Tower } from './tower';

/** Half a die seen over its corner, how far the dark reaches beyond the dice, and how far behind them it hangs; for dice of size 1. */
const HALF = 0.44,
  REACH = 0.42,
  BEHIND = 0.5;
/** Close up it stays a rim and does not become a shadow, in pixels of the picture. */
const MOST = 9;

/**
 * The dark behind the dice: houses, trees and flags that stand behind a tower step back around its outline, whatever is
 * in front of it stays as it is. One sheet per tower, turned to the camera, all in one draw call.
 */
export class Backing {
  private readonly mesh: THREE.InstancedMesh;
  private readonly box: THREE.InstancedBufferAttribute;
  private readonly frame: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private reach = REACH;
  private n = 0;

  constructor(
    private readonly stage: Stage,
    count: number,
  ) {
    const g = new THREE.PlaneGeometry(2, 2),
      make = () =>
        new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 4), 4).setUsage(
          THREE.DynamicDrawUsage,
        ) as THREE.InstancedBufferAttribute;
    g.setAttribute('aBox', (this.box = make()));
    g.setAttribute('aFrame', (this.frame = make()));
    this.mesh = new THREE.InstancedMesh(
      g,
      glowMaterial({
        additive: false,
        vertex: 'in vec4 aBox; in vec4 aFrame; flat out vec4 vBox; flat out vec2 vReach; out vec2 vAt;',
        displace:
          'vBox = aBox; vReach = vec2(aFrame.w, -2. / projectionMatrix[2][2]); vAt = p.xy * aFrame.xy + vec2(0., aFrame.z);',
        declarations: /* glsl */ `
        flat in vec4 vBox; flat in vec2 vReach; in vec2 vAt; uniform sampler2D uSceneInfo;
        float beyond(float at, float top) { return top <= 0. ? 9. : length(max(vec2(abs(vAt.x - at) - vBox.y, max(vAt.y - top, -vAt.y)), 0.)); }`,
        fragment: /* glsl */ `
        float d = min(beyond(-vBox.x, vBox.z), beyond(vBox.x, vBox.w)) / vReach.x; d += bayer(gl_FragCoord.xy) * .3; if (d > 1.) discard;
        // not on other dice, crowns and relics (their groups begin at 4), and not on the open sea
        if (texelFetch(uSceneInfo, ivec2(gl_FragCoord.xy), 0).a > .22 || vP.y - behind * vReach.y * viewMatrix[1][2] < .04) discard;
        color = vec4(.07, .05, .2, d < .34 ? .55 : d < .67 ? .33 : .15);`,
      }),
      Math.max(1, count),
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    stage.glow.add(this.mesh);
  }

  begin(): void {
    const { rig, height } = this.stage;
    this.n = 0;
    this.reach = (MOST * rig.now.height) / height;
  }
  put(t: Tower): void {
    const left = t.stack(0),
      right = t.stack(1);
    if (!left && !right) return;
    const e = this.stage.rig.camera.matrixWorld.elements,
      size = t.size,
      reach = Math.min(REACH * size, this.reach),
      [x, , z] = slotOf(4, t.spread),
      apart = (x * e[0] + z * e[2]) * size,
      edge = HALF * size + reach,
      back = BEHIND * size;
    // the tops of the dice lean towards the camera: in the picture a tower is lower than it is
    const top = (h: number) => (h ? h * e[5] + HALF * e[9] * size : 0),
      l = top(left),
      r = top(right),
      wide = Math.abs(apart) + edge,
      tall = (Math.max(l, r) + reach) / 2,
      { x: bx, y: by, z: bz } = t.base;
    this.m.set(
      e[0] * wide,
      e[4] * tall,
      e[8],
      bx + e[4] * tall - e[8] * back,
      e[1] * wide,
      e[5] * tall,
      e[9],
      by + e[5] * tall - e[9] * back,
      e[2] * wide,
      e[6] * tall,
      e[10],
      bz + e[6] * tall - e[10] * back,
      0,
      0,
      0,
      1,
    );
    this.mesh.setMatrixAt(this.n, this.m);
    this.box.setXYZW(this.n, right ? apart : -apart, HALF * size, l, r);
    this.frame.setXYZW(this.n++, wide, tall, tall, reach);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.box.needsUpdate = this.frame.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
