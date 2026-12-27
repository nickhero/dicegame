import type { AllianceProposal } from '@dicewars/shared';
import { confirm, crest, dialog, h, spinner, type Dialog } from '../kit';

/** The questions of a match. Each resolves to true for yes. */
export const askExit = (online: boolean): Promise<boolean> =>
  confirm(
    online
      ? { title: 'Leave Game?', text: 'Leaving will forfeit the match.', yes: 'Leave', icon: 'surrender', danger: true }
      : { title: 'End Game?', text: 'Return to main menu?', yes: 'Leave', icon: 'surrender', danger: true },
  );
export const askRestart = (): Promise<boolean> =>
  confirm({
    title: 'Restart game?',
    text: 'The same settings, the war from its first day.',
    yes: 'Yes',
    no: 'No',
    icon: 'refresh',
    danger: true,
  });
export const askSurrender = (online: boolean): Promise<boolean> =>
  confirm({
    title: 'Surrender?',
    text: online
      ? 'Your lands fall to the others, and you watch the rest of the war.'
      : 'Your lands fall to the others.',
    yes: 'Surrender',
    icon: 'surrender',
    danger: true,
  });
export const askBetrayal = (ally: string): Promise<boolean> =>
  confirm({
    title: 'Break Alliance?',
    text: `This attack will betray your alliance with ${ally}!`,
    yes: 'Betray',
    icon: 'betrayal',
    danger: true,
  });

/** An offer of peace. Closing it means no. `close` takes it back without an answer. */
export function askProposal(p: AllianceProposal, from: string): { answer: Promise<boolean>; close(): void } {
  let d!: Dialog;
  let settled = false;
  const answer = new Promise<boolean>((resolve) => {
    const say = (yes: boolean) => {
      if (settled) return;
      settled = true;
      resolve(yes);
    };
    d = dialog({
      title: 'Alliance Proposal',
      icon: 'alliance',
      class: 'hud-proposal',
      onDismiss: () => say(false),
      body: h(
        'div',
        { class: 'hud-proposal-body' },
        crest(p.fromPlayer, { scale: 4 }),
        h(
          'p',
          {},
          h('b', {}, from),
          ` proposes a non-aggression pact (${p.duration} ${p.duration === 1 ? 'turn' : 'turns'})`,
        ),
      ),
      actions: [
        { label: 'Decline', onClick: () => say(false) },
        { label: 'Accept', kind: 'primary', icon: 'check', onClick: () => say(true) },
      ],
    });
  });
  // it comes unasked: whoever is hammering on Space must not agree by accident
  d.el.querySelector<HTMLElement>('.dw-window')?.focus({ preventScroll: true });
  return {
    answer,
    close: () => {
      settled = true;
      d.close();
    },
  };
}

/** Over everything while the way to the server is gone. */
export class ConnectionLost {
  private dialog: Dialog | null = null;
  private readonly body = h('div', { class: 'hud-lost' });
  constructor(private readonly onGiveUp: () => void) {}
  get isOpen(): boolean {
    return this.dialog !== null;
  }
  /** `left` seconds until the hope is gone; 0 = it is. */
  show(left: number): void {
    const failed = left <= 0,
      was = this.body.dataset.failed;
    if (!this.dialog || was !== String(failed)) {
      this.hide();
      this.body.dataset.failed = String(failed);
      this.dialog = dialog({
        title: failed ? 'Reconnection failed' : 'Connection lost',
        icon: 'offline',
        body: this.body,
        dismissable: false,
        actions: [
          {
            label: 'Return to Lobby',
            kind: failed ? 'primary' : 'plain',
            onClick: () => {
              this.dialog = null;
              this.onGiveUp();
            },
          },
        ],
      });
      this.body.replaceChildren(
        ...(failed
          ? [h('p', {}, 'The server does not answer. The match goes on without you.')]
          : [spinner('Reconnecting...'), h('p', { class: 'hud-lost-count' })]),
      );
    }
    const count = this.body.querySelector('.hud-lost-count');
    if (count) count.textContent = `Retrying in ${left}s...`;
  }
  hide(): void {
    this.dialog?.close();
    this.dialog = null;
  }
}
