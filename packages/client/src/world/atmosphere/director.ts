import type { Tick, WorldPart } from '../contract';
import type { Stage } from '../core/stage';
import type { WorldLayout } from '../core/layout';
import { GRADE } from '../core/post';
import {
  FLAT,
  YAW,
  battleShot,
  boardPoints,
  curve,
  fitBoard,
  fitPoints,
  glide,
  groundAt,
  limitView,
  zoomAt,
  type FullShot,
  type GroundHeight,
  type PlayerView,
  type Point,
} from './shots';
import { ViewControls } from './controls';

const ARRIVE = 2.2,
  FINALE = 4;
/** After a fight the camera waits this long for the next one before it goes back. */
const LINGER = 0.6;

type Mode = 'free' | 'arrive' | 'showcase' | 'battle' | 'release' | 'finale';

/**
 * Moves the camera over a board. Every order may come at any time: it ends the one before, and the camera goes on
 * from where it is at the speed it has. In `free` the view belongs to the player.
 */
export class Director implements WorldPart {
  private layout: WorldLayout | null = null;
  private points: Point[] = [];
  private ground = FLAT;
  private stars: Point[] = [];
  private fight: [number, number] = [0, 0];
  private near: FullShot | null = null;
  private mode: Mode = 'free';
  private t = 0;
  /** Seconds since the board was first shown. */
  private age = 0;
  private aspect = 0;
  private start: FullShot | null = null;
  /** The flight begins in full motion when nobody saw the picture before it. */
  private rolling = 0;
  private view: PlayerView | null = null;
  private done: (() => void) | null = null;
  private readonly controls: ViewControls;

  constructor(private readonly stage: Stage) {
    this.controls = new ViewControls(stage.canvas, {
      open: () => this.layout !== null && (this.mode === 'free' || this.mode === 'arrive' || this.mode === 'release'),
      zoom: (factor, px, py) => {
        const g = groundAt(this.aim(), this.stage.rig.inset, this.stage.rig.aspect, px, py);
        this.zoom((this.view?.zoom ?? 1) * factor, g.x, g.z);
      },
      pan: (dx, dy) => this.pan(dx, dy),
      rest: () => this.settle(),
      reset: (px, py) => {
        const g = groundAt(this.aim(), this.stage.rig.inset, this.stage.rig.aspect, px, py);
        if (this.layout && this.layout.territoryAt(g.x, g.z) < 0) this.overview(this.layout);
      },
    });
  }

  /** True while (and just after) the player moved the view: the same press is no click. */
  get dragged(): boolean {
    return this.controls.dragged;
  }

  /** The shot that shows all land as large as the free part of the window allows. */
  fit(layout: WorldLayout): FullShot {
    return fitBoard(
      layout === this.layout ? this.points : boardPoints(layout, this.ground),
      this.stage.rig.inset,
      this.stage.rig.aspect,
    );
  }

  /**
   * The board as a whole, inside the free part of the window. Forgets how the player had set the view.
   * `heightAt` tells how high the towers of a new board stand.
   */
  overview(layout: WorldLayout, cut = false, heightAt?: GroundHeight): void {
    if (layout !== this.layout) {
      this.ground = heightAt ?? FLAT;
      this.points = boardPoints(layout, this.ground);
      this.age = 0;
    }
    this.layout = layout;
    this.aspect = this.stage.rig.aspect;
    this.view = null;
    void this.begin('free');
    if (cut) this.stage.rig.cut(this.home());
    else this.stage.rig.to(this.home(), 4);
  }

  /** The free part of the window has changed: the same view, framed anew. */
  reframe(cut = false): void {
    if (!this.layout) return;
    const { rig } = this.stage;
    this.aspect = rig.aspect;
    if (this.near) this.near = battleShot(this.layout, ...this.fight, rig.inset, rig.aspect, this.ground);
    if (this.mode !== 'free') return;
    if (cut) rig.cut(this.home());
    else rig.to(this.home(), 4);
  }

  /** The flight onto the board at the start of a match. The next order ends it early. */
  arrive(): Promise<void> {
    if (!this.layout) return Promise.resolve();
    const shown = this.age > 0.3 && GRADE.uWipe.value < 0.5;
    this.view = null;
    if (this.stage.options.calm) {
      this.overview(this.layout, !shown);
      return Promise.resolve();
    }
    const home = this.home(),
      c = Math.cos(YAW - 0.7),
      s = Math.sin(YAW - 0.7),
      off = home.height * 0.72;
    this.rolling = shown ? 0 : 0.24;
    this.start = shown
      ? { ...this.stage.rig.now }
      : { x: home.x + s * off, y: 0, z: home.z + c * off, yaw: YAW - 0.7, pitch: 0.3, height: home.height * 0.55 };
    return this.begin('arrive');
  }

  /** Slow circling, for the preview while a match is being set up. */
  showcase(on: boolean): void {
    if (!this.layout) return;
    if (on) {
      if (this.mode !== 'showcase') {
        this.view = null;
        void this.begin('showcase');
      }
    } else if (this.mode === 'showcase') {
      void this.begin('free');
      this.stage.rig.to(this.home(), 3);
    }
  }

  /** Close to a fight between two territories, until `release`. The next fight is reached without going back out. */
  battle(from: number, to: number): void {
    if (!this.layout) return;
    const { inset, aspect } = this.stage.rig;
    this.fight = [from, to];
    this.near = battleShot(this.layout, from, to, inset, aspect, this.ground);
    void this.begin('battle');
  }
  release(): void {
    if (this.mode === 'battle') void this.begin('release');
  }

  /** Player zoom around a point of the ground. Factor 1 = overview, 2 = twice as near. */
  zoom(factor: number, x: number, z: number): void {
    if (!this.layout) return;
    const home = this.wide(),
      from = this.view ?? { x: home.x, z: home.z, zoom: 1 };
    const next = limitView(zoomAt(from, factor, { x, z }, home), home, this.stage.rig.aspect);
    this.take(next.zoom > 1.01 ? next : null, 9);
  }

  /** The end of a match: around the land of the winner. Resolves when the shot is done; the camera drifts on. */
  finale(seats: readonly { x: number; z: number }[], _won: boolean): Promise<void> {
    if (!this.layout || !seats.length) return Promise.resolve();
    this.stars = seats.flatMap((s) =>
      [
        [-1.6, 0],
        [1.6, 0],
        [0, -1.6],
        [0, 1.6],
      ].flatMap(([dx, dz]) => [
        { x: s.x + dx, y: 0, z: s.z + dz },
        { x: s.x + dx * 0.5, y: 3.4, z: s.z + dz * 0.5 },
      ]),
    );
    return this.begin('finale');
  }

  leave(): void {
    void this.begin('free');
    this.layout = null;
    this.view = null;
    this.points = this.stars = [];
  }

  update({ dt }: Tick): void {
    this.controls.listen(this.layout !== null);
    if (!this.layout) return;
    if (this.aspect !== this.stage.rig.aspect) this.reframe(true);
    const {
      rig,
      options: { calm },
    } = this.stage;
    this.t += dt;
    this.age += dt;
    const { t } = this;
    if (this.mode === 'arrive') {
      const home = this.home(),
        a = this.start!,
        k = Math.min(1, t / ARRIVE);
      const low: FullShot = {
        ...home,
        x: a.x + (home.x - a.x) * 0.55,
        z: a.z + (home.z - a.z) * 0.55,
        yaw: YAW - 0.32,
        pitch: 0.42,
        height: home.height * 0.74,
      };
      const r = glide(this.rolling),
        e = (glide(this.rolling + (1 - this.rolling) * k) - r) / (1 - r);
      rig.steer(curve(a, low, home, e), dt);
      if (k >= 1) {
        rig.cut(home);
        void this.begin('free');
      }
    } else if (this.mode === 'showcase') {
      const k = calm ? 0 : 1;
      rig.to(
        fitBoard(
          this.points,
          rig.inset,
          rig.aspect,
          YAW + 0.4 * Math.sin(t * 0.17) * k,
          0.72 - 0.1 * Math.sin(t * 0.23) * k,
          1.07 - 0.03 * Math.cos(t * 0.13) * k,
        ),
        1.6,
      );
    } else if (this.near && (this.mode === 'battle' || this.mode === 'release')) {
      const { near } = this,
        far = calm ? 0 : Math.min(1, Math.hypot(near.x - rig.now.x, near.z - rig.now.z) / 14);
      // rises a little on long ways, so that one sees where it goes; creeps nearer while they fight
      rig.to(
        { ...near, height: near.height * (1 + far * 0.45) * (calm ? 1 : 0.93 + 0.12 * Math.exp(-t * 0.6)) },
        calm ? 14 : 4,
      );
      if (this.mode === 'release' && t > LINGER) {
        void this.begin('free');
        rig.to(this.home(), calm ? 14 : 2.6);
      }
    } else if (this.mode === 'finale') {
      const k = calm ? 1 : glide(t / FINALE),
        drift = Math.sin(Math.max(0, t - FINALE) * 0.12) * 0.25,
        move = calm ? 0 : 1;
      rig.to(
        fitPoints(
          this.stars,
          YAW + move * (k * 0.75 - 0.45 - drift),
          0.5 + 0.12 * k,
          rig.inset,
          rig.aspect,
          1.3 - 0.12 * k,
        ),
        calm ? 14 : 2.4,
      );
      rig.goal.height = Math.max(rig.goal.height, 9);
      if (t >= (calm ? 1.5 : FINALE)) this.finish();
    }
  }
  dispose(): void {
    this.leave();
    this.controls.dispose();
  }

  /** Starts an order; whoever waited for the one before gets the word. */
  private begin(mode: Mode): Promise<void> {
    this.finish();
    this.mode = mode;
    this.t = 0;
    return mode === 'arrive' || mode === 'finale'
      ? new Promise((r) => {
          this.done = r;
        })
      : Promise.resolve();
  }
  private finish(): void {
    const f = this.done;
    this.done = null;
    f?.();
  }

  private wide(): FullShot {
    return fitBoard(this.points, this.stage.rig.inset, this.stage.rig.aspect);
  }
  /** Where the camera rests: the overview, or what the player made of it. */
  private home(): FullShot {
    const w = this.wide(),
      v = this.view;
    return v ? { ...w, x: v.x, z: v.z, height: w.height / v.zoom } : w;
  }
  private aim(): FullShot {
    return this.mode === 'free' ? { ...this.stage.rig.goal } : this.home();
  }

  private take(view: PlayerView | null, stiffness: number): void {
    if (this.mode !== 'free') void this.begin('free');
    this.view = view;
    this.stage.rig.to(this.home(), stiffness);
  }
  /** `dx`, `dy`: how far the hand moved, in parts of the picture. The ground stays under it. */
  private pan(dx: number, dy: number): void {
    const home = this.wide(),
      v = this.view ?? { x: home.x, z: home.z, zoom: 1 },
      h = home.height / v.zoom,
      u = -dx * h * this.stage.rig.aspect,
      w = (-dy * h) / Math.sin(home.pitch),
      c = Math.cos(home.yaw),
      s = Math.sin(home.yaw);
    this.take(
      limitView({ x: v.x + u * c + w * s, z: v.z - u * s + w * c, zoom: v.zoom }, home, this.stage.rig.aspect, 0.35),
      14,
    );
  }
  private settle(): void {
    const v = this.view;
    if (v && this.mode === 'free')
      this.take(v.zoom > 1.01 ? limitView(v, this.wide(), this.stage.rig.aspect) : null, 5);
  }
}
