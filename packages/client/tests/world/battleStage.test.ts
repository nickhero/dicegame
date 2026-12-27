import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PLAYER_COLORS, type Territory } from '@dicewars/shared';
import type { BattleAnimationData } from '../../src/controllers/GameController';
import type { Atmosphere } from '../../src/world/atmosphere/atmosphere';
import type { Director } from '../../src/world/atmosphere/director';
import { BattleStage } from '../../src/world/battle/battle';
import { extent, overlap, turnAxes, type Cube } from '../../src/world/battle/cubes';
import { BoardEffects } from '../../src/world/battle/effects';
import type { Audio, BattleBeat, BattleOptions, BoardContext, Cue, TerritoryView } from '../../src/world/contract';
import { CameraRig } from '../../src/world/core/camera';
import { TerritoryField } from '../../src/world/core/field';
import { WorldLayout } from '../../src/world/core/layout';
import type { Stage } from '../../src/world/core/stage';
import { DiceTowers } from '../../src/world/dice/dice';
import { DIE } from '../../src/world/dice/slots';
import type { Tiles } from '../../src/world/flat/tiles';
import { BARE, PLUS } from '../../src/world/dice/plates';

const land = (id: number, x: number): Territory =>
  ({
    id,
    owner: id,
    dice: 4,
    neighbors: [1 - id],
    cells: Array.from({ length: 16 }, (_, i) => ({ x: x + (i % 4), y: 5 + Math.floor(i / 4) })),
  }) as unknown as Territory;
const layout = new WorldLayout([land(0, 5), land(1, 9)]);

/** A stage without a graphics card: scenes, camera and lists, but nothing is drawn. */
function bench(calm = false, map = false) {
  const solid = new THREE.Scene(),
    stage = {
      solid,
      glow: new THREE.Scene(),
      overlay: new THREE.Scene(),
      rig: new CameraRig(),
      lamps: [],
      options: { calm },
      timeScale: 1,
      height: 450,
      particles: {
        emit: vi.fn(),
        burst: (n: number, make: (i: number) => unknown) => {
          for (let i = 0; i < n; i++) make(i);
        },
      },
      add: (o: THREE.Object3D) => {
        solid.add(o);
        return o;
      },
    };
  const field = new TerritoryField(layout),
    ctx = { stage: stage as unknown as Stage, layout, field, heightAt: () => 0.5 } satisfies BoardContext;
  const views: TerritoryView[] = [
      { owner: 0, dice: 5, visible: true },
      { owner: 1, dice: 3, visible: true },
    ],
    heard: BattleBeat[] = [],
    director = { free: { x0: -12, x1: 12, z0: -8, z1: 8, deep: 16 }, corner: { w: 4, d: 3 } },
    trays: THREE.Vector3[] = [],
    cues: Cue[] = [];
  const audio = {
      play: (c: Cue) => {
        cues.push(c);
      },
    } as unknown as Audio,
    dice = new DiceTowers(ctx, null, map ? ({ back: new THREE.Color(), dim: 0 } as unknown as Tiles) : null),
    shared = { ctx, dice, atmosphere: {} as Atmosphere, audio },
    battle = new BattleStage({
      ...shared,
      director: director as unknown as Director,
      beat: (b) => heard.push(b),
      tray: (at) => trays.push(at.clone()),
    }),
    effects = new BoardEffects({ ...shared, views: () => views });
  dice.sync(views, true);
  let time = 0;
  const run = async (seconds: number) => {
    for (let k = 0; k < seconds * 60; k++) {
      const dt = stage.timeScale / 60;
      time += dt;
      for (const p of [dice, battle, effects]) p.update({ time, dt });
      stage.lamps.length = 0;
      if (k % 20 === 0) await Promise.resolve();
    }
    await Promise.resolve();
  };
  return { stage, dice, battle, effects, views, heard, cues, trays, run };
}
const fight = (won: boolean, extra: Partial<BattleAnimationData> = {}): BattleAnimationData => ({
  attackerId: 0,
  defenderId: 1,
  attackerDice: won ? [6, 5, 4, 3, 2] : [1, 1, 1, 1, 1],
  defenderDice: [3, 2, 4],
  attackerTotal: won ? 20 : 5,
  defenderTotal: 9,
  attackerWon: won,
  conquered: won,
  ...extra,
});
const show = (o: Partial<BattleOptions> = {}): BattleOptions => ({
  speed: 1,
  spotlight: true,
  attackerColor: PLAYER_COLORS[0],
  defenderColor: PLAYER_COLORS[1],
  ...o,
});
/** The dice of a fight as they are drawn: moved towards the eye by `near`. */
const drawn = (dice: DiceTowers, { now: v }: CameraRig): Cube[] => {
  const eye = new THREE.Vector3(
    Math.sin(v.yaw) * Math.cos(v.pitch),
    Math.sin(v.pitch),
    Math.cos(v.yaw) * Math.cos(v.pitch),
  );
  return [...dice.loose, ...dice.towers.flatMap((t) => t.dice.filter((_, i) => i < t.count && t.airborne(i)))].map(
    (d) => {
      const axes = new Float64Array(9);
      turnAxes(axes, d.q);
      return { p: d.p.clone().addScaledVector(eye, d.near), axes, h: (d.s.x * DIE) / 2 };
    },
  );
};
const counts = (d: DiceTowers) => d.towers.map((t) => [t.owner, t.count]);

describe('BattleStage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('leaves the board as the next state will have it when the attacker wins', async () => {
    const b = bench(),
      done = vi.fn();
    void b.battle.play(fight(true), show()).then(done);
    expect(b.dice.towers[0].count).toBe(0);
    expect(b.dice.loose.size).toBe(8);
    await b.run(5);
    expect(done).toHaveBeenCalledOnce();
    expect(counts(b.dice)).toEqual([
      [0, 1],
      [0, 4],
    ]);
    expect(b.dice.loose.size).toBe(0);
    expect(b.stage.timeScale).toBe(1);
    expect(b.heard[0].type).toBe('start');
    expect(b.heard.filter((x) => x.type === 'die')).toHaveLength(8);
    expect(b.heard.filter((x) => x.type === 'end')).toHaveLength(1);
    expect(b.trays.length).toBeGreaterThan(0);
    b.dice.sync(
      [
        { owner: 0, dice: 1, visible: true },
        { owner: 0, dice: 4, visible: true },
      ],
      false,
    );
    expect(b.dice.towers.some((t) => t.busy)).toBe(false);
  });
  for (const map of [true, false])
    for (const spotlight of [true, false])
      it(`never shows a die inside another one, ${map ? 'on the map' : 'in the world'}, ${spotlight ? 'watched' : 'quick'}`, async () => {
        const b = bench(false, map),
          n = new THREE.Vector3();
        b.stage.rig.cut({ x: 0, z: 0, height: 9, yaw: 0, pitch: map ? Math.PI / 2 : 0.92 });
        for (const [a, d, won, borrowed] of [
          [8, 8, true, 0],
          [3, 7, false, 0],
          [6, 2, true, 2],
        ] as const) {
          b.dice.sync(
            [
              { owner: 0, dice: a, visible: true, powerUp: borrowed ? 'charge' : undefined },
              { owner: 1, dice: d, visible: true },
            ],
            true,
          );
          await b.run(0.1);
          let over = false;
          void b.battle
            .play(
              fight(won, {
                attackerDice: Array(a + borrowed).fill(4),
                defenderDice: Array(d).fill(3),
                attackerTotal: (a + borrowed) * 4,
                defenderTotal: d * 3,
              }),
              show({ spotlight }),
            )
            .then(() => (over = true));
          for (let k = 0; k < 300 && !over; k++) {
            await b.run(1 / 60);
            await Promise.resolve();
            const all = drawn(b.dice, b.stage.rig);
            all.forEach((c, i) => {
              for (let j = i + 1; j < all.length; j++)
                expect(overlap(c, all[j], n) / (2 * Math.min(c.h, all[j].h))).toBeLessThan(0.15);
            });
          }
          expect(over).toBe(true);
          await b.run(1);
        }
      });
  it('gets up from the map as the stack that lies there', async () => {
    const b = bench(false, true);
    b.stage.rig.cut({ x: 0, z: 0, height: 9, yaw: 0, pitch: Math.PI / 2 });
    await b.run(0.1);
    void b.battle.play(fight(true), show());
    await b.run(1 / 60);
    const mine = drawn(b.dice, b.stage.rig)
      .slice(0, 5)
      .sort((p, q) => p.p.y - q.p.y);
    mine.slice(1).forEach((c, i) => {
      // each lies on the one below, a step farther north
      expect(c.p.y - mine[i].p.y).toBeGreaterThan(extent(c, 1) + extent(mine[i], 1) - 0.02);
      expect(mine[i].p.z - c.p.z).toBeGreaterThan(0.02);
    });
  });
  it('sends one die of a beaten attacker home', async () => {
    const b = bench();
    void b.battle.play(fight(false), show({ spotlight: false }));
    await b.run(2);
    expect(counts(b.dice)).toEqual([
      [0, 1],
      [1, 3],
    ]);
    expect(b.trays).toHaveLength(0);
  });
  it('sounds like a victory only to the victor', async () => {
    const jingle = async (won: boolean, o: Partial<BattleOptions>) => {
      const b = bench();
      void b.battle.play(fight(won), show(o));
      await b.run(5);
      return b.cues.filter((c) => /^(battle\.(won|lost)|land\.)/.test(c));
    };
    expect(await jingle(true, { own: 'attacker' })).toEqual(['battle.won', 'land.captured']);
    expect(await jingle(true, { own: 'defender' })).toEqual(['battle.lost', 'land.wave']);
    expect(await jingle(false, { own: 'defender' })).toEqual(['battle.won']);
    expect(await jingle(false, { own: 'attacker' })).toEqual(['battle.lost']);
    expect(await jingle(true, { spotlight: false })).toEqual(['land.wave']);
    expect(await jingle(false, { spotlight: false })).toEqual([]);
  });
  it('can be skipped at any moment and is clean afterwards', async () => {
    for (const won of [true, false])
      for (let at = 0; at < 3.6; at += 0.3) {
        const b = bench(),
          done = vi.fn();
        void b.battle.play(fight(won), show()).then(done);
        await b.run(at);
        b.battle.skip();
        await Promise.resolve();
        expect(done).toHaveBeenCalledOnce();
        expect(counts(b.dice)).toEqual(
          won
            ? [
                [0, 1],
                [0, 4],
              ]
            : [
                [0, 1],
                [1, 3],
              ],
        );
        expect(b.dice.loose.size).toBe(0);
        expect(b.dice.towers.some((t) => t.held)).toBe(false);
        expect(b.stage.timeScale).toBe(1);
        expect(b.heard[b.heard.length - 1].type).toBe('end');
        expect(b.dice.hush).toBe(false);
      }
  });
  it('ends by itself when no pictures are drawn', async () => {
    const b = bench(),
      done = vi.fn();
    void b.battle.play(fight(true), show()).then(done);
    await vi.advanceTimersByTimeAsync(9000);
    expect(done).toHaveBeenCalledOnce();
    expect(counts(b.dice)).toEqual([
      [0, 1],
      [0, 4],
    ]);
  });
  it('shows nothing at speed 0 and is twice as fast at speed 2', async () => {
    const b = bench();
    await b.battle.play(fight(true), show({ speed: 0 }));
    expect(b.heard).toHaveLength(0);
    expect(counts(b.dice)).toEqual([
      [0, 5],
      [1, 3],
    ]);
    const done = vi.fn();
    void b.battle.play(fight(true), show({ speed: 2 })).then(done);
    await b.run(2.2);
    expect(done).toHaveBeenCalledOnce();
  });
  it('never slows the world down in calm mode', async () => {
    const b = bench(true);
    let slow = false;
    void b.battle.play(fight(true), show());
    for (let i = 0; i < 40; i++) {
      await b.run(0.1);
      slow ||= b.stage.timeScale !== 1;
    }
    expect(slow).toBe(false);
  });
  it('keeps a state that arrives in the middle and shows it at the end', async () => {
    const b = bench();
    void b.battle.play(fight(true), show());
    await b.run(1);
    b.dice.sync(
      [
        { owner: 0, dice: 2, visible: true },
        { owner: 0, dice: 4, visible: true },
      ],
      false,
    );
    expect(b.dice.loose.size).toBe(8);
    await b.run(5);
    expect(counts(b.dice)).toEqual([
      [0, 2],
      [0, 4],
    ]);
  });
  it('fights a hundred times without leaving anything behind', async () => {
    const b = bench(),
      things = () => b.stage.solid.children.length + b.stage.glow.children.length + b.stage.overlay.children.length,
      before = things();
    for (let i = 0; i < 100; i++) {
      b.dice.sync(
        [
          { owner: 0, dice: 5, visible: true },
          { owner: 1, dice: 3, visible: true },
        ],
        true,
      );
      void b.battle.play(fight(i % 2 === 0), show({ spotlight: i % 3 === 0 }));
      await b.run(0.15);
    }
    b.battle.skip();
    expect(things()).toBe(before);
    expect(b.dice.loose.size).toBe(0);
  });
});

describe('BoardEffects', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  it('rains new dice once, whether the state comes before or after the news', async () => {
    for (const first of [true, false]) {
      const b = bench(),
        done = vi.fn(),
        after = [
          { owner: 0, dice: 7, visible: true },
          { owner: 1, dice: 3, visible: true },
        ];
      if (first) b.dice.sync(after, false);
      void b.effects.reinforce(new Map([[0, 2]]), 0).then(done);
      if (!first) b.dice.sync(after, false);
      await b.run(1.3);
      expect(done).toHaveBeenCalledOnce();
      expect(b.dice.towers[0].count).toBe(7);
    }
  });
  it('ends the finale without pictures, too', async () => {
    const b = bench(),
      done = vi.fn();
    void b.effects.finale(0, false).then(done);
    await vi.advanceTimersByTimeAsync(12000);
    expect(done).toHaveBeenCalledOnce();
  });
  it('forgets nobody: a realm without land falls where it stood last', async () => {
    const b = bench();
    await b.run(0.1);
    b.views[1] = { owner: 0, dice: 1, visible: true };
    expect(() => b.effects.eliminated(1)).not.toThrow();
    expect(() => b.effects.eliminated(6)).not.toThrow();
    await b.run(5);
  });
  it('lets dice fly over when one land gives and its neighbour gets them', async () => {
    const b = bench();
    b.dice.sync(
      [
        { owner: 0, dice: 5, visible: true },
        { owner: 0, dice: 3, visible: true },
      ],
      true,
    );
    await b.run(0.1);
    b.effects.powerUpUsed('fortify', 1, 0);
    b.dice.sync(
      [
        { owner: 0, dice: 3, visible: true },
        { owner: 0, dice: 5, visible: true },
      ],
      false,
    );
    expect(b.dice.towers[1].busy).toBe(true);
    expect(counts(b.dice)).toEqual([
      [0, 3],
      [0, 5],
    ]);
    await b.run(2);
    expect(b.dice.towers[1].busy).toBe(false);
  });
  it('takes a relic only from the land that gives dice by Fortify, whether the state comes before or after the news', async () => {
    for (const own of ['shield', 'charge', 'reinforce', 'fortify'] as const)
      for (const first of [true, false]) {
        const b = bench(),
          after: TerritoryView[] = [
            { owner: 0, dice: 2, visible: true },
            { owner: 0, dice: 5, powerUp: own, visible: true },
          ];
        b.dice.sync(
          [
            { owner: 0, dice: 4, powerUp: 'fortify', visible: true },
            { owner: 0, dice: 3, powerUp: own, visible: true },
          ],
          true,
        );
        await b.run(0.1);
        if (first) b.dice.sync(after, false);
        b.effects.powerUpUsed('fortify', 1, 0);
        expect(b.dice.relics.has(0, 'fortify')).toBe(false);
        expect(b.dice.relics.has(1, own)).toBe(true);
        if (!first) b.dice.sync(after, false);
        await b.run(1);
        expect(b.dice.relics.places).toHaveLength(1);
        expect(b.dice.relics.has(1, own)).toBe(true);
      }
  });
  it('leaves a land its own Fortify when the dice come out of the fog', async () => {
    const b = bench(),
      views: TerritoryView[] = [
        { owner: -1, dice: 0, visible: false },
        { owner: 0, dice: 3, powerUp: 'fortify', visible: true },
      ];
    b.dice.sync(views, true);
    await b.run(0.1);
    b.effects.powerUpUsed('fortify', 1, null);
    expect(b.dice.relics.has(1, 'fortify')).toBe(true);
    b.effects.powerUpUsed('fortify', 1);
    expect(b.dice.relics.has(1, 'fortify')).toBe(false);
  });
  it('does not take dice that only came into sight for a gift', async () => {
    const b = bench(),
      other: TerritoryView = { owner: 1, dice: 3, visible: true };
    b.dice.sync([{ owner: -1, dice: 0, visible: false }, other], true);
    await b.run(0.1);
    b.dice.sync([{ owner: 0, dice: 7, powerUp: 'reinforce', visible: true }, other], false);
    await b.run(0.3);
    expect(b.dice.gained(0, 2)).toBe(1);
  });
  it('says how many dice Reinforce really brought', async () => {
    /** The signs without a plate that are in the picture. */
    const signs = (b: ReturnType<typeof bench>) => {
      const m = b.stage.overlay.children[0] as THREE.InstancedMesh,
        s = m.geometry.getAttribute('aShape');
      return Array.from({ length: m.count }, (_, i) => i)
        .filter((i) => s.getW(i) === BARE)
        .map((i) => s.getZ(i));
    };
    for (const [had, gets] of [
      [1, 2],
      [5, 2],
      [6, 2],
      [7, 1],
      [8, 0],
    ])
      for (const first of [true, false]) {
        const b = bench(),
          after: TerritoryView[] = [
            { owner: 0, dice: had + gets, visible: true },
            { owner: 1, dice: 3, visible: true },
          ];
        b.dice.sync(
          [
            { owner: 0, dice: had, powerUp: 'reinforce', visible: true },
            { owner: 1, dice: 3, visible: true },
          ],
          true,
        );
        await b.run(0.1);
        if (first) b.dice.sync(after, false);
        b.effects.powerUpUsed('reinforce', 0);
        if (!first) b.dice.sync(after, false);
        await b.run(0.6);
        expect(signs(b), `${had} dice, state ${first ? 'before' : 'after'}`).toEqual(gets ? [PLUS, gets] : []);
        expect(b.dice.relics.has(0, 'reinforce')).toBe(false);
      }
  });
});
