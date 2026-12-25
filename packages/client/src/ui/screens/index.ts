import type { ScreenFactory } from '../../app/screen';
import type { RouteName } from '../../app/routes';
import { menuScreen } from './menu';
import { setupScreen } from './setup';
import { loginScreen } from './login';
import { lobbyScreen } from './lobby';
import { waitingRoomScreen } from './waitingRoom';
import { gameScreen } from './game';
import { gameOverScreen } from './gameOver';
import { replayScreen } from './replay';
import { historyScreen } from './history';

export const SCREENS: { [N in RouteName]: ScreenFactory<N> } = {
  menu: menuScreen,
  setup: setupScreen,
  login: loginScreen,
  lobby: lobbyScreen,
  waitingRoom: waitingRoomScreen,
  game: gameScreen,
  gameOver: gameOverScreen,
  replay: replayScreen,
  history: historyScreen,
};
