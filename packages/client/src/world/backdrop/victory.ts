import * as THREE from 'three';
import type { Tick } from '../contract';
import { playerRgb, rampRgb } from '../core/ramps';
import { Land } from './land';
import { Crowd } from './camp';
import { Cloths } from './cloth';
import { Fireworks } from './fireworks';
import { Copies, Model, chance, propMaterial } from './model';
import { Fleet } from './motion';
import { lantern, rock, roundTower, tree } from './props';
import { FIRE, WARM, Scenery, type SceneDeps, type SceneView } from './scenery';
import { StoneDice } from './stonedie';
import { bannerTower, crown, rampart, rays, skyLantern } from './trophies';

const HILL = 2.6,
  LANTERNS = 24;
const VIEW: SceneView = {
  mood: 'night',
  yaw: 1.04,
  pitch: 0.34,
  eye: 5.6,
  horizon: 25,
  shadows: 22,
  // the panels lie over the left and the middle
  frame: (aspect) => {
    const height = Math.max(19, 30 / aspect);
    return { x: -height * aspect * 0.255 + 0.6, height };
  },
  shores: [
    { x: 0, z: -1, radius: 6.4, rough: 1.2 },
    { x: 5.5, z: -0.5, radius: 6.2, rough: 1 },
    { x: 0.5, z: 4.6, radius: 4.6, rough: 1 },
    { x: 6, z: 6, radius: 4.8, rough: 1 },
    { x: 11, z: 3, radius: 5, rough: 1 },
  ],
};

/** The realm is one: the crown for the die of the winner, the people with lanterns, and the sky on fire. */
export class VictoryScene extends Scenery {
  private readonly dice = new StoneDice(3, { wear: 0.12, cells: 12 });
  private readonly crown: Copies;
  private readonly lanterns: Copies;
  private readonly banners = new Cloths(6);
  private readonly crowd: Crowd;
  private readonly fleet: Fleet;
  private readonly works: Fireworks;
  private readonly rnd = chance(17);
  private readonly drift: { x: number; z: number; phase: number; speed: number }[];
  private readonly beams: THREE.Mesh;
  private confetti = 0;

  constructor(deps: SceneDeps) {
    super(deps, VIEW);
    const { stage, player } = deps,
      { frame, waters, rnd } = this;
    const step = (d: number, at: number) => THREE.MathUtils.smoothstep(d, at, at + 0.35);
    const land = new Land({
        frame,
        shores: VIEW.shores!.map((s) => frame.shore(s)),
        bounds: { x0: -8, x1: 17, z0: -8.5, z1: 11.5 },
        paving: 'wall',
        // terraces around the monument, like the steps of a theatre
        relief: (x, z, d) => {
          const far = Math.hypot(x, (z + 1.2) * 1.05);
          return (
            0.4 +
            0.3 * THREE.MathUtils.smoothstep(d, 0.3, 1.5) +
            ((HILL - 0.7) * (step(-far, -6.1) + step(-far, -4.9) + step(-far, -3.7))) / 3
          );
        },
        path: (x, z) => Math.max(1.12 - Math.hypot(x, z + 1.2) / 6.6, 1 - Math.abs(x) * 0.55 * (z < 0 ? 9 : 1)),
      }),
      ground = (x: number, z: number) => land.heightAt(x, z);
    this.put(land.mesh);

    const model = new Model(),
      place = (g: THREE.BufferGeometry, x: number, z: number, yaw = 0, scale = 1) =>
        model.add(g, { x, y: ground(x, z) - 0.05, z, yaw, scale }, player),
      lamp = lantern(0.9);
    for (const q of [-1, 1]) {
      place(bannerTower(), q * 4.9, -3.4, 0, 1.12);
      this.banners.set(
        q < 0 ? 0 : 1,
        { x: q * 4.9, y: ground(q * 4.9, -3.4) + 7.3, z: -2.2, scale: [2.7, 5.4, 1.5] },
        player,
        0,
      );
    }
    place(rampart(8.2, 2.4), 0, -4.6);
    place(rampart(6, 2), 9.1, -4.6, 0.12);
    place(roundTower(0.95, 4.4, 'owner'), 12.4, -4.2, 0.3);
    place(roundTower(0.7, 3.2, 'owner'), 8.4, -6, 0.3);
    for (const [x, z, k, s] of [
      [8.2, 0.4, 'cherry', 1.9],
      [10.6, 1.2, 'oak', 2.1],
      [9, 4.6, 'cherry', 1.8],
      [12.6, 4, 'pine', 2.4],
      [-6, -4.6, 'pine', 2],
      [7.6, 8.4, 'oak', 1.7],
      [-6.2, 0.6, 'cherry', 1.5],
    ] as const)
      place(tree(k), x, z, x, s);
    for (const [x, z, s] of [
      [-5.4, 4.2, 1.2],
      [-3.4, 7.6, 1],
      [2.4, 9.3, 1.3],
      [-7.2, -1.2, 0.9],
    ] as const)
      model.add(rock(), { x, y: 0, z, scale: s, yaw: x });
    for (const z of [2.9, 4.9, 6.9])
      for (const q of [-1, 1]) {
        place(lamp, q * 1.6, z);
        this.hearths.push({ x: q * 1.6, z: z + 0.2, radius: 2.6, color: WARM, power: 0.75, always: true });
      }
    this.put(new THREE.Mesh(model.build(), propMaterial()));

    // the golden die and its crown
    this.dice.put(
      0,
      { x: 0, y: HILL + 2.2, z: -1.2, yaw: 0.62, size: 4 },
      { stone: 'gold', heart: 'bone', glow: 0.75, bare: true },
    );
    this.put(this.dice.mesh);
    this.crown = new Copies(crown(), propMaterial(), 1);
    this.put(this.crown.mesh);
    this.put(this.banners.mesh);
    this.beams = this.shine(rays([1, 0.72, 0.3], 17), -50);
    this.beams.position.set(0, HILL + 4.4, -6.4);
    this.hearths.push(
      { x: 0, z: 1.6, radius: 6, color: WARM, power: 1.2, always: true },
      { x: -4.9, z: -1.4, radius: 3.4, color: FIRE, power: 1, always: true },
      { x: 4.9, z: -1.4, radius: 3.4, color: FIRE, power: 1, always: true },
    );

    // everybody is here
    const people: ConstructorParameters<typeof Crowd>[0][number][] = [];
    for (let i = 0; i < 420 && people.length < 96; i++) {
      const a = -1.9 + rnd() * 3.8,
        r = 4 + rnd() * 5.2,
        x = Math.sin(a) * r,
        z = -1.2 + Math.cos(a) * r,
        y = ground(x, z);
      if (y < 0.5 || (Math.abs(x) < 1.25 && z > 0) || people.some((p) => Math.hypot(p.x - x, p.z - z) < 0.52)) continue;
      people.push({ x, y, z, yaw: Math.atan2(-x, -1.2 - z), player, scale: 0.85 + rnd() * 0.2 });
      if (people.length % 7 === 0) this.hearths.push({ x, z, radius: 1.8, color: WARM, power: 0.5, always: true });
    }
    this.crowd = new Crowd(people, stage.options.calm ? 0.3 : 1);
    this.put(this.crowd.copies.mesh);
    this.lanterns = new Copies(skyLantern(), propMaterial(), LANTERNS);
    this.put(this.lanterns.mesh, { shadow: false });
    this.drift = Array.from({ length: LANTERNS }, () => ({
      x: rnd(),
      z: -12 + rnd() * 20,
      phase: rnd(),
      speed: 0.022 + rnd() * 0.018,
    }));
    this.fleet = new Fleet(
      [
        { player, z: -9, speed: 0.3, start: 0.1, scale: 1.1 },
        { player, z: 10, speed: -0.3, start: 0.6, scale: 1.2 },
        { player, z: -13, speed: -0.25, start: 0.7 },
      ],
      waters,
    );
    this.put(this.fleet.hulls.mesh);
    this.put(this.fleet.cloths.mesh);
    this.works = new Fireworks({
      stage,
      frame,
      player,
      area: () => {
        const { x, half } = this.window();
        return { x0: x - half * 0.85, x1: x + half * 0.9, z: -9, low: 8, high: 12 };
      },
    });
  }

  private window(): { x: number; half: number } {
    const { rig } = this.stage,
      { x, height } = VIEW.frame(rig.aspect);
    return { x, half: (height * rig.aspect) / 2 };
  }

  protected play({ dt }: Tick): void {
    const {
        stage,
        time: t,
        rnd,
        frame,
        deps: { player },
      } = this,
      { x, half } = this.window(),
      calm = stage.options.calm;
    this.crown.set(
      0,
      { x: 0, y: HILL + 5.15 + Math.sin(t * 0.9) * 0.16, z: -1.2, yaw: t * 0.35, tilt: 0.06, scale: 2.3 },
      player,
    );
    this.crowd.update(t);
    this.fleet.update(t, x - half, x + half);
    this.works.update(dt);
    this.drift.forEach((l, i) => {
      const k = (l.phase + t * l.speed) % 1;
      this.lanterns.set(
        i,
        {
          x: x + (l.x * 2 - 1) * half + Math.sin(t * 0.3 + i) * 0.6 + k * 2,
          y: 0.4 + k * 16,
          z: l.z,
          yaw: t * 0.3 + i,
          roll: Math.sin(t * 0.8 + i) * 0.12,
          scale: 0.9 + (i % 3) * 0.25,
        },
        i,
      );
    });
    this.confetti += dt * (calm ? 5 : 22);
    for (; this.confetti > 1; this.confetti--) {
      const p = frame.world(x + (rnd() * 2 - 1) * half, -4 + rnd() * 14),
        pick = rnd(),
        color = pick < 0.6 ? playerRgb(player, 4 + Math.floor(rnd() * 3)) : pick < 0.85 ? GOLD : IVORY;
      stage.particles.emit({
        x: p.x,
        y: 13 + rnd() * 3,
        z: p.z,
        vx: (rnd() - 0.5) * 1.4,
        vy: -1.2 - rnd(),
        vz: (rnd() - 0.5) * 1.4,
        life: 6 + rnd() * 3,
        size: 2 + Math.floor(rnd() * 3),
        shrink: false,
        color,
        wind: 0.35,
        drag: 0.5,
        gravity: 0.9,
      });
    }
    // sparks of light on the gold
    if (rnd() < dt * 9) {
      const p = frame.world((rnd() - 0.5) * 5, 1.4 - rnd() * 1.2);
      stage.particles.emit({
        x: p.x,
        y: HILL + 0.6 + rnd() * 5.6,
        z: p.z,
        life: 0.45,
        size: 3,
        color: [1.6, 1.45, 0.9],
        fade: [1, 0.7, 0.2],
      });
    }
  }
  override dispose(): void {
    this.fleet.dispose();
    this.banners.dispose();
    super.dispose();
  }
}
const GOLD = rampRgb('gold', 5),
  IVORY = rampRgb('bone', 6);
