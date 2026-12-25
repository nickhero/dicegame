import type { GameSetupConfig, GameState } from '@dicewars/shared';
import type { App } from '../../../app/app';
import { createLocalMatch } from '../../../app/match';
import { cue } from '../../kit';
import { visibleFor } from '../game/picture';

/** Everything the look of the board depends on. */
export const boardKey = (c: GameSetupConfig): string =>
  JSON.stringify([
    c.mapSeed,
    c.territoryCount,
    c.mapShape,
    c.playerCount,
    c.spectatorMode,
    c.aiPersonalities.slice(0, 6),
    c.powerUps,
    c.fogOfWar,
  ]);
const landKey = (c: GameSetupConfig): string => JSON.stringify([c.mapSeed, c.territoryCount, c.mapShape]);

/**
 * The land behind the options, exactly the one the match will be fought on. A new land comes through a wipe, new owners
 * run over the land that stands. With fog of war only the lands are shown that the player will see in the first turn. Orders that come in quickly become one.
 */
export class Preview {
  private shown = '';
  private land = '';
  private wanted: GameSetupConfig | null = null;
  private timer = 0;
  private running: Promise<void> | null = null;
  private over = false;

  constructor(
    private readonly app: App,
    private readonly told: (state: GameState) => void,
  ) {}

  /** Shows this configuration in a moment. The seed must be set. */
  show(config: GameSetupConfig, wait = 160): void {
    this.wanted = structuredClone(config);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.settle(), wait);
  }
  /** Resolves when the board stands as it was last asked for. */
  settle(): Promise<void> {
    clearTimeout(this.timer);
    return (this.running ??= this.work().finally(() => {
      this.running = null;
    }));
  }
  stop(): void {
    this.over = true;
    clearTimeout(this.timer);
  }

  private async work(): Promise<void> {
    while (this.wanted && !this.over) {
      const c = this.wanted;
      this.wanted = null;
      if (boardKey(c) === this.shown) continue;
      const { state, localPlayer } = createLocalMatch(c),
        { app } = this,
        seen = visibleFor(state, c.spectatorMode ? undefined : localPlayer, c.fogOfWar ?? false);
      if (landKey(c) === this.land) {
        app.world.sync(state, seen);
        cue('land.wave');
      } else {
        const calm = app.settings.get().calm;
        await app.fade(1, calm ? 0.08 : 0.24);
        if (this.over) return;
        await app.world.open(state, {}, seen);
        app.world.setMood(app.world.atmosphere.moodOfTurn(1), 0);
        app.world.showcase(true);
        cue('board.rise');
        void app.fade(0, calm ? 0.08 : 0.42);
      }
      this.shown = boardKey(c);
      this.land = landKey(c);
      this.told(state);
    }
  }
}
