import type { GameState, WireGameState } from '@dicewars/shared';
import type { App } from '../../../app/app';
import type { Routes } from '../../../app/routes';
import type { Screen } from '../../../app/screen';
import type { GameControllerEvents } from '../../../controllers/GameController';
import { OnlineGameController } from '../../../controllers/OnlineGameController';
import type { SocketClient } from '../../../network/SocketClient';
import { ConnectionLost } from '../../hud/dialogs';
import { Lifeline } from './lifeline';
import { Match } from './match';
import { onlineOutcome } from './outcome';
import { inSight } from './picture';
import { seatOf } from './rules';

type Sight = (state: GameState) => GameState;

/** In the fog the server now and then sends more than a player may see. Nobody behind this seat gets to know it. */
class OnlineSeat extends OnlineGameController {
  constructor(
    socket: SocketClient,
    wire: WireGameState,
    events: GameControllerEvents,
    private readonly sight: Sight,
  ) {
    super(socket, wire, { ...events, onStateUpdate: (s) => events.onStateUpdate(sight(s)) });
  }
  getState(): GameState {
    return this.sight(super.getState());
  }
}

/** A match on the server. Without a first state it is asked for; null when the server has none for us either. */
export async function onlineGame(
  app: App,
  { gameId, socket, initialState, fog: told }: NonNullable<Routes['game']['online']>,
): Promise<Screen | null> {
  const rejoin = async (): Promise<WireGameState | null> => {
    const ack = await socket.reconnectGame(gameId);
    return ack.success && ack.data ? ack.data : null;
  };
  const wire = initialState?.territories?.length ? initialState : await rejoin().catch(() => null);
  if (!wire) return null;
  // nobody said whether there is fog: then there is, until the room says otherwise. Nothing may wait for that answer,
  // or what the server tells in the meantime would be lost
  let fog = told ?? true,
    gone = false;
  let index = wire.localPlayerIndex,
    last: { all: GameState; seen: GameState } | null = null;
  const sight: Sight = (all) => {
    if (last?.all !== all) last = { all, seen: inSight(all, seat.player, fog) };
    return last.seen;
  };
  const first = new OnlineGameController(socket, wire, { onStateUpdate: () => {} }),
    all = first.getState();
  first.destroy();
  const seat = seatOf(all, { online: true, spectator: false, index });

  /** The seat was given back: the answer does not say which one it is. */
  const resume = async (): Promise<boolean> => {
    const now = await rejoin();
    if (!now) return false;
    now.localPlayerIndex ??= index;
    heard(now);
    match.resume((events) => new OnlineSeat(socket, now, events, sight));
    return true;
  };
  const heard = (s: WireGameState) => {
    if (s.localPlayerIndex !== undefined) index = s.localPlayerIndex;
    match.clock.set(s.gameOver ? null : s.turnTimerRemaining);
    match.offline.clear();
    for (const p of s.players)
      if (!p.isAI && p.connected === false && p.index !== seat.player) match.offline.add(p.index);
  };
  const askForFog = async (): Promise<void> => {
    for (let i = 1; i <= 8 && !gone && app.session.lobby; i++) {
      const room = await app.session.lobby.getGame(gameId).catch(() => null);
      if (gone) return;
      if (room) {
        if (!room.config.fogOfWar) {
          fog = false;
          last = null;
          match.flow.liftFog(match.control.state);
        }
        return;
      }
      await new Promise((r) => setTimeout(r, i * 1500));
    }
  };
  const toLobby = () => {
    gone = true;
    line.stop();
    socket.off('game:stateUpdate', heard);
    void Promise.resolve(app.go('lobby', {}, { wipe: true })).then(() => socket.disconnect());
  };
  const lost = new ConnectionLost(toLobby);
  const match: Match = new Match(app, {
    state: sight(all),
    seat,
    fog,
    speed: 'normal',
    undoEnabled: false,
    connect: (events) => new OnlineSeat(socket, wire, events, sight),
    outcome: (end, winner, stats) => onlineOutcome(end, winner, seat, stats),
    over: (result) => {
      gone = true;
      line.stop();
      socket.off('game:stateUpdate', heard);
      socket.disconnect();
      void app.go('gameOver', result, { wipe: true });
    },
    leave: toLobby,
  });
  // the controller drops the clock and who is there, so they are read from the wire
  socket.on('game:stateUpdate', heard);
  heard(wire);
  const line = new Lifeline(socket, {
    state: (s) => match.hud.tools.connection(s),
    lost: (left) => {
      if (left === null) lost.hide();
      else if (!match.flow.ended) lost.show(left);
    },
    rejoin: resume,
  });
  if (told === undefined) void askForFog();
  return match;
}
