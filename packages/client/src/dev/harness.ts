/**
 * Test bench for the world without the interface, only in development: http://localhost:<port>/?dev=world
 *   seed=42 players=5 lands=28 shape=rectangle|diamond|ring|continent|islands hex=1 mood=day|golden|dusk|night|dawn|storm
 *   backdrop=title|lobby|victory|defeat player=<n>: a scene of the menus instead of a board; `mood` holds it in one light
 *   look=map|diorama fog=1 powers=1 view=x,z,height[,yawDegrees[,pitchDegrees]]   select=<id>
 * On the page: `__dw` has world, state and `battle(from?, to?, won?)`, `sync()`, `conquer(id, player)`, `mood(name)`.
 */
import {
  assignTerritories,
  createInitialGameState,
  createPlayer,
  generateMap,
  getValidTargets,
  PLAYER_COLORS,
  SeededRandom,
  type MapShape,
} from '@dicewars/shared';
import { World } from '../world/world';
import { fightTools } from './fights';
import type { BackdropName, MoodName } from '../world/contract';

export async function startHarness(q: URLSearchParams, canvas: HTMLCanvasElement): Promise<void> {
  const num = (k: string, d: number) => Number(q.get(k) ?? d),
    rng = new SeededRandom(num('seed', 42)),
    players = num('players', 5);
  const { territories, adjacency } = generateMap(
    num('lands', 28),
    rng,
    q.get('hex') ? 'hex' : 'square',
    (q.get('shape') ?? 'rectangle') as MapShape,
  );
  assignTerritories(territories, players, rng);
  territories.forEach((t) => {
    t.dice = 1 + rng.nextInt(0, 7);
  });
  if (q.get('powers'))
    (['shield', 'charge', 'fortify', 'reinforce'] as const).forEach((p, i) => {
      territories[(i * 7 + 3) % territories.length].powerUp = p;
    });
  const scene = q.get('backdrop') as BackdropName | null;
  if (scene) {
    const w = new World(canvas, null, { reflections: q.get('reflect') !== '0', calm: q.has('calm') });
    w.backdrop(scene, num('player', 0));
    if (q.get('mood')) w.backdrops.setMood(q.get('mood') as MoodName);
    Object.assign(window, { __dw: { world: w } });
    return;
  }
  const state = createInitialGameState(
    territories,
    Array.from({ length: players }, (_, i) => createPlayer(i, `P${i}`, i === 0, PLAYER_COLORS[i])),
    adjacency,
  );
  const world = new World(canvas, null, { reflections: q.get('reflect') !== '0' });
  const visible = q.get('fog')
    ? new Set(
        territories
          .filter((t) => t.owner === 0 || t.neighbors.some((n) => territories[n].owner === 0))
          .map((t) => t.id),
      )
    : undefined;
  world.setLook(q.get('look') === 'diorama' ? 'diorama' : 'map');
  await world.open(state, {
    onHover: (id) => focus(id),
    onPick: (id) => {
      state.selectedTerritoryId = state.territories[id].owner === 0 ? id : null;
      focus(id);
    },
    onBattleBeat: (b) => console.debug('beat', JSON.stringify(b).slice(0, 80)),
  });
  world.sync(state, visible, true);
  world.atmosphere.setMood((q.get('mood') ?? 'day') as MoodName, 0);
  const focus = (hoverId: number | null) =>
    world.setFocus({
      selectedId: state.selectedTerritoryId,
      targets:
        state.selectedTerritoryId === null ? [] : getValidTargets(state.selectedTerritoryId, state).map((t) => t.id),
      attackable: [],
      hoverId,
      fortifyFrom: null,
      allied: [],
    });
  if (q.get('select')) {
    state.selectedTerritoryId = num('select', 0);
    focus(null);
  }
  const v = q.get('view')?.split(',').map(Number);
  if (v)
    world.stage.rig.cut({
      x: v[0],
      z: v[1],
      height: v[2],
      yaw: v[3] === undefined ? undefined : (v[3] * Math.PI) / 180,
      pitch: v[4] === undefined ? undefined : (v[4] * Math.PI) / 180,
    });
  const roll = (n: number) => Array.from({ length: n }, () => rng.nextInt(1, 6)),
    sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  Object.assign(window, {
    __dw: {
      world,
      state,
      sync: () => world.sync(state, visible),
      mood: (m: MoodName, s = 0) => world.atmosphere.setMood(m, s),
      conquer: (id: number, p: number) => {
        territories[id].owner = p;
        world.sync(state, visible);
      },
      battle: async (from?: number, to?: number, won?: boolean, speed = 1) => {
        const a =
            territories[
              from ??
                territories.find(
                  (t) => t.owner === 0 && t.dice > 3 && t.neighbors.some((n) => territories[n].owner !== 0),
                )!.id
            ],
          d = territories[to ?? a.neighbors.find((n) => territories[n].owner !== a.owner)!];
        let x = roll(a.dice),
          y = roll(d.dice);
        for (let i = 0; i < 400 && won !== undefined && sum(x) > sum(y) !== won; i++) {
          x = roll(a.dice);
          y = roll(d.dice);
        }
        const w = sum(x) > sum(y);
        await world.battle(
          {
            attackerId: a.id,
            defenderId: d.id,
            attackerDice: x,
            defenderDice: y,
            attackerTotal: sum(x),
            defenderTotal: sum(y),
            attackerWon: w,
            conquered: w,
            attackerPlayerIndex: a.owner,
            defenderPlayerIndex: d.owner,
          },
          { speed, spotlight: true, attackerColor: PLAYER_COLORS[a.owner], defenderColor: PLAYER_COLORS[d.owner] },
        );
        if (w) {
          d.owner = a.owner;
          d.dice = a.dice - 1;
        }
        a.dice = 1;
        world.sync(state, visible);
        return { from: a.id, to: d.id, won: w };
      },
    },
  });
  Object.assign(
    (window as unknown as { __dw: object }).__dw,
    fightTools(world, state, () => world.sync(state, visible)),
  );
}
