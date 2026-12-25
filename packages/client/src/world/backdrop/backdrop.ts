import type { BackdropName, MoodName, Tick, WorldPart } from '../contract';
import type { Stage } from '../core/stage';
import type { Atmosphere } from '../atmosphere/atmosphere';
import type { Scenery, SceneDeps } from './scenery';
import { DefeatScene } from './defeat';
import { LobbyScene } from './lobby';
import { TitleScene } from './title';
import { VictoryScene } from './victory';

const SCENES: Record<BackdropName, new (deps: SceneDeps) => Scenery> = {
  title: TitleScene,
  lobby: LobbyScene,
  victory: VictoryScene,
  defeat: DefeatScene,
};

/** Living scenes behind the screens that show no board. One at a time; it is built when it is shown and freed when it goes. */
export class Backdrops implements WorldPart {
  private scene: Scenery | null = null;
  private key = '';
  constructor(private readonly deps: { stage: Stage; atmosphere: Atmosphere }) {}

  /** Builds a scene and takes the camera there; null clears it away. `player` = whose colours it wears. The scene that already stands goes on undisturbed. */
  show(name: BackdropName | null, player = 0): void {
    const key = name ? `${name}:${player}` : '';
    if (key === this.key) return;
    this.scene?.dispose();
    this.scene = null;
    this.key = key;
    if (name) this.scene = new SCENES[name]({ ...this.deps, player });
  }
  /** Holds a scene in one light. */
  setMood(mood: MoodName, seconds = 0): void {
    this.scene?.setMood(mood, seconds);
  }

  update(tick: Tick): void {
    this.scene?.update(tick);
  }
  dispose(): void {
    this.show(null);
  }
}
