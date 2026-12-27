import * as THREE from 'three';
import type { Tick } from '../contract';
import { Land } from './land';
import { Crowd, Flame } from './camp';
import { Cloths } from './cloth';
import { Model, chance, matrixOf, propMaterial } from './model';
import { Gulls } from './motion';
import { campfire, rock, tree } from './props';
import { FIRE, Scenery, type SceneDeps, type SceneView } from './scenery';
import { StoneDice } from './stonedie';
import { bannerPole, shield, sword, wreck } from './trophies';

const EMBER = { x: -2.7, z: 4.3 };
const VIEW: SceneView = {
  mood: 'storm',
  sky: 'grief',
  yaw: 1.04,
  pitch: 0.32,
  eye: 3.3,
  horizon: 20,
  shadows: 18,
  mist: [8, 24],
  weather: { whitecaps: 0.3, swell: 0.07, saturation: 0.86, rain: 0.74, lamps: 0.85, wind: 0.6, leaves: 0 },
  frame: (aspect) => {
    const height = Math.max(16, 24 / aspect);
    return { x: -height * aspect * 0.26 + 2, height };
  },
  shores: [
    { x: 1.6, z: 0.8, radius: 4.8, rough: 1.4 },
    { x: 6.6, z: 0, radius: 5, rough: 1.2 },
    { x: -1.6, z: 4.4, radius: 2.9, rough: 1 },
    { x: 5, z: 6.6, radius: 4.6, rough: 1.2 },
    { x: 10.6, z: 4.4, radius: 4.8, rough: 1 },
    { x: -10.5, z: -5.2, radius: 1.5, rough: 0.8 },
  ],
};

/** After the last battle: a broken die on a shore in the rain, an ember that still glows, and far out the light comes back. */
export class DefeatScene extends Scenery {
  private readonly dice = new StoneDice(4, { broken: true, moss: false });
  private readonly banner = new Cloths(1, { torn: true });
  private readonly crows = new Gulls(4, { x: 3, y: 7, z: -3 }, 5, 'ink');
  private readonly survivor: Crowd;
  private readonly fire: Flame;

  constructor(deps: SceneDeps) {
    super(deps, VIEW);
    const { stage, player } = deps,
      { frame } = this,
      rnd = chance(31);
    const land = new Land({
        frame,
        shores: VIEW.shores!.map((s) => frame.shore(s)),
        bounds: { x0: -12.5, x1: 15.5, z0: -7.5, z1: 11.5 },
        ground: 'marsh',
        tuft: 'heath',
        cliff: 'rock',
        relief: (x, _z, d) =>
          0.24 + 0.4 * THREE.MathUtils.smoothstep(d, 0.4, 3) + 1.1 * THREE.MathUtils.smoothstep(x, 7, 11),
        path: (x, z) => 0.98 - Math.hypot(x - 1.8, z - 0.9) / 5.4,
      }),
      ground = (x: number, z: number) => land.heightAt(x, z);
    this.put(land.mesh);

    this.dice.put(
      0,
      { x: 5, y: 2.5, z: -0.8, yaw: Math.PI + 0.45, tilt: 0.1, roll: 0.16, size: 6 },
      { stone: 'wall', heart: 'ember', glow: 0.5, half: 1 },
    );
    this.dice.put(
      1,
      { x: 2.4, y: 1.5, z: 0.2, yaw: Math.PI + 0.3, tilt: 0.12, roll: -0.62, size: 6 },
      { stone: 'wall', heart: 'ember', glow: 0.4, half: 2 },
    );
    this.dice.put(
      2,
      { x: -15, y: 0.2, z: -12, yaw: 0.8, tilt: 0.5, roll: 0.3, size: 4 },
      { stone: 'wall', heart: 'ink', glow: 0 },
    );
    this.dice.put(
      3,
      { x: 2.3, y: ground(2.3, 6) + 0.3, z: 6, yaw: 0.7, tilt: 0.3, size: 0.9 },
      { stone: 'bone', heart: 'ink', glow: 0, bare: true },
    );
    this.put(this.dice.mesh);

    const model = new Model(),
      stone = rock('wall'),
      blade = sword(),
      guard = shield(),
      dead = tree('dead');
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 6.283,
        r = 0.6 + rnd() * 3.4,
        x = 3 + Math.cos(a) * r * 1.2,
        z = 1.4 + Math.sin(a) * r,
        y = ground(x, z);
      if (y > 0.05) model.add(stone, { x, y: y - 0.12, z, yaw: a * 5, scale: 0.3 + rnd() * 0.55 });
    }
    for (const [x, z, yaw, tilt, roll] of [
      [-0.9, 5.3, 0.3, 0.2, 0.3],
      [1, 3.9, 1.2, -0.3, 0.1],
      [3.9, 5.4, -0.5, 0.35, -0.25],
      [6.9, 4.9, 0.8, 0.1, 0.4],
      [-0.4, 2.8, 2, -0.2, -0.3],
    ] as const)
      model.add(blade, { x, y: ground(x, z) - 0.25, z, yaw, tilt, roll, scale: 1.05 });
    for (const [x, z, yaw, o] of [
      [0.2, 5.9, 0.6, player],
      [3.2, 3.9, -0.4, player],
      [5.6, 6, 1.1, player + 1],
    ] as const)
      model.add(guard, { x, y: ground(x, z) + 0.12, z, yaw, tilt: -1.15, scale: 1.15 }, o);
    for (const [x, z, s] of [
      [8.4, -1.6, 2.7],
      [10.8, 1.2, 2.4],
      [7.9, 8, 2.2],
      [-3.4, 5.9, 1.3],
    ] as const)
      model.add(dead, { x, y: ground(x, z) - 0.05, z, yaw: x, scale: s });
    for (const [x, z, s] of [
      [-3.9, 6.2, 1.1],
      [-4.6, 4.6, 0.7],
      [1.6, 9.6, 1.2],
      [-3.2, -1.6, 1.1],
      [-10.5, -5.2, 2.4],
    ] as const)
      model.add(rock(), { x, y: -0.05, z, yaw: x, scale: s });
    model.add(wreck(), { x: -7.6, y: -0.1, z: 1.4, yaw: 0.5, roll: 0.1, tilt: 0.16, scale: 1.05 });
    model.add(campfire(), { x: EMBER.x, y: ground(EMBER.x, EMBER.z) - 0.02, z: EMBER.z, scale: 1.15 });
    // the banner leans but still stands
    const pole = matrixOf({ x: -2.7, y: ground(-2.7, 2.3) - 0.2, z: 2.3, yaw: -0.15, roll: 0.17, tilt: 0.05 });
    model.add(bannerPole(), pole);
    this.put(new THREE.Mesh(model.build(), propMaterial()));
    this.banner.set(0, pole.clone().multiply(matrixOf({ x: 0.78, y: 5.05, z: 0, scale: [1.5, 3, 1] })), player, 0);
    this.put(this.banner.mesh);

    this.survivor = new Crowd([
      { x: EMBER.x + 0.85, y: ground(EMBER.x + 0.85, EMBER.z - 0.5), z: EMBER.z - 0.5, yaw: -1, player, scale: 1.15 },
    ]);
    this.put(this.survivor.copies.mesh);
    this.put(this.crows.copies.mesh, { shadow: false });
    this.fire = new Flame(
      stage,
      { ...frame.world(EMBER.x, EMBER.z), y: ground(EMBER.x, EMBER.z) + 0.1 },
      1.05,
      [0.4, 0.42, 0.5],
    );
    this.hearths.push({ ...EMBER, radius: 5, color: FIRE, power: 1.8, flicker: 0.35, always: true });
  }

  protected play({ dt }: Tick): void {
    const t = this.time;
    this.fire.update(dt);
    this.survivor.update(t * 0.4);
    this.crows.update(t);
    // the old light in the pips is about to go out
    const breath = 0.62 + 0.16 * Math.sin(t * 0.7) + 0.08 * Math.sin(t * 5.3) * Math.sin(t * 1.9);
    this.dice.light(0, breath);
    this.dice.light(1, breath * 0.8);
  }
  override dispose(): void {
    this.banner.dispose();
    super.dispose();
  }
}
