/**
 * More for the test bench, on `__dw`:
 *   fight({ from, to, won, speed, spotlight })   a battle with charge and shield counted like in the rules
 *   film([0, 100, 200], { cols, zoom, x, y })     stops the clock, steps to each moment (ms of world time) and lays the pictures side by side
 *                                                 over the page; zoom = 2 cuts out the middle half, x and y (0..1) move the middle
 */
import { PLAYER_COLORS, type GameState } from '@dicewars/shared';
import type { World } from '../world/world';

export interface FightWish {
  from?: number;
  to?: number;
  won?: boolean;
  speed?: number;
  spotlight?: boolean;
}

export function fightTools(world: World, state: GameState, sync: () => void) {
  const t = state.territories,
    roll = (n: number) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6)),
    sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  return {
    fight: async ({ from, to, won, speed = 1, spotlight = true }: FightWish = {}) => {
      const a = t[from ?? t.find((x) => x.owner === 0 && x.dice > 3 && x.neighbors.some((n) => t[n].owner !== 0))!.id],
        d = t[to ?? a.neighbors.find((n) => t[n].owner !== a.owner)!];
      const more = a.powerUp === 'charge' ? 2 : 0,
        plus = d.powerUp === 'shield' ? 3 : 0;
      let x: number[] = [],
        y: number[] = [];
      for (let i = 0; i < 600 && (i === 0 || (won !== undefined && sum(x) > sum(y) + plus !== won)); i++) {
        x = roll(a.dice + more);
        y = roll(d.dice);
      }
      const w = sum(x) > sum(y) + plus,
        owners = [a.owner, d.owner];
      if (more) a.powerUp = undefined;
      if (plus) d.powerUp = undefined;
      await world.battle(
        {
          attackerId: a.id,
          defenderId: d.id,
          attackerDice: x,
          defenderDice: y,
          attackerTotal: sum(x),
          defenderTotal: sum(y) + plus,
          attackerWon: w,
          conquered: w,
          attackerPlayerIndex: owners[0],
          defenderPlayerIndex: owners[1],
        },
        { speed, spotlight, attackerColor: PLAYER_COLORS[owners[0]], defenderColor: PLAYER_COLORS[owners[1]] },
      );
      if (w) {
        d.owner = a.owner;
        d.dice = a.dice - 1;
      }
      a.dice = 1;
      sync();
      return { from: a.id, to: d.id, won: w };
    },
    film: async (times: number[], { cols = 4, zoom = 1, x = 0.5, y = 0.5 } = {}) => {
      const s = world.stage,
        c = s.canvas;
      s.manual = true;
      const w = c.width / zoom,
        h = c.height / zoom,
        cw = Math.floor(innerWidth / cols),
        ch = Math.round((cw * h) / w);
      const sheet = document.createElement('canvas');
      sheet.width = cw * cols;
      sheet.height = ch * Math.ceil(times.length / cols);
      sheet.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000';
      const g = sheet.getContext('2d')!;
      let now = 0;
      for (const [i, at] of times.entries()) {
        while (now < at - 1) {
          s.step(1 / 60);
          now += 1000 / 60;
          await Promise.resolve();
        }
        s.step(0);
        g.drawImage(
          c,
          c.width * x - w / 2,
          c.height * y - h / 2,
          w,
          h,
          (i % cols) * cw,
          Math.floor(i / cols) * ch,
          cw,
          ch,
        );
        g.fillStyle = '#fff';
        g.fillText(`${at}`, (i % cols) * cw + 4, Math.floor(i / cols) * ch + 12);
      }
      document.body.append(sheet);
    },
  };
}
