import './waitingRoom/waitingRoom.css';
import type { GameRoomSummary } from '@dicewars/shared';
import type { ScreenFactory } from '../../app/screen';
import { button, confirm, cue, dialog, fill, h, isDialogOpen, panel, toast } from '../kit';
import { cssUrl } from '../kit/paint';
import { landLine, ruleMarks, speedLine } from './lobby/facts';
import { mapSketch } from './lobby/mapSketch';
import { saltOf } from './lobby/notice';
import { page, statusLine } from './lobby/page';
import { sentToLogin } from './login/expired';
import { RoomChat } from './waitingRoom/chat';
import { Room, type Seat } from './waitingRoom/room';
import { seatCard } from './waitingRoom/seat';
import { tablePicture } from './waitingRoom/table';

export const waitingRoomScreen: ScreenFactory<'waitingRoom'> = (
  app,
  { gameId, gameName, isCreator = false, maxPlayers },
) => {
  const lobby = app.session.lobby,
    me = app.session.auth.getUser()?.id ?? '',
    status = statusLine();
  const rows = [h('ol', { class: 'council-row' }), h('ol', { class: 'council-row' })],
    table = h('div', { class: 'council-table', 'aria-hidden': 'true' }),
    chart = h('div', { class: 'council-chart' });
  const council = h('section', { class: 'council', 'aria-label': 'Seats' }, table, rows[0], chart, rows[1]);
  let summary: GameRoomSummary | null = null,
    seen = '',
    drawn = '',
    left = false;
  const known = new Map<number, string>();

  const toLobby = () => void app.go('lobby', {});
  const room =
    lobby &&
    new Room({
      gameId,
      isCreator,
      maxPlayers,
      socket: app.session.newSocket(),
      token: app.session.auth.getToken() ?? '',
      userId: me,
      lobby,
      events: {
        onChange: () => draw(),
        onArrived: (s: Seat) => {
          if (s.userId !== me) {
            chat.note(`${s.name} takes a seat`);
            cue('player.joined');
          }
        },
        onLeft: (s: Seat) => {
          chat.note(`${s.name} has left`);
          cue('player.left');
        },
        onChat: (line) => chat.add(line, line.playerIndex === room?.me?.index),
        onStart: (initialState) => {
          cue('game.start');
          void app.go(
            'game',
            { online: { gameId, socket, initialState, fog: summary?.config.fogOfWar } },
            { wipe: true },
          );
        },
        onClosed: (reason) => {
          if (left) return;
          cue('ui.error');
          dialog({
            title: 'Room Closed',
            icon: 'warning',
            body: h('p', {}, reason),
            dismissable: true,
            onDismiss: toLobby,
            actions: [{ label: 'Back to Lobby', kind: 'primary', onClick: toLobby }],
          });
        },
      },
    });
  const socket = room?.socket as NonNullable<typeof room>['socket'];
  const chat = new RoomChat((text) => room?.chat(text));

  const ready = button('Ready', {
    size: 'large',
    icon: 'check',
    onClick: () => {
      cue('player.ready');
      void room?.toggleReady();
    },
  });
  const start = button('Start Game', {
    kind: 'primary',
    size: 'large',
    icon: 'swords',
    cue: 'ui.open',
    onClick: () => void room?.start(),
  });
  start.hidden = !isCreator;
  const again = button('Try Again', { icon: 'refresh', onClick: () => void room?.connect() });

  const leaveRoom = async () => {
    if (
      room &&
      isCreator &&
      room.seats.some((s) => !s.isAI && s.userId !== me) &&
      !(await confirm({
        title: 'Leave the Room?',
        text: 'You are the host. When you leave, the room closes for everybody.',
        yes: 'Leave',
        danger: true,
        icon: 'warning',
      }))
    )
      return;
    if (room && room.phase !== 'closed') await room.leave();
    toLobby();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(gameId);
      toast('Invite code copied', 'success', { icon: 'copy' });
    } catch {
      toast(`The code is ${gameId}`, 'info');
    }
  };

  const draw = () => {
    if (!room) return;
    const { seats } = room;
    status.say(
      room.canStart ? 'Everybody is ready.' : room.status.text,
      room.status.bad ? 'bad' : room.canStart ? 'good' : '',
    );
    ready.classList.toggle('on', room.ready);
    ready.classList.toggle('primary', !room.ready && !isCreator);
    ready.lastElementChild!.textContent = room.ready ? 'Ready!' : 'Ready';
    ready.setAttribute('aria-pressed', String(room.ready));
    ready.disabled = room.phase !== 'open';
    start.disabled = !room.canStart;
    start.title = room.canStart ? '' : 'All players have to be ready, and at least two have to be here';
    again.hidden = room.phase !== 'failed';
    const now = JSON.stringify([seats, room.maxPlayers]);
    if (now === seen) return;
    seen = now;
    const cards = Array.from({ length: Math.max(room.maxPlayers, ...seats.map((s) => s.index + 1)) }, (_, i) => {
      const seat = seats.find((s) => s.index === i),
        card = seatCard(i, seat, { mine: !!seat && seat.userId === me, host: i === 0 && !!seat && !seat.isAI }),
        state = seat ? `${seat.name}|${seat.ready}` : '',
        before = known.get(i);
      if (seat && before === '') card.classList.add('came');
      else if (seat && before !== undefined && before !== state && seat.ready) card.classList.add('stood');
      known.set(i, state);
      return card;
    });
    const half = Math.ceil(cards.length / 2);
    fill(rows[0], cards.slice(0, half));
    fill(rows[1], cards.slice(half));
  };

  /** Table and chart are painted for the size they have. */
  const paint = () => {
    const px = parseFloat(getComputedStyle(council).getPropertyValue('--px')) || 2,
      low = council.clientHeight / px < 240;
    council.classList.toggle('compact', low);
    const w = Math.round(table.clientWidth / px),
      height = Math.round(table.clientHeight / px);
    if (w < 40 || height < 40) return;
    const free = Math.round(council.clientHeight / px - (rows[0].clientHeight + rows[1].clientHeight) / px),
      sketch = Math.max(30, Math.min(free - 40, Math.round(w * (w > 480 ? 0.3 : 0.26)), 200)),
      key = [w, height, sketch, !!summary].join();
    if (key === drawn) return;
    drawn = key;
    council.classList.toggle('roomy', sketch >= 130);
    table.style.backgroundImage = cssUrl(tablePicture(w, height));
    const name = summary?.name ?? gameName ?? 'Game Room';
    fill(
      chart,
      panel(
        { kind: 'parchment' },
        summary &&
          mapSketch({
            shape: summary.config.mapShape,
            lands: summary.config.territoryCount,
            w: Math.round(sketch * 1.5),
            h: sketch,
            salt: saltOf(gameId),
          }),
        h(
          'div',
          { class: 'council-facts' },
          h('h2', { title: name }, name),
          summary && [
            h('span', {}, landLine(summary.config)),
            h('span', {}, speedLine(summary.config)),
            !low && ruleMarks(summary.config, true),
          ],
        ),
      ),
    );
  };
  const watch = new ResizeObserver(paint);

  const el = page(
    {
      title: 'Waiting Room',
      class: 'waiting',
      right: h(
        'div',
        { class: 'room-code' },
        h('div', {}, h('small', {}, 'Invite Code'), h('output', {}, gameId ?? '')),
        button('Copy', { icon: 'copy', title: 'Copy the invite code', onClick: copy }),
      ),
      foot: [
        button('Leave Room', { icon: 'back', cue: 'ui.back', onClick: leaveRoom }),
        h('div', { class: 'grow' }, status.el),
        again,
        ready,
        start,
      ],
    },
    council,
    chat.el,
  );

  return {
    el,
    enter: () => {
      if (!lobby || !gameId) {
        void app.go(lobby ? 'lobby' : 'login', {});
        return;
      }
      app.world.backdrop('lobby');
      app.audio.setScene('lobby');
      draw();
      watch.observe(council);
      void room!.connect();
      lobby.getGame(gameId).then(
        (g) => {
          summary = g;
          paint();
        },
        (err) => {
          sentToLogin(app, err);
        },
      );
    },
    leave: () => {
      left = true;
      watch.disconnect();
      if (room && room.phase !== 'closed') void room.leave();
    },
    key: (e) => {
      if (isDialogOpen()) return false;
      if (e.key === 'Escape') {
        if (chat.focused) chat.blur();
        else void leaveRoom();
        return true;
      }
      if (e.key === 'Enter' && !chat.focused && !(document.activeElement instanceof HTMLButtonElement)) {
        chat.focus();
        return true;
      }
      return false;
    },
  };
};
