import * as THREE from 'three';
import type { MoodName, Tick } from '../contract';
import { rampRgb } from '../core/ramps';
import { Land } from './land';
import { Copies, Model, chance, freeTree, matrixOf, propMaterial } from './model';
import { Fleet, Gulls, hangingBridge, waterfall } from './motion';
import {
  barrel,
  castle,
  crate,
  figure,
  house,
  landing,
  lantern,
  lighthouse,
  pier,
  rock,
  roundTower,
  sailsOfMill,
  stairStep,
  tree,
  windmill,
  type TreeKind,
} from './props';
import { WARM, Scenery, type SceneDeps, type SceneView } from './scenery';
import { SkyFall } from './skyfall';
import { StoneDice } from './stonedie';
import { Cloths } from './cloth';

/** The day of the title: how long each light stays, and how long it takes to go over to the next. */
const DAY: readonly MoodName[] = ['golden', 'dusk', 'night', 'dawn', 'day', 'storm'];
const WHITE = rampRgb('water', 7),
  BLUE = rampRgb('crystal', 5);
const STAY = 40,
  CHANGE = 14;

/** The colossus: 10 units of stone, leaning, with a castle on its head. */
const GREAT = { x: 0.5, y: 2.6, z: -4.5, yaw: 0.63, tilt: -0.05, roll: 0.06, size: 10 };
const SECOND = { x: 11.6, y: 1.1, z: -3.2, yaw: -0.42, tilt: 0.1, roll: -0.17, size: 5.6 };
const THIRD = { x: -6.8, y: 0.35, z: 10.5, yaw: 0.35, tilt: 0.42, roll: 0.3, size: 3.4 };
const N = { x: Math.sin(GREAT.yaw), z: Math.cos(GREAT.yaw) };
/** Distance from the great face that looks over the town. */
const fromFace = (x: number, z: number): number => (x - GREAT.x) * N.x + (z - GREAT.z) * N.z - GREAT.size / 2;

const VIEW: SceneView = {
  mood: 'golden',
  yaw: 1.04,
  pitch: 0.3,
  eye: 4.1,
  horizon: 24,
  shadows: 25,
  frame: (aspect) => {
    const height = Math.max(24, 36 / aspect);
    return { x: -height * aspect * Math.min(0.165, 0.115 + (aspect - 1.33) * 0.13) + 1.9, height };
  },
  shores: [
    { x: 2.7, z: 2.9, radius: 3.3, rough: 1.1 },
    { x: 5.9, z: 1.6, radius: 3.4, rough: 1 },
    { x: 9.2, z: -0.6, radius: 3.2, rough: 1 },
    { x: 11.8, z: -1.6, radius: 2.9, rough: 0.8 },
    { x: GREAT.x, z: GREAT.z, radius: 4.9, rough: 0.4 },
    { x: THIRD.x, z: THIRD.z, radius: 1.6, rough: 0.5 },
    { x: 14.6, z: 5.2, radius: 1.2, rough: 0.6 },
    { x: 17.5, z: -15, radius: 4.2, rough: 0.5 },
  ],
};

/** The first thing anyone sees: dice of giants, half sunk in the open sea, and a town that has grown on them. */
export class TitleScene extends Scenery {
  private readonly dice = new StoneDice(7);
  private readonly fleet: Fleet;
  private readonly gulls = new Gulls(9, { x: 1, y: 10.5, z: -3 }, 6);
  private readonly mill: Copies;
  private readonly flags = new Cloths(6);
  private readonly fall: SkyFall;
  private readonly rnd = chance(5);
  private readonly springs: { x: number; z: number; width: number }[] = [];
  private hour = 0;
  private clock = 0;
  private held = false;

  constructor(deps: SceneDeps) {
    super(deps, VIEW);
    const { stage } = deps,
      { frame, waters } = this;
    const great = this.dice.put(0, GREAT, { stone: 'wall', heart: 'ember' }),
      second = this.dice.put(1, SECOND, { stone: 'cliff', heart: 'gold' });
    this.dice.put(2, THIRD, { stone: 'bone', heart: 'crystal' });
    // the others, far out in the mist
    this.dice.put(
      4,
      { x: 17.5, y: 2.2, z: -15, yaw: 0.25, tilt: -0.12, roll: 0.24, size: 8.5 },
      { stone: 'wall', heart: 'crystal', glow: 0.9 },
    );
    this.dice.put(
      3,
      { x: 25, y: 0, z: -6, yaw: 0.7, tilt: 0.6, roll: -0.2, size: 4.6 },
      { stone: 'cliff', heart: 'gold', glow: 0.9 },
    );
    this.dice.put(
      5,
      { x: -27, y: 0.2, z: -17, yaw: 0.2, tilt: 0.3, roll: 0.5, size: 4 },
      { stone: 'wall', heart: 'ember', glow: 0.9 },
    );
    this.put(this.dice.mesh);

    const land = new Land({
      frame,
      shores: VIEW.shores!.slice(0, 5).map((s) => frame.shore(s)),
      bounds: { x0: -2, x1: 15.6, z0: -6, z1: 7.4 },
      relief: (x, z, d) =>
        0.42 +
        1.5 * THREE.MathUtils.smoothstep(4.6 - fromFace(x, z), 0.4, 3.4) +
        0.4 * THREE.MathUtils.smoothstep(d, 0.4, 2.2),
      path: (x, z) =>
        Math.max(0, 1 - Math.abs(fromFace(x, z) - 2.3) * 1.5, 1 - Math.abs(z - 4.4 + (x - 3) * 0.28) * 1.6),
    });
    this.put(land.mesh);
    this.town = this.put(new THREE.Mesh(this.buildTown(land, great, second), propMaterial()));

    this.fleet = new Fleet(
      [
        { player: 1, z: 9.5, speed: 0.55, start: 0.2 },
        { player: 0, z: -7, speed: -0.42, start: 0.62, scale: 0.9 },
        { player: 4, z: 14.5, speed: -0.62, start: 0.86, scale: 1.12 },
        { player: 2, z: -17.5, speed: 0.36, start: 0.3, scale: 0.8 },
        { player: 5, z: 7.3, speed: 0, start: 8.4, scale: 0.9 },
      ],
      waters,
    );
    this.put(this.fleet.hulls.mesh);
    this.put(this.fleet.cloths.mesh);
    this.put(this.gulls.copies.mesh, { shadow: false });
    this.mill = new Copies(sailsOfMill(), propMaterial(), 1);
    this.put(this.mill.mesh);
    this.put(this.flags.mesh);
    // two of its pips are springs
    for (const [y, z, width, reach] of [
      [0.27, -0.27, 1.35, 2],
      [0, 0, 0.9, 1.2],
    ] as const) {
      const spout = new THREE.Vector3(-0.49, y, z).applyMatrix4(great),
        out = new THREE.Vector3(-Math.cos(GREAT.yaw), 0, Math.sin(GREAT.yaw)).multiplyScalar(reach);
      spout.y -= 0.72;
      this.springs.push({ x: spout.x + out.x, z: spout.z + out.z, width });
      this.put(waterfall(spout, out, width), { shadow: false });
    }
    // it strikes between the lanes of the ships
    this.fall = new SkyFall({
      stage,
      waters,
      frame,
      dice: this.dice,
      index: 6,
      size: 4.8,
      first: 7,
      places: () => {
        const { x, height } = VIEW.frame(stage.rig.aspect),
          w = height * stage.rig.aspect;
        return [
          { x: x - w * 0.115, z: -12 },
          { x: x - w * 0.16, z: -12.6 },
        ];
      },
    });
    this.put(this.fall.splash.mesh, { shadow: false });
  }
  private readonly town: THREE.Mesh;
  private millAt = new THREE.Matrix4();

  private buildTown(land: Land, great: THREE.Matrix4, second: THREE.Matrix4): THREE.BufferGeometry {
    const { rnd } = this,
      town = new Model(),
      onGreat = unscaled(great),
      onSecond = unscaled(second),
      parts: THREE.BufferGeometry[] = [],
      keep = <T extends THREE.BufferGeometry>(g: T): T => {
        parts.push(g);
        return g;
      };
    const at = (m: THREE.Matrix4, x: number, y: number, z: number, yaw = 0, scale = 1) =>
      m.clone().multiply(matrixOf({ x, y, z, yaw, scale }));
    const homes = [
        keep(house('owner')),
        keep(house('owner', { w: 0.95, h: 0.85 })),
        keep(house('owner', { w: 0.7, d: 0.7, h: 1.05, walls: 'bone' })),
      ],
      small = keep(house('thatch', { w: 0.6, d: 0.5, h: 0.4, timber: false }));
    const trees = Object.fromEntries(
        (['oak', 'pine', 'cherry', 'maple'] as const).map((k) => [k, keep(tree(k))]),
      ) as Record<TreeKind, THREE.BufferGeometry>,
      lamp = keep(lantern()),
      stone = keep(rock()),
      man = keep(figure());
    const ground = (x: number, z: number) => land.heightAt(x, z),
      light = (x: number, z: number, radius = 2, power = 0.6) =>
        this.hearths.push({ x, z, radius, power, color: WARM, always: true });

    // the castle and its gardens on the head of the colossus
    const top = GREAT.size / 2;
    town.add(keep(castle()), at(onGreat, 0.2, top - 0.1, -0.4, -0.35, 1.28), 1);
    for (const [x, z, k, s] of [
      [-3.9, 3.7, 'cherry', 1.25],
      [-3.1, 4.1, 'oak', 1],
      [3.6, 3.9, 'cherry', 1.15],
      [4.1, 2.6, 'oak', 1.3],
      [-4.2, -0.4, 'pine', 1.5],
      [-3.9, 1.3, 'oak', 1.1],
      [2.9, -3.4, 'pine', 1.6],
      [-2.4, -3.6, 'pine', 1.8],
      [3.9, -1.6, 'maple', 1.3],
      [4.1, 0.4, 'pine', 1.4],
    ] as const)
      town.add(trees[k], at(onGreat, x, top - 0.12, z, x * 3, s));
    for (const [x, z, k, o] of [
      [-2.2, 2.9, 0, 3],
      [2.4, 3.2, 0, 1],
      [-3.2, 2.4, 0, 0],
    ] as const)
      town.add(homes[k], at(onGreat, x, top - 0.08, z, 0.2 - x * 0.12), o);
    for (const x of [-1.1, 0.1, 1.3]) town.add(lamp, at(onGreat, x, top - 0.05, 4.3, 0, 1.1));

    // stairs up the face, from the town to the gate
    const face = GREAT.size / 2,
      plank = keep(stairStep()),
      climb: [number, number][] = [
        [-4.3, -1.6],
        [3.4, 0.9],
        [-0.5, 2.5],
        [2.6, 5],
      ];
    for (let i = 0; i < climb.length - 1; i++) {
      const [x0, y0] = climb[i],
        [x1, y1] = climb[i + 1],
        n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.34);
      for (let k = 0; k <= n; k++)
        town.add(plank, at(onGreat, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, face + 0.22));
      for (let k = 1; k < n; k += 5)
        town.add(lamp, at(onGreat, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, face + 0.4, 0, 0.85));
      if (i) town.add(keep(landing()), at(onGreat, x0, y0 - 0.05, face + 0.3));
    }

    hangingBridge(
      town,
      new THREE.Vector3(4.4, face - 0.1, 3.6).applyMatrix4(onGreat),
      new THREE.Vector3(-2.1, SECOND.size / 2, 1.6).applyMatrix4(onSecond),
      0.9,
      plank,
      lamp,
    );

    // houses that look over the harbour, row above row
    let homesBuilt = 0;
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 9; i++) {
        const f = 0.95 + row * 1.35,
          k = -3.9 + i * 1.28 + (row % 2) * 0.6 + (rnd() - 0.5) * 0.3,
          x = GREAT.x + N.x * (face + f) + N.z * k,
          z = GREAT.z + N.z * (face + f) - N.x * k,
          y = ground(x, z);
        if (y < 0.55 || Math.hypot(x - SECOND.x, z - SECOND.z) < 3.4 || rnd() < 0.12) continue;
        const g = homes[Math.floor(rnd() * homes.length)];
        town.add(
          rnd() < 0.18 ? small : g,
          { x, y: y - 0.06, z, yaw: GREAT.yaw * 0.6 + (rnd() - 0.5) * 0.5, scale: 0.95 + rnd() * 0.25 },
          [1, 0, 3, 1, 6, 4, 2][Math.floor(rnd() * 7)],
        );
        if (homesBuilt++ % 2 === 0) light(x + 0.4, z + 0.6, 1.7, 0.42);
      }
    for (let i = 0; i < 46; i++) {
      const x = -1.6 + rnd() * 16.6,
        z = -5 + rnd() * 11.5,
        y = ground(x, z),
        f = fromFace(x, z);
      if (y < 0.5 || f < 0.5 || (f < 6 && x < 9.5 && rnd() < 0.55)) continue;
      town.add(trees[(['oak', 'pine', 'cherry', 'oak', 'maple'] as const)[Math.floor(rnd() * 5)]], {
        x,
        y: y - 0.05,
        z,
        yaw: i,
        scale: 0.8 + rnd() * 0.5,
      });
    }
    // the harbour
    for (const [x, z, len, yaw] of [
      [3.2, 5.6, 4.2, 0.12],
      [6.6, 4.4, 3.6, 0.2],
    ] as const) {
      town.add(keep(pier(len)), { x, y: 0, z, yaw });
      const ex = x + Math.sin(yaw) * len,
        ez = z + Math.cos(yaw) * len;
      town.add(lamp, { x: ex + 0.28, y: 0.36, z: ez - 0.15, scale: 1.15 });
      town.add(lamp, { x: x - 0.25, y: 0.36, z: z + len * 0.45, scale: 1.1 });
      light(ex, ez, 3, 1.1);
      light(x, z + len * 0.4, 2.6, 0.9);
      town.add(keep(barrel()), { x: ex - 0.2, y: 0.38, z: ez - 0.4 });
      town.add(keep(crate()), { x: x + 0.15, y: 0.38, z: z + 0.9, yaw: 0.4 });
      for (let i = 0; i < 3; i++)
        town.add(
          man,
          {
            x: x + Math.sin(yaw) * (0.8 + i * 1.1) + (i % 2) * 0.24 - 0.1,
            y: 0.39,
            z: z + Math.cos(yaw) * (0.8 + i * 1.1),
          },
          i * 2 + 1,
        );
    }
    town.add(keep(roundTower(0.42, 1.5, 'owner')), { x: -0.2, y: ground(-0.2, 3.9) - 0.1, z: 3.9 }, 1);
    light(0.2, 4.6);
    // the mill and an orchard on the second die, a light for ships on the third
    town.add(keep(windmill()), at(onSecond, -0.4, SECOND.size / 2 - 0.1, 0.5, 0.42), 0);
    this.millAt = at(onSecond, -0.4, SECOND.size / 2 + 1.4, 0.5, 0.42).multiply(matrixOf({ x: 0, y: 0, z: 0.7 }));
    for (const [x, z, k] of [
      [1.5, 1.7, 'cherry'],
      [2, -0.6, 'oak'],
      [-2, 1.8, 'cherry'],
      [-1.9, -1.2, 'pine'],
      [0.9, -1.9, 'pine'],
      [2.1, 0.8, 'cherry'],
    ] as const)
      town.add(trees[k], at(onSecond, x, SECOND.size / 2 - 0.1, z, x, 1.05));
    town.add(homes[0], at(onSecond, 1.1, SECOND.size / 2 - 0.05, 0.9, 0.5), 3);
    town.add(keep(lighthouse()), { x: 14.6, y: 0.5, z: 5.2 }, 1);
    town.add(stone, { x: 14.6, y: 0, z: 5.2, scale: [3, 1.5, 2.6] });
    town.add(stone, { x: 15.6, y: -0.1, z: 5.9, scale: 1.3, yaw: 1 });
    light(14.6, 5.6, 5, 1.2);
    for (const [x, z, s] of [
      [-2.4, 3.4, 1.2],
      [-1.6, 4.6, 0.8],
      [0.4, 6.6, 0.7],
      [-8.7, 11.2, 0.9],
      [-5.1, 12, 0.7],
      [13.2, 2.4, 1],
      [9.7, 4.1, 0.8],
    ] as const)
      town.add(stone, { x, y: -0.1, z, scale: s, yaw: x });
    const g = town.build();
    parts.forEach((p) => p.dispose());
    return g;
  }

  /** Stays in one light instead of travelling through the day. */
  override setMood(mood: MoodName, seconds: number): void {
    this.held = true;
    super.setMood(mood, seconds);
  }

  protected play({ dt }: Tick): void {
    const { stage, time: t, rnd } = this,
      { x, height } = VIEW.frame(stage.rig.aspect),
      half = (height * stage.rig.aspect) / 2;
    this.clock += dt;
    if (!this.held && this.clock > (this.hour ? STAY + CHANGE : STAY)) {
      this.clock = 0;
      this.hour++;
      super.setMood(DAY[this.hour % DAY.length], CHANGE);
    }
    this.fleet.update(t, x - half, x + half);
    this.gulls.update(t);
    this.fall.update(dt, t);
    this.mill.set(0, this.millAt.clone().multiply(matrixOf({ x: 0, y: 0, z: 0, roll: t * 0.7, scale: 1 })));
    // spray where the water strikes the sea
    for (const { x: sx, z: sz, width: w } of this.springs) {
      const c = this.frame.world(sx, sz);
      if (rnd() > dt * 60) continue;
      stage.particles.burst(2, () => ({
        x: c.x + (rnd() - 0.5) * w * 1.4,
        y: 0.1,
        z: c.z + (rnd() - 0.5) * w * 1.4,
        vx: (rnd() - 0.5) * 1.2,
        vy: 0.6 + rnd() * 1.6 * w,
        vz: (rnd() - 0.5) * 1.2,
        life: 0.5 + rnd() * 0.7,
        size: 2 + Math.floor(rnd() * 3),
        color: rnd() < 0.6 ? WHITE : BLUE,
        gravity: 2.6,
      }));
    }
  }
  override dispose(): void {
    this.fleet.dispose();
    this.flags.dispose();
    freeTree(this.town);
    super.dispose();
  }
}

/** The turn and place of a die without its size. */
function unscaled(m: THREE.Matrix4): THREE.Matrix4 {
  const p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3();
  m.decompose(p, q, s);
  return new THREE.Matrix4().compose(p, q, s.set(1, 1, 1));
}
