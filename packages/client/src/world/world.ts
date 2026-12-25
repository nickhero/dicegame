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
  MoodName,
  TerritoryView,
} from './contract';
import { Stage, type StageOptions } from './core/stage';
import { WorldLayout } from './core/layout';
import { TerritoryField } from './core/field';
import { Terrain, makeHeight } from './terrain/terrain';
import { DiceTowers } from './dice/dice';
import { BattleStage } from './battle/battle';
import { BoardEffects } from './battle/effects';
import { Atmosphere } from './atmosphere/atmosphere';
import { Director } from './atmosphere/director';
import { Backdrops } from './backdrop/backdrop';

const NO_FOCUS: BoardFocus = {
  selectedId: null,
  targets: [],
  attackable: [],
  hoverId: null,
  fortifyFrom: null,
  allied: [],
};

interface Board {
  ctx: BoardContext;
  terrain: Terrain;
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
    if (same && key([...same]) === key(state.territories)) {
      this.sync(state, visible, true);
      return;
    }
    this.close();
    this.events = events;
    const layout = new WorldLayout(state.territories),
      field = new TerritoryField(layout),
      s = this.stage;
    const ctx: BoardContext = { stage: s, layout, field, heightAt: makeHeight(layout) };
    const fieldPart = s.use({ update: ({ dt }: { dt: number }) => field.update(dt), dispose: () => field.dispose() });
    const terrain = s.use(new Terrain(ctx)),
      dice = s.use(new DiceTowers(ctx, this.audio)),
      { atmosphere, audio, director } = this;
    const battle = s.use(
      new BattleStage({ ctx, dice, atmosphere, director, audio, beat: (b) => this.events.onBattleBeat?.(b) }),
    );
    const effects = s.use(new BoardEffects({ ctx, dice, atmosphere, audio, views: () => this.views }));
    this.board = { ctx, terrain, dice, battle, effects, fieldPart };
    this.atmosphere.openSea(field);
    this.director.overview(layout, true, ctx.heightAt);
    this.listen();
    this.sync(state, visible, true);
  }

  close(): void {
    if (!this.board) return;
    this.listeners.abort();
    this.listeners = new AbortController();
    this.director.leave();
    this.stage.canvas.style.cursor = '';
    const { battle, effects, dice, terrain, fieldPart } = this.board;
    for (const p of [battle, effects, dice, terrain, fieldPart]) this.stage.drop(p);
    this.board = null;
    this.views = [];
    this.events = {};
    this.hover = null;
    this.atmosphere.openSea(null);
  }

  backdrop(name: BackdropName | null, player = 0): void {
    if (name) this.close();
    this.backdrops.show(name, player);
  }
  showcase(on: boolean): void {
    this.director.showcase(on);
  }
  arrive(): Promise<void> {
    return this.director.arrive();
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
    c.addEventListener('pointermove', (e) => hover(this.pick(e.clientX, e.clientY)), o);
    c.addEventListener('pointerleave', () => hover(null), o);
    c.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    const click = (e: PointerEvent) => {
      const id = this.pick(e.clientX, e.clientY);
      if (id === null) this.events.onCancel?.();
      else this.events.onPick?.(id);
    };
    // the right button and fingers also move the view: they count when they are lifted without having done so
    c.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button === 0 && e.pointerType !== 'touch') click(e);
      },
      o,
    );
    c.addEventListener(
      'pointerup',
      (e) => {
        if (this.director.dragged) return;
        if (e.button === 2) this.events.onCancel?.();
        else if (e.pointerType === 'touch') click(e);
      },
      o,
    );
  }

  /** Territory under a point on the page: the number that lies over everything, the tower of dice that stands there, or the ground. */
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
    const id = ctx.layout.territoryAt(p.x, p.z);
    return id < 0 ? null : id;
  }

  sync(state: GameState, visible?: ReadonlySet<number>, instant = false): void {
    if (!this.board) return;
    const {
      ctx: { field, layout },
      terrain,
      dice,
    } = this.board;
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
    if (!this.board) return { x: 0, y: 0 };
    const { ctx, dice } = this.board,
      s = ctx.layout.seats[id];
    return this.stage.project(new THREE.Vector3(s.x, ctx.heightAt(s.x, s.z) + dice.topOf(id), s.z));
  }
  setInsets(i: { left: number; top: number; right: number; bottom: number }): void {
    const b = this.stage.canvas.getBoundingClientRect();
    Object.assign(this.stage.rig.inset, {
      left: i.left / b.width,
      right: i.right / b.width,
      top: i.top / b.height,
      bottom: i.bottom / b.height,
    });
    this.director.reframe();
  }
  dispose(): void {
    this.close();
    this.stage.dispose();
  }
}
