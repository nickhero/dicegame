import { isValidAttack, type GameSetupConfig } from '@dicewars/shared';
import type { App } from '../../../app/app';
import { createLocalMatch } from '../../../app/match';
import type { Screen } from '../../../app/screen';
import { LocalGameController } from '../../../controllers/LocalGameController';
import { Books } from './books';
import { Match } from './match';
import { localOutcome } from './outcome';
import { seatOf } from './rules';

/** The controller answers an attack with who won it, and undoes moves without a word to the books. A match wants to know whether an order was carried out, here as on the server. */
class LocalSeat extends LocalGameController {
  constructor(
    private readonly books: Books,
    ...rest: ConstructorParameters<typeof LocalGameController>
  ) {
    super(...rest);
  }

  async attack(from: number, to: number): Promise<boolean> {
    const state = this.getState();
    if (!state.territories[from] || !state.territories[to] || !isValidAttack(from, to, state)) return false;
    // an undo goes back to before the first attack of the turn
    if (!this.canUndo()) this.books.hold();
    await super.attack(from, to);
    return true;
  }
  async undo(): Promise<boolean> {
    const done = await super.undo();
    if (done) this.books.erase();
    return done;
  }
}

/** A match against the computer on this computer. */
export function localGame(app: App, config: GameSetupConfig): Screen {
  const { state, rng, seed, localPlayer } = createLocalMatch(config),
    books = new Books(),
    { recorder, stats } = books,
    undoEnabled = config.undoEnabled ?? true,
    fog = config.fogOfWar ?? false;
  const seat = seatOf(state, { online: false, spectator: config.spectatorMode, index: localPlayer });
  recorder.setInitialState(state.territories, state.players, state.adjacency, !!state.powerUpsEnabled);
  stats.recordTurnStart(state);
  recorder.startTurn(state.turnNumber, state.currentPlayerIndex);
  let controller!: LocalGameController;
  return new Match(app, {
    state,
    seat,
    fog,
    speed: config.speed,
    undoEnabled,
    seed,
    connect: (events) =>
      (controller = new LocalSeat(books, state, localPlayer, rng, recorder, stats, undoEnabled, events, {
        speed: config.speed,
        fogOfWar: fog,
        spectatorMode: seat.spectator,
      })),
    ready: () => controller.start(),
    outcome: (last, winner) => localOutcome({ state: last, winner, seat, seed, config, recorder, stats }),
    over: (result) => void app.go('gameOver', result, { wipe: true }),
    leave: () => void app.go('menu', {}, { wipe: true }),
    restart: () => void app.go('game', { config }, { wipe: true }),
  });
}
