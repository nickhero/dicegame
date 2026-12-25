import * as THREE from 'three';
import { G, GLSL_COMMON } from '../../core/globals';
import { FIELD_GLSL, type TerritoryField } from '../../core/field';
import type { Stage } from '../../core/stage';

/**
 * A layer of air over the whole picture, one draw call. `fragment` sets `vec4 color` and may use
 *   vView   point on the picture plane in units, fixed to the world
 *   vNdc    -1..1 over the picture
 *   px      whole pixel, counted from the lower left
 *   right, up      axes of the picture in the world
 *   groundUnder(view), behind()   the point of the sea under a pixel, and what is really drawn there
 *   shoreAt(xz)    distance to the land (large without a board)
 */
export function airLayer(
  stage: Stage,
  o: {
    fragment: string;
    declarations?: string;
    uniforms?: Record<string, THREE.IUniform>;
    field: TerritoryField | null;
    additive?: boolean;
    order: number;
  },
): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { ...G, ...(o.field?.uniforms ?? {}), ...(o.uniforms ?? {}) },
    vertexShader: /* glsl */ `
      out vec2 vNdc; out vec2 vView; flat out vec2 vDepth;
      void main() {
        vNdc = position.xy; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vView = vec2(dot(cameraPosition, r), dot(cameraPosition, u)) + position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        vDepth = vec2(projectionMatrix[2][2], projectionMatrix[3][2]); gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: /* glsl */ `
      layout(location = 0) out vec4 oColor; in vec2 vNdc; in vec2 vView; flat in vec2 vDepth;
      ${GLSL_COMMON}
      ${o.field ? FIELD_GLSL : ''}
      uniform sampler2D uSceneDepth;
      vec3 right, up;
      ${o.field ? 'float shoreAt(vec2 p) { vec2 e = uMapSize * .5 - .05, q = clamp(p, -e, e); return length(p - q) - distancesAt(q).y; }' : 'float shoreAt(vec2 p) { return 8.; }'}
      vec2 groundUnder(vec2 v) { return right.xz * v.x + up.xz / dot(up.xz, up.xz) * v.y; }
      vec3 behind() {
        float z = (texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r * 2. - 1. - vDepth.y) / vDepth.x; vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        return right * vView.x + up * vView.y + back * (dot(cameraPosition, back) + z);
      }
      vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      ${o.declarations ?? ''}
      void main() {
        right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec2 px = floor(gl_FragCoord.xy); vec4 color = vec4(0.);
        ${o.fragment}
        oColor = color;
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.order;
  stage.glow.add(mesh);
  return mesh;
}
