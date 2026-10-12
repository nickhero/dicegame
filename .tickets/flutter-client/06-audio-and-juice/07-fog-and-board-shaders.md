# Ticket 06.7: Fragment Shaders — Atmospheric Fog of War & Slate Board

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `../04-map-rendering/03-layered-map-painter.md`, `../02-ai-and-tactics/04-fog-of-war-masking.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §1, §5.2
- **Target Path**: `packages/client_flutter/shaders/` (`fog.frag`, `board.frag`), `lib/ui/game/shaders/shader_registry.dart`

## Description
Replace the flat black fog shroud with **drifting volumetric mist** that hugs the visibility boundary, and give the
table a subtle procedural slate texture. Implemented with Flutter `FragmentProgram` (works on Impeller, Skia and
CanvasKit/skwasm web).

## Setup
```yaml
# pubspec.yaml
flutter:
  shaders:
    - shaders/fog.frag
    - shaders/board.frag
```
```dart
class ShaderRegistry {
  static ui.FragmentProgram? fog, board;
  static Future<void> load() async {
    try {
      fog = await ui.FragmentProgram.fromAsset('shaders/fog.frag');
      board = await ui.FragmentProgram.fromAsset('shaders/board.frag');
    } catch (_) { /* leave null → painters use gradient fallback (tests, unsupported targets) */ }
  }
}
```

## Fog Shader Concept
- Input `uMask` (sampler2D): low-res (¼ resolution) visibility mask rendered from fogged territory paths (white = fog) via `PictureRecorder` → `toImageSync`, re-rendered only when visibility changes.
- Shader samples the mask with a 5-tap blur → soft boundary, adds 3-octave fBm noise scrolled by `uTime` (wind drift, 0.02 uv/s), and a brighter "rim" where the mask gradient is high → mist edges glow faintly in `accent`@8%.
```glsl
#include <flutter/runtime_effect.glsl>
uniform vec2 uSize;
uniform float uTime;
uniform sampler2D uMask;
out vec4 fragColor;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<3;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }

void main(){
  vec2 uv = FlutterFragCoord().xy / uSize;
  float m = texture(uMask, uv).r;                       // + 4 offset taps for softness (omitted)
  float n = fbm(uv * 6.0 + vec2(uTime * .02, uTime * .013));
  float density = smoothstep(.15, .85, m) * (.78 + .22 * n);
  float rim = smoothstep(.2, .5, m) - smoothstep(.5, .8, m);
  vec3 col = mix(vec3(.04, .05, .075), vec3(.49, .96, 1.0), rim * .08);
  fragColor = vec4(col * density, density * .92);       // premultiplied
}
```
- Fog reveal when visibility expands (conquest): mask cross-fades over 600 ms → mist "burns off" with a short bright rim flash.
- Fogged territories show **no dice and no owner color**, only the faint tile silhouette (gutter lines remain) — consistent with the masking rules in 02.4.

## Board Shader
- Procedural slate: low-frequency fBm tonal variation (±3% luminance around `board`), fine grain, radial vignette (center `boardLift`). Static → rendered once into the cached L0 picture/image, never animated.

## Tasks
- [ ] Write `fog.frag`, `board.frag`; register in pubspec.
- [ ] `ShaderRegistry` with graceful fallback (null → gradient + noise image).
- [ ] `FogMaskBuilder` (low-res mask image, rebuilt on visibility change only).
- [ ] Integrate as L0 / L7 in `MapPainter` (04.3); fog animates via a 30 FPS throttled time uniform on mobile to save battery (`full` tier: 60).
- [ ] `GraphicsTier.lite`: static fog (no time uniform updates).

## Acceptance Criteria
- [ ] Fog boundary is soft and drifting; no hard black rectangles anywhere.
- [ ] Fog layer ≤ 1.5 ms GPU per frame on mid-range mobile.
- [ ] Headless `flutter test` passes using the fallback path.
