import '../hud/hud.css';
import type { GameState } from '@dicewars/shared';
import type { ScreenFactory } from '../../app/screen';
import { button, cue, emptyState, h, panel } from '../kit';
import { BattleBanner } from '../hud/battleBanner';
import { landCard } from '../hud/landCard';
import { EventLog } from '../hud/log';
import { Marks } from '../hud/marks';
import { Roster } from '../hud/roster';
import { TurnBanner } from '../hud/turnBanner';
import { asTyped, landNames, withNames } from '../names';
import { Playback, type ReplaySpeed } from './replay/playback';
import { ReplayStage } from './replay/stage';
import { Timeline, isRecording, type LogLine, type Step } from './replay/timeline';
import { Transport } from './replay/transport';

const SPEED_KEYS: Record<string, ReplaySpeed> = { 1: 'normal', 2: 'fast', 3: 'instant' };
/** Steps the chronicle tells again after a jump, and the pause before it does while the pointer still drags. */
const MEMORY = 90,
  HOLD = 90;
/** Below this many pixels of the interface there is no room for the chronicle beside the board. */
const NARROW = 620;

export const replayScreen: ScreenFactory<'replay'> = (app, { recording, from, back }) => {
  const exit = () =>
    void (from === 'history' ? app.go('history', back ?? {}, { wipe: true }) : app.go('menu', {}, { wipe: true }));
  const leaveByKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return false;
    cue('ui.back');
    exit();
    return true;
  };
  let timeline: Timeline;
  try {
    if (!isRecording(recording)) throw new Error('not a recording');
    timeline = new Timeline(recording);
  } catch (err) {
    console.warn('This recording cannot be shown', err);
    return {
      el: h(
        'div',
        { class: 'dw-screen hud-nothing' },
        panel(
          { kind: 'wood' },
          emptyState(
            'replay',
            'This replay cannot be read. It may come from an older version of the game.',
            button('Back', { icon: 'back', kind: 'primary', onClick: exit }),
          ),
        ),
      ),
      enter: () => {
        app.world.backdrop('lobby');
        app.audio.setScene('lobby');
      },
      key: leaveByKey,
    };
  }

  const { world, audio } = app,
    opening = timeline.at(0),
    names = opening.players.map((p) => p.name),
    lands = landNames(opening.territories),
    first = timeline.turnAt(0);
  const roster = new Roster(),
    log = new EventLog(),
    battleBanner = new BattleBanner(),
    turnBanner = new TurnBanner();
  const top = h('div', { class: 'replay-top dw-pass' }, turnBanner.el, battleBanner.el),
    left = h('div', { class: 'replay-left dw-pass' }, roster.el),
    right = h('div', { class: 'replay-right' }, log.el),
    bottom = h('div', { class: 'replay-bottom' });
  const marks = new Marks({
    screenPos: (id) => world.screenPos(id),
    free: () => ({ left: left.offsetWidth, top: 8, right: innerWidth - 8, bottom: bottom.offsetTop - 8 }),
  });
  const el = h('div', { class: 'dw-screen replay hud' }, marks.el, left, top, right, bottom);
  let state: GameState = opening,
    hover: number | null = null,
    round = -1,
    player = -1,
    chronicleOpen = true,
    chosen = false,
    telling: ReturnType<typeof setTimeout> | undefined;

  const write = (line: LogLine) => log.add(withNames(line.text, lands), line.color);
  /** After a jump the chronicle is told anew up to here. */
  const retell = (index: number) => {
    el.classList.add('jumped');
    log.clear();
    const start = Math.max(0, index - MEMORY);
    if (!start) write({ text: `Turn ${first.turnNumber} — ${asTyped(names[first.player])}'s turn`, color: 0xffffff });
    for (const s of timeline.steps.slice(start, index)) s.lines.forEach(write);
    log.toEnd();
  };

  const show = (index: number, step?: Step) => {
    state = timeline.at(index);
    world.sync(state, undefined, !step);
    roster.update(state);
    if (state.turnNumber !== round || state.currentPlayerIndex !== player) {
      if (step && playback.speed === 'normal') cue('turn.other');
      round = state.turnNumber;
      player = state.currentPlayerIndex;
      world.setTurn(round, player, false);
      turnBanner.update({ player, name: names[player], turn: round, mine: false });
    }
    clearTimeout(telling);
    if (step) {
      el.classList.remove('jumped');
      step.lines.forEach(write);
      if (step.out !== undefined) world.eliminated(step.out);
    } else {
      stage.clear();
      telling = setTimeout(() => retell(index), HOLD);
    }
    card();
  };
  const stage = new ReplayStage(
    world,
    () => timeline.at(playback.index + 1),
    names,
    battleBanner,
    (on) => top.classList.toggle('fight', on),
  );
  const playback: Playback = new Playback(timeline.steps, {
    act: (step, speed) => stage.act(step, speed),
    stop: () => stage.stop(),
    show,
    changed: () => transport.update(),
  });
  const card = () =>
    marks.showCard(
      hover,
      hover === null ? undefined : landCard({ state, id: hover, name: lands[hover], visible: true }),
    );

  const describe = (index: number): string => {
    const t = timeline.turnAt(index);
    return `Turn ${t.turnNumber}, ${names[t.player]}`;
  };
  const setChronicle = (open: boolean) => {
    chronicleOpen = open;
    right.hidden = !open;
    transport.setChronicle(open);
    if (open) log.toEnd();
    frame();
  };
  const transport = new Transport(timeline, () => playback, {
    exit,
    describe,
    chronicle: () => {
      chosen = true;
      setChronicle(!chronicleOpen);
    },
  });
  bottom.append(transport.el);

  /** The land fills what the panels leave free. */
  const frame = () => {
    const px = parseFloat(getComputedStyle(el).getPropertyValue('--px')) || 2,
      { clientWidth: w, clientHeight: height } = el;
    if (!w) return;
    const narrow = w / px < NARROW,
      was = el.classList.contains('narrow');
    el.classList.toggle('narrow', narrow);
    if (narrow !== was && !chosen) {
      setChronicle(!narrow);
      return;
    }
    const foot = bottom.offsetHeight;
    right.style.bottom = `${foot + 6 * px}px`;
    world.setInsets({
      left: left.offsetWidth + 6 * px,
      right: chronicleOpen && !narrow ? right.offsetWidth + 6 * px : 6 * px,
      top: 40 * px,
      bottom: foot + 2 * px,
    });
  };
  const watch = new ResizeObserver(frame);

  return {
    el,
    enter: async () => {
      audio.setScene('board');
      audio.setTension(0.2);
      await world.open(opening, {
        onHover: (id) => {
          hover = id;
          card();
        },
        onBattleBeat: (beat) => battleBanner.onBeat(beat),
        onMood: (mood) => turnBanner.setMood(mood),
      });
      watch.observe(el);
      watch.observe(bottom);
      setChronicle(chronicleOpen);
      show(0);
      transport.update();
    },
    leave: () => {
      clearTimeout(telling);
      playback.dispose();
      stage.clear();
      transport.dispose();
      marks.stop();
      watch.disconnect();
      world.setInsets({ left: 0, top: 0, right: 0, bottom: 0 });
    },
    key: (e) => {
      if (leaveByKey(e)) return true;
      const speed = SPEED_KEYS[e.key];
      if (speed) playback.setSpeed(speed);
      else if (e.key === ' ') playback.toggle();
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'n') playback.forward();
      else if (e.key === 'ArrowLeft') playback.back();
      else if (e.key === 'ArrowUp' || e.key === 'PageDown') playback.turn(1);
      else if (e.key === 'ArrowDown' || e.key === 'PageUp') playback.turn(-1);
      else if (e.key === 'Home') playback.seek(0);
      else if (e.key === 'End') playback.seek(timeline.length);
      else if (e.key.toLowerCase() === 'l') {
        chosen = true;
        setChronicle(!chronicleOpen);
      } else return false;
      return true;
    },
  };
};
