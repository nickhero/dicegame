import * as THREE from 'three';
import type { Tick } from '../contract';
import { playerRow } from '../core/ramps';
import { Land } from './land';
import { Crowd, Flame, bead, bench, lanternString, tavern, warTable } from './camp';
import { Cloths } from './cloth';
import { Model, chance, matrixOf, propMaterial } from './model';
import { Fleet, Gulls } from './motion';
import { barrel, campfire, crate, lantern, pier, rock, tent, tree } from './props';
import { FIRE, WARM, Scenery, type SceneDeps, type SceneView } from './scenery';
import { StoneDice } from './stonedie';

const TAVERN = { x: 2.6, z: -3.4, yaw: -0.34 },
  TABLE = { x: 0.9, z: 4.7 },
  CAMP = { x: 4.3, z: 3.3 };

const VIEW: SceneView = {
  mood: 'dusk',
  yaw: 1.04,
  pitch: 0.38,
  eye: 2.5,
  horizon: 17.5,
  shadows: 20,
  mist: [8, 23],
  // the panels lie over the left and the middle: everything worth looking at stands to the right
  frame: (aspect) => {
    const height = Math.max(16, 23 / aspect),
      w = height * aspect;
    return { x: -w * 0.33 + 2.1, height };
  },
  shores: [
    { x: 3.2, z: -3.4, radius: 4.3, rough: 1 },
    { x: 7.5, z: 0.5, radius: 5.2, rough: 1 },
    { x: 2.6, z: 4.8, radius: 3.5, rough: 0.9 },
    { x: 6, z: 8.6, radius: 4.4, rough: 1 },
    { x: 9, z: -7, radius: 4, rough: 0.8 },
  ],
};

/** Evening before the war: the captains of all realms meet at an inn by the harbour. */
export class LobbyScene extends Scenery {
  private readonly fleet: Fleet;
  private readonly crowd: Crowd;
  private readonly dice = new StoneDice(8, { cells: 8, wear: 0.4 });
  private readonly flags = new Cloths(6);
  private readonly gulls = new Gulls(5, { x: -6, y: 6.5, z: -8 }, 5);
  private readonly fires: Flame[];
  private readonly chimney: { x: number; y: number; z: number };
  private readonly rnd = chance(9);
  private smoke = 0;

  constructor(deps: SceneDeps) {
    super(deps, VIEW);
    const { stage } = deps,
      { frame, waters } = this;
    const land = new Land({
        frame,
        shores: VIEW.shores!.map((s) => frame.shore(s)),
        bounds: { x0: -2.5, x1: 14, z0: -11, z1: 13.5 },
        relief: (x, z, d) =>
          0.32 +
          0.34 * THREE.MathUtils.smoothstep(d, 0.3, 2) +
          1.6 * THREE.MathUtils.smoothstep(x - 0.35 * z, 7, 12) +
          0.9 * THREE.MathUtils.smoothstep(-z, 6, 9),
        path: (x, z) =>
          Math.max(
            1.1 - Math.hypot(x - TABLE.x, z - TABLE.z) / 2.6,
            1.05 - Math.hypot(x - CAMP.x, z - CAMP.z) / 2.2,
            1 - Math.abs(x - 1.7 + z * 0.05) * 0.8 * (z < -1 || z > 5 ? 9 : 1),
          ),
      }),
      ground = (x: number, z: number) => land.heightAt(x, z);
    this.put(land.mesh);

    const model = new Model(),
      inn = matrixOf({ ...TAVERN, y: ground(TAVERN.x, TAVERN.z) - 0.1 }),
      lamp = lantern(0.95);
    model.add(tavern(), inn);
    this.chimney = new THREE.Vector3(1.9, 5, -0.7).applyMatrix4(inn);
    const place = (g: THREE.BufferGeometry, x: number, z: number, yaw = 0, scale = 1, owner = 0) =>
      model.add(g, { x, y: ground(x, z) - 0.03, z, yaw, scale }, owner);
    place(warTable(), TABLE.x, TABLE.z);
    place(campfire(), CAMP.x, CAMP.z, 0, 1.3);
    for (const a of [1.2, 2.2, 4.1]) place(bench(), CAMP.x + Math.sin(a) * 1.35, CAMP.z + Math.cos(a) * 1.35, a);
    for (const [x, z, o, s] of [
      [6.9, 1.4, 2, 1.45],
      [7.9, 4.6, 4, 1.6],
      [6.9, 8.1, 1, 1.6],
      [9.4, 2.4, 3, 1.5],
    ] as const)
      place(tent(), x, z, -0.3, s, o);
    const oak = tree('oak'),
      pine = tree('pine'),
      cherry = tree('cherry');
    for (const [x, z, g, s] of [
      [6.6, -4.6, pine, 2.2],
      [7.8, -3.1, oak, 1.9],
      [5.9, -7.2, pine, 2.5],
      [8.9, -5.6, pine, 2.4],
      [-0.9, -5.2, cherry, 1.7],
      [9.2, -0.6, cherry, 1.8],
      [10.4, 0.8, oak, 2],
      [4.2, -8, oak, 1.8],
    ] as const)
      place(g, x, z, x, s);
    for (const [x, z, s] of [
      [-0.6, 7.4, 1.1],
      [-1.4, 2.6, 0.8],
      [2, 10, 1.2],
      [-1.6, -2.4, 1],
      [1.8, 8.7, 0.7],
    ] as const)
      model.add(rock(), { x, y: 0, z, scale: s, yaw: x });
    for (const [x, z] of [
      [4.6, -1.0],
      [4.95, -1.25],
      [-0.6, -0.9],
      [2.7, 3.2],
    ] as const)
      place(barrel(), x, z, x, 1.25);
    for (const [x, z] of [
      [5.35, -0.75],
      [-1, -1.4],
      [3.1, 3],
    ] as const)
      place(crate(), x, z, x, 1.3);
    // a pier with the flagship, lanterns along the waterfront
    model.add(pier(4.6, 0.95), { x: -0.8, y: 0.1, z: 1.0, yaw: -1.5 });
    for (const [x, z] of [
      [-2.2, 0.55],
      [-4.9, 0.7],
    ] as const) {
      model.add(lamp, { x, y: 0.4, z });
      this.hearths.push({ x, z, radius: 2.6, color: WARM, power: 1, always: true });
    }
    for (const [x, z] of [
      [-0.6, 3.1],
      [3.3, 7],
      [6.4, 0.2],
      [0.1, -0.4],
    ] as const) {
      place(lamp, x, z, 0, 1.15);
      this.hearths.push({ x, z, radius: 2.8, color: WARM, power: 0.9, always: true });
    }
    // strings of lanterns from the inn over the table to the camp
    const beads = new Map<string, THREE.BufferGeometry>(),
      hang = (c: Parameters<typeof bead>[0]) => {
        let g = beads.get(c);
        if (!g) beads.set(c, (g = bead(c)));
        return g;
      },
      pole = (x: number, z: number): [number, number, number] => {
        const y = ground(x, z);
        model.add(lantern(2.6), { x, y, z });
        return [x, y + 2.55, z];
      };
    const eave = (x: number): [number, number, number] => {
        const p = new THREE.Vector3(x, 2.75, 1.95).applyMatrix4(inn);
        return [p.x, p.y, p.z];
      },
      p1 = pole(-0.9, 5.4),
      p2 = pole(3.4, 5.9),
      p3 = pole(6, 2.7);
    for (const [a, b] of [
      [eave(-2.4), p1],
      [eave(0), p2],
      [eave(2.6), p3],
      [p1, p2],
      [p2, p3],
    ] as const)
      lanternString(model, hang, a, b, 0.7);
    this.put(new THREE.Mesh(model.build(), propMaterial()));
    this.hearths.push(
      { x: TABLE.x, z: TABLE.z, radius: 3.4, color: WARM, power: 0.9, always: true },
      { x: CAMP.x, z: CAMP.z, radius: 5, color: FIRE, power: 1.5, flicker: 0.3, always: true },
      { x: TAVERN.x - 0.4, z: TAVERN.z + 2.6, radius: 4, color: WARM, power: 1, always: true },
      { x: TAVERN.x + 1.8, z: TAVERN.z + 3, radius: 2.6, color: WARM, power: 0.7, always: true },
    );

    // dice of six realms on the table, dice of giants in the sea
    const top = ground(TABLE.x, TABLE.z) + 0.72;
    [
      [-0.75, 0.35, 1],
      [-0.3, -0.65, 0],
      [0.35, 0.5, 3],
      [0.85, -0.2, 2],
      [0.1, -0.05, 4],
      [-0.85, -0.3, 5],
    ].forEach(([x, z, p], i) =>
      this.dice.put(
        i,
        { x: TABLE.x + x, y: top + 0.23, z: TABLE.z + z, yaw: i * 1.3, tilt: i === 4 ? 1.57 : 0, size: 0.46 },
        { stone: playerRow(p), heart: 'bone', glow: 0.8, bare: true },
      ),
    );
    this.dice.put(
      6,
      { x: -5.5, y: 0.7, z: -15.2, yaw: 0.6, tilt: 0.14, roll: -0.16, size: 4.4 },
      { stone: 'wall', heart: 'ember' },
    );
    this.dice.put(
      7,
      { x: -25, y: 0.6, z: -12, yaw: 0.3, tilt: -0.2, roll: 0.35, size: 4.6 },
      { stone: 'wall', heart: 'ember' },
    );
    this.put(this.dice.mesh);

    this.fleet = new Fleet(
      [
        { player: 1, z: 2.6, speed: 0, start: -3.7, scale: 1.45 },
        { player: 0, z: -6.5, speed: 0, start: -6.2, scale: 1.15 },
        { player: 2, z: -8, speed: 0, start: -10.4, scale: 1.1 },
        { player: 3, z: -7, speed: 0, start: -14.6, scale: 1.15 },
        { player: 4, z: -8.8, speed: 0, start: -18.6, scale: 1.05 },
        { player: 5, z: 9.6, speed: 0.32, start: 0.1, scale: 1.25 },
      ],
      waters,
    );
    this.put(this.fleet.hulls.mesh);
    this.put(this.fleet.cloths.mesh);
    this.put(this.gulls.copies.mesh, { shadow: false });
    const around = (x: number, z: number, r: number, a: number, player: number) => {
      const px = x + Math.sin(a) * r,
        pz = z + Math.cos(a) * r;
      return { x: px, y: ground(px, pz), z: pz, yaw: a + Math.PI, player, scale: 1.12 };
    };
    this.crowd = new Crowd([
      around(TABLE.x, TABLE.z, 1.85, 0.5, 2),
      around(TABLE.x, TABLE.z, 1.85, 1.7, 3),
      around(TABLE.x, TABLE.z, 1.8, 3.1, 1),
      around(TABLE.x, TABLE.z, 1.85, 3.9, 0),
      around(TABLE.x, TABLE.z, 1.8, 2.25, 4),
      around(CAMP.x, CAMP.z, 1.35, 2.2, 5),
      around(CAMP.x, CAMP.z, 1.35, 4.1, 1),
      around(CAMP.x, CAMP.z, 1.6, 1.2, 2),
      { x: 2.5, y: ground(2.5, 0), z: 0, yaw: 0.4, player: 3, scale: 1.1 },
      { x: -2.9, y: 0.48, z: 0.9, yaw: -1.6, player: 1, scale: 1.05 },
    ]);
    this.put(this.crowd.copies.mesh);
    // the realms hang their banners from the inn
    [1, 0, 2, 3, 4].forEach((p, i) =>
      this.flags.set(
        i,
        inn.clone().multiply(matrixOf({ x: -1.47 + i * 0.735, y: 2.62, z: 1.86, scale: [0.42, 0.95, 0.5] })),
        p,
        0,
      ),
    );
    this.put(this.flags.mesh);
    const c = frame.world(CAMP.x, CAMP.z);
    this.fires = [new Flame(stage, { ...c, y: ground(CAMP.x, CAMP.z) + 0.1 }, 1.9)];
  }

  protected play({ dt }: Tick): void {
    const { stage, time: t, rnd } = this,
      { x, height } = VIEW.frame(stage.rig.aspect),
      half = (height * stage.rig.aspect) / 2;
    this.fleet.update(t, x - half, x + half);
    this.gulls.update(t);
    this.crowd.update(t);
    this.fires.forEach((f) => f.update(dt));
    this.smoke += dt * 5;
    for (; this.smoke > 1; this.smoke--) {
      const c = this.frame.world(this.chimney.x, this.chimney.z);
      stage.particles.emit({
        x: c.x + (rnd() - 0.5) * 0.3,
        y: this.chimney.y,
        z: c.z + (rnd() - 0.5) * 0.3,
        vy: 0.75 + rnd() * 0.3,
        life: 3.4 + rnd() * 2,
        size: 5 + Math.floor(rnd() * 5),
        color: [0.62, 0.42, 0.62],
        fade: [0.3, 0.2, 0.42],
        alpha: 0.4,
        wind: 0.6,
        drag: 0.15,
      });
    }
  }
  override dispose(): void {
    this.fleet.dispose();
    this.flags.dispose();
    super.dispose();
  }
}
