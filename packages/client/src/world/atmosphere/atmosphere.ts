import * as THREE from 'three';
import { SeededRandom } from '@dicewars/shared';
import type { Audio, MoodName, Tick, WorldPart } from '../contract';
import type { Stage } from '../core/stage';
import { G } from '../core/globals';
import { GRADE } from '../core/post';
import type { TerritoryField } from '../core/field';
import { MOODS, blendMoods, copyMood, moodOfTurn, type Mood } from './moods';
import { Sea, type Shore } from './sea/sea';
import { Clouds } from './sky/clouds';
import { Air } from './sky/air';
import { Motes } from './sky/motes';
import { Gusts } from './sky/lines';
import { Thunder } from './sky/thunder';
import { Islets } from './life/islets';
import { Life } from './life/life';

/** What stands in a sea without a board. */
export interface OpenWater {
  /** Islands of the scene: foam and shallows lie around them (at most eight). */
  shores?: readonly Shore[];
  /** Ships, gulls and whales come by themselves. */
  visitors?: boolean;
  /** The scene paints its own sky: no low clouds, mist and shafts of light, which are made for the view from above. */
  ownSky?: boolean;
  /** The board brings its own water and wants nothing in the air: only the light of the hour is left. */
  plain?: boolean;
}

interface Scenery {
  sea: Sea;
  clouds: Clouds | null;
  air: Air | null;
  motes: Motes;
  gusts: Gusts | null;
  thunder: Thunder;
  islets: Islets | null;
  life: Life;
}

/** Sun, sea, sky and weather. */
export class Atmosphere implements WorldPart {
  /** The light of this moment, for everything that burns at night. Always the same object. */
  readonly current: Mood = copyMood(MOODS.day);
  private from: Mood = MOODS.day;
  private goal: Mood = MOODS.day;
  private t = 1;
  private secs = 1;
  private scenery: Scenery;
  private plain = false;

  constructor(
    private readonly stage: Stage,
    private readonly audio: Audio | null = null,
  ) {
    this.scenery = this.build(null, {});
  }

  private build(
    field: TerritoryField | null,
    { shores = [], visitors = field !== null, ownSky = false }: OpenWater,
  ): Scenery {
    const { stage, audio } = this,
      rng = new SeededRandom((field?.layout.seed ?? 7) + 1),
      random = () => rng.next();
    const islets = field ? new Islets(stage, field.layout, random) : null,
      sea = new Sea(stage, field, [...shores, ...(islets?.shores ?? [])]);
    const life = new Life(stage, sea, audio, random);
    life.own = visitors;
    return {
      sea,
      islets,
      life,
      clouds: ownSky ? null : new Clouds(stage, field, islets?.shores[0]),
      air: ownSky ? null : new Air(stage, field),
      motes: new Motes(stage, field),
      // a line across a board would be read as something that happens on it
      gusts: field ? null : new Gusts(stage),
      thunder: new Thunder(stage, audio, random),
    };
  }

  /** The sea around a board, or open water for scenes without one. */
  openSea(field: TerritoryField | null, water: OpenWater = {}): void {
    this.dispose();
    this.plain = water.plain ?? false;
    if (this.plain) return;
    this.scenery = this.build(field, water);
  }

  moodOfTurn(turn: number): MoodName {
    return moodOfTurn(turn);
  }

  /** Goes over to another light within some seconds; 0 = at once. */
  setMood(name: MoodName, seconds = 6): void {
    this.from = copyMood(this.current);
    this.goal = MOODS[name];
    this.t = 0;
    this.secs = seconds;
    if (seconds <= 0) {
      this.t = 1;
      blendMoods(this.goal, this.goal, 1, this.current);
    }
  }

  /** The water: `heightAt` for what floats, `wakes` and `ring` for what moves in it. */
  get sea(): Sea {
    return this.scenery.sea;
  }
  /** 0 = clouds only at the rim, 1 = they close the whole picture. For flights through the clouds. */
  get cloudCover(): number {
    return this.scenery.clouds?.cover ?? 0;
  }
  set cloudCover(value: number) {
    if (this.scenery.clouds) this.scenery.clouds.cover = value;
  }
  /** Lightning at the rim of the picture, now, with its thunder. */
  strike(): void {
    this.scenery.thunder.strike();
  }
  /** Guests of the sea: `life.invite('whale')`. */
  get life(): Life {
    return this.scenery.life;
  }

  update({ dt, time }: Tick): void {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.secs);
      blendMoods(this.from, this.goal, this.t, this.current);
    }
    const { calm } = this.stage.options,
      slow = calm ? dt * 0.35 : dt;
    this.light(dt, slow);
    if (this.plain) {
      this.hush();
      return;
    }
    const m = this.current,
      w = G.uWind.value,
      s = this.scenery;
    s.thunder.update(dt, m.rain, s.sea);
    s.life.update(m, dt, time);
    s.islets?.update(m, time);
    s.sea.update(m, dt);
    s.clouds?.update(m, slow, w.x, w.y);
    s.air?.update(m, w);
    s.motes.update(m, slow, w);
    s.gusts?.update(calm ? 0 : Math.max(0, m.wind - 0.2), m.cloudLit, w);
  }

  /** On a board that is a map, light tints and never hides. */
  private hush(): void {
    GRADE.uHazeAmount.value = 0;
    GRADE.uContrast.value = 1;
    GRADE.uSaturation.value = 1;
    GRADE.uBloom.value *= 0.55;
    for (const c of [GRADE.uGain.value, GRADE.uLift.value, GRADE.uToneLow.value, GRADE.uToneHigh.value]) {
      const rest = c === GRADE.uGain.value ? 1 : 0;
      c.setRGB(rest + (c.r - rest) * 0.45, rest + (c.g - rest) * 0.45, rest + (c.b - rest) * 0.45);
    }
  }

  private light(dt: number, drift: number): void {
    const m = this.current,
      y = THREE.MathUtils.degToRad(m.sunYaw),
      h = THREE.MathUtils.degToRad(m.sunHeight),
      road = THREE.MathUtils.degToRad(m.roadYaw);
    G.uSunDir.value.set(Math.sin(y) * Math.cos(h), Math.sin(h), -Math.cos(y) * Math.cos(h)).normalize();
    G.uSunPower.value = m.sunPower;
    G.uSkyPower.value = m.skyPower;
    G.uSunTint.value.setRGB(...m.sunTint);
    G.uShadeTint.value.setRGB(...m.shadeTint);
    // over a board their shadows stay faint: a land has one colour, that of its ruler
    G.uCloudShade.value = m.cloudShade * (this.scenery.islets ? 0.35 : 1);
    G.uNight.value = m.lamps;
    G.uWind.value.z = m.wind;
    G.uFlash.value *= Math.exp(-dt * 7);
    G.uCloudDrift.value.x -= drift * (0.012 + 0.03 * m.wind);
    G.uCloudDrift.value.y -= drift * 0.006;
    GRADE.uHaze.value.setRGB(...m.haze);
    GRADE.uHazeSun.value.setRGB(...m.hazeSun);
    GRADE.uHazeAmount.value = m.hazeAmount;
    GRADE.uHazeDir.value.set(Math.sin(road), -Math.cos(road));
    GRADE.uGain.value.setRGB(...m.gain);
    GRADE.uLift.value.setRGB(...m.lift);
    GRADE.uToneLow.value.setRGB(...m.toneLow);
    GRADE.uToneHigh.value.setRGB(...m.toneHigh);
    GRADE.uInk.value.setRGB(...m.ink);
    GRADE.uSaturation.value = m.saturation;
    GRADE.uContrast.value = m.contrast;
    GRADE.uVignette.value = m.vignette;
    GRADE.uBloom.value = m.bloom;
  }

  dispose(): void {
    if (this.plain) return;
    const s = this.scenery;
    for (const p of [s.sea, s.islets, s.life, s.clouds, s.air, s.motes, s.gusts, s.thunder]) p?.dispose();
  }
}
