import type { Tick, WorldPart } from '../contract';
import type { Stage } from '../core/stage';
import type { WorldLayout } from '../core/layout';
import { YAW } from '../core/view';
import { GRADE } from '../core/post';
import {
  FLAT,
  FROM_ABOVE,
  TILTED,
  amidst,
  boardPoints,
  curve,
  fitBoard,
  fitPoints,
  glide,
  groundAt,
  limitView,
  nearZoom,
  reach,
  spanOf,
  zoomAt,
  type FullShot,
  type GroundHeight,
  type Lens,
  type PlayerView,
  type Point,
} from './shots';
import { ViewControls } from './controls';

const ARRIVE = 2.4,
  FINALE = 4;
/** On a map: how long the whole of it is seen at first, and when the camera has come near. */
const WHOLE = 1.3,
  DOWN = 2.1;
/** Places the camera is sent to keep this far from the edge of the picture, in units. */
const AIR = 1.7;
type Place = { view: PlayerView | null; before: PlayerView | null; own: readonly number[] };
type Mode = 'free' | 'arrive' | 'showcase' | 'finale';

/**
 * Moves the camera over a board. Every order may come at any time: it ends the one before, and the camera goes on
 * from where it is at the speed it has. In `free` the view belongs to the player.
 */
export class Director implements WorldPart {
  private layout: WorldLayout | null = null;
  private points: Point[] = [];
  private ground = FLAT;
  private lens: Lens = TILTED;
  private stars: Point[] = [];
  private mode: Mode = 'free';
  private t = 0;
  /** Seconds since the board was first shown. */
  private age = 0;
  private aspect = 0;
  private start: FullShot | null = null;
  /** The flight begins in full motion when nobody saw the picture before it. */
  private rolling = 0;
  /** Where the player was before they looked at the whole board. */
  private before: PlayerView | null = null;
  /** The lands of the player: where the view belongs. */
  private own: readonly number[] = [];
  /** What the camera rests on; null = the whole board. */
  private view: PlayerView | null = null;
  private done: (() => void) | null = null;
  /** Parts of the picture that the small map covers in the lower right corner of the free part. */
  readonly taken = { w: 0, h: 0 };
  private readonly controls: ViewControls;

  constructor(private readonly stage: Stage) {
    this.controls = new ViewControls(stage.canvas, {
      open: () => this.layout !== null && (this.mode === 'free' || this.mode === 'arrive'),
      zoom: (factor, px, py) => {
        const g = groundAt(this.aim(), this.stage.rig.inset, this.stage.rig.aspect, px, py);
        this.zoom((this.view?.zoom ?? 1) * factor, g.x, g.z);
      },
      pan: (dx, dy) => this.pan(dx, dy),
      rest: () => this.settle(),
      reset: (px, py) => {
        const g = groundAt(this.aim(), this.stage.rig.inset, this.stage.rig.aspect, px, py);
        if (this.layout && this.layout.territoryAt(g.x, g.z) < 0) this.toggleWhole();
      },
    });
  }

  /** True while (and just after) the player moved the view: the same press is no click. */
  get dragged(): boolean {
    return this.controls.dragged;
  }
  /** The view is in the player's hand right now. */
  get pulling(): boolean {
    return this.controls.pulling;
  }

  /** The shot that shows all land as large as the free part of the window allows. */
  fit(layout: WorldLayout): FullShot {
    return this.frame(layout === this.layout ? this.points : boardPoints(layout, this.ground, this.lens.relief));
  }
  private frame(points: readonly Point[]): FullShot {
    const { lens } = this,
      { inset, aspect } = this.stage.rig;
    return fitBoard(points, inset, aspect, lens.yaw, lens.pitch, lens.relief ? 1.04 : 1.1);
  }

  /**
   * The board as a whole, inside the free part of the window. Forgets how the player had set the view.
   * `heightAt` tells how high the towers of a new board stand.
   */
  overview(layout: WorldLayout, cut = false, heightAt?: GroundHeight, flat = this.lens === FROM_ABOVE): void {
    if (layout !== this.layout) {
      this.lens = flat ? FROM_ABOVE : TILTED;
      this.ground = heightAt ?? FLAT;
      this.points = boardPoints(layout, this.ground, this.lens.relief);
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
    if (this.mode !== 'free') return;
    if (cut) rig.cut(this.home());
    else rig.to(this.home(), 4);
  }

  /** The flight onto the board at the start of a match: first all of it, then down to these lands. The next order ends it early. */
  arrive(lands: readonly number[] = []): Promise<void> {
    if (!this.layout) return Promise.resolve();
    const shown = this.age > 0.3 && GRADE.uWipe.value < 0.5,
      { rig, options } = this.stage;
    this.own = lands;
    this.view = this.around(lands);
    const home = this.home(),
      wide = this.wide();
    if (options.calm) {
      void this.begin('free');
      if (shown) rig.to(home, 4);
      else rig.cut(home);
      return Promise.resolve();
    }
    if (!this.lens.relief) {
      // the tiles are dealt while the view settles on them
      if (!shown) rig.cut({ ...wide, height: wide.height * 0.9 });
      rig.to(wide, 1.6);
      return this.begin('arrive');
    }
    const c = Math.cos(YAW - 0.5),
      s = Math.sin(YAW - 0.5),
      off = wide.height * 0.3;
    this.rolling = shown ? 0 : 0.24;
    this.start = shown
      ? { ...rig.now }
      : { x: wide.x + s * off, y: 0, z: wide.z + c * off, yaw: YAW - 0.5, pitch: 0.42, height: wide.height * 0.8 };
    return this.begin('arrive');
  }
  /** Where to stand to have most of these lands in sight; null = the whole board. */
  private around(lands: readonly number[]): PlayerView | null {
    const { layout } = this,
      zoom = layout ? nearZoom(layout.count) : 1;
    if (!layout || !lands.length || zoom < 1.05) return null;
    const { inset, aspect } = this.stage.rig,
      home = this.wide(),
      at = amidst(
        layout.seats.filter((_, id) => lands.includes(id)),
        layout.seats.filter((_, id) => !lands.includes(id)),
        spanOf(home, zoom, inset, aspect),
      );
    return limitView({ ...at, zoom }, home, aspect);
  }

  /** The lands of the player are these now; goes there if hardly any of them can be seen. */
  visit(lands: readonly number[]): void {
    this.own = lands;
    if (this.view && lands.filter((id) => this.sees(id)).length < lands.length / 3) this.order(this.around(lands), 2.4);
  }
  /** Moves just as far as needed to have these lands in the picture. */
  reveal(lands: readonly number[]): void {
    const { layout, view } = this;
    if (!layout || !view) return;
    const { inset, aspect } = this.stage.rig,
      home = this.wide(),
      to = reach(
        view,
        lands.map((id) => layout.seats[id]),
        spanOf(home, view.zoom, inset, aspect),
        AIR,
      );
    if (Math.hypot(to.x - view.x, to.z - view.z) > 0.01)
      this.order(limitView({ ...to, zoom: view.zoom }, home, aspect), 3);
  }
  /** All of the board, or back to where the player was. */
  toggleWhole(): void {
    const { layout, view } = this;
    if (!layout) return;
    if (view) {
      this.before = view;
      this.order(null, 4);
    } else this.order(this.before ?? this.around(this.own.length ? this.own : layout.seats.map((_, id) => id)), 4);
  }
  /** Only a part of the board is shown. */
  get near(): boolean {
    return this.view !== null;
  }
  /** Where the player is, to go on there when the same board is built anew. */
  get place(): Place {
    const { view, before, own } = this;
    return { view, before, own };
  }
  set place({ view, before, own }: Place) {
    if (!this.layout) return;
    this.view = view && limitView(view, this.wide(), this.stage.rig.aspect);
    this.before = before;
    this.own = own;
    this.stage.rig.cut(this.home());
  }
  /** The player points at a place: the view goes there, near enough to see it well. */
  moveTo(x: number, z: number): void {
    const { layout } = this;
    if (!layout) return;
    this.take(
      limitView({ x, z, zoom: this.view?.zoom ?? nearZoom(layout.count) }, this.wide(), this.stage.rig.aspect),
      9,
    );
  }
  /** Nearer or farther, the middle of the picture stays. */
  zoomBy(factor: number): void {
    const { x, z } = this.aim();
    this.zoom((this.view?.zoom ?? 1) * factor, x, z);
  }
  private order(view: PlayerView | null, stiffness: number): void {
    this.view = view;
    if (this.mode === 'free') this.stage.rig.to(this.home(), this.stage.options.calm ? 14 : stiffness);
  }

  /** Slow circling, for the preview while a match is being set up. */
  showcase(on: boolean): void {
    if (!this.layout) return;
    if (on && this.lens.relief) {
      if (this.mode !== 'showcase') {
        this.view = null;
        void this.begin('showcase');
      }
    } else if (this.mode === 'showcase') {
      void this.begin('free');
      this.stage.rig.to(this.home(), 3);
    }
  }

  private sees(id: number): boolean {
    const { x0, x1, z0, z1 } = this.free,
      s = this.layout!.seats[id];
    return s.x > x0 + 1 && s.x < x1 - 1 && s.z > z0 + 1 && s.z < z1 - 1;
  }
  /** The part of the ground that lies in the free part of the window, on a map. `deep`: height of the whole picture. */
  get free(): { x0: number; x1: number; z0: number; z1: number; deep: number } {
    return this.part(this.stage.rig.goal);
  }
  /** The same for the picture as it is right now, on its way. */
  get seen(): { x0: number; x1: number; z0: number; z1: number } {
    return this.part(this.stage.rig.now);
  }
  /** The size of the small map in the lower right corner, on the ground. */
  get corner(): { w: number; d: number } {
    const { goal, aspect } = this.stage.rig,
      { w, h } = this.taken;
    return { w: w * goal.height * aspect, d: (h * goal.height) / Math.sin(goal.pitch) };
  }
  private part(shot: FullShot): { x0: number; x1: number; z0: number; z1: number; deep: number } {
    const { inset, aspect } = this.stage.rig,
      a = groundAt(shot, inset, aspect, inset.left, inset.top),
      b = groundAt(shot, inset, aspect, 1 - inset.right, 1 - inset.bottom);
    return { x0: a.x, x1: b.x, z0: a.z, z1: b.z, deep: shot.height };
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
    if (!this.lens.relief) {
      const x = seats.reduce((n, s) => n + s.x, 0) / seats.length,
        z = seats.reduce((n, s) => n + s.z, 0) / seats.length,
        home = this.wide(),
        done = this.begin('finale');
      this.stage.rig.to(
        { ...home, x: home.x + (x - home.x) * 0.5, z: home.z + (z - home.z) * 0.5, height: home.height * 0.8 },
        1.2,
      );
      return done;
    }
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
    this.view = this.before = null;
    this.own = [];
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
    if (this.mode === 'arrive' && !this.lens.relief) {
      if (t > WHOLE) rig.to(this.home(), 2.2);
      if (t > (this.view ? DOWN : 0.9)) void this.begin('free');
    } else if (this.mode === 'arrive') {
      const home = this.home(),
        k = Math.min(1, t / ARRIVE),
        r = glide(this.rolling),
        e = (glide(this.rolling + (1 - this.rolling) * k) - r) / (1 - r);
      // the whole island is seen on the way
      rig.steer(curve(this.start!, { ...this.wide(), yaw: YAW - 0.2 }, home, e), dt);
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
    } else if (this.mode === 'finale' && !this.lens.relief) {
      if (t >= (calm ? 1.5 : FINALE)) this.finish();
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
    return this.frame(this.points);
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
    this.before = null;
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
