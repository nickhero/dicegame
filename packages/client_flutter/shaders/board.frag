#version 460 core
#include <flutter/runtime_effect.glsl>

uniform vec2 uSize;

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
  vec2 centered = uv - vec2(0.5);
  float vignette = clamp(1.0 - dot(centered, centered) * 1.4, 0.0, 1.0);
  vec3 baseBoard = vec3(0.039, 0.051, 0.075);
  vec3 liftBoard = vec3(0.059, 0.075, 0.106);
  float grain = (fbm(uv * 12.0) - 0.5) * 0.03;
  vec3 col = mix(baseBoard, liftBoard, vignette) + vec3(grain);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
