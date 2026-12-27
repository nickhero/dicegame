import './transport.css';
import { button, choice, h, type Control } from '../../kit';
import type { Playback, ReplaySpeed } from './playback';
import { Scrubber } from './scrubber';
import type { Timeline } from './timeline';

export interface TransportPort {
  exit: () => void;
  chronicle: () => void;
  describe: (index: number) => string;
}

/** Everything that moves the replay, along the lower edge. */
export class Transport {
  private readonly status = h('p', { class: 'tp-status', role: 'status' });
  private readonly play: HTMLButtonElement;
  private readonly pause: HTMLButtonElement;
  private readonly before: HTMLButtonElement[];
  private readonly after: HTMLButtonElement[];
  private readonly speed: Control<ReplaySpeed>;
  private readonly scrubber: Scrubber;
  private readonly chronicle: HTMLButtonElement;
  readonly el: HTMLElement;

  constructor(
    private readonly timeline: Timeline,
    private readonly playback: () => Playback,
    port: TransportPort,
  ) {
    const p = playback;
    this.scrubber = new Scrubber(timeline, port.describe, (i) => p().seek(i));
    this.play = button('Play', {
      kind: 'primary',
      icon: 'play',
      title: 'Play (Space)',
      class: 'tp-play',
      onClick: () => p().toggle(),
    });
    this.pause = button('Pause', {
      kind: 'primary',
      icon: 'pause',
      title: 'Pause (Space)',
      class: 'tp-play',
      onClick: () => p().toggle(),
    });
    this.before = [
      button('', { icon: 'end-turn', title: 'Turn before (Down)', class: 'tp-mirror', onClick: () => p().turn(-1) }),
      button('', { icon: 'left', title: 'Step back (Left)', onClick: () => p().back() }),
    ];
    this.after = [
      button('', { icon: 'right', title: 'Next step (Right)', onClick: () => p().forward() }),
      button('', { icon: 'end-turn', title: 'Next turn (Up)', onClick: () => p().turn(1) }),
    ];
    this.speed = choice<ReplaySpeed>({
      value: 'normal',
      onChange: (v) => p().setSpeed(v),
      options: [
        { value: 'normal', label: 'Normal', title: 'Normal speed (1)' },
        { value: 'fast', label: 'Fast', title: 'Twice as fast (2)' },
        { value: 'instant', label: 'Instant', title: 'Only the results (3)' },
      ],
    });
    this.chronicle = button('Chronicle', {
      icon: 'scroll',
      title: 'What happened (L)',
      class: 'tp-chronicle',
      cue: 'ui.toggle',
      onClick: port.chronicle,
    });
    this.el = h(
      'section',
      { class: 'tp', 'aria-label': 'Replay controls' },
      this.scrubber.el,
      h(
        'div',
        { class: 'tp-row' },
        button('Exit', { icon: 'back', cue: 'ui.back', title: 'Leave the replay (Escape)', onClick: port.exit }),
        this.status,
        h('div', { class: 'tp-buttons' }, this.before, this.play, this.pause, this.after),
        h('div', { class: 'tp-right' }, this.speed.el, this.chronicle),
      ),
    );
  }

  update(): void {
    const { index, playing, atEnd, speed } = this.playback(),
      { timeline, status } = this,
      first = index === 0,
      last = timeline.rounds[timeline.rounds.length - 1].turnNumber;
    this.play.hidden = playing;
    this.pause.hidden = !playing;
    this.play.lastElementChild!.textContent = atEnd ? 'Again' : 'Play';
    this.before.forEach((b) => (b.disabled = first));
    this.after.forEach((b) => (b.disabled = atEnd));
    this.speed.set(speed);
    this.scrubber.update(index);
    const text = atEnd
      ? 'Replay complete!'
      : first && !playing
        ? `Ready to replay ${last} ${last === 1 ? 'turn' : 'turns'}`
        : `Turn ${timeline.turnAt(index).turnNumber} of ${last}`;
    if (status.textContent !== text) status.textContent = text;
  }
  setChronicle(open: boolean): void {
    this.chronicle.classList.toggle('held', open);
    this.chronicle.setAttribute('aria-expanded', String(open));
  }
  dispose(): void {
    this.scrubber.dispose();
  }
}
