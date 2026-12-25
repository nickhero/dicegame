import '../hud/hud.css';
import type { ScreenFactory } from '../../app/screen';
import { button, h, panel } from '../kit';
import { localGame } from './game/local';
import { onlineGame } from './game/online';

/** The match: on this computer with `config`, on the server with `online`. */
export const gameScreen: ScreenFactory<'game'> = async (app, { config, online }) => {
  const match = online ? await onlineGame(app, online) : config ? localGame(app, config) : null;
  if (match) return match;
  const back = () => void app.go(online ? 'lobby' : 'menu', {});
  online?.socket.disconnect();
  return {
    el: h(
      'div',
      { class: 'dw-screen hud-nothing' },
      panel(
        { title: 'Match not found', kind: 'large' },
        h('p', {}, 'This match is over, or it was never yours to play.'),
        button('Back', { kind: 'primary', onClick: back }),
      ),
    ),
    key: (e) => {
      if (e.key !== 'Escape') return false;
      back();
      return true;
    },
  };
};
