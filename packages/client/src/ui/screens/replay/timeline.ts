import {
  SeededRandom,
  createAllianceState,
  createInitialGameState,
  createPlayer,
  deserializeAdjacency,
  distributeSurrenderedTerritories,
  formatAction,
  largestContiguousGroup,
  MAX_DICE_PER_TERRITORY,
  MAX_RESERVE_DICE,
  type Alliance,
  type GameAction,
  type GameRecording,
  type GameState,
  type PowerUpType,
} from '@dicewars/shared';
import { asTyped } from '../../names';
import { readFacts, silentSurrenders, type Fact } from './facts';

export interface LogLine {
  text: string;
  color: number;
}

/** One thing that happens in front of the viewer. Everything else that was recorded hangs on the nearest one. */
export interface Step {
  action: Extract<GameAction, { type: 'attack' | 'endTurn' | 'surrender' | 'fortify' | 'reinforce' }>;
  playerId: number;
  turnNumber: number;
  lines: LogLine[];
  /** Dice handed out: territory -> how many. */
  gained?: Map<number, number>;
  /** Somebody lost their last land here. */
  out?: number;
  /** The first step of somebody's turn. */
  opensTurn: boolean;
}

interface Frame {
  owner: Int8Array;
  dice: Uint8Array;
  power: (PowerUpType | undefined)[];
  alive: boolean[];
  reserve: number[];
  current: number;
  turnNumber: number;
  alliances: Alliance[];
}

const MAIN = new Set(['attack', 'endTurn', 'surrender', 'fortify', 'reinforce']);
const WHITE = 0xffffff,
  RED = 0xff4444;

/**
 * A recording worked out completely before it is shown: what the board looked like after every step.
 * So the viewer can jump anywhere at once. Frame 0 is the opening, frame n the board after step n.
 */
export class Timeline {
  readonly steps: Step[] = [];
  /** Steps after which a new round begins, with the number of the round. */
  readonly rounds: { step: number; turnNumber: number }[] = [];
  private readonly frames: Frame[] = [];
  private readonly state: GameState;
  private readonly rng = new SeededRandom(1);
  private readonly names: string[];
  private readonly colors: number[];

  constructor(private readonly recording: GameRecording) {
    const { territories, players, adjacency, powerUpsEnabled } = recording.initialState;
    this.names = players.map((p) => asTyped(p.name));
    this.colors = players.map((p) => p.color);
    this.state = createInitialGameState(
      territories.map((t) => ({
        ...t,
        cells: t.cells.map((c) => ({ ...c })),
        center: { ...t.center },
        neighbors: [...t.neighbors],
      })),
      players.map((p) => createPlayer(p.id, p.name, p.isHuman, p.color, p.personality)),
      deserializeAdjacency(adjacency),
    );
    this.state.powerUpsEnabled = powerUpsEnabled;
    if (
      recording.gameConfig?.alliances ||
      recording.turns.some((t) => t.actions.some((a) => a.type.startsWith('alliance')))
    )
      this.state.allianceState = createAllianceState(players.length);
    if (recording.turns.length) {
      this.state.currentPlayerIndex = recording.turns[0].playerId;
      this.state.turnNumber = recording.turns[0].turnNumber;
    }
    this.rounds.push({ step: 0, turnNumber: this.state.turnNumber });
    this.keep();
    this.work();
  }

  get length(): number {
    return this.steps.length;
  }
  get playerCount(): number {
    return this.names.length;
  }

  /** The board after `index` steps. Always the same object, filled anew. */
  at(index: number): GameState {
    const f = this.frames[index],
      s = this.state;
    s.territories.forEach((t, id) => {
      t.owner = f.owner[id];
      t.dice = f.dice[id];
      t.powerUp = f.power[id];
    });
    s.players.forEach((p, id) => {
      p.isAlive = f.alive[id];
      p.reserveDice = f.reserve[id];
    });
    s.currentPlayerIndex = f.current;
    s.turnNumber = f.turnNumber;
    if (s.allianceState) s.allianceState.alliances = f.alliances;
    const over = index === this.length && this.recording.winnerId !== null;
    s.winner = over ? this.recording.winnerId : null;
    s.phase = over ? 'gameOver' : 'selectingAttacker';
    return s;
  }
  /** Whose turn it is after `index` steps. */
  turnAt(index: number): { player: number; turnNumber: number } {
    const f = this.frames[index];
    return { player: f.current, turnNumber: f.turnNumber };
  }
  /** Land of every player after `index` steps. */
  shares(index: number): number[] {
    const n = this.names.map(() => 0);
    for (const o of this.frames[index].owner) if (o >= 0) n[o]++;
    return n;
  }

  private keep(): void {
    const s = this.state;
    this.frames.push({
      owner: Int8Array.from(s.territories, (t) => t.owner),
      dice: Uint8Array.from(s.territories, (t) => t.dice),
      power: s.territories.map((t) => t.powerUp),
      alive: s.players.map((p) => p.isAlive),
      reserve: s.players.map((p) => p.reserveDice),
      current: s.currentPlayerIndex,
      turnNumber: s.turnNumber,
      alliances: [...(s.allianceState?.alliances ?? [])],
    });
  }

  private work(): void {
    const { turns } = this.recording,
      { battles, perTerritory } = readFacts(this.recording),
      quitters = silentSurrenders(this.recording),
      ends = endsOfTurns(this.recording);
    let at = -1,
      waiting: LogLine[] = [],
      opens = true,
      last: Step | null = null;
    turns.forEach((turn, i) => {
      opens = true;
      for (const action of turn.actions) {
        at++;
        const line = formatAction(
          action.type === 'fortify' ? { ...action, diceCount: Math.max(1, action.diceCount) } : action,
          this.names,
          this.colors,
        );
        if (!MAIN.has(action.type)) {
          // a broken alliance belongs to the attack that follows, all else to what just happened
          const target = action.type === 'allianceBroken' || !last ? waiting : last.lines;
          if (line && !(action.type === 'elimination' && target.some((l) => l.text === line.text))) target.push(line);
          this.aside(action);
          if (last && target !== waiting) {
            this.frames.pop();
            this.keep();
          }
          continue;
        }
        const step: Step = {
          action: action as Step['action'],
          playerId: turn.playerId,
          turnNumber: turn.turnNumber,
          lines: [...waiting, ...(line ? [line] : [])],
          opensTurn: opens,
        };
        waiting = [];
        opens = false;
        const alive = this.state.players.map((p) => p.isAlive);
        if (action.type === 'attack') this.attack(action, battles.get(action)!);
        else if (action.type === 'surrender') distributeSurrenderedTerritories(this.state, action.playerId);
        else if (action.type === 'fortify') this.fortify(action);
        else if (action.type === 'reinforce') {
          const t = this.state.territories[action.territoryId];
          t.dice = Math.min(MAX_DICE_PER_TERRITORY, t.dice + 2);
          t.powerUp = undefined;
        } else if (action.type === 'endTurn') this.endTurn(step, at, i, quitters, ends, perTerritory);
        const lost = this.state.players.findIndex((p, id) => alive[id] && !p.isAlive);
        if (lost >= 0) {
          step.out = lost;
          if (action.type === 'attack') step.lines.push({ text: `${this.names[lost]} was eliminated!`, color: RED });
        }
        this.steps.push(step);
        this.keep();
        last = step;
      }
    });
    if (waiting.length && last) (last as Step).lines.push(...waiting);
  }

  /** Recorded, but nothing the viewer has to wait for. */
  private aside(a: GameAction): void {
    const pact = this.state.allianceState;
    const end = (x: number, y: number) => {
      if (pact)
        pact.alliances = pact.alliances.filter(
          (p) => !(p.player1 === x && p.player2 === y) && !(p.player1 === y && p.player2 === x),
        );
    };
    if (a.type === 'powerUpSpawn') this.state.territories[a.territoryId].powerUp = a.powerUpType;
    else if (a.type === 'allianceFormed') {
      end(a.player1, a.player2);
      pact?.alliances.push({
        player1: a.player1,
        player2: a.player2,
        createdTurn: this.state.turnNumber,
        duration: a.duration,
      });
    } else if (a.type === 'allianceExpired') end(a.player1, a.player2);
    else if (a.type === 'allianceBroken') end(a.breakerId, a.otherId);
  }

  private attack(a: Extract<GameAction, { type: 'attack' }>, real: { attacker: number; defender: number }): void {
    const from = this.state.territories[a.attackerId],
      to = this.state.territories[a.defenderId];
    // what was rolled is the truth, also in older recordings, which still hold moves that were taken back
    from.owner = a.attackerPlayerId;
    to.owner = a.defenderPlayerId;
    from.dice = real.attacker;
    to.dice = real.defender;
    if (from.powerUp === 'charge') from.powerUp = undefined;
    if (to.powerUp === 'shield') to.powerUp = undefined;
    this.aside({ type: 'allianceExpired', player1: a.attackerPlayerId, player2: a.defenderPlayerId });
    if (a.result.attackerWins) {
      to.owner = from.owner;
      to.dice = Math.max(1, from.dice - 1);
    }
    from.dice = 1;
    for (const p of this.state.players) p.isAlive = this.state.territories.some((t) => t.owner === p.id);
  }

  private fortify(a: Extract<GameAction, { type: 'fortify' }>): void {
    const from = this.state.territories[a.fromId],
      to = this.state.territories[a.toId],
      n = Math.min(Math.max(1, a.diceCount), from.dice - 1, MAX_DICE_PER_TERRITORY - to.dice);
    if (n > 0) {
      from.dice -= n;
      to.dice += n;
    }
    from.powerUp = undefined;
  }

  private endTurn(
    step: Step,
    at: number,
    turn: number,
    quitters: Map<number, number>,
    ends: Map<number, number>,
    facts: Fact[][],
  ): void {
    const { state } = this,
      { playerId } = step.action as { playerId: number },
      next = this.recording.turns[turn + 1];
    if (quitters.has(at)) {
      distributeSurrenderedTerritories(state, playerId);
      step.lines = [{ text: `${this.names[playerId]} surrendered!`, color: RED }];
    } else if (state.players[playerId].isAlive)
      step.gained = this.handOut(playerId, at, ends.get(at) ?? Infinity, facts);
    if (next) {
      const round = next.turnNumber > state.turnNumber;
      state.currentPlayerIndex = next.playerId;
      state.turnNumber = next.turnNumber;
      if (round) this.rounds.push({ step: this.steps.length + 1, turnNumber: next.turnNumber });
      step.lines.push({ text: `Turn ${next.turnNumber} — ${this.names[next.playerId] ?? '?'}'s turn`, color: WHITE });
    }
  }

  /** Bonus dice by the rules, put where the coming battles prove them to have been; the rest at random. */
  private handOut(player: number, now: number, nextEnd: number, facts: Fact[][]): Map<number, number> {
    const { state } = this,
      own = state.territories.filter((t) => t.owner === player),
      p = state.players[player],
      gained = new Map<number, number>();
    let left =
      largestContiguousGroup(
        own.map((t) => t.id),
        state.adjacency,
      ) + p.reserveDice;
    const give = (id: number) => {
      state.territories[id].dice++;
      left--;
      gained.set(id, (gained.get(id) ?? 0) + 1);
    };
    const cap = new Map<number, number>(),
      sure: number[] = [];
    for (const t of own) {
      const f = facts[t.id].find((x) => x.at > now);
      cap.set(t.id, Math.max(t.dice, f?.dice ?? MAX_DICE_PER_TERRITORY));
      if (f && f.dice !== null && f.at < nextEnd) sure.push(t.id);
    }
    for (const id of sure) while (left > 0 && state.territories[id].dice < cap.get(id)!) give(id);
    const open = own.map((t) => t.id).filter((id) => !sure.includes(id));
    for (let moved = true; left > 0 && moved;) {
      moved = false;
      this.rng.shuffle(open);
      for (const id of open)
        if (left > 0 && state.territories[id].dice < cap.get(id)!) {
          give(id);
          moved = true;
        }
    }
    p.reserveDice = Math.min(left, MAX_RESERVE_DICE);
    return gained;
  }
}

/** End of a turn -> the next end of a turn of the same player. */
function endsOfTurns(recording: GameRecording): Map<number, number> {
  const last = new Map<number, number>(),
    out = new Map<number, number>();
  let at = 0;
  for (const turn of recording.turns)
    for (const a of turn.actions) {
      if (a.type === 'endTurn') {
        const before = last.get(a.playerId);
        if (before !== undefined) out.set(before, at);
        last.set(a.playerId, at);
      }
      at++;
    }
  return out;
}

/** True if this really is a recording that can be shown. */
export function isRecording(x: unknown): x is GameRecording {
  const r = x as Partial<GameRecording> | null;
  return (
    !!r &&
    Array.isArray(r.turns) &&
    r.turns.length > 0 &&
    Array.isArray(r.initialState?.territories) &&
    Array.isArray(r.initialState?.players) &&
    Array.isArray(r.initialState?.adjacency)
  );
}
