import {
  areAllied,
  canAttackFrom,
  GameErrorCode,
  SPEED_CONFIGS,
  type AllianceProposal,
  type GameError,
  type GameState,
  type SpeedMode,
} from '@dicewars/shared';
import type { IGameController } from '../../../controllers/GameController';
import type { Cue } from '../../../world/contract';
import type { MatchFlow } from './flow';
import { asTyped } from '../../names';
import { betrayalLine, LINE_COLOR } from './chronicle';
import { isMyTurn, isOver, statusOf, type Seat } from './rules';
import { PICK_TEXT, Selection, type Pick } from './selection';

export type ToastKind = 'info' | 'warning' | 'error' | 'success';

/** What the player hears and is asked. */
export interface ControlPort {
  toast(message: string, kind?: ToastKind): void;
  status(text: string): void;
  cue(name: Cue): void;
  /** Selection, lock or pause changed: draw them. */
  changed(): void;
  /** Asks what to do with a land that holds Reinforce or Fortify. */
  powerUpMenu(id: number, canAttack: boolean): void;
  closeMenu(): void;
  askBetrayal(ally: string): Promise<boolean>;
  powerUpUsed(type: 'reinforce' | 'fortify', id: number, from?: number): void;
}

/** Everything the person at this computer can do in a match, and when. */
export class MatchControl {
  readonly selection = new Selection();
  hoverId: number | null = null;
  paused = false;
  /** An order is on its way: no second one until it has been carried out and shown. */
  private locked = false;

  constructor(
    private controller: IGameController,
    private readonly flow: MatchFlow,
    private readonly seat: Seat,
    private readonly port: ControlPort,
  ) {}

  /** After a lost connection the match goes on with a new controller. */
  replace(controller: IGameController): void {
    this.controller = controller;
    this.locked = false;
    this.selection.reset();
    this.port.changed();
  }

  get state(): GameState {
    return this.controller.getState();
  }
  /** May the player give an order now? Not before the picture has caught up: an order must fit what is to be seen. */
  get acting(): boolean {
    return !this.locked && !this.flow.ended && this.flow.caughtUp && isMyTurn(this.state, this.seat);
  }
  get canUndo(): boolean {
    return !this.seat.spectator && this.controller.canUndo();
  }
  say(text: string): void {
    this.port.status(text);
  }

  // ─── The board ──────────────────────────────────────────────────────

  hover(id: number | null): void {
    if (id === this.hoverId) return;
    this.hoverId = id;
    if (id !== null && this.acting) {
      if (this.selection.targets(this.state).includes(id)) this.port.cue('board.target');
      else if (canAttackFrom(id, this.state)) this.port.cue('board.hover');
    }
    this.port.changed();
  }

  /** A click on a land. During a fight it only ends the fight. */
  pick(id: number, touch = false): void {
    if (!this.acting) {
      this.skip();
      return;
    }
    this.port.closeMenu();
    void this.obey(this.selection.pick(id, this.state, touch));
  }
  /** Ends the fight or the finale that is on. When the match already waits for this player, everything that is still to be shown. */
  skip(): void {
    if (!this.locked && isMyTurn(this.state, this.seat)) this.flow.hurry();
    else this.flow.skip();
  }
  /** A click on the sea, or Escape: one step back. False when there is none, or a fight or the finale is on. */
  cancel(): boolean {
    if (this.flow.fighting || this.flow.ended) return false;
    this.port.closeMenu();
    const text = this.selection.cancel();
    if (text === null) return false;
    this.port.cue('board.deselect');
    this.say(text);
    this.port.changed();
    return true;
  }

  private async obey(p: Pick): Promise<void> {
    if ('text' in p) this.say(p.text);
    if (p.type === 'refused') this.port.cue('ui.error');
    if (p.type === 'selected') this.port.cue('board.select');
    if (p.type === 'cleared') this.port.cue('board.deselect');
    if (p.type === 'preview') {
      this.hoverId = p.id;
      this.port.cue('board.target');
    }
    if (p.type === 'powerUp') this.port.powerUpMenu(p.id, p.canAttack);
    this.port.changed();
    if (p.type === 'attack') await this.attack(p.from, p.to);
    if (p.type === 'fortify') await this.usePowerUp('fortify', p.to, p.from);
    if (p.type === 'betray') await this.betray(p.from, p.to, p.ally);
  }

  /** From the menu of a power-up. */
  attackFrom(id: number): void {
    if (this.acting) void this.obey(this.selection.attackFrom(id));
  }
  startFortify(id: number): void {
    if (!this.acting) return;
    this.say(this.selection.startFortify(id));
    this.port.cue('board.select');
    this.port.changed();
  }

  // ─── Orders ─────────────────────────────────────────────────────────

  /** One order at a time. `failed` is said when it is refused or the way to the server is gone. */
  private async order(
    run: () => Promise<boolean | void>,
    refused: string,
    failed: string,
    shown = true,
  ): Promise<boolean> {
    this.locked = true;
    this.port.changed();
    let ok = false;
    try {
      ok = (await run()) !== false;
      if (!ok) this.port.toast(refused, 'error');
      if (shown) await this.flow.settled();
    } catch {
      this.port.toast(failed, 'error');
    }
    this.locked = false;
    this.port.changed();
    return ok;
  }

  private async attack(from: number, to: number): Promise<void> {
    await this.order(() => this.controller.attack(from, to), 'Attack failed', 'Attack failed');
    this.selection.reset();
    if (this.acting) this.say(PICK_TEXT.start);
    this.port.changed();
  }

  private async betray(from: number, to: number, ally: number): Promise<void> {
    const name = this.state.players[ally]?.name ?? 'Player';
    if (!(await this.port.askBetrayal(name))) {
      this.selection.reset();
      this.say('Attack cancelled.');
      this.port.changed();
      return;
    }
    if (!this.acting) return;
    this.flow.line(betrayalLine(this.state, this.state.currentPlayerIndex, ally, true), true);
    this.port.cue('alliance.broken');
    await this.attack(from, to);
  }

  async usePowerUp(type: 'reinforce' | 'fortify', target: number, from?: number): Promise<void> {
    if (!this.acting) return;
    const ok = await this.order(
      async () => {
        const done = await this.controller.usePowerUp(type, target, from);
        if (done) this.port.powerUpUsed(type, target, from);
        return done;
      },
      type === 'reinforce' ? 'Cannot use Reinforce here' : 'Fortify failed',
      'Action failed',
    );
    if (ok) this.say(PICK_TEXT.start);
  }

  async undo(): Promise<void> {
    if (!this.acting) return;
    if (!this.controller.canUndo()) {
      this.port.toast('Nothing to undo', 'info');
      return;
    }
    this.selection.reset();
    this.port.closeMenu();
    this.port.cue('board.undo');
    if (await this.order(() => this.controller.undo(), 'Undo failed', 'Undo failed'))
      this.say('Attack undone. Select a territory to attack from.');
  }

  async endTurn(): Promise<void> {
    if (!this.acting) return;
    this.selection.reset();
    this.port.closeMenu();
    await this.order(() => this.controller.endTurn(), 'End turn failed', 'End turn failed', false);
  }

  /** The question has been asked and answered with yes. */
  async surrender(): Promise<void> {
    if (!this.acting) return;
    this.selection.reset();
    this.port.closeMenu();
    await this.order(() => this.controller.surrender(), 'Surrender failed', 'Surrender failed', false);
  }

  // ─── Diplomacy ──────────────────────────────────────────────────────

  async propose(target: number): Promise<void> {
    if (this.seat.spectator || isOver(this.state)) return;
    const name = this.state.players[target]?.name ?? 'Player';
    this.port.cue('alliance.offer');
    try {
      if (!(await this.controller.proposeAlliance(target)) || !this.seat.online) return;
      const { allianceState } = this.state,
        { player } = this.seat,
        now = !!allianceState && player !== undefined && areAllied(allianceState, player, target);
      if (now) this.port.toast(`🤝 Alliance formed with ${name}!`, 'success');
      else this.port.toast(`Alliance proposed to ${name}`, 'info');
    } catch (err) {
      this.port.toast(err instanceof Error ? err.message : 'Failed to propose alliance', 'error');
    }
  }

  /** Is the offer still worth a question? */
  isOpen(p: AllianceProposal): boolean {
    const { players, allianceState } = this.state;
    return (
      !!allianceState &&
      !isOver(this.state) &&
      !!players[p.fromPlayer]?.isAlive &&
      !!players[p.toPlayer]?.isAlive &&
      !areAllied(allianceState, p.fromPlayer, p.toPlayer)
    );
  }
  async answer(p: AllianceProposal, accept: boolean): Promise<void> {
    if (!this.isOpen(p)) return;
    try {
      await this.controller.respondAlliance(p.proposalId || String(p.fromPlayer), accept);
      this.port.changed();
    } catch {
      this.port.toast('Action failed', 'error');
    }
  }

  // ─── Pace ───────────────────────────────────────────────────────────

  /** Online the server sets the pace. */
  setSpeed(speed: SpeedMode): void {
    if (this.seat.online || speed === this.flow.speed) return;
    this.flow.setSpeed(speed);
    this.controller.setSpeed?.(speed);
    this.port.toast(`Speed: ${SPEED_CONFIGS[speed].label}`, 'info');
    this.port.changed();
  }
  togglePause(): void {
    if (this.seat.spectator && !this.seat.online && !this.flow.ended) this.hold(!this.paused);
  }
  /** Stops the computer players (a match on this computer only). */
  hold(on: boolean): void {
    if (this.seat.online || on === this.paused) return;
    this.paused = on;
    if (on) this.controller.pause?.();
    else this.controller.resume?.();
    this.port.changed();
  }

  /** Without delays the computer players would play on and on without giving the page a moment to draw. */
  breathe(): void {
    if (this.seat.online || this.paused || SPEED_CONFIGS[this.flow.speed].multiplier > 0) return;
    const { controller } = this;
    controller.pause?.();
    setTimeout(() => {
      if (!this.paused) controller.resume?.();
    }, 30);
  }

  chat(message: string): void {
    this.controller.sendChat?.(message);
  }
  restStatus(): string {
    return statusOf(this.state, this.seat);
  }
}

/** Errors the server sends by itself, in words for the player. */
export function errorToast(e: GameError): { text: string; kind: ToastKind } {
  switch (e.code) {
    case GameErrorCode.GAME_NOT_YOUR_TURN:
      return { text: 'Not your turn!', kind: 'warning' };
    case GameErrorCode.GAME_INVALID_TERRITORY:
    case GameErrorCode.GAME_TERRITORY_NOT_ADJACENT:
    case GameErrorCode.GAME_TERRITORY_OWN:
      return { text: 'Invalid target', kind: 'error' };
    case GameErrorCode.AUTH_TOKEN_EXPIRED:
      return { text: 'Session expired. Please log in again.', kind: 'error' };
    default:
      return { text: e.message, kind: 'error' };
  }
}
export const connectionLine = (name: string, seconds?: number): { text: string; color: number } =>
  seconds === undefined
    ? { text: `🔌 ${asTyped(name)} reconnected`, color: LINE_COLOR.back }
    : { text: `🔌 ${asTyped(name)} disconnected (${seconds}s grace)`, color: LINE_COLOR.lost };
