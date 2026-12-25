import * as THREE from 'three';
import { G, GLSL_COMMON } from './globals';

const VS = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VS,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

/** The look of the finished picture. The atmosphere moves these with the time of day. */
export const GRADE = {
  /** Mist over what is far from the middle of the map: its colour, its colour towards the light, how thick (0..1). */
  uHaze: { value: new THREE.Color(0.5, 0.6, 0.75) },
  uHazeSun: { value: new THREE.Color(0.9, 0.9, 0.8) },
  uHazeAmount: { value: 0 },
  /** Direction of the light on the ground, and where the mist begins and is thickest, in units from the middle. */
  uHazeDir: { value: new THREE.Vector2(1, 0) },
  uHazeRange: { value: new THREE.Vector2(11.5, 25) },
  /** 1 = as much mist in front of the middle as behind it, 0 = none in front (views from low above the water). */
  uHazeFront: { value: 1 },
  uSaturation: { value: 1 },
  uContrast: { value: 1 },
  uGain: { value: new THREE.Color(1, 1, 1) },
  uLift: { value: new THREE.Color(0, 0, 0) },
  /** Added to the dark and to the bright parts. */
  uToneLow: { value: new THREE.Color(0, 0, 0) },
  uToneHigh: { value: new THREE.Color(0, 0, 0) },
  uVignette: { value: 0.35 },
  uBloom: { value: 0.8 },
  /** Colour of outlines, multiplied into the surface. */
  uInk: { value: new THREE.Color(0.34, 0.3, 0.46) },
  /** 0 = open, 1 = closed: tumbling dice cover the picture with `uWipeColor`, from the middle outwards. */
  uWipe: { value: 0 },
  uWipeColor: { value: new THREE.Color(0.027, 0.027, 0.06) },
};

/** From the raw picture to the screen: outlines, effects, bloom, grading, whole pixels. */
export class PostChain {
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.Camera();
  private rtA!: THREE.WebGLRenderTarget;
  private blurs: THREE.WebGLRenderTarget[] = [];
  private readonly outlineMat: THREE.ShaderMaterial;
  private readonly brightMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly finalMat: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.outlineMat = pass(
      /* glsl */ `
      ${GLSL_COMMON}
      uniform sampler2D tColor, tInfo, tDepth; uniform vec3 uInk, uHaze, uHazeSun; uniform vec2 uHazeDir, uHazeRange; uniform float uSpan, uHazeAmount, uHazeFront; uniform mat4 uUnproject; uniform vec3 uSunView; out vec4 o;
      vec3 nrm(vec4 i) { vec2 n = i.xy * 2. - 1.; return vec3(n, sqrt(max(0., 1. - dot(n, n)))); }
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(tColor, 0) - 1;
        vec3 c = texelFetch(tColor, p, 0).rgb; vec4 info = texelFetch(tInfo, p, 0); float d = texelFetch(tDepth, p, 0).r;
        float edge = 0., crest = 0.; vec3 n = nrm(info);
        ivec2 off[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
        float dd[4]; vec4 ii[4];
        for (int i = 0; i < 4; i++) { ivec2 q = clamp(p + off[i], ivec2(0), hi); dd[i] = (texelFetch(tDepth, q, 0).r - d) * uSpan; ii[i] = texelFetch(tInfo, q, 0); }
        // a plane seen at an angle has equal steps on both sides: only what sticks out of that is an edge
        float lx = max(dd[0], dd[1]) - max(0., -min(dd[0], dd[1])), ly = max(dd[2], dd[3]) - max(0., -min(dd[2], dd[3]));
        edge = step(.3, max(lx, ly));
        for (int i = 0; i < 4; i++) {
          if (abs(ii[i].a - info.a) > .03 && dd[i] > -.02) edge = 1.;
          if (abs(dd[i]) < .22) crest = max(crest, dot(n, uSunView) - dot(nrm(ii[i]), uSunView));
        }
        c *= mix(vec3(1.), uInk, edge * info.b);
        c *= 1. + step(.32, crest) * (1. - edge) * .16 * info.b;
        vec4 w = uUnproject * vec4((gl_FragCoord.xy / vec2(hi + 1)) * 2. - 1., d * 2. - 1., 1.);
        if (uHazeAmount > 0.) {
          // banks of mist, drawn out along the picture, thicker far away and towards the light
          vec2 right = normalize(uUnproject[0].xz), away = vec2(right.y, -right.x); float across = dot(w.xz, right), deep = dot(w.xz, away);
          vec2 q = vec2(across * .11 + uTime * .012, deep * .34);
          float bank = fbm(q) * .7 + fbm(q * vec2(2.7, 2.2) + 30. - uTime * .02) * .3;
          float dist = length(w.xz * vec2(.86, 1.)) * mix(uHazeFront, 1., smoothstep(-9., 6., deep)) + max(deep, 0.) * .16 + (bank - .5) * 9., toLight = dot(normalize(w.xz + .001), uHazeDir);
          float far = smoothstep(uHazeRange.x, uHazeRange.y, dist + max(toLight, 0.) * 1.5) * uHazeAmount * (1. - smoothstep(1., 1.5, max(c.r, max(c.g, c.b))));
          float torn = vnoise(vec2(across * 2.4 + uTime * .1, deep * 7.)) - .5;
          // what floats this high is drawn in front of everything (the dice of a fight): no mist lies before it
          far *= 1. - smoothstep(5., 8., w.y);
          far = floor(far * 6. + torn * .7 + .5) / 6.;
          c = mix(c, mix(uHaze, uHazeSun, floor(smoothstep(-.1, 1., toLight + (bank - .5) * .8) * 5. + torn + .5) / 5.), clamp(far, 0., 1.));
        }
        o = vec4(c, 1.);
      }`,
      {
        ...G,
        ...GRADE,
        tColor: { value: null },
        tInfo: { value: null },
        tDepth: { value: null },
        uSpan: { value: 159 },
        uUnproject: { value: new THREE.Matrix4() },
        uSunView: { value: new THREE.Vector3() },
      },
    );
    this.brightMat = pass(
      'precision highp float; uniform sampler2D t; in vec2 vUv; out vec4 o; void main() { vec3 c = texture(t, vUv).rgb; o = vec4(max(c - .98, 0.), 1.); }',
      { t: { value: null } },
    );
    this.blurMat = pass(
      `precision highp float; uniform sampler2D t; uniform vec2 d; in vec2 vUv; out vec4 o;
      void main() { vec3 c = texture(t, vUv).rgb * .29; c += (texture(t, vUv + d * 1.4).rgb + texture(t, vUv - d * 1.4).rgb) * .235; c += (texture(t, vUv + d * 3.3).rgb + texture(t, vUv - d * 3.3).rgb) * .12; o = vec4(c, 1.); }`,
      { t: { value: null }, d: { value: new THREE.Vector2() } },
    );
    this.finalMat = pass(
      /* glsl */ `precision highp float;
      uniform sampler2D tColor, tB0, tB1, tB2; uniform vec2 uShift, uSmall; uniform float uScale, uBloom, uSaturation, uContrast, uVignette, uWipe, uTime; uniform vec3 uGain, uLift, uToneLow, uToneHigh, uWipeColor; out vec4 o;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      /** Dice tumble over the picture from its middle outwards, grow into each other and close it. */
      vec3 wipe(vec3 c, vec2 px) {
        const float SIZE = 26.; vec2 cell = floor((px - uSmall * .5) / SIZE), mid = (cell + .5) * SIZE + floor(uSmall * .5); float r = h(cell + 7.);
        float start = length(mid - uSmall * .5) / length(uSmall * .5) * .6 + r * .14, k = clamp((uWipe * 1.01 - start) / .25, 0., 1.); if (k <= 0.) return c;
        k = k * k * (3. - 2. * k); float a = (1. - k) * (r < .5 ? -2.2 : 2.2), half_ = k * SIZE * .5; vec2 q = px + .5 - mid; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
        float m = max(abs(q.x), abs(q.y)); if (m > half_ && k < 1.) return c;
        vec3 edge = mix(vec3(1., .78, .36), uWipeColor, smoothstep(.72, 1., k)), face = mix(uWipeColor * 2. + vec3(.08, .06, .17), uWipeColor, smoothstep(.72, 1., k));
        if (k >= 1.) return uWipeColor; if (m > half_ - 1.2) return edge;
        vec2 t = (q / half_ * 1.3 + 1.) * 1.5, i = floor(t), f = abs(fract(t) - .5); if (min(i.x, i.y) < 0. || max(i.x, i.y) > 2.) return face; float n = 1. + floor(h(cell + 3.) * 6.); bool mid3 = i.x == 1. && i.y == 1.;
        bool pip = mid3 ? mod(n, 2.) > .5 : i.x == i.y ? n > 1. : i.x + i.y == 2. ? n > 3. : i.y == 1. && n > 5.;
        return pip && max(f.x, f.y) < .27 ? edge : face;
      }
      void main() {
        vec2 px = floor(gl_FragCoord.xy / uScale + uShift + 1.); vec2 uv = (px + .5) / uSmall;
        vec3 c = texelFetch(tColor, ivec2(px), 0).rgb;
        c += (texture(tB0, uv).rgb * .9 + texture(tB1, uv).rgb * .8 + texture(tB2, uv).rgb * .7) * uBloom;
        c = c * uGain + uLift;
        float l = dot(c, vec3(.3, .55, .15)); c = mix(vec3(l), c, uSaturation); c = (c - .5) * uContrast + .5; c += uToneLow * (1. - smoothstep(0., .55, l)) + uToneHigh * smoothstep(.45, 1., l);
        c = mix(c, 1. - exp(-c * 2.4), smoothstep(.85, 1.5, max(c.r, max(c.g, c.b))));
        vec2 q = uv * 2. - 1.; float vig = dot(q * vec2(.8, .95), q * vec2(.8, .95));
        c *= 1. - smoothstep(.5, 1.75, vig) * uVignette;
        if (uWipe > 0.) c = wipe(c, px);
        o = vec4(c, 1.);
      }`,
      {
        ...GRADE,
        tColor: { value: null },
        tB0: { value: null },
        tB1: { value: null },
        tB2: { value: null },
        uShift: { value: new THREE.Vector2() },
        uSmall: { value: new THREE.Vector2() },
        uScale: { value: 2 },
        uTime: { value: 0 },
      },
    );
  }

  resize(w: number, h: number, outW: number, outH: number, scale: number, gbuf: THREE.WebGLRenderTarget): void {
    this.rtA?.dispose();
    this.blurs.forEach((b) => b.dispose());
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rtA = new THREE.WebGLRenderTarget(w, h, {
      ...opt,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.NearestFilter,
    });
    this.blurs = [2, 2, 4, 4, 8, 8].map((k) => new THREE.WebGLRenderTarget(Math.ceil(w / k), Math.ceil(h / k), opt));
    const u = this.outlineMat.uniforms;
    u.tColor.value = gbuf.textures[0];
    u.tInfo.value = gbuf.textures[1];
    u.tDepth.value = gbuf.depthTexture;
    const f = this.finalMat.uniforms;
    f.uSmall.value.set(w, h);
    f.uScale.value = scale;
    f.tColor.value = this.rtA.texture;
    f.tB0.value = this.blurs[1].texture;
    f.tB1.value = this.blurs[3].texture;
    f.tB2.value = this.blurs[5].texture;
    void outW;
    void outH;
  }

  private run(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  outline(cam: THREE.OrthographicCamera): void {
    const u = this.outlineMat.uniforms;
    u.uSpan.value = cam.far - cam.near;
    u.uUnproject.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
    u.uSunView.value.copy(G.uSunDir.value).transformDirection(cam.matrixWorldInverse);
    this.run(this.outlineMat, this.rtA);
  }
  renderInto(scene: THREE.Scene, cam: THREE.Camera): void {
    this.renderer.setRenderTarget(this.rtA);
    this.renderer.render(scene, cam);
  }
  bloom(): void {
    let src = this.rtA.texture;
    const b = this.blurs,
      m = this.blurMat.uniforms;
    for (let i = 0; i < 3; i++) {
      const a = b[i * 2],
        c = b[i * 2 + 1];
      if (i === 0) {
        this.brightMat.uniforms.t.value = src;
        this.run(this.brightMat, c);
      } else {
        m.t.value = src;
        m.d.value.set(0.5 / c.width, 0.5 / c.height);
        this.run(this.blurMat, c);
      }
      m.t.value = c.texture;
      m.d.value.set(1 / a.width, 0);
      this.run(this.blurMat, a);
      m.t.value = a.texture;
      m.d.value.set(0, 1 / c.height);
      this.run(this.blurMat, c);
      src = c.texture;
    }
  }
  present(sx: number, sy: number, time: number): void {
    const f = this.finalMat.uniforms;
    f.uShift.value.set(sx, sy);
    f.uTime.value = time;
    this.run(this.finalMat, null);
  }
  dispose(): void {
    this.rtA.dispose();
    this.blurs.forEach((x) => x.dispose());
    for (const m of [this.outlineMat, this.brightMat, this.blurMat, this.finalMat]) m.dispose();
  }
}
