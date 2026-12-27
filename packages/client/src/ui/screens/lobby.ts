import './lobby/lobby.css';
import type { GameRoomSummary } from '@dicewars/shared';
import type { ScreenFactory } from '../../app/screen';
import { button, cue, dialog, emptyState, fill, h, icon, isDialogOpen, panel, spinner, textField } from '../kit';
import { LiveGames } from './lobby/liveGames';
import { notice, noticeKey } from './lobby/notice';
import { nameplate, page, statusLine } from './lobby/page';
import { messageOf, sentToLogin } from './login/expired';

/** What may stand in an invite code. */
export const cleanCode = (text: string): string => text.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
const PASSWORD_LENGTH = 30;

export const lobbyScreen: ScreenFactory<'lobby'> = (app) => {
  const lobby = app.session.lobby,
    status = statusLine(),
    list = h('ul', { class: 'lobby-notices' }),
    board = panel({ kind: 'large', class: 'lobby-board' }, spinner('Loading games...'));
  const cards = new Map<string, { key: string; el: HTMLElement }>();
  let known = false,
    lost = false,
    busy = false,
    left = false;

  const create = () => void app.go('setup', { multiplayer: true });
  const free = h(
    'li',
    {},
    h(
      'button',
      {
        type: 'button',
        class: 'lobby-free',
        onclick: () => {
          cue('ui.click');
          create();
        },
      },
      icon('plus', { scale: 2 }),
      h('span', {}, 'Your own game'),
    ),
  );
  const show = (games: readonly GameRoomSummary[]) => {
    known = true;
    if (lost) {
      lost = false;
      status.say('');
    }
    if (!games.length) {
      cards.clear();
      list.replaceChildren();
      board.classList.remove('full');
      fill(
        board,
        emptyState(
          'scroll',
          'No games available. Create one!',
          button('Create Game', { kind: 'primary', icon: 'plus', onClick: create }),
        ),
      );
      return;
    }
    for (const id of [...cards.keys()])
      if (!games.some((g) => g.id === id)) {
        cards.get(id)!.el.remove();
        cards.delete(id);
      }
    games.forEach((g, i) => {
      const key = noticeKey(g),
        old = cards.get(g.id);
      let el = old?.el;
      if (!old || old.key !== key) {
        el = h(
          'li',
          {},
          notice(g, () => void join(g)),
        );
        if (old) old.el.replaceWith(el);
        cards.set(g.id, { key, el });
      }
      if (list.children[i] !== el) list.insertBefore(el!, list.children[i] ?? null);
    });
    if (list.lastElementChild !== free) list.append(free);
    board.classList.add('full');
    if (board.firstElementChild !== list) fill(board, list);
  };
  const LOST = 'Failed to load games';
  const failed = (err: unknown) => {
    if (left || sentToLogin(app, err)) return;
    lost = known;
    if (known) status.say(LOST, 'bad');
    else
      fill(
        board,
        emptyState(
          'offline',
          LOST,
          button('Try Again', {
            icon: 'refresh',
            onClick: () => {
              fill(board, spinner('Loading games...'));
              void live?.refresh();
            },
          }),
        ),
      );
  };

  const live = lobby ? new LiveGames(lobby, app.session.newSocket(), { onGames: show, onError: failed }) : null;

  /** `report` gets the reason if it did not work. */
  const enter = async (
    id: string,
    password: string | undefined,
    report: (message: string) => void,
  ): Promise<boolean> => {
    if (busy || !lobby) return false;
    busy = true;
    status.say('Joining...');
    try {
      await lobby.joinGame(id, password);
      if (!left) void app.go('waitingRoom', { gameId: id });
      return true;
    } catch (err) {
      busy = false;
      status.say('');
      if (left || sentToLogin(app, err)) return false;
      report(messageOf(err, 'Failed to join game'));
      void live?.refresh();
      return false;
    }
  };
  const complain = (message: string) => {
    status.say(message, 'bad');
    cue('ui.error');
  };
  const join = async (g: GameRoomSummary) => {
    if (g.hasPassword) askPassword(g);
    else await enter(g.id, undefined, complain);
  };

  const askPassword = (g: GameRoomSummary) => {
    const field = textField({
      label: 'Password',
      type: 'password',
      maxLength: PASSWORD_LENGTH,
      onInput: () => field.setError(null),
      onEnter: () => void send(),
    });
    const send = async () => {
      if (
        await enter(g.id, field.get(), (m) => {
          field.setError(m);
          cue('ui.error');
        })
      )
        box.close();
    };
    const box = dialog({
      title: 'Enter Password',
      icon: 'lock',
      body: h(
        'div',
        { class: 'lobby-pass' },
        h('p', {}, `"${g.name}" is a closed table. ${g.creatorName} knows the word.`),
        field.el,
      ),
      actions: [{ label: 'Cancel' }, { label: 'Join', kind: 'primary', keep: true, onClick: () => send() }],
    });
    field.input.focus();
  };

  const code = textField({
    label: 'Invite Code',
    placeholder: 'Paste it here',
    maxLength: 20,
    onInput: (v) => {
      const c = cleanCode(v);
      if (c !== v) code.set(c);
      code.setError(null);
    },
    onEnter: () => void byCode(),
  });
  const byCode = async () => {
    const text = cleanCode(code.get()),
      say = (m: string) => {
        status.say('');
        code.setError(m);
        cue('ui.error');
      };
    if (!text) {
      say('Enter an invite code');
      return;
    }
    if (!lobby || busy) return;
    status.say('Resolving invite...');
    try {
      // rooms are shared by their number, because the server does not tell anybody the short code it keeps
      const game = (await lobby.resolveInvite(text)) ?? (await lobby.getGame(text).catch(() => null));
      if (left) return;
      if (!game) {
        say('Invalid invite code');
        return;
      }
      status.say('');
      if (game.hasPassword) askPassword(game);
      else await enter(game.id, undefined, say);
    } catch (err) {
      if (!left && !sentToLogin(app, err)) say(messageOf(err, 'Failed to join via invite'));
    }
  };

  const back = () => void app.go('menu', {});
  const el = page(
    {
      title: 'Game Lobby',
      class: 'lobby',
      right: nameplate(app),
      foot: [
        button('Back', { icon: 'back', cue: 'ui.back', onClick: back }),
        h('div', { class: 'grow' }, status.el),
        button('Refresh', { icon: 'refresh', onClick: () => void live?.refresh() }),
        button('Log Out', {
          icon: 'lock',
          onClick: () => {
            app.session.logout();
            void app.go('login', {});
          },
        }),
      ],
    },
    board,
    h(
      'aside',
      { class: 'lobby-side' },
      button('Create Game', { kind: 'primary', size: 'large', icon: 'plus', onClick: create }),
      panel({ class: 'lobby-code' }, code.el, button('Join', { icon: 'link', onClick: () => byCode() })),
      h(
        'nav',
        {},
        button('History', {
          icon: 'scroll',
          onClick: () => void app.go('history', { fromLobby: true, tab: 'online' }),
        }),
        button('Leaderboard', {
          icon: 'trophy',
          onClick: () => void app.go('history', { fromLobby: true, tab: 'leaderboard' }),
        }),
      ),
    ),
  );

  return {
    el,
    enter: () => {
      if (!lobby) {
        void app.go('login', {});
        return;
      }
      app.world.backdrop('lobby');
      app.audio.setScene('lobby');
      live!.start(app.session.auth.getToken()!);
    },
    leave: () => {
      left = true;
      live?.stop();
    },
    key: (e) => {
      if (isDialogOpen()) return false;
      if (e.key === 'Escape') {
        if (document.activeElement === code.input) code.input.blur();
        else {
          cue('ui.back');
          back();
        }
        return true;
      }
      return false;
    },
  };
};
