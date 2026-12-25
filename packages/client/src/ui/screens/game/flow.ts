import {
  PLAYER_COLORS,
  SPEED_CONFIGS,
  type AIActionPayload,
  type GameState,
  type InstantBatchPayload,
  type SpeedMode,
} from '@dicewars/shared';
import type { BattleAnimationData, TurnChangedData } from '../../../controllers/GameController';
import type { BoardView } from '../../../world/contract';
import {
  actionLine,
  batchLine,
  battleLine,
  bonusLine,
  fallenLine,
  pactEndLine,
  pactLine,
  powerUpIn,
  spawnLine,
  turnLine,
  betrayalLine,
  type Chronicle,
  type Line,
} from './chronicle';
import { afterBattle, fallen, gains, inSight, isBetrayal, pactChanges, snapshot, visibleFor } from './picture';
import { isMyTurn, isOver, type Seat } from './rules';
import { ShowQueue, type Haste } from './showQueue';

export interface Fighters {
  attacker: { name: string; player: number };
  defender: { name: string; player: number };
  spotlight: boolean;
  /** Where it happens. */
  lands: readonly [from: number, to: number];
}

/** What the flow needs from the board and the interface. */
export interface FlowPort {
  board: Pick<
    BoardView,
    'sync' | 'battle' | 'skipBattle' | 'reinforce' | 'powerUpUsed' | 'eliminated' | 'setTurn' | 'finale'
  >;
  chronicle: Chronicle;
  /** The picture shows this state from now on. */
  shown(state: GameState): void;
  turnBegan(state: GameState, mine: boolean): void;
  battleBegan(fighters: Fighters): void;
  battleEnded(): void;
  playerFell(state: GameState, player: number): void;
  pactsChanged(formed: boolean): void;
  /** The match is decided. Told once and at once, before its last pictures. */
  decided(state: GameState, winner: number | null, stats?: Record<string, unknown>): void;
  /** The last picture has been shown. */
  over(): void;
  /** The camera flies to the fights of this player. */
  cinematic(): boolean;
}

/** How long the next event waits for falling dice, and a match in instant mode for the eye, in ms. */
const DICE_FALL = 900;
const GLIMPSE = 40;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Turns what the controllers report into pictures, in order. The board shows the state before a fight while the fight
 * plays and the state after it when it is over, although the controllers have long gone on.
 */
export class MatchFlow {
  private readonly queue: ShowQueue;
  /** What is known, and what the picture shows. */
  private known: GameState;
  private picture: GameState;
  private turn: TurnChangedData | null = null;
  private fogged: boolean;
  private endFinale: (() => void) | null = null;
  fighting = false;
  ended = false;

  constructor(
    state: GameState,
    readonly seat: Seat,
    private readonly port: FlowPort,
    private readonly o: { fog: boolean; speed: SpeedMode },
  ) {
    this.known = this.picture = snapshot(state);
    this.fogged = o.fog;
    this.queue = new ShowQueue({ awaited: () => isMyTurn(this.known, seat) });
  }

  get speed(): SpeedMode {
    return this.o.speed;
  }
  get shownState(): GameState {
    return this.picture;
  }
  /** The picture shows the turn the match is in, and no fight is left to be shown: what the player sees is what an order would change. */
  get caughtUp(): boolean {
    const { picture, known } = this;
    return (
      !this.fighting &&
      this.queue.fights === 0 &&
      picture.turnNumber === known.turnNumber &&
      picture.currentPlayerIndex === known.currentPlayerIndex
    );
  }
  visible(state = this.picture): Set<number> | undefined {
    return visibleFor(state, this.seat.player, this.fogged);
  }

  /** The first picture. */
  begin(): void {
    const s = this.picture;
    this.noticeFog(s);
    this.port.board.sync(s, this.visible(), true);
    this.port.board.setTurn(s.turnNumber, s.currentPlayerIndex, isMyTurn(s, this.seat));
    this.port.shown(s);
    this.port.chronicle.once(turnLine(s, s.currentPlayerIndex, s.turnNumber));
    this.port.chronicle.chapter();
  }

  // ─── Events ─────────────────────────────────────────────────────────

  /** Resolves when the fight has been shown, so that computer players wait for the eye. */
  battle(b: BattleAnimationData, live: GameState): Promise<void> {
    if (this.ended) return Promise.resolve();
    this.closeTurn();
    const before = this.known,
      after = this.seat.online ? inSight(afterBattle(before, b), this.seat.player, this.fogged) : snapshot(live);
    this.known = after;
    const attacker = b.attackerPlayerIndex ?? before.territories[b.attackerId]?.owner ?? -1,
      defender = b.defenderPlayerIndex ?? before.territories[b.defenderId]?.owner ?? -1;
    const own = this.seat.player !== undefined && attacker === this.seat.player;
    return this.queue.push({
      kind: 'battle',
      own,
      run: (haste) => this.showBattle(b, attacker, defender, after, haste),
      skip: () => this.port.board.skipBattle(),
    });
  }

  state(live: GameState): void {
    if (this.ended) return;
    const before = this.known,
      next = snapshot(live),
      { turn } = this;
    this.turn = null;
    this.known = next;
    this.noticeFog(next);
    const dice = turn && (turn.distribution?.deltas ?? gains(before, next, turn.previousPlayerIndex));
    void this.queue.push({
      kind: 'state',
      run: (haste) => this.showState(next, turn, dice, haste),
      replacedBy: (later) => !turn && later.kind === 'state',
    });
  }

  /** The state that belongs to it comes right after. */
  turnChanged(t: TurnChangedData): void {
    if (this.ended) return;
    this.closeTurn();
    this.turn = t;
  }

  line(line: Line | null, once = false): void {
    if (line)
      void this.queue.push({
        kind: 'line',
        run: () => (once ? this.port.chronicle.once(line) : this.port.chronicle.add(line)),
      });
  }

  action(a: AIActionPayload): void {
    // on this computer the controller tells the same in words, but does not show it
    if (this.seat.online) this.line(actionLine(this.known, a), a.actionType === 'alliance');
    const use = a.actionType === 'powerUp' ? powerUpIn(a.details.description) : null;
    if (use)
      void this.queue.push({
        kind: 'line',
        run: () => {
          // of dice that go into the fog or come out of it only the end in sight shows something
          const { type, id, from } = use,
            { board } = this.port;
          if (this.sees(id)) board.powerUpUsed(type, id, from === undefined || this.sees(from) ? from : null);
          else if (from !== undefined && this.sees(from)) board.powerUpUsed(type, from);
        },
      });
  }

  batch(b: InstantBatchPayload): void {
    for (const a of b.actions) this.line(batchLine(this.known, a));
  }

  over(live: GameState, winner: number | null, stats?: Record<string, unknown>): void {
    if (this.ended) return;
    this.closeTurn();
    this.ended = true;
    const last = this.seat.online ? this.known : snapshot(live),
      won = winner ?? last.winner,
      end: GameState = { ...last, winner: won, phase: 'gameOver' },
      skipped = new Promise<void>((r) => (this.endFinale = r));
    this.port.decided(end, won, stats);
    void this.queue.push({
      kind: 'over',
      skip: () => this.endFinale?.(),
      run: async () => {
        this.show(end);
        if (won !== null)
          await Promise.race([this.port.board.finale(won, this.seat.spectator || won === this.seat.player), skipped]);
        this.port.over();
      },
    });
  }

  // ─── Pictures ───────────────────────────────────────────────────────

  private async showBattle(
    b: BattleAnimationData,
    attacker: number,
    defender: number,
    after: GameState,
    haste: Haste,
  ): Promise<void> {
    const { port, seat } = this,
      before = this.picture,
      pace = SPEED_CONFIGS[this.o.speed].multiplier,
      seen = this.sees(b.attackerId) && this.sees(b.defenderId);
    const speed = haste === 'now' || pace === 0 || !seen ? 0 : (haste === 'quick' ? 2 : 1) / pace,
      mine = seat.player !== undefined && (attacker === seat.player || defender === seat.player);
    if (speed > 0) {
      const spotlight = mine && port.cinematic(),
        fighter = (player: number) => ({ player, name: before.players[player]?.name ?? '?' });
      this.fighting = true;
      port.battleBegan({
        attacker: fighter(attacker),
        defender: fighter(defender),
        spotlight,
        lands: [b.attackerId, b.defenderId],
      });
      try {
        await port.board.battle(b, {
          speed,
          spotlight,
          attackerColor: PLAYER_COLORS[attacker] ?? 0xffffff,
          defenderColor: PLAYER_COLORS[defender] ?? 0xffffff,
          own: mine ? (attacker === seat.player ? 'attacker' : 'defender') : undefined,
        });
      } finally {
        this.fighting = false;
        port.battleEnded();
      }
    }
    const betrayal = seat.online && isBetrayal(before, b);
    if (betrayal) port.chronicle.once(betrayalLine(before, attacker, defender, attacker === seat.player));
    port.chronicle.add(battleLine(before, b, this.sees(b.defenderId), this.sees(b.attackerId)));
    this.show(after, betrayal);
    // without a pause a whole match between computers would be over in a single picture
    if (pace === 0 && !seat.online) await wait(GLIMPSE);
  }

  private async showState(
    next: GameState,
    turn: TurnChangedData | null,
    dice: ReadonlyMap<number, number> | null,
    haste: Haste,
  ): Promise<void> {
    const { port, seat } = this,
      before = this.picture,
      turned = next.currentPlayerIndex !== before.currentPlayerIndex || next.turnNumber !== before.turnNumber;
    if (turn && turn.bonusDice > 0) port.chronicle.once(bonusLine(next, turn.previousPlayerIndex, turn.bonusDice));
    for (const s of turn?.powerUpSpawns ?? [])
      if (this.sees(s.territoryId, next)) port.chronicle.add(spawnLine(next, s.territoryId, s.type));
    const seen = new Map([...(dice ?? [])].filter(([id]) => this.sees(id))),
      falling = seen.size && haste !== 'now' ? port.board.reinforce(seen, turn!.previousPlayerIndex) : null;
    this.show(next);
    if (turned && !isOver(next)) {
      const mine = isMyTurn(next, seat);
      port.chronicle.once(turnLine(next, next.currentPlayerIndex, next.turnNumber));
      port.chronicle.chapter();
      port.board.setTurn(next.turnNumber, next.currentPlayerIndex, mine);
      port.turnBegan(next, mine);
    }
    const pace = SPEED_CONFIGS[this.o.speed].multiplier;
    if (falling && pace > 0 && haste === 'calm' && !isMyTurn(this.known, seat))
      await Promise.race([falling, wait(DICE_FALL * pace)]);
  }

  /** Brings board and interface to a state, and tells who fell and who made peace on the way there. */
  private show(next: GameState, betrayal = false): void {
    const before = this.picture,
      { port } = this;
    this.picture = next;
    port.board.sync(next, this.visible(next));
    port.shown(next);
    const pacts = pactChanges(before, next);
    if (this.seat.online) {
      for (const a of pacts.formed) port.chronicle.add(pactLine(next, a.player1, a.player2));
      if (!betrayal)
        for (const a of pacts.ended)
          if (next.players[a.player1]?.isAlive && next.players[a.player2]?.isAlive)
            port.chronicle.add(pactEndLine(next, a.player1, a.player2));
    }
    if (pacts.formed.length || pacts.ended.length) port.pactsChanged(pacts.formed.length > 0);
    for (const player of fallen(before, next)) {
      port.board.eliminated(player);
      port.chronicle.add(fallenLine(next, player));
      port.playerFell(next, player);
    }
  }

  /** A turn whose state has not come: at least its words. */
  private closeTurn(): void {
    const t = this.turn;
    if (!t) return;
    this.turn = null;
    const s = this.known;
    if (t.bonusDice > 0) this.line(bonusLine(s, t.previousPlayerIndex, t.bonusDice), true);
    this.line(turnLine(s, t.currentPlayerIndex, t.turnNumber), true);
  }

  /** It turned out that there is no fog in this match. */
  liftFog(live: GameState): void {
    this.fogged = false;
    this.state(live);
  }
  /** Should nobody have said online that there is fog: then some land has no owner. */
  private noticeFog(s: GameState): void {
    if (this.seat.online && s.territories.some((t) => t.owner < 0)) this.fogged = true;
  }
  sees(id: number, state = this.picture): boolean {
    const v = this.visible(state);
    return !v || v.has(id);
  }

  // ─── Pace ───────────────────────────────────────────────────────────

  setSpeed(speed: SpeedMode): void {
    this.o.speed = speed;
    if (speed === 'instant' && this.fighting) this.queue.hurry();
  }
  /** Ends the fight, or the finale, that is on. */
  skip(): boolean {
    return this.queue.skip();
  }
  /** The player acts: whatever is still waiting shows only its result. */
  hurry(): void {
    this.queue.hurry();
  }
  settled(): Promise<void> {
    return this.queue.idle();
  }
  stop(): void {
    this.ended = true;
    this.endFinale?.();
    this.queue.stop();
  }
}
