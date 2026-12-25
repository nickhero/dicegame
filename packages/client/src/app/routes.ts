import type { GameRecording, GameSetupConfig, GameStatsSummary, WireGameState } from '@dicewars/shared';
import type { SocketClient } from '../network/SocketClient';

export interface NewAchievement {
  id: string;
  name: string;
  emoji: string;
  description: string;
}

/** Every screen and what it needs to be told. Who is logged in is in `app.session`, not here. */
export interface Routes {
  menu: Record<string, never>;
  setup: { multiplayer?: boolean };
  /** `message` says why somebody ended up here, for example an expired session. */
  login: { message?: string };
  lobby: Record<string, never>;
  waitingRoom: { gameId: string; gameName?: string; isCreator?: boolean; maxPlayers?: number };
  /** Local game: `config`. Online game: `online`; `fog` as the room was set up, asked for when it is not known. */
  game: {
    config?: GameSetupConfig;
    online?: { gameId: string; socket: SocketClient; initialState: WireGameState; fog?: boolean };
  };
  gameOver: {
    winnerName: string;
    winnerIndex: number;
    isVictory: boolean;
    spectatorMode: boolean;
    /** The player at this computer: a defeat wears their colours. */
    localPlayer?: number;
    stats?: GameStatsSummary;
    playerNames: string[];
    recording?: GameRecording;
    newAchievements: NewAchievement[];
    /** Local games can be played again with the same settings. */
    config?: GameSetupConfig;
    online?: boolean;
  };
  /** `back`: the page of the history it was opened from. */
  replay: { recording: GameRecording; from?: 'menu' | 'history'; back?: Routes['history'] };
  history: { fromLobby?: boolean; tab?: string };
}
export type RouteName = keyof Routes;
