import type * as THREE from 'three';
import { PLAYER_COLORS } from '@dicewars/shared';
import type { BattleAnimationData } from '../../controllers/GameController';
import type { Atmosphere } from '../atmosphere/atmosphere';
import type { Director } from '../atmosphere/director';
import type { Audio, BattleBeat, BattleOptions, BoardContext, Tick, WorldPart } from '../contract';
import type { DiceTowers } from '../dice/dice';
import { Fight } from './fight';
import { Magic } from './magic';

export interface BattleDeps {
  ctx: BoardContext;
  dice: DiceTowers;
  atmosphere: Atmosphere;
  director: Director;
  audio: Audio | null;
  beat: (b: BattleBeat) => void;
  /** The dice are going to roll in a tray: the middle of its upper edge. */
  tray?: (at: THREE.Vector3) => void;
}

/** Plays the fights between territories, one at a time, and promises that each one ends. */
export class BattleStage implements WorldPart {
  private readonly magic: Magic;
  private fight: Fight | null = null;
  private resolve: (() => void) | null = null;
  private net: ReturnType<typeof setTimeout> | undefined;
  constructor(private readonly deps: BattleDeps) {
    this.magic = new Magic(deps.ctx.stage);
  }

  play(data: BattleAnimationData, o: BattleOptions): Promise<void> {
    this.skip();
    if (!(o.speed > 0) || !data.attackerDice.length || !data.defenderDice.length) return Promise.resolve();
    this.fight = new Fight({ ...this.deps, magic: this.magic }, data, o, (c) =>
      (PLAYER_COLORS as readonly number[]).indexOf(c),
    );
    // a hidden page draws no pictures, but the game waits for this fight
    this.net = setTimeout(() => this.skip(), (this.fight.plan.end / o.speed) * 2000 + 800);
    return new Promise((r) => {
      this.resolve = r;
    });
  }
  /** Ends a running fight at once. */
  skip(): void {
    const { fight, resolve } = this;
    if (!fight) return;
    this.fight = this.resolve = null;
    clearTimeout(this.net);
    if (!fight.done) this.magic.clear();
    fight.finish();
    this.deps.beat({ type: 'end' });
    resolve?.();
  }
  update({ dt }: Tick): void {
    this.fight?.update(dt);
    this.magic.update(dt);
    if (this.fight?.done) this.skip();
  }
  dispose(): void {
    this.skip();
    this.magic.dispose();
  }
}
