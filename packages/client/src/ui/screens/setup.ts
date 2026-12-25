import './setup/setup.css';
import type { GameState } from '@dicewars/shared';
import type { ScreenFactory } from '../../app/screen';
import { AuthExpiredError } from '../../network/LobbyClient';
import {
  button,
  choice,
  cue,
  h,
  icon,
  panel,
  scrollHint,
  tabs,
  textField,
  toast,
  toggle,
  watchSize,
  type Control,
} from '../kit';
import { mapSketch } from './lobby/mapSketch';
import { messageOf } from './login/expired';
import {
  loadSetup,
  matchConfig,
  PLAYER_COUNTS,
  randomSeed,
  roomRequest,
  saveSetup,
  SHAPES,
  SIZES,
  type Seat,
} from './setup/config';
import { Preview } from './setup/preview';
import { rivalList, seatList } from './setup/rivals';
import { landTitle } from './setup/title';

type Part = 'land' | 'rivals' | 'rules';

/** Where a war is planned. The land behind the options is the one that will be fought over; online the server deals it, so there it is a sample. */
export const setupScreen: ScreenFactory<'setup'> = (app, { multiplayer = false }) => {
  if (multiplayer && !app.session.lobby)
    return { el: h('div', { class: 'dw-screen' }), enter: () => void app.go('login', {}) };
  const draft = loadSetup(),
    seats: Seat[] = [];
  draft.mapSeed = randomSeed();
  if (multiplayer) {
    draft.spectatorMode = false;
    draft.speed = 'normal';
  }
  let busy = false,
    part: Part = 'land',
    unwatch = () => {};

  // ── the land ──
  const title = h('h2', {}),
    facts = h('p', {});
  const preview = new Preview(app, (state: GameState) => {
    title.textContent = landTitle(draft.mapShape, state.territories);
    facts.textContent = `${state.territories.length} lands, ${draft.playerCount} rulers`;
    ribbon.classList.remove('new');
    void ribbon.offsetWidth;
    ribbon.classList.add('new');
  });
  const changed = (wait?: number) => preview.show(draft, wait);
  const roll = () => {
    draft.mapSeed = randomSeed();
    seed.set('');
    seed.input.placeholder = draft.mapSeed;
    changed(0);
  };
  const size = choice({
    label: 'Size',
    options: SIZES,
    value: draft.territoryCount,
    onChange: (v) => {
      draft.territoryCount = v;
      changed();
    },
  });
  const shape = choice({
    label: 'Shape',
    options: SHAPES,
    value: draft.mapShape,
    onChange: (v) => {
      draft.mapShape = v;
      changed();
    },
  });
  shape.el.classList.add('setup-shapes');
  shape.el
    .querySelectorAll('button')
    .forEach((b, i) => b.prepend(mapSketch({ shape: SHAPES[i].value, lands: 7, w: 42, h: 30 })));
  const seed = textField({
    label: 'Seed of the land',
    placeholder: draft.mapSeed,
    maxLength: 24,
    onInput: (v) => {
      draft.mapSeed = v.trim() || seed.input.placeholder;
      changed(450);
    },
    onEnter: () => changed(0),
  });
  const table = textField({
    label: 'Name of the table',
    placeholder: 'What the others will read',
    maxLength: 30,
    onInput: () => table.setError(null),
  });
  const password = textField({
    label: 'Password, if it is a closed one',
    type: 'password',
    maxLength: 30,
    autocomplete: 'new-password',
  });
  const land = [
    size.el,
    shape.el,
    multiplayer
      ? table.el
      : h(
          'div',
          { class: 'setup-seed' },
          seed.el,
          button('', { icon: 'die', title: 'Another seed', cue: 'dice.throw', onClick: roll }),
        ),
    multiplayer && password.el,
  ];

  // ── who fights ──
  const rivals = multiplayer ? seatList(draft, seats) : rivalList(draft, () => changed());
  const count = choice({
    label: 'Rulers',
    options: PLAYER_COUNTS.map((n) => ({ value: n as number, label: String(n) })),
    value: draft.playerCount,
    onChange: (n) => {
      draft.playerCount = n;
      rivals.refresh();
      changed();
    },
  });
  const watch = toggle({
    label: 'Only watch',
    icon: 'eye',
    hint: 'All rulers are computers, you see everything',
    value: draft.spectatorMode,
    onChange: (v) => {
      draft.spectatorMode = v;
      undo.setDisabled(v);
      rivals.refresh();
      changed();
    },
  });

  // ── how ──
  const flag = (
    key: 'fogOfWar' | 'powerUps' | 'alliances' | 'undoEnabled',
    label: string,
    name: Parameters<typeof icon>[0],
    hint: string,
  ): Control<boolean> => {
    const t = toggle({
      label,
      icon: name,
      value: draft[key] ?? true,
      onChange: (v) => {
        draft[key] = v;
        changed();
      },
    });
    t.el.querySelector('span:not(.dw-icon)')!.append(h('small', {}, hint));
    return t;
  };
  const speed = choice({
    label: 'Speed',
    value: draft.speed,
    options: [
      { value: 'normal' as const, label: 'Normal', icon: 'speed-1' as const },
      { value: 'fast' as const, label: 'Fast', icon: 'speed-2' as const },
      { value: 'instant' as const, label: 'Instant', icon: 'speed-3' as const },
    ],
    onChange: (v) => {
      draft.speed = v;
    },
  });
  const fog = flag('fogOfWar', 'Fog of war', 'fog', 'You see only what touches your lands'),
    powers = flag('powerUps', 'Power-ups', 'charge', 'Gifts appear on the map every round'),
    allies = flag('alliances', 'Alliances', 'alliance', 'Pacts for five turns, and betrayal');
  const undo = flag('undoEnabled', 'Take back', 'undo', 'One attack a turn may be undone');
  undo.setDisabled(draft.spectatorMode);

  const parts: Record<Part, HTMLElement> = {
    land: h('div', { class: 'setup-part' }, land),
    rivals: h('div', { class: 'setup-part' }, count.el, rivals.el, !multiplayer && watch.el),
    rules: h(
      'div',
      { class: 'setup-part' },
      !multiplayer && speed.el,
      h('div', { class: 'setup-flags' }, fog.el, powers.el, allies.el, !multiplayer && undo.el),
    ),
  };
  const open = (p: Part) => {
    part = p;
    for (const [name, x] of Object.entries(parts)) x.classList.toggle('open', name === p);
  };
  const bar = tabs({
    tabs: [
      { value: 'land' as const, label: 'Land', icon: 'map' },
      { value: 'rivals' as const, label: multiplayer ? 'Chairs' : 'Rivals', icon: 'users' },
      { value: 'rules' as const, label: 'Rules', icon: 'scroll' },
    ],
    value: part,
    onChange: open,
  });
  open(part);

  // ── off to war ──
  const back = () => void app.go(multiplayer ? 'lobby' : 'menu', {}, { wipe: true });
  const begin = async () => {
    if (busy) return;
    busy = true;
    start.disabled = true;
    if (multiplayer) {
      await createTable();
      busy = false;
      start.disabled = false;
      return;
    }
    cue('game.start');
    preview.show(draft, 0);
    await preview.settle();
    saveSetup(draft);
    await app.go('game', { config: matchConfig(draft) });
  };
  const createTable = async () => {
    const { lobby } = app.session,
      name = table.get().trim() || `${app.session.auth.getUser()?.name ?? 'Open'}'s table`;
    if (!lobby) {
      void app.go('login', {}, { wipe: true });
      return;
    }
    try {
      const game = await lobby.createGame(roomRequest(draft, seats, name, password.get() || undefined));
      const mine = loadSetup();
      saveSetup({
        ...mine,
        playerCount: draft.playerCount,
        territoryCount: draft.territoryCount,
        mapShape: draft.mapShape,
        fogOfWar: draft.fogOfWar,
        powerUps: draft.powerUps,
        alliances: draft.alliances,
      });
      await app.go(
        'waitingRoom',
        { gameId: game.id, gameName: game.name, isCreator: true, maxPlayers: draft.playerCount },
        { wipe: true },
      );
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        app.session.logout();
        toast('Your visit has run out. Please sign in again.', 'warning');
        void app.go('login', {}, { wipe: true });
        return;
      }
      toast(messageOf(err, 'The table could not be opened.'), 'error', { seconds: 5 });
    }
  };
  const start = button(multiplayer ? 'Open the Table' : 'Begin the War', {
    kind: 'primary',
    size: 'large',
    icon: multiplayer ? 'flag' : 'swords',
    onClick: begin,
  });
  const ribbon = h('header', { class: 'setup-title' }, title, facts);
  const box = panel(
    { kind: 'large', class: 'setup-panel' },
    h('h2', {}, multiplayer ? 'A New Table' : 'A New War'),
    bar.el,
    scrollHint(h('div', { class: 'setup-parts' }, parts.land, parts.rivals, parts.rules)),
    h('footer', {}, button('Back', { icon: 'back', cue: 'ui.back', onClick: back }), start),
  );
  const el = h(
    'div',
    { class: 'dw-screen setup' },
    box,
    h(
      'div',
      { class: 'setup-stage dw-pass' },
      ribbon,
      h(
        'div',
        { class: 'setup-foot dw-pass' },
        multiplayer &&
          h('p', { class: 'setup-sample' }, icon('info'), 'A sample. The real land is dealt when the battle begins.'),
        button('New Land', {
          icon: 'refresh',
          size: 'large',
          title: 'Roll another land',
          cue: 'dice.throw',
          onClick: roll,
        }),
      ),
    ),
  );

  const measure = () => {
    const free = el.querySelector('.setup-stage')!.getBoundingClientRect(),
      page = el.getBoundingClientRect(),
      top = ribbon.getBoundingClientRect(),
      foot = el.querySelector('.setup-foot')!.getBoundingClientRect();
    app.world.setInsets({
      left: free.left - page.left,
      right: page.right - free.right,
      top: top.height * 0.8,
      bottom: foot.height * 0.7,
    });
  };
  return {
    el,
    enter: () => {
      app.audio.setScene('setup');
      unwatch = watchSize(el, (w, hgt) => {
        el.classList.toggle('narrow', w < 580);
        el.classList.toggle('vast', w >= 900 && hgt >= 460);
        el.classList.toggle('tall', hgt >= 440);
        measure();
      });
      preview.show(draft, 0);
    },
    leave: () => {
      preview.stop();
      unwatch();
      app.world.showcase(false);
      el.classList.add('leaving');
      return app.settings.get().calm ? undefined : new Promise((done) => setTimeout(done, 240));
    },
    key: (e) => {
      if (e.key === 'Escape') {
        back();
        return true;
      }
      if (e.key === 'Enter' && document.activeElement === document.body) {
        void begin();
        return true;
      }
      return false;
    },
  };
};
