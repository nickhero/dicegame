import * as THREE from 'three';
import type { GameState } from '@dicewars/shared';
import type { BattleAnimationData } from '../controllers/GameController';
import type {
  Audio,
  BackdropName,
  BattleOptions,
  BoardContext,
  BoardEvents,
  BoardFocus,
  BoardView,
  Chart,
  Insets,
  Look,
  MoodName,
  TerritoryView,
} from './contract';
import { Stage, type StageOptions } from './core/stage';
import { TEXELS, WorldLayout } from './core/layout';
import { PITCH } from './core/view';
import { TerritoryField } from './core/field';
import { Terrain, makeHeight } from './terrain/terrain';
import { THICK, Tiles } from './flat/tiles';
import { tileSeats } from './flat/tileShape';
import { DiceTowers } from './dice/dice';
import { BattleStage } from './battle/battle';
import { BoardEffects } from './battle/effects';
import { Atmosphere } from './atmosphere/atmosphere';
import { Director } from './atmosphere/director';
import { Backdrops } from './backdrop/backdrop';

/** Texels of the layout per point of the small map. */
const COARSE = TEXELS / 4;

const NO_FOCUS: BoardFocus = {
  selectedId: null,
  targets: [],
  attackable: [],
  hoverId: null,
  fortifyFrom: null,
  allied: [],
};

interface Board {
  look: Look;
  ctx: BoardContext;
  terrain: Terrain | Tiles;
  dice: DiceTowers;
  battle: BattleStage;
  effects: BoardEffects;
  fieldPart: { update(t: { dt: number }): void; dispose(): void };
}

/** The living picture behind the interface: the board during a match, a scene of its own behind the menus. Wires the parts together, draws nothing itself. */
export class World implements BoardView {
  readonly stage: Stage;
  readonly atmosphere: Atmosphere;
  readonly director: Director;
  readonly backdrops: Backdrops;
  private board: Board | null = null;
  private views: TerritoryView[] = [];
  private events: BoardEvents = {};
  private hover: number | null = null;
  private listeners = new AbortController();
  private shape: Look = 'map';
  private tray = { x: -1, y: -1 };
  /** What the open board was last told, to build it anew in another look. */
  private last: { state: GameState; visible?: ReadonlySet<number>; focus: BoardFocus } | null = null;
  /** The small map of the open board, and the part of the ground it covers. */
  private small: (Chart & { x0: number; z0: number; w: number; d: number }) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly audio: Audio | null = null,
    options: StageOptions = {},
  ) {
    this.stage = new Stage(canvas, options);
    this.atmosphere = this.stage.use(new Atmosphere(this.stage, audio));
    this.director = this.stage.use(new Director(this.stage));
    this.backdrops = this.stage.use(new Backdrops({ stage: this.stage, atmosphere: this.atmosphere }));
    this.atmosphere.openSea(null);
    this.stage.start();
  }

  setQuality(quality: 'high' | 'low', calm: boolean): void {
    const o = this.stage.options;
    o.calm = calm;
    o.reflections = quality === 'high';
    const lines = quality === 'high' ? 440 : 330;
    if (o.lines !== lines) {
      o.lines = lines;
      this.stage.resize();
    }
  }

  async open(state: GameState, events: BoardEvents, visible?: ReadonlySet<number>): Promise<void> {
    this.backdrop(null);
    this.events = events;
    const same = this.board?.ctx.layout.territories;
    const key = (t: GameState['territories']) => t.map((x) => x.cells.map((c) => `${c.x},${c.y}`).join(' ')).join('|');
    if (same && this.board?.look === this.look && key([...same]) === key(state.territories)) {
      this.sync(state, visible, true);
      return;
    }
    this.close();
    this.events = events;
    this.build(state);
    this.listen();
    this.sync(state, visible, true);
  }

  private build(state: GameState): void {
    const s = this.stage,
      { look } = this,
      flat = look === 'map',
      layout = new WorldLayout(state.territories, this.breadth(flat ? 1 : Math.sin(PITCH)), tileSeats),
      field = new TerritoryField(layout);
    const ctx: BoardContext = { stage: s, layout, field, heightAt: flat ? () => 0 : makeHeight(layout) };
    const fieldPart = s.use({ update: ({ dt }: { dt: number }) => field.update(dt), dispose: () => field.dispose() });
    const { atmosphere, audio, director } = this,
      terrain = s.use(flat ? new Tiles(ctx, () => atmosphere.current) : new Terrain(ctx)),
      dice = s.use(new DiceTowers(ctx, audio, terrain instanceof Tiles ? terrain : null));
    const battle = s.use(
      new BattleStage({
        ctx,
        dice,
        atmosphere,
        director,
        audio,
        beat: (b) => this.events.onBattleBeat?.(b),
        tray: (at) => this.hang(this.stage.project(at)),
      }),
    );
    const effects = s.use(new BoardEffects({ ctx, dice, atmosphere, audio, views: () => this.views }));
    this.board = { look, ctx, terrain, dice, battle, effects, fieldPart };
    s.dull = flat;
    atmosphere.openSea(field, { plain: flat });
    director.overview(layout, true, ctx.heightAt, flat);
  }
  /** Tells where the tray is, whenever that has changed on the page. */
  private hang(at: { x: number; y: number }): void {
    const [x, y] = [Math.round(at.x), Math.round(at.y)];
    if (this.tray.x === x && this.tray.y === y) return;
    this.tray = { x, y };
    this.events.onTray?.(this.tray);
  }
  /** A map is stretched a little to fill a wide window. `seen`: how much of its depth the camera sees. */
  private breadth(seen: number): number {
    const { inset: i, aspect } = this.stage.rig,
      free = (aspect * (1 - i.left - i.right)) / Math.max(0.2, 1 - i.top - i.bottom);
    return Math.max(1, Math.min(1.22, (free * seen) / 1.25));
  }

  /** How boards are shown. */
  get look(): Look {
    return this.shape;
  }
  get isOpen(): boolean {
    return this.board !== null;
  }
  setLook(look: Look): void {
    if (look === this.shape) return;
    this.shape = look;
    if (!this.board || !this.last) return;
    const { state, visible, focus } = this.last,
      { place } = this.director;
    this.board.battle.skip();
    this.tearDown();
    this.build(state);
    this.director.place = place;
    this.sync(state, visible, true);
    this.setFocus(focus);
  }

  close(): void {
    if (!this.board) return;
    this.listeners.abort();
    this.listeners = new AbortController();
    this.stage.canvas.style.cursor = '';
    this.tearDown();
    this.views = [];
    this.last = null;
    this.events = {};
    this.hover = null;
    this.stage.dull = false;
    this.atmosphere.openSea(null);
  }
  private tearDown(): void {
    if (!this.board) return;
    this.director.leave();
    const { battle, effects, dice, terrain, fieldPart } = this.board;
    for (const p of [battle, effects, dice, terrain, fieldPart]) this.stage.drop(p);
    this.stage.particles.clear();
    this.board = this.small = null;
  }

  backdrop(name: BackdropName | null, player = 0): void {
    if (name) this.close();
    this.backdrops.show(name, player);
  }
  showcase(on: boolean): void {
    this.director.showcase(on);
  }
  arrive(lands?: readonly number[]): Promise<void> {
    if (this.board?.terrain instanceof Tiles) this.board.terrain.lay();
    return this.director.arrive(lands);
  }

  // ─── The view ───────────────────────────────────────────────────────

  reveal(lands: readonly number[]): void {
    if (this.board) this.director.reveal(lands);
  }
  visit(lands: readonly number[]): void {
    if (this.board) this.director.visit(lands);
  }
  chart(): Chart | null {
    if (!this.board) return null;
    if (this.small) return this.small;
    const { ids, cols, rows, width, depth } = this.board.ctx.layout,
      at = (i: number, j: number) => ids[(j * COARSE + COARSE / 2) * cols + i * COARSE + COARSE / 2];
    let [i0, i1, j0, j1] = [cols, 0, rows, 0];
    for (let j = 0; j < rows / COARSE; j++)
      for (let i = 0; i < cols / COARSE; i++) {
        if (at(i, j) < 0) continue;
        i0 = Math.min(i0, i - 1);
        i1 = Math.max(i1, i + 2);
        j0 = Math.min(j0, j - 1);
        j1 = Math.max(j1, j + 2);
      }
    const w = i1 - i0,
      h = j1 - j0,
      unit = COARSE / TEXELS;
    const small = {
      ids: Int16Array.from({ length: w * h }, (_, k) => at(i0 + (k % w), j0 + Math.floor(k / w))),
      cols: w,
      rows: h,
      x0: i0 * unit - width / 2,
      z0: j0 * unit - depth / 2,
      w: w * unit,
      d: h * unit,
    };
    return (this.small = small);
  }
  framed(): { x: number; y: number; w: number; h: number } | null {
    if (!this.chart() || !this.director.near) return null;
    const { x0, z0, w, d } = this.small!,
      f = this.director.seen;
    return { x: (f.x0 - x0) / w, y: (f.z0 - z0) / d, w: (f.x1 - f.x0) / w, h: (f.z1 - f.z0) / d };
  }
  moveTo(x: number, y: number): void {
    if (!this.chart()) return;
    const { x0, z0, w, d } = this.small!;
    this.director.moveTo(x0 + x * w, z0 + y * d);
  }
  zoomBy(factor: number): void {
    this.director.zoomBy(factor);
  }
  toggleWhole(): void {
    this.director.toggleWhole();
  }

  private listen(): void {
    const c = this.stage.canvas,
      o = { signal: this.listeners.signal };
    const hover = (id: number | null) => {
      if (id === this.hover) return;
      this.hover = id;
      c.style.cursor = id === null ? '' : 'pointer';
      this.events.onHover?.(id);
    };
    // the ground moves under the pointer while the view is pulled
    c.addEventListener(
      'pointermove',
      (e) => {
        if (!this.director.pulling) hover(this.pick(e.clientX, e.clientY));
        else {
          hover(null);
          c.style.cursor = 'grabbing';
        }
      },
      o,
    );
    c.addEventListener('pointerleave', () => hover(null), o);
    c.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    // a press counts when it is lifted where it began: if it moved, it was the view that was pulled
    let pressed = false;
    c.addEventListener('pointerdown', () => (pressed = true), o);
    c.addEventListener(
      'pointerup',
      (e) => {
        const click = pressed && !this.director.dragged;
        pressed = false;
        if (this.director.dragged) hover(e.pointerType === 'touch' ? null : this.pick(e.clientX, e.clientY));
        if (!click || e.button === 1) return;
        const id = e.button === 2 ? null : this.pick(e.clientX, e.clientY);
        if (id === null) this.events.onCancel?.();
        else this.events.onPick?.(id);
      },
      o,
    );
  }

  /**
   * Territory under a point on the page: the number that lies over everything, the tower of dice that stands there, or
   * the ground. A point in the channel between two lands counts for the nearer one.
   */
  pick(x: number, y: number): number | null {
    if (!this.board) return null;
    const { ctx, dice } = this.board,
      ray = this.stage.ray(x, y),
      hit = dice.pick(ray, this.stage.pixel(x, y));
    if (hit !== null) return hit;
    const p = new THREE.Vector3();
    let h = 0.6;
    for (let i = 0; i < 4; i++) {
      ray.at((h - ray.origin.y) / ray.direction.y, p);
      h = Math.max(0, ctx.heightAt(p.x, p.z));
    }
    // a tile is seen a little north of the ground it lies on
    const id = ctx.layout.territoryAt(p.x, p.z + (this.board.look === 'map' ? THICK : 0));
    return id < 0 ? null : id;
  }

  sync(state: GameState, visible?: ReadonlySet<number>, instant = false): void {
    if (!this.board) return;
    const {
      ctx: { field, layout },
      terrain,
      dice,
    } = this.board;
    this.last = { focus: NO_FOCUS, ...this.last, state, visible };
    this.views = state.territories.map((t) => ({
      owner: t.owner,
      dice: t.dice,
      powerUp: t.powerUp,
      visible: !visible || visible.has(t.id),
    }));
    this.views.forEach((v, id) => {
      field.setOwner(id, v.owner, instant || field.owner(id) === v.owner ? undefined : layout.seats[id]);
      field.setFog(id, !v.visible, instant);
    });
    terrain.sync(this.views, instant);
    dice.sync(this.views, instant);
  }

  setFocus(f: BoardFocus = NO_FOCUS): void {
    if (!this.board) return;
    if (this.last) this.last.focus = f;
    const {
      ctx: { field, layout },
      terrain,
      dice,
    } = this.board;
    for (let id = 0; id < layout.count; id++)
      field.setFlags(id, {
        select: f.selectedId === id || f.fortifyFrom === id,
        target: f.targets.includes(id),
        hover: f.hoverId === id,
        ready: f.attackable.includes(id),
        ally: f.allied.includes(id),
      });
    terrain.setFocus(f);
    dice.setFocus(f);
  }

  setTurn(turn: number, _player: number, _isLocal: boolean): void {
    const mood = this.atmosphere.moodOfTurn(turn);
    this.setMood(mood, 8);
  }
  setMood(mood: MoodName, seconds = 6): void {
    this.atmosphere.setMood(mood, seconds);
    this.audio?.setMood(mood);
    this.events.onMood?.(mood);
  }

  battle(data: BattleAnimationData, opts: BattleOptions): Promise<void> {
    // a fight of the player is always seen; others are told by the small map
    if (opts.own || opts.spotlight) this.reveal([data.attackerId, data.defenderId]);
    this.tray = { x: -1, y: -1 };
    return this.board?.battle.play(data, opts) ?? Promise.resolve();
  }
  skipBattle(): void {
    this.board?.battle.skip();
  }
  reinforce(deltas: ReadonlyMap<number, number>, player: number): Promise<void> {
    return this.board?.effects.reinforce(deltas, player) ?? Promise.resolve();
  }
  powerUpUsed(type: 'shield' | 'charge' | 'fortify' | 'reinforce', id: number, from?: number | null): void {
    this.board?.effects.powerUpUsed(type, id, from);
  }
  eliminated(player: number): void {
    this.board?.effects.eliminated(player);
  }
  async finale(player: number, localWon: boolean): Promise<void> {
    if (!this.board) return;
    const { seats } = this.board.ctx.layout,
      own = seats.filter((_, id) => this.views[id]?.owner === player);
    await Promise.all([
      this.director.finale(own.length ? own : seats, localWon),
      this.board.effects.finale(player, localWon),
    ]);
  }
  screenPos(id: number): { x: number; y: number } {
    return this.board ? this.stage.project(this.board.dice.over(id)) : { x: 0, y: 0 };
  }
  setInsets(i: Insets): void {
    const b = this.stage.canvas.getBoundingClientRect();
    Object.assign(this.stage.rig.inset, {
      left: i.left / b.width,
      right: i.right / b.width,
      top: i.top / b.height,
      bottom: i.bottom / b.height,
    });
    Object.assign(this.director.taken, {
      w: (i.corner?.width ?? 0) / b.width,
      h: (i.corner?.height ?? 0) / b.height,
    });
    this.director.reframe();
  }
  dispose(): void {
    this.close();
    this.stage.dispose();
  }
}
