import {
  GameRecorder,
  GameStats,
  type BattleResult,
  type GameAction,
  type GameRecording,
  type GameState,
  type GameStatsSummary,
} from '@dicewars/shared';
import { snapshot } from './picture';

/** What may still be undone is only pencilled in. */
class Pencil {
  private notes: (() => void)[] | null = null;
  get held(): boolean {
    return this.notes !== null;
  }
  hold(): void {
    this.ink();
    this.notes = [];
  }
  write(note: () => void): void {
    if (this.notes) this.notes.push(note);
    else note();
  }
  ink(): void {
    const { notes } = this;
    this.notes = null;
    notes?.forEach((n) => n());
  }
  erase(): void {
    this.notes = null;
  }
}

class Recorder extends GameRecorder {
  constructor(private readonly pencil: Pencil) {
    super();
  }
  recordAction(action: GameAction): void {
    this.pencil.write(() => super.recordAction(action));
  }
  endCurrentTurn(): void {
    this.pencil.ink();
    super.endCurrentTurn();
  }
  getRecording(winnerId: number | null, winnerName: string): GameRecording {
    this.pencil.ink();
    return super.getRecording(winnerId, winnerName);
  }
}

class Stats extends GameStats {
  constructor(private readonly pencil: Pencil) {
    super();
  }
  recordTurnStart(state: GameState): void {
    this.pencil.ink();
    super.recordTurnStart(state);
  }
  recordAttack(attacker: number, defender: number, result: BattleResult, state: GameState): void {
    // the controller goes on changing this state before the note is written out
    const then = this.pencil.held ? snapshot(state) : state;
    this.pencil.write(() => super.recordAttack(attacker, defender, result, then));
  }
  getSummary(): GameStatsSummary {
    this.pencil.ink();
    return super.getSummary();
  }
}

/**
 * Recording and statistics of a match on this computer. The controller writes down every move but never takes one back,
 * so everything since `hold` waits until the turn is over, and `erase` drops it after an undo.
 */
export class Books {
  private readonly pencil = new Pencil();
  readonly recorder: GameRecorder = new Recorder(this.pencil);
  readonly stats: GameStats = new Stats(this.pencil);
  hold(): void {
    this.pencil.hold();
  }
  erase(): void {
    this.pencil.erase();
  }
}
