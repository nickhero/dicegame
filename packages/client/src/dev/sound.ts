/**
 * Test bench for the sound, only in development: http://localhost:<port>/?dev=sound
 * Buttons for everything the page can ask of the sound. On the page `__snd.audio` is the running one and
 * `__snd.record({ scene, mood, tension, seconds, cues, volumes, seed })` renders without a speaker and gives back
 * 16-bit stereo as base64, to be measured by a script.
 */
import type { Cue, CueOptions, MoodName, SoundBus, SoundScene } from '../world/contract';
import { createAudio } from '../audio/audio';
import { RECIPES } from '../audio/cues';
import { Bank } from '../audio/engine/bank';
import { SoundEngine } from '../audio/engine/engine';
import { ALL } from '../audio/synth/catalog';
import { button, choice, h, panel, setKitAudio, slider } from '../ui/kit';

const SCENES: readonly SoundScene[] = ['title', 'setup', 'lobby', 'board', 'victory', 'defeat'],
  MOODS: readonly MoodName[] = ['dawn', 'day', 'golden', 'dusk', 'night', 'storm'],
  BUSES: readonly SoundBus[] = ['master', 'music', 'effects', 'ambience'];
const NORMAL: Record<SoundBus, number> = { master: 0.8, music: 0.6, effects: 0.8, ambience: 0.6 };

export interface Recording {
  scene?: SoundScene;
  mood?: MoodName;
  tension?: number;
  /** Later changes: [second, what]. */ changes?: readonly (readonly [
    number,
    { scene?: SoundScene; mood?: MoodName; tension?: number },
  ])[];
  seconds: number;
  cues?: readonly (readonly [number, Cue, CueOptions?])[];
  volumes?: Partial<Record<SoundBus, number>>;
  seed?: number;
  rate?: number;
}
let bank: Bank | null = null;

export async function record(o: Recording): Promise<{ rate: number; frames: number; ms: number; pcm: string }> {
  const shelf = (bank ??= new Bank());
  shelf.rest();
  await new Promise<void>((done) => shelf.when(ALL, done));
  const rate = o.rate ?? 48000,
    ctx = new OfflineAudioContext(2, Math.round(o.seconds * rate), rate),
    engine = new SoundEngine(ctx, shelf, o.seed ?? 1),
    step = 0.1;
  for (const bus of BUSES) engine.mixer.volume(bus, o.volumes?.[bus] ?? NORMAL[bus]);
  let scene = o.scene,
    mood = o.mood ?? 'day';
  engine.conductor.tension = o.tension ?? 0;
  if (scene) engine.show(scene, mood);
  const cues = [...(o.cues ?? [])].sort((a, b) => a[0] - b[0]),
    changes = [...(o.changes ?? [])];
  const work = (): void => {
    const now = ctx.currentTime;
    while (changes.length && changes[0][0] <= now) {
      const [, c] = changes.shift()!;
      scene = c.scene ?? scene;
      mood = c.mood ?? mood;
      if (c.tension !== undefined) engine.conductor.tension = c.tension;
      if (scene) engine.show(scene, mood);
    }
    while (cues.length && cues[0][0] < now + step) {
      const [t, name, more] = cues.shift()!;
      engine.play(name, { ...more, delay: Math.max(0, t - now) + (more?.delay ?? 0) });
    }
    engine.run(0.6);
  };
  work();
  for (let t = step; t < o.seconds - step / 2; t += step)
    void ctx.suspend(t).then(() => {
      work();
      return ctx.resume();
    });
  const start = performance.now(),
    buffer = await ctx.startRendering(),
    ms = performance.now() - start,
    l = buffer.getChannelData(0),
    r = buffer.getChannelData(1),
    pcm = new Int16Array(l.length * 2);
  for (let i = 0; i < l.length; i++) {
    pcm[i * 2] = Math.round(l[i] * 32767);
    pcm[i * 2 + 1] = Math.round(r[i] * 32767);
  }
  const bytes = new Uint8Array(pcm.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { rate, frames: l.length, ms: Math.round(ms), pcm: btoa(text) };
}

export function startSoundBench(ui: HTMLElement): void {
  const audio = createAudio();
  let force = 0.6,
    pan = 0;
  Object.assign(window, { __snd: { audio, record, cues: Object.keys(RECIPES) } });
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => audio.unlock());
  // the buttons play their cue as hard and as far to the side as the sliders say
  setKitAudio(
    Object.assign(Object.create(audio) as typeof audio, { play: (cue: Cue) => audio.play(cue, { force, pan }) }),
  );
  const names = Object.keys(RECIPES) as Cue[],
    row = (...x: HTMLElement[]): HTMLElement =>
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } }, x);
  audio.setScene('title');
  ui.append(
    h(
      'main',
      {
        style: {
          position: 'absolute',
          inset: '0',
          overflow: 'auto',
          padding: '16px',
          display: 'grid',
          gap: '12px',
          alignContent: 'start',
          pointerEvents: 'auto',
        },
      },
      panel(
        { title: 'Music and place' },
        row(
          choice({
            label: 'Scene',
            options: SCENES.map((value) => ({ value, label: value })),
            value: 'title',
            onChange: (v) => audio.setScene(v),
          }).el,
          choice({
            label: 'Mood',
            options: MOODS.map((value) => ({ value, label: value })),
            value: 'day',
            onChange: (v) => audio.setMood(v),
          }).el,
        ),
        row(
          slider({ label: 'Tension', min: 0, max: 100, value: 0, onChange: (v) => audio.setTension(v / 100) }).el,
          ...BUSES.map(
            (b) =>
              slider({
                label: b,
                min: 0,
                max: 100,
                value: NORMAL[b] * 100,
                onChange: (v) => audio.setVolume(b, v / 100),
              }).el,
          ),
          button('Mute', { onClick: () => audio.setMuted(!audio.isMuted()) }),
        ),
      ),
      panel(
        { title: 'Cues' },
        row(
          slider({
            label: 'Force',
            min: 0,
            max: 100,
            value: 60,
            onChange: (v) => {
              force = v / 100;
            },
          }).el,
          slider({
            label: 'Side',
            min: -100,
            max: 100,
            value: 0,
            onChange: (v) => {
              pan = v / 100;
            },
          }).el,
        ),
        row(
          ...names.map((name) => button(name, { size: 'small', cue: name, onClick: () => undefined })),
          button('20 hits at once', {
            size: 'small',
            onClick: () => {
              for (let i = 0; i < 20; i++)
                audio.play('dice.hit', { force, pan: pan + (i % 5) / 5 - 0.4, delay: i * 0.004 });
            },
          }),
          button('count to 12', {
            size: 'small',
            onClick: () => {
              for (let i = 0; i < 12; i++) audio.play('dice.count', { delay: i * 0.12, pitch: 1 + i * 0.06, pan });
            },
          }),
        ),
      ),
    ),
  );
}
