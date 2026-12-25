import type { Cue, CueOptions, MoodName, SoundScene } from '../../world/contract';
import { Ambience } from '../ambience/ambience';
import { placeFor } from '../ambience/places';
import { CuePlayer } from '../cues/player';
import { Conductor } from '../music/conductor';
import { themeFor } from '../music/themes';
import type { Bank } from './bank';
import { Mixer } from './mixer';
import { Voices } from './voices';

/** Everything that sounds, on any kind of context: the speaker of the player or a recording for tests. */
export class SoundEngine {
  readonly mixer: Mixer;
  readonly conductor: Conductor;
  readonly ambience: Ambience;
  private readonly cues: CuePlayer;
  private readonly effects: Voices;
  private scene: SoundScene | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bank: Bank,
    seed = 1,
  ) {
    this.mixer = new Mixer(ctx);
    this.effects = new Voices(ctx, 56);
    const { music, ambience } = this.mixer;
    this.conductor = new Conductor(ctx, music, bank, new Voices(ctx, 72), seed);
    this.ambience = new Ambience(ctx, ambience, bank, new Voices(ctx, 8), seed + 4);
    this.cues = new CuePlayer(ctx, this.mixer, bank, this.effects, this.conductor, seed + 8);
    for (const place of ['hall', 'room'] as const) {
      const id = `${place}:${ctx.sampleRate}`;
      bank.first([id]);
      bank.when([id], () => this.mixer.echo(place, bank.get(id)!));
    }
  }
  show(scene: SoundScene, mood: MoodName): void {
    // whoever orders last is served first: the music before the place
    this.ambience.set(placeFor(scene, mood));
    this.conductor.play(themeFor(scene, mood), scene === 'board' && this.scene === 'board');
    this.scene = scene;
  }
  play(cue: Cue, o?: CueOptions): void {
    this.cues.play(cue, o);
  }
  /** Call often: sends everything on its way that is due within the next `ahead` seconds. */
  run(ahead: number): void {
    const until = this.ctx.currentTime + ahead;
    this.conductor.run(until);
    this.ambience.run(until);
  }
  /** Nobody listens for a while: what belongs to this moment is not to be heard later. The music stands still and goes on afterwards. */
  rest(): void {
    this.effects.hush(0.1);
    this.ambience.hush();
    this.mixer.music.free();
    this.conductor.hurry();
  }
  wake(): void {
    this.conductor.wake();
  }
  stop(): void {
    this.conductor.stop();
    this.ambience.stop();
    this.effects.hush();
  }
}
