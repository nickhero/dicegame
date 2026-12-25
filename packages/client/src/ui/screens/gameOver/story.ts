import type { GameStatsSummary } from '@dicewars/shared';
import { crest, cue, fill, h, panel, stat, tabs } from '../../kit';
import type { Ceremony } from './ceremony';
import { compareTable, nameOf } from './compare';
import type { LandChart } from './landChart';

type View = 'land' | 'rulers';

/** The match in three numbers. */
function factsOf(
  stats: GameStatsSummary,
  names: readonly string[],
): { el: HTMLElement; reveal(ceremony: Ceremony): void } {
  const { turnCount, totalBattles, biggestUpset: upset } = stats,
    turns = stat(turnCount === 1 ? 'turn' : 'turns', turnCount),
    battles = stat(totalBattles === 1 ? 'battle' : 'battles', totalBattles);
  const el = h(
    'div',
    { class: 'result-facts' },
    turns,
    battles,
    upset &&
      h(
        'div',
        {
          class: 'dw-stat result-upset',
          title: `${nameOf(names, upset.winnerId)} won a battle with ${upset.attackerDice} dice against ${upset.defenderDice}`,
        },
        h('b', {}, crest(upset.winnerId), `${upset.attackerDice}v${upset.defenderDice}`),
        h('span', {}, h('span', { class: 'more' }, 'Biggest '), 'upset'),
      ),
  );
  return {
    el,
    reveal: (ceremony) => {
      ceremony.count(turns.querySelector('b')!, turnCount);
      ceremony.count(battles.querySelector('b')!, totalBattles);
    },
  };
}

/** What happened in the match: one panel with tabs where the scene shall stay in sight, everything side by side in a small window. */
export class Story {
  readonly el = h('main', { class: 'result-body', hidden: true });
  private readonly view = h('div', { class: 'result-view' });
  private readonly facts;
  private readonly table;
  private readonly tabs;
  private shown: View;
  private told = false;

  constructor(
    stats: GameStatsSummary | undefined,
    private readonly chart: LandChart | null,
    names: readonly string[],
    winner: number,
    private readonly ceremony: Ceremony,
  ) {
    this.facts = stats && factsOf(stats, names);
    this.table = stats && compareTable(stats, names, winner);
    this.shown = chart ? 'land' : 'rulers';
    this.tabs =
      this.table && chart
        ? tabs<View>({
            tabs: [
              { value: 'land', label: 'The Land', icon: 'flag' },
              { value: 'rulers', label: 'The Rulers', icon: 'crown' },
            ],
            value: this.shown,
            onChange: (v) => this.turnTo(v),
          })
        : null;
    this.tabs?.el.classList.add('result-tabs');
  }

  arrange(wide: boolean): void {
    const { facts, table, tabs: tab, chart, view } = this;
    if (wide) {
      this.open();
      fill(this.el, panel({ class: 'result-book' }, facts?.el, tab?.el, view));
    } else
      fill(
        this.el,
        h('div', { class: 'result-left' }, facts?.el, chart && panel({ class: 'result-chart' }, chart.el)),
        table && panel({ class: 'result-compare' }, table.el),
      );
  }
  /** The numbers count up. */
  reveal(): void {
    if (!this.table) return;
    cue('dice.count');
    this.facts!.reveal(this.ceremony);
    this.table.reveal(this.ceremony);
    this.told = this.shown === 'rulers';
  }

  private open(): void {
    fill(this.view, this.shown === 'land' ? this.chart!.el : this.table?.el);
  }
  /** Whoever opens the rulers for the first time sees them count as well. */
  private turnTo(v: View): void {
    this.shown = v;
    this.open();
    if (v === 'rulers' && !this.told) {
      this.told = true;
      this.table!.reveal(this.ceremony);
    }
  }
}
