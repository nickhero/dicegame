/**
 * The long swell of the sea, once for the graphics card and once for everything that floats.
 * Three waves that never fall into step: [direction x, direction z, waves per unit, speed, share of the height].
 */
const WAVES: readonly (readonly [number, number, number, number, number])[] = [
  [0.88, 0.47, 0.74, 0.62, 0.5],
  [0.42, 0.91, 1.21, 0.86, 0.3],
  [-0.55, 0.83, 1.93, 1.24, 0.2],
];

/** Height of open water at a point, -1..1. Multiply by the swell of the mood, or use `Atmosphere.seaHeight`. */
export function swell(x: number, z: number, time: number): number {
  let h = 0;
  for (const [dx, dz, k, w, a] of WAVES) h += Math.sin((x * dx + z * dz) * k - time * w) * a;
  return h;
}

const f = (n: number): string => n.toFixed(4);
/** `vec3 swell(vec2 xz, float t)`: x = height -1..1, yz = its slope along x and z. */
export const SWELL_GLSL = /* glsl */ `
vec3 swell(vec2 xz, float t) {
  vec3 h = vec3(0.); float a;
  ${WAVES.map(([dx, dz, k, w, a]) => `a = dot(xz, vec2(${f(dx)}, ${f(dz)})) * ${f(k)} - t * ${f(w)}; h += vec3(sin(a), cos(a) * ${f(k)} * vec2(${f(dx)}, ${f(dz)})) * ${f(a)};`).join('\n  ')}
  return h;
}`;
