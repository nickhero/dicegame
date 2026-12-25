#version 460 core
#include <flutter/runtime_effect.glsl>

uniform vec2 uSize;
uniform float uTime;
uniform sampler2D uMask;

out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = FlutterFragCoord().xy / uSize;
  float m = texture(uMask, uv).r;
  float n = fbm(uv * 6.0 + vec2(uTime * 0.02, uTime * 0.013));
  float density = smoothstep(0.15, 0.85, m) * (0.78 + 0.22 * n);
  float rim = smoothstep(0.2, 0.5, m) - smoothstep(0.5, 0.8, m);
  vec3 col = mix(vec3(0.04, 0.05, 0.075), vec3(0.49, 0.96, 1.0), rim * 0.08);
  fragColor = vec4(col * density, density * 0.92);
}
