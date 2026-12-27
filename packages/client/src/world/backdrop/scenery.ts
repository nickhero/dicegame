import * as THREE from 'three';
import type { MoodName, Tick, WorldPart } from '../contract';
import { G } from '../core/globals';
import { GRADE } from '../core/post';
import type { Stage } from '../core/stage';
import type { Atmosphere } from '../atmosphere/atmosphere';
import type { Mood } from '../atmosphere/moods';
import type { Shore } from '../atmosphere/sea/sea';
import { Frame } from './land';
import { freeTree } from './model';
import { Sky, type SkyName } from './sky';
import { Waters } from './waters';

export interface SceneDeps {
  stage: Stage;
  atmosphere: Atmosphere;
  /** Index of the player whose colours the scene wears. */ player: number;
}

export interface SceneView {
  mood: MoodName;
  yaw: number;
  pitch: number;
  /** Height above the water the middle of the picture lies at. */
  eye: number;
  /** Units from the middle of the scene to the horizon. */
  horizon: number;
  /** Where the middle of the picture lies (scene x) and how much height it shows, for a window of this shape. */
  frame(aspect: number): { x: number; height: number };
  /** Half width of the area with shadows. */
  shadows?: number;
  shores?: readonly Shore[];
  /** Units from the middle where the mist begins and where it is thickest. */
  mist?: readonly [number, number];
  /** A sky that differs from that of the mood. */
  sky?: SkyName;
  /** What else differs from the mood. */
  weather?: Partial<Mood>;
}

/** A light that stays in its place. `always` = burns by day too. */
export interface Hearth {
  x: number;
  z: number;
  radius: number;
  color: readonly [number, number, number];
  power: number;
  flicker?: number;
  always?: boolean;
}
export const WARM = [1, 0.62, 0.26] as const,
  FIRE = [1, 0.46, 0.16] as const;

/**
 * What all scenes behind the menus share: the turned stage, the sky wall, a camera that breathes and leans towards
 * the pointer, lights, and clearing away. Lengths and places are scene coordinates (see `Frame`).
 */
export abstract class Scenery implements WorldPart {
  protected readonly stage: Stage;
  protected readonly root = new THREE.Group();
  /** For things made of light (`glowMaterial`). */
  protected readonly aura = new THREE.Group();
  protected readonly frame: Frame;
  protected readonly hearths: Hearth[] = [];
  protected readonly sky: Sky;
  protected readonly waters: Waters;
  protected time = 0;
  private readonly pointer = { x: 0, y: 0, atX: 0, atY: 0, vx: 0, vy: 0 };
  private readonly before: { x: number; z: number; radius: number };
  private readonly listening = new AbortController();

  constructor(
    protected readonly deps: SceneDeps,
    protected readonly view: SceneView,
  ) {
    const { stage, atmosphere } = deps;
    this.stage = stage;
    this.frame = new Frame(view.yaw);
    this.root.rotation.y = this.aura.rotation.y = view.yaw;
    atmosphere.setMood(view.mood, 0);
    Object.assign(atmosphere.current, view.weather);
    this.waters = new Waters(stage, atmosphere, this.frame);
    this.waters.open(view.shores ?? []);
    this.sky = new Sky(stage, view.horizon, view.sky ?? view.mood);
    stage.glow.add(this.aura);
    stage.solid.add(this.root);
    this.before = { ...stage.shadowArea };
    Object.assign(stage.shadowArea, { x: 0, z: 0, radius: view.shadows ?? 24 });
    stage.canvas.ownerDocument.defaultView?.addEventListener(
      'pointermove',
      (e) => {
        this.pointer.atX = (e.clientX / innerWidth) * 2 - 1;
        this.pointer.atY = (e.clientY / innerHeight) * 2 - 1;
      },
      { signal: this.listening.signal },
    );
  }

  /** Takes sun, sea and sky over to another time of day together. */
  setMood(mood: MoodName, seconds: number): void {
    this.deps.atmosphere.setMood(mood, seconds);
    this.sky.setMood(mood, seconds);
  }

  /** Puts a thing on the stage. */
  protected put<T extends THREE.Object3D>(o: T, options?: { shadow?: boolean; mirror?: boolean }): T {
    this.stage.add(o, options);
    this.root.add(o);
    return o;
  }
  protected shine<T extends THREE.Object3D>(o: T, order = 0): T {
    o.renderOrder = order;
    this.aura.add(o);
    return o;
  }

  protected abstract play(tick: Tick): void;

  update(tick: Tick): void {
    this.time += tick.dt;
    this.lookAround(tick.dt);
    this.play(tick);
    this.sky.update(tick.dt, this.deps.atmosphere.current, this.middle);
    GRADE.uHazeRange.value.set(...(this.view.mist ?? [12, 34]));
    GRADE.uHazeFront.value = 0;
    const n = G.uNight.value;
    this.hearths.forEach((h, i) => {
      const p = this.frame.world(h.x, h.z),
        k =
          (h.always ? 0.35 + 0.65 * n : n) *
          (1 - (h.flicker ?? 0.08) * (0.5 + 0.5 * Math.sin(this.time * 7 + i * 2.4) * Math.sin(this.time * 4.3 + i)));
      if (k > 0.02)
        this.stage.lamps.push({
          x: p.x,
          z: p.z,
          radius: h.radius,
          r: h.color[0],
          g: h.color[1],
          b: h.color[2],
          power: h.power * k,
        });
    });
  }

  private readonly middle = new THREE.Vector3();
  /** Very slow breathing, and a lean towards the pointer that shows how deep the scene is. */
  private lookAround(dt: number): void {
    const {
        view,
        pointer: p,
        stage: {
          rig,
          options: { calm },
        },
        time,
      } = this,
      k = calm ? 0 : 1,
      w = 2.2,
      fall = Math.exp(-w * dt);
    for (const [at, now, v] of [
      ['atX', 'x', 'vx'],
      ['atY', 'y', 'vy'],
    ] as const) {
      const d = p[now] - p[at],
        c = p[v] + w * d;
      p[now] = p[at] + (d + c * dt) * fall;
      p[v] = (p[v] - c * w * dt) * fall;
    }
    const yaw = view.yaw + k * (0.045 * Math.sin(time * 0.09) + p.x * 0.075),
      pitch = view.pitch + k * (0.008 * Math.sin(time * 0.07 + 1) + p.y * 0.02);
    const { x, height } = view.frame(rig.aspect),
      h = height * (1 + k * 0.012 * Math.sin(time * 0.11 + 2)),
      m = this.frame.world(x, 0);
    this.middle.set(m.x, view.eye, m.z);
    // the panels of the interface are part of the composition: the free area must not push the picture aside
    const sx = (rig.inset.right - rig.inset.left) * (h / 2) * rig.aspect,
      sy = (rig.inset.top - rig.inset.bottom) * (h / 2),
      sp = Math.sin(pitch);
    rig.cut({
      x: m.x - Math.cos(yaw) * sx + Math.sin(yaw) * sp * sy,
      y: view.eye - Math.cos(pitch) * sy,
      z: m.z + Math.sin(yaw) * sx + Math.cos(yaw) * sp * sy,
      height: h,
      yaw,
      pitch,
    });
  }

  dispose(): void {
    this.listening.abort();
    this.sky.dispose();
    freeTree(this.root);
    freeTree(this.aura);
    Object.assign(this.stage.shadowArea, this.before);
    GRADE.uHazeRange.value.set(11.5, 25);
    GRADE.uHazeFront.value = 1;
    this.stage.particles.clear();
    this.waters.close();
  }
}
