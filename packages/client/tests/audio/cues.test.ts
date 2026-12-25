import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Cue } from '../../src/world/contract';
import { CUE_SOUNDS, RECIPES } from '../../src/audio/cues';
import { CuePlayer, Ladder } from '../../src/audio/cues/player';
import { Mixer } from '../../src/audio/engine/mixer';
import { Voices } from '../../src/audio/engine/voices';
import { Conductor } from '../../src/audio/music/conductor';
import { ALL, render } from '../../src/audio/synth/catalog';
import { FakeContext, contextOf, emptyBank, fullBank, played, type FakeParam } from './fakes';

const contract = readFileSync(path.resolve(__dirname, '../../src/world/contract.ts'), 'utf8'),
  CUES = [
    ...contract
      .slice(contract.indexOf('export type Cue ='), contract.indexOf('export type SoundScene'))
      .matchAll(/'([\w.]+)'/g),
  ].map((m) => m[1] as Cue);

function bench({ effects = 0.8, bank = fullBank() } = {}) {
  const ctx = new FakeContext(),
    c = contextOf(ctx),
    mixer = new Mixer(c),
    voices = new Voices(c, 56),
    conductor = new Conductor(c, mixer.music, fullBank(), new Voices(c, 72));
  ctx.currentTime = 5;
  mixer.volume('effects', effects);
  return {
    ctx,
    mixer,
    voices,
    conductor,
    music: (mixer.music.dry as unknown as { gain: FakeParam }).gain,
    player: new CuePlayer(c, mixer, bank, voices, conductor),
  };
}

describe('cues', () => {
  it('has a recipe for every cue of the contract and no others', () => {
    expect(CUES.length).toBeGreaterThan(40);
    expect(Object.keys(RECIPES).sort()).toEqual([...CUES].sort());
  });
  it.each(CUES)('%s makes a sound with things that are ordered in advance', (cue) => {
    const { ctx, player } = bench();
    player.play(cue, { force: 0.9 });
    expect(ctx.sources.length).toBeGreaterThan(0);
    for (const s of ctx.sources) {
      const name = played(s).split(':')[0];
      expect(ALL).toContain(name);
      expect(CUE_SOUNDS as readonly string[]).toContain(name);
      expect(s.started!).toBeGreaterThanOrEqual(5);
      expect(s.started!).toBeLessThan(9.5);
    }
  });
  it('honours delay, gain and pitch', () => {
    const { ctx, player } = bench();
    player.play('dice.hit', { delay: 2, force: 0.5 });
    expect(ctx.sources[0].started!).toBeCloseTo(7, 1);
    const loud = (gain: number): number => {
      const b = bench();
      b.player.play('ui.hover', { gain });
      return b.ctx.sources[0].to[0].gain.calls[0][1];
    };
    expect(loud(0.5)).toBeCloseTo(loud(1) / 2, 5);
    const none = bench();
    none.player.play('ui.click', { gain: 0 });
    expect(none.ctx.sources).toHaveLength(0);
    const rate = (pitch: number): number => {
      const b = bench();
      b.player.play('dice.grab', { pitch });
      return b.ctx.sources[0].playbackRate.value;
    };
    expect(rate(2)).toBeCloseTo(rate(1) * 2, 5);
  });
  it('is louder and heavier with force', () => {
    const hit = (force: number) => {
      const b = bench();
      b.player.play('dice.hit', { force });
      return { names: b.ctx.sources.map((s) => played(s)), gain: b.ctx.sources[0].to[0].gain.calls[0][1] };
    };
    expect(hit(1).gain).toBeGreaterThan(hit(0.2).gain * 2);
    expect(hit(0.2).names).toEqual(['softDie']);
    expect(hit(1).names).toEqual(['hardDie', 'thud']);
  });
  it('keeps crowds in bounds', () => {
    const { ctx, voices, player } = bench();
    for (let i = 0; i < 200; i++) player.play('dice.hit', { force: 1, delay: i * 0.02 });
    for (const cue of CUES) player.play(cue);
    expect(voices.count).toBeLessThanOrEqual(56);
    const same = bench();
    for (let i = 0; i < 30; i++) same.player.play('ui.hover');
    expect(same.ctx.sources).toHaveLength(1);
    expect(ctx.sources.length).toBeGreaterThan(20);
  });
  it('leaves the music alone when nothing of the cue is heard', () => {
    for (const b of [bench({ effects: 0 }), bench({ bank: emptyBank() })]) {
      const wait = vi.spyOn(b.conductor, 'wait');
      b.player.play('game.victory');
      b.player.play('land.captured');
      expect(b.ctx.sources).toHaveLength(0);
      expect(b.music.calls).toEqual([]);
      expect(wait).not.toHaveBeenCalled();
    }
  });
  it('steps back less for quiet effects', () => {
    const depth = (effects: number): number => {
      const b = bench({ effects });
      b.player.play('land.captured');
      return 1 - b.music.calls[0][1];
    };
    expect(depth(0.4)).toBeCloseTo(depth(0.8) / 2, 5);
    expect(depth(1)).toBeCloseTo(depth(0.8), 5);
  });
  it('does not let a small noise bring the music back under a fanfare', () => {
    const { ctx, music, player } = bench();
    player.play('game.victory');
    const n = music.calls.length;
    ctx.currentTime += 1;
    player.play('thunder', { gain: 0.16 });
    expect(music.calls).toHaveLength(n);
    ctx.currentTime += 4;
    player.play('thunder');
    expect(music.calls.length).toBeGreaterThan(n);
  });
  it('keeps what is heard all the time short and quiet', () => {
    for (const cue of ['board.hover', 'dice.grab', 'ui.hover', 'ui.type'] as const) {
      const { ctx, music, player } = bench();
      player.play(cue);
      expect(music.calls).toEqual([]);
      expect(ctx.sources).toHaveLength(1);
      const [s] = ctx.sources;
      expect(s.to[0].gain.calls[0][1]).toBeLessThan(0.3);
      const name = played(s),
        long = render(`${name}:0`);
      expect(long.channels[0].length / long.rate / s.playbackRate.value).toBeLessThan(0.5);
    }
  });
  it('makes room for important moments in the music', () => {
    const { music, player } = bench();
    player.play('land.captured');
    const { calls } = music;
    expect(calls[0][1]).toBeLessThan(0.7);
    expect(calls[1][1]).toBe(1);
    expect(calls[1][2]).toBeGreaterThan(calls[0][2]);
  });
});

describe('counting dice', () => {
  const key = { root: 62, mode: 'dorian' as const },
    scale = [2, 4, 5, 7, 9, 11, 0];
  it('climbs through the key with every higher pitch, however small the steps', () => {
    for (const step of [0.01, 0.05, 0.12]) {
      const l = new Ladder();
      let last = 0;
      for (let i = 0; i < 12; i++) {
        const m = l.next(key, 62, 1 + i * step, i * 0.1);
        expect(scale).toContain(m % 12);
        expect(m).toBeGreaterThan(last);
        last = m;
      }
    }
  });
  it('climbs by itself without a pitch and begins anew after a pause', () => {
    const l = new Ladder(),
      a = l.next(key, 62, undefined, 0),
      b = l.next(key, 62, undefined, 0.2);
    expect(b).toBeGreaterThan(a);
    expect(l.next(key, 62, undefined, 5)).toBe(a);
  });
  it('goes down again when the pitch does, and stays within reach', () => {
    const l = new Ladder();
    l.next(key, 62, 2, 0);
    expect(l.next(key, 62, 1, 0.1)).toBe(62);
    for (let i = 0; i < 80; i++) expect(l.next(key, 62, undefined, 0.2 + i * 0.05)).toBeLessThanOrEqual(89);
  });
});
