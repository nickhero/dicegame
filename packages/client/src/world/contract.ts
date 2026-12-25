import type { GameState } from '@dicewars/shared';
import type { BattleAnimationData } from '../controllers/GameController';
import type { Stage } from './core/stage';
import type { WorldLayout } from './core/layout';
import type { TerritoryField } from './core/field';

/** What every part of the world gets once per picture. Seconds, real time; `dt` is capped at 0.05. */
export interface Tick {
  time: number;
  dt: number;
}

export interface WorldPart {
  update(tick: Tick): void;
  dispose(): void;
}

/** Everything a part needs to know about the board it is built for. */
export interface BoardContext {
  stage: Stage;
  layout: WorldLayout;
  field: TerritoryField;
  /** Height of the walkable ground at a point (0 = sea level). Filled in by the terrain before the other parts are built. */
  heightAt(x: number, z: number): number;
}

export type MoodName = 'dawn' | 'day' | 'golden' | 'dusk' | 'night' | 'storm';

/** How a board is shown: `map` = tiles seen from above, clear at a glance; `diorama` = the living land in relief. */
export type Look = 'map' | 'diorama';

/** Living scenes behind screens that show no board. */
export type BackdropName = 'title' | 'lobby' | 'victory' | 'defeat';

export interface TerritoryView {
  owner: number;
  dice: number;
  powerUp?: 'shield' | 'charge' | 'fortify' | 'reinforce';
  /** False where fog of war hides who is there and how many. */
  visible: boolean;
}

/** What the player is pointing at or choosing from. */
export interface BoardFocus {
  selectedId: number | null;
  /** May be attacked from the selected one. */
  targets: readonly number[];
  /** Own territories that can attack this turn. */
  attackable: readonly number[];
  hoverId: number | null;
  /** While dice are being moved by Fortify. */
  fortifyFrom: number | null;
  /** Territories of allies of the player whose turn it is. */
  allied: readonly number[];
}

export interface BattleOptions {
  /** 1 = normal, 2 = twice as fast; 0 shows only the result. */
  speed: number;
  /** The camera goes there and the full show runs. False for quick fights between computer players. */
  spotlight: boolean;
  attackerColor: number;
  defenderColor: number;
  /** The side of the player at this computer, if one of them is theirs. A victory only sounds like one to the victor. */
  own?: 'attacker' | 'defender';
}

/** Moments inside a battle the interface joins in on (totals counting up, the verdict). */
export type BattleBeat =
  | { type: 'start'; data: BattleAnimationData }
  | { type: 'die'; side: 'attacker' | 'defender'; value: number; sum: number }
  | { type: 'bonus'; side: 'attacker' | 'defender'; amount: number; total: number }
  | { type: 'verdict'; won: boolean }
  | { type: 'end' };

export interface BoardEvents {
  onHover?: (id: number | null) => void;
  onPick?: (id: number) => void;
  /** Click on the sea or right click. */
  onCancel?: () => void;
  onBattleBeat?: (beat: BattleBeat) => void;
  /** The dice of a fight roll in a tray beside the lands: the middle of its upper edge, on the page in CSS px. */
  onTray?: (at: { x: number; y: number }) => void;
  /** The hour or the weather over the board changes. */
  onMood?: (mood: MoodName) => void;
}

/** The board in small. `ids`: whose ground a point is, row by row from the north west, -1 = water. */
export interface Chart {
  ids: Int16Array;
  cols: number;
  rows: number;
}
/** What a small map needs from the board: its shape, the part of it that is in the picture (0..1 of the chart), and ways to move that. */
export interface ChartView {
  chart(): Chart | null;
  /** Null while the whole board is shown. */
  framed(): { x: number; y: number; w: number; h: number } | null;
  /** Puts this point of the chart into the middle. */
  moveTo(x: number, y: number): void;
  zoomBy(factor: number): void;
  /** The whole board, or back to where the player was. */
  toggleWhole(): void;
}

/** CSS px from each edge of the page. `corner`: what lies in the lower right corner of the rest. */
export interface Insets {
  left: number;
  top: number;
  right: number;
  bottom: number;
  corner?: { width: number; height: number };
}

/** The board as the screens see it (game and replay). Implemented by `World`. */
export interface BoardView extends ChartView {
  /** Builds the map and shows it. The same map again (from the preview into the match) stays standing: only the events and the state change. `visible`: the lands in sight when there is fog; the others never show who holds them. */
  open(state: GameState, events: BoardEvents, visible?: ReadonlySet<number>): Promise<void>;
  close(): void;
  /** Shows boards this way from now on, the open one too. */
  setLook(look: Look): void;
  /** A scene without a board; null clears it. Opening a board clears it too. */
  backdrop(name: BackdropName | null, playerIndex?: number): void;
  /** Slow circling around the board while a match is being set up. */
  showcase(on: boolean): void;
  /** The flight onto the board when a match begins: first the whole of it, then near to these lands. */
  arrive(lands?: readonly number[]): Promise<void>;
  /** Moves the view just as far as needed to have these lands in the picture. */
  reveal(lands: readonly number[]): void;
  /** Goes to these lands if hardly any of them can be seen. */
  visit(lands: readonly number[]): void;
  /** Brings owners, dice, power-ups and fog to this state. Whatever changed is animated unless `instant`. */
  sync(state: GameState, visible?: ReadonlySet<number>, instant?: boolean): void;
  setFocus(focus: BoardFocus): void;
  /** Whose turn it is, and how far the match has come: light and weather follow. */
  setTurn(turnNumber: number, playerIndex: number, isLocal: boolean): void;
  /** Plays a battle to its end. The state after it is handed over with the next `sync`. */
  battle(data: BattleAnimationData, opts: BattleOptions): Promise<void>;
  /** Ends a running battle at once; its promise resolves. */
  skipBattle(): void;
  /** Dice handed out at the end of a turn: territory id -> how many. */
  reinforce(deltas: ReadonlyMap<number, number>, playerIndex: number): Promise<void>;
  /** `fromId`: the land that gave dice by Fortify; null when it lies in the fog. */
  powerUpUsed(type: 'shield' | 'charge' | 'fortify' | 'reinforce', id: number, fromId?: number | null): void;
  eliminated(playerIndex: number): void;
  /** The finale over the land of the winner, before the result screen. */
  finale(playerIndex: number, localWon: boolean): Promise<void>;
  /** Position of a territory (top of its dice) on the page, for tooltips. */
  screenPos(id: number): { x: number; y: number };
  /** The part of the page the interface leaves free. The board is framed inside it. */
  setInsets(insets: Insets): void;
}

// ─── Sound ────────────────────────────────────────────────────────────

export type Cue =
  | 'ui.hover'
  | 'ui.click'
  | 'ui.back'
  | 'ui.open'
  | 'ui.close'
  | 'ui.toggle'
  | 'ui.error'
  | 'ui.toast'
  | 'ui.chat'
  | 'ui.type'
  | 'ui.achievement'
  | 'turn.mine'
  | 'turn.other'
  | 'board.rise'
  | 'board.hover'
  | 'board.select'
  | 'board.deselect'
  | 'board.target'
  | 'board.undo'
  | 'dice.grab'
  | 'dice.throw'
  | 'dice.hit'
  | 'dice.settle'
  | 'dice.count'
  | 'dice.drop'
  | 'dice.shatter'
  | 'battle.start'
  | 'battle.clash'
  | 'battle.won'
  | 'battle.lost'
  | 'land.captured'
  | 'land.wave'
  | 'power.spawn'
  | 'power.shield'
  | 'power.charge'
  | 'power.fortify'
  | 'power.reinforce'
  | 'alliance.offer'
  | 'alliance.formed'
  | 'alliance.broken'
  | 'player.eliminated'
  | 'player.joined'
  | 'player.left'
  | 'player.ready'
  | 'thunder'
  | 'gull'
  | 'game.start'
  | 'game.victory'
  | 'game.defeat';

export type SoundScene = 'title' | 'setup' | 'lobby' | 'board' | 'victory' | 'defeat';
export type SoundBus = 'master' | 'music' | 'effects' | 'ambience';

export interface CueOptions {
  /** -1 left .. 1 right */
  pan?: number;
  gain?: number;
  /** Playback rate or pitch factor, 1 = as made. */
  pitch?: number;
  /** Seconds from now. */
  delay?: number;
  /** 0..1, how hard (dice hits, clashes). */
  force?: number;
}

export interface Audio {
  /** Browsers allow sound only after a gesture. Safe to call on every one. */
  unlock(): void;
  play(cue: Cue, opts?: CueOptions): void;
  setScene(scene: SoundScene): void;
  setMood(mood: MoodName): void;
  /** 0 = calm, 1 = the match hangs by a thread. Music follows. */
  setTension(value: number): void;
  setVolume(bus: SoundBus, value: number): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  dispose(): void;
}
