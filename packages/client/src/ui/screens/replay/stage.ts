import { PLAYER_COLORS, type GameState } from '@dicewars/shared';
import type { BattleAnimationData } from '../../../controllers/GameController';
import type { App } from '../../../app/app';
import type { BattleBanner } from '../../hud/battleBanner';
import type { ReplaySpeed } from './playback';
import type { Step } from './timeline';

/** How long falling dice may hold up the replay, in milliseconds. */
const FALL: Record<Exclude<ReplaySpeed, 'instant'>, number> = { normal: 850, fast: 420 };
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** What a recorded attack looks like to the board. */
export function battleOf(a: Extract<Step['action'], { type: 'attack' }>): BattleAnimationData {
  const { attackerRolls, defenderRolls, attackerTotal, defenderTotal, attackerWins } = a.result;
  return {
    attackerId: a.attackerId,
    defenderId: a.defenderId,
    attackerDice: attackerRolls,
    defenderDice: defenderRolls,
    attackerTotal,
    defenderTotal,
    attackerWon: attackerWins,
    conquered: attackerWins,
    attackerPlayerIndex: a.attackerPlayerId,
    defenderPlayerIndex: a.defenderPlayerId,
  };
}

/** The banner stays for fights that follow each other; after the last one it goes. */
const LINGER = 750;

/** Plays single steps on the board: fights, falling dice, the use of a power. The state after them comes with the next `sync`. */
export class ReplayStage {
  private lingering: ReturnType<typeof setTimeout> | undefined;
  constructor(
    private readonly world: App['world'],
    /** The board after the step that is being shown. */ private readonly after: () => GameState,
    private readonly names: readonly string[],
    private readonly banner: BattleBanner,
    private readonly onFight: (on: boolean) => void,
  ) {}

  async act({ action: a, gained, playerId }: Step, speed: ReplaySpeed): Promise<void> {
    if (speed === 'instant') return;
    const { world, banner, names } = this;
    if (a.type === 'attack') {
      const fighter = (player: number) => ({ player, name: names[player] ?? '?' });
      world.setFocus({
        selectedId: a.attackerId,
        targets: [a.defenderId],
        attackable: [],
        hoverId: null,
        fortifyFrom: null,
        allied: [],
      });
      clearTimeout(this.lingering);
      banner.begin(fighter(a.attackerPlayerId), fighter(a.defenderPlayerId), { small: true });
      this.onFight(true);
      await world.battle(battleOf(a), {
        speed: speed === 'fast' ? 2 : 1,
        spotlight: false,
        attackerColor: PLAYER_COLORS[a.attackerPlayerId] ?? 0xffffff,
        defenderColor: PLAYER_COLORS[a.defenderPlayerId] ?? 0xffffff,
      });
      this.release();
      this.lingering = setTimeout(() => this.clear(), LINGER);
    } else if (a.type === 'endTurn' && gained?.size) {
      const fall = world.reinforce(gained, playerId);
      world.sync(this.after());
      await Promise.race([fall, wait(FALL[speed])]);
    } else if (a.type === 'fortify') {
      world.powerUpUsed('fortify', a.toId, a.fromId);
      await wait(FALL[speed]);
    } else if (a.type === 'reinforce') {
      world.powerUpUsed('reinforce', a.territoryId);
      await wait(FALL[speed]);
    }
  }
  /** Ends a running fight at once. */
  stop(): void {
    this.world.skipBattle();
    this.release();
    this.clear();
  }
  /** The turn is told again instead of the fight. */
  clear(): void {
    clearTimeout(this.lingering);
    this.banner.hide();
    this.onFight(false);
  }
  private release(): void {
    this.world.setFocus({
      selectedId: null,
      targets: [],
      attackable: [],
      hoverId: null,
      fortifyFrom: null,
      allied: [],
    });
  }
}
