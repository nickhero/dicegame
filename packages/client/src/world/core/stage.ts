import * as THREE from 'three';
import { G } from './globals';
import { shadowMaterial } from './material';
import { CameraRig } from './camera';
import { Particles } from './particles';
import { PostChain } from './post';
import type { Tick, WorldPart } from '../contract';

THREE.ColorManagement.enabled = false;

/** Things on this layer throw shadows (`solid()` puts them there). */
export const SHADOW_LAYER = 1;
/** Things on this layer are left out of the reflection in the water. */
export const NO_REFLECTION_LAYER = 2;

export interface Lamp {
  x: number;
  z: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  /** 1 = a lantern, 3 = an explosion */ power: number;
}

export interface StageOptions {
  /** Screen pixels per world pixel is chosen so that the picture is about this many pixels high. */
  lines?: number;
  reflections?: boolean;
  shadows?: boolean;
  /** Reduced motion: no shake, no flashes. */
  calm?: boolean;
}

const MAX_LAMPS = 256;

/**
 * Draws the world small and shows it big: shadow map, lights from above, reflection, the solid world with its
 * normals, outlines, then light and magic, then icons, bloom, grading, and at last whole pixels on the screen.
 *
 *   solid     things made of `rampMaterial` (add with `add`)
 *   glow      light and magic made of `glowMaterial`, after outlines
 *   overlay   icons and digits, never lit and never hidden
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly solid = new THREE.Scene();
  readonly glow = new THREE.Scene();
  readonly overlay = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly particles: Particles;
  readonly post: PostChain;
  /** Lamps of this picture. Push every frame; the list is emptied after drawing. */
  readonly lamps: Lamp[] = [];
  readonly options: Required<StageOptions>;
  /** Nothing is mirrored in the water of this board. */
  dull = false;
  /** Screen pixels per world pixel, and the size of the small picture. */
  scale = 2;
  width = 960;
  height = 540;
  /** Middle and half width of the area shadows are drawn for. */
  readonly shadowArea = { x: 0, z: 0, radius: 17 };

  /** The part of a pixel the last picture was moved by. */
  private readonly shift = { x: 0, y: 0 };
  private readonly parts = new Set<WorldPart>();
  private readonly shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 120);
  private readonly shadowMat = shadowMaterial();
  private readonly shadowRT: THREE.WebGLRenderTarget;
  private readonly lightRT: THREE.WebGLRenderTarget;
  private readonly lightScene = new THREE.Scene();
  private readonly lightCam = new THREE.OrthographicCamera(-22, 22, 22, -22, 0, 10);
  private readonly lightMesh: THREE.InstancedMesh;
  private readonly mirrorCam = new THREE.OrthographicCamera();
  private mirrorRT!: THREE.WebGLRenderTarget;
  private gbuf!: THREE.WebGLRenderTarget;
  private raf = 0;
  private last = 0;
  private observer: ResizeObserver;
  /** Set to run the clock by hand (tests, films): then call `step(seconds)`. */
  manual = false;
  time = 0;
  /** 1 = real time; slow motion for great moments. Parts get the slowed time. */
  timeScale = 1;

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: StageOptions = {},
  ) {
    this.options = { lines: 440, reflections: true, shadows: true, calm: false, ...options };
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: false,
    }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    r.info.autoReset = false;
    this.solid.matrixWorldAutoUpdate = true;
    const sm = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType);
    this.shadowRT = new THREE.WebGLRenderTarget(2048, 2048, {
      depthTexture: sm,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    G.uShadowMap.value = sm;
    this.lightRT = new THREE.WebGLRenderTarget(352, 352, { type: THREE.HalfFloatType, depthBuffer: false });
    G.uLights.value = this.lightRT.texture;
    const lm = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader:
        'in vec3 aColor; out vec2 vq; out vec3 vc; void main() { vq = position.xy; vc = aColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader:
        'precision highp float; in vec2 vq; in vec3 vc; out vec4 o; void main() { float d = clamp(1. - length(vq), 0., 1.); o = vec4(vc * d * d, 1.); }',
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    quad.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(MAX_LAMPS * 3), 3));
    this.lightMesh = new THREE.InstancedMesh(quad, lm, MAX_LAMPS);
    this.lightMesh.frustumCulled = false;
    this.lightScene.add(this.lightMesh);
    this.lightCam.position.set(0, 5, 0);
    this.lightCam.up.set(0, 0, -1);
    this.lightCam.lookAt(0, 0, 0);
    this.mirrorCam.layers.disable(NO_REFLECTION_LAYER);
    this.particles = new Particles(this.glow);
    this.post = new PostChain(r);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }

  /** Adds a part that wants to be updated every picture. */
  use<T extends WorldPart>(part: T): T {
    this.parts.add(part);
    return part;
  }
  drop(part: WorldPart): void {
    if (this.parts.delete(part)) part.dispose();
  }

  /** Puts a thing into the solid world. `shadow` false = throws none; `mirror` false = not in the water. */
  add<T extends THREE.Object3D>(o: T, { shadow = true, mirror = true } = {}): T {
    o.traverse((m) => {
      if (shadow) m.layers.enable(SHADOW_LAYER);
      if (!mirror) {
        m.layers.disable(0);
        m.layers.enable(NO_REFLECTION_LAYER);
      }
    });
    this.solid.add(o);
    return o;
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect(),
      dpr = window.devicePixelRatio || 1;
    const w = Math.max(16, Math.round(box.width * dpr)),
      h = Math.max(16, Math.round(box.height * dpr));
    // a narrow window counts by its width: the rail beside the board must leave room for the board
    this.scale = Math.max(h >= 600 ? 2 : 1, Math.min(Math.round(h / this.options.lines), Math.round(w / 480)));
    // two spare pixels: the finished picture is moved by less than one of them
    this.width = Math.ceil(w / this.scale) + 2;
    this.height = Math.ceil(h / this.scale) + 2;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.rig.aspect = this.width / this.height;
    this.gbuf?.depthTexture?.dispose();
    this.gbuf?.dispose();
    this.mirrorRT?.dispose();
    const depth = new THREE.DepthTexture(this.width, this.height, THREE.UnsignedIntType);
    this.gbuf = new THREE.WebGLRenderTarget(this.width, this.height, {
      count: 2,
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: depth,
    });
    this.mirrorRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      count: 2,
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    G.uReflection.value = this.mirrorRT.texture;
    G.uSceneDepth.value = depth;
    G.uSceneInfo.value = this.gbuf.textures[1];
    G.uResolution.value.set(this.width, this.height);
    this.post.resize(this.width, this.height, w, h, this.scale, this.gbuf);
  }

  start(): void {
    const loop = (ms: number) => {
      this.raf = requestAnimationFrame(loop);
      if (this.manual) {
        this.last = ms;
        return;
      }
      const dt = Math.min(0.05, (ms - this.last) / 1000 || 0);
      this.last = ms;
      this.step(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** One picture. */
  step(real: number): void {
    const dt = real * this.timeScale;
    this.time += dt;
    G.uTime.value = this.time;
    const tick: Tick = { time: this.time, dt };
    for (const p of [...this.parts]) p.update(tick);
    this.particles.update(dt);
    this.rig.update(real, this.time, this.options.calm);
    this.draw();
    this.lamps.length = 0;
  }

  private draw(): void {
    const { renderer: r, rig } = this,
      cam = rig.camera;
    r.info.reset();
    this.solid.updateMatrixWorld();
    // whole pixels for the camera, the rest for the finished picture
    const px = rig.now.height / this.height,
      e = cam.matrixWorld.elements;
    const right = new THREE.Vector3(e[0], e[1], e[2]),
      up = new THREE.Vector3(e[4], e[5], e[6]);
    const u = cam.position.dot(right) / px,
      v = cam.position.dot(up) / px,
      ur = Math.round(u),
      vr = Math.round(v);
    cam.position.addScaledVector(right, (ur - u) * px).addScaledVector(up, (vr - v) * px);
    cam.updateMatrixWorld();
    G.uPixelOrigin.value.set(((ur % 4) + 4) % 4, ((vr % 4) + 4) % 4);

    this.drawShadows();
    this.drawLamps();
    if (this.options.reflections && !this.dull) this.drawMirror(cam);
    cam.layers.enable(NO_REFLECTION_LAYER);
    r.setRenderTarget(this.gbuf);
    r.setClearColor(0x000000, 1);
    r.clear();
    r.render(this.solid, cam);
    this.post.outline(cam);
    this.post.renderInto(this.glow, cam);
    this.post.bloom();
    this.post.renderInto(this.overlay, cam);
    this.shift.x = u - ur;
    this.shift.y = v - vr;
    this.post.present(u - ur, v - vr, this.time);
  }

  private drawShadows(): void {
    if (!this.options.shadows) return;
    const { shadowCam: c, shadowArea: a } = this,
      d = G.uSunDir.value,
      texel = (a.radius * 2) / 2048;
    c.left = c.bottom = -a.radius;
    c.right = c.top = a.radius;
    c.updateProjectionMatrix();
    c.up.set(0, 0, -1);
    c.position.set(0, 0, 0);
    c.lookAt(-d.x, -d.y, -d.z);
    c.updateMatrixWorld();
    const e = c.matrixWorld.elements,
      rx = new THREE.Vector3(e[0], e[1], e[2]),
      ry = new THREE.Vector3(e[4], e[5], e[6]),
      t = new THREE.Vector3(a.x, 0, a.z);
    t.addScaledVector(rx, -(t.dot(rx) % texel)).addScaledVector(ry, -(t.dot(ry) % texel));
    c.position.copy(t).addScaledVector(d, 60);
    c.updateMatrixWorld();
    c.layers.set(SHADOW_LAYER);
    G.uShadowMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);
    const r = this.renderer;
    r.setRenderTarget(this.shadowRT);
    r.clear();
    this.solid.overrideMaterial = this.shadowMat;
    r.render(this.solid, c);
    this.solid.overrideMaterial = null;
  }

  private drawLamps(): void {
    const n = Math.min(MAX_LAMPS, this.lamps.length),
      m = new THREE.Matrix4(),
      col = this.lightMesh.geometry.getAttribute('aColor') as THREE.InstancedBufferAttribute;
    // the plane lies in xy, the camera looks down: turn it flat
    for (let i = 0; i < n; i++) {
      const l = this.lamps[i];
      m.makeRotationX(-Math.PI / 2)
        .scale(new THREE.Vector3(l.radius, l.radius, 1))
        .setPosition(l.x, 0, l.z);
      this.lightMesh.setMatrixAt(i, m);
      col.setXYZ(i, l.r * l.power, l.g * l.power, l.b * l.power);
    }
    this.lightMesh.count = n;
    this.lightMesh.instanceMatrix.needsUpdate = true;
    col.needsUpdate = true;
    const r = this.renderer;
    r.setRenderTarget(this.lightRT);
    r.setClearColor(0, 1);
    r.clear();
    if (n) r.render(this.lightScene, this.lightCam);
  }

  private drawMirror(cam: THREE.OrthographicCamera): void {
    const m = this.mirrorCam,
      dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    m.left = cam.left;
    m.right = cam.right;
    m.top = cam.top;
    m.bottom = cam.bottom;
    m.near = cam.near;
    m.far = cam.far;
    m.updateProjectionMatrix();
    m.position.set(cam.position.x, -cam.position.y, cam.position.z);
    m.up.set(cam.up.x, -cam.up.y, cam.up.z).negate();
    m.lookAt(m.position.x + dir.x, m.position.y - dir.y, m.position.z + dir.z);
    m.updateMatrixWorld();
    G.uReflectionMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(m.projectionMatrix)
      .multiply(m.matrixWorldInverse);
    const r = this.renderer;
    G.uClipY.value = 0.02;
    r.setRenderTarget(this.mirrorRT);
    r.setClearColor(0, 0);
    r.clear();
    r.render(this.solid, m);
    G.uClipY.value = -1000;
  }

  /** Point on the page of a point in the world, in CSS px. */
  project(p: THREE.Vector3): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect(),
      v = p.clone().project(this.rig.camera);
    return { x: box.left + ((v.x + 1) / 2) * box.width, y: box.top + ((1 - v.y) / 2) * box.height };
  }
  /** The pixel of the small picture that is seen at a point on the page, counted from its lower left. For what is drawn in whole pixels: the overlay. */
  pixel(clientX: number, clientY: number): { x: number; y: number } {
    const { canvas: c, scale, shift } = this,
      box = c.getBoundingClientRect();
    return {
      x: ((clientX - box.left) * c.width) / box.width / scale + shift.x + 1,
      y: ((box.bottom - clientY) * c.height) / box.height / scale + shift.y + 1,
    };
  }
  /** Ray into the world from a point on the page. */
  ray(clientX: number, clientY: number): THREE.Ray {
    const box = this.canvas.getBoundingClientRect(),
      rc = new THREE.Raycaster();
    rc.setFromCamera(
      new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2),
      this.rig.camera,
    );
    return rc.ray;
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    for (const p of [...this.parts]) this.drop(p);
    this.particles.dispose();
    this.post.dispose();
    this.shadowRT.dispose();
    this.lightRT.dispose();
    this.gbuf.dispose();
    this.mirrorRT.dispose();
    this.renderer.dispose();
  }
}
