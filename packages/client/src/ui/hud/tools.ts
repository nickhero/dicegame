import './tools.css';
import type { SpeedMode } from '@dicewars/shared';
import type { ConnectionState } from '../../network/SocketClient';
import type { Look } from '../../world/contract';
import { button, h, icon, type IconName } from '../kit';

export interface ToolsActions {
  pause(): void;
  speed(): void;
  mute(): void;
  look(): void;
  help(): void;
  settings(): void;
  restart(): void;
  surrender(): void;
  exit(): void;
}
export interface ToolsState {
  online: boolean;
  spectator: boolean;
  paused: boolean;
  speed: SpeedMode;
  muted: boolean;
  look: Look;
  /** Null: there is nothing left to surrender. */ canSurrender: boolean | null;
}

const SPEED: Record<SpeedMode, { icon: IconName; label: string }> = {
  normal: { icon: 'speed-1', label: 'Normal' },
  fast: { icon: 'speed-2', label: 'Fast' },
  instant: { icon: 'speed-3', label: 'Instant' },
};
const WIRE: Record<ConnectionState, string> = {
  connected: 'Connected',
  connecting: 'Connecting...',
  disconnected: 'Disconnected',
};

/** The small things: pace, sound, help, the way out. */
export class Tools {
  private readonly wire = h('span', { class: 'hud-wire', hidden: true });
  readonly el = h('div', { class: 'hud-tools dw-pass' });
  private seen = '';
  constructor(private readonly on: ToolsActions) {}

  update(s: ToolsState): void {
    const key = JSON.stringify(s);
    if (key === this.seen) return;
    this.seen = key;
    const tool = (
      name: IconName,
      title: string,
      onClick: () => void,
      o: { cls?: string; pressed?: boolean; disabled?: boolean } = {},
    ) => {
      const b = button('', { icon: name, title, class: o.cls, disabled: o.disabled, onClick });
      if (o.pressed !== undefined) b.setAttribute('aria-pressed', String(o.pressed));
      return b;
    };
    const speed = SPEED[s.speed],
      before = this.el.contains(document.activeElement) ? [...this.el.children].indexOf(document.activeElement!) : -1;
    this.el.replaceChildren(
      this.wire,
      ...[
        s.spectator &&
          !s.online &&
          tool(s.paused ? 'play' : 'pause', s.paused ? 'Go on (Space)' : 'Pause (Space)', () => this.on.pause(), {
            cls: s.paused ? 'primary' : '',
          }),
        tool(s.look === 'map' ? 'eye' : 'map', s.look === 'map' ? 'Show the 3D world (V)' : 'Show the 2D map (V)', () =>
          this.on.look(),
        ),
        !s.online && tool(speed.icon, `Speed: ${speed.label} (1, 2, 3)`, () => this.on.speed()),
        tool(s.muted ? 'mute' : 'sound', s.muted ? 'Sound on (M)' : 'Sound off (M)', () => this.on.mute(), {
          pressed: s.muted,
        }),
        tool('help', 'Help (H)', () => this.on.help()),
        tool('settings', 'Settings', () => this.on.settings()),
        !s.online && tool('refresh', 'Restart (R)', () => this.on.restart()),
        s.canSurrender !== null &&
          tool('surrender', 'Surrender (S)', () => this.on.surrender(), { disabled: !s.canSurrender }),
        tool('close', s.online ? 'Leave the match (Esc)' : 'Leave (Esc)', () => this.on.exit()),
      ].filter((x) => x !== false),
    );
    if (before >= 0) (this.el.children[before] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }
  connection(state: ConnectionState): void {
    this.wire.hidden = false;
    this.wire.className = `hud-wire ${state}`;
    this.wire.title = WIRE[state];
    this.wire.replaceChildren(icon(state === 'disconnected' ? 'offline' : 'globe'), h('span', {}, WIRE[state]));
  }
}
