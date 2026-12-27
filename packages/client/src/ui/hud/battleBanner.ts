import './battleBanner.css';
import type { BattleAnimationData } from '../../controllers/GameController';
import type { BattleBeat } from '../../world/contract';
import { playerCss } from '../../world/core/ramps';
import { crest, dieFace, fill, h, icon } from '../kit';

export interface Fighter {
  name: string;
  player: number;
}
export interface BannerOptions {
  /** The person at this computer: victory and defeat are told from their side. */
  local?: number;
  /** A quick fight: only names and totals, one under the other. */
  small?: boolean;
}

/** What is stamped over the fight. */
export function verdictText(
  attackerWon: boolean,
  attacker: number,
  defender: number,
  local?: number,
): { text: string; good: boolean } {
  if (local === attacker) return attackerWon ? { text: 'Victory!', good: true } : { text: 'Defeat!', good: false };
  if (local === defender) return attackerWon ? { text: 'Land lost!', good: false } : { text: 'Held!', good: true };
  return attackerWon ? { text: 'Conquered', good: true } : { text: 'Repelled', good: false };
}

class Side {
  private shield = crest(0, { scale: 2 });
  private readonly name = h('div', { class: 'hud-fighter' });
  private readonly total = h('output', { class: 'hud-total' }, '0');
  private readonly dice = h('div', { class: 'hud-dice' });
  readonly bonus = h('div', { class: 'hud-bonus' });
  readonly el: HTMLElement;
  private player = 0;
  constructor(
    kind: 'attacker' | 'defender',
    private readonly crestScale = () => 2,
  ) {
    this.el = h(
      'div',
      { class: `hud-fighter-side ${kind}` },
      this.shield,
      this.name,
      this.total,
      this.dice,
      this.bonus,
    );
  }
  reset(f: Fighter): void {
    const c = crest(f.player, { scale: this.crestScale() });
    this.shield.replaceWith(c);
    this.shield = c;
    this.player = f.player;
    this.name.textContent = this.name.title = f.name;
    this.total.textContent = '0';
    fill(this.dice);
    fill(this.bonus);
    for (const [k, step] of [
      ['--tone', 4],
      ['--tone-dark', 1],
      ['--tone-deep', 2],
      ['--tone-light', 6],
    ] as const)
      this.el.style.setProperty(k, playerCss(f.player, step));
  }
  set(total: number): void {
    this.total.textContent = String(total);
    this.total.classList.remove('bump');
    void this.total.offsetWidth;
    this.total.classList.add('bump');
  }
  die(value: number): void {
    this.dice.append(dieFace(value, this.player));
  }
}

/** Both sides of a running fight with totals that count up as the dice come to rest. Feed it with the beats of the board. */
export class BattleBanner {
  private small = false;
  private readonly attacker = new Side('attacker', () => (this.small ? 1 : 2));
  private readonly defender = new Side('defender', () => (this.small ? 1 : 2));
  private readonly stamp = h('div', { class: 'hud-stamp', role: 'status' });
  readonly el = h(
    'div',
    { class: 'hud-battle', hidden: true },
    this.attacker.el,
    h('div', { class: 'hud-versus' }, icon('swords', { scale: 2 })),
    this.defender.el,
    this.stamp,
  );
  /** The numbers of the fight, for one that is cut short before all are told. */
  private rest: BattleAnimationData | null = null;
  private fight = { attacker: 0, defender: 0, local: undefined as number | undefined };

  begin(attacker: Fighter, defender: Fighter, o: BannerOptions = {}): void {
    this.fight = { attacker: attacker.player, defender: defender.player, local: o.local };
    this.small = !!o.small;
    this.rest = null;
    this.attacker.reset(attacker);
    this.defender.reset(defender);
    fill(this.stamp);
    this.stamp.className = 'hud-stamp';
    this.el.classList.toggle('small', !!o.small);
    this.el.classList.remove('won', 'lost');
    this.el.hidden = false;
  }

  /** On top of a tray, at the middle of its upper edge; null = where the page puts it. */
  hang(at: { x: number; y: number } | null): void {
    const { classList, style } = this.el;
    classList.toggle('tray', !!at);
    style.left = at ? `${Math.round(at.x)}px` : '';
    style.top = at ? `${Math.round(at.y)}px` : '';
  }

  onBeat(beat: BattleBeat): void {
    if (beat.type === 'start') this.rest = beat.data;
    if (beat.type === 'end' && this.rest) {
      const { attackerTotal, defenderTotal, attackerWon } = this.rest;
      this.attacker.set(attackerTotal);
      this.defender.set(defenderTotal);
      this.onBeat({ type: 'verdict', won: attackerWon });
    }
    if (beat.type === 'die') {
      const s = this[beat.side];
      s.die(beat.value);
      s.set(beat.sum);
    }
    if (beat.type === 'bonus') {
      const s = this[beat.side],
        shield = beat.side === 'defender';
      s.set(beat.total);
      fill(
        s.bonus,
        h(
          'span',
          { class: `hud-chip ${shield ? 'shield' : 'charge'}` },
          icon(shield ? 'shield' : 'charge'),
          `+${beat.amount} ${shield ? 'Shield' : 'Charge'}`,
        ),
      );
    }
    if (beat.type === 'verdict') {
      this.rest = null;
      const v = verdictText(beat.won, this.fight.attacker, this.fight.defender, this.fight.local);
      this.stamp.textContent = v.text;
      this.stamp.classList.add('down', v.good ? 'good' : 'bad');
      this.el.classList.add(beat.won ? 'won' : 'lost');
    }
  }

  hide(): void {
    this.el.hidden = true;
  }
}
