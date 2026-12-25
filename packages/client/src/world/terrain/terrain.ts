import * as THREE from 'three';
import type { BoardContext, WorldPart, BoardFocus, TerritoryView, Tick } from '../contract';
import type { WorldLayout } from '../core/layout';
import { Banners } from './banners';
import { BIOMES } from './biomes';
import { buildGround, disposeGround } from './ground';
import { landOf } from './land';
import { Conquest, Life } from './life';
import { Mills } from './mills';
import { DIM } from './objectShader';
import { planLand } from './plan';
import { rngOf } from './random';
import { Realm } from './realm';
import { buildRims } from './rims';
import { buildThings, Village } from './things';
import { Veil } from './veil';

/** Height of the walkable ground. Flat around the seats, below zero in the sea. */
export function makeHeight(layout: WorldLayout): (x: number, z: number) => number {
  return landOf(layout).heightAt;
}

const MAX_LANDS = 128;

/** Land, cliffs, plants and settlements, the colours of the rulers on them, and the clouds over what nobody may see. */
export class Terrain implements WorldPart {
  private readonly realm: Realm;
  private readonly ground: THREE.Mesh;
  private readonly things: THREE.Mesh;
  private readonly rims: THREE.Mesh;
  private readonly lands: THREE.DataTexture;
  private readonly village: Village;
  private readonly banners: Banners;
  private readonly mills: Mills;
  private readonly veil: Veil;
  private readonly life: Life;
  private readonly conquest: Conquest;
  private owners: number[] = [];
  private dimmed = false;

  constructor(ctx: BoardContext) {
    const { layout, field, stage } = ctx,
      land = landOf(layout),
      plan = planLand(land),
      data = new Float32Array(MAX_LANDS * 4);
    layout.seats.forEach((s, id) => data.set([BIOMES.indexOf(land.biomes[id]), 0, s.x, s.z], id * 4));
    this.lands = new THREE.DataTexture(data, MAX_LANDS, 1, THREE.RGBAFormat, THREE.FloatType);
    this.lands.needsUpdate = true;
    this.realm = new Realm(layout);
    this.ground = stage.add(buildGround(land, field, this.realm, { value: this.lands }, DIM));
    this.things = stage.add(buildThings(plan, field));
    this.village = new Village(plan.houses, layout.count, field);
    stage.add(this.village.group);
    this.banners = new Banners(plan.standards, field);
    stage.add(this.banners.mesh, { mirror: false });
    this.mills = new Mills(plan.things, field);
    stage.add(this.mills.mesh, { mirror: false });
    this.veil = new Veil(layout, land.heightAt, field);
    stage.add(this.veil.mesh, { shadow: false, mirror: false });
    this.rims = buildRims(layout, land.heightAt, field);
    stage.glow.add(this.rims);
    this.life = new Life(stage, plan, this.village, land);
    const rng = rngOf(layout.seed),
      spots = (id: number, n: number) => {
        const s = layout.seats[id],
          out: { x: number; y: number; z: number }[] = [];
        for (let i = 0; i < n * 12 && out.length < n; i++) {
          const x = s.x + (rng() - 0.5) * 7,
            z = s.z + (rng() - 0.5) * 7;
          if (layout.territoryAt(x, z) === id) out.push({ x, y: land.heightAt(x, z), z });
        }
        return out;
      };
    this.conquest = new Conquest(stage, plan, (id) => field.waveFront(id), spots);
  }

  /** Call after the field knows the new owners: it says where a conquest starts. */
  sync(views: readonly TerritoryView[], instant: boolean): void {
    this.realm.sync(views, instant);
    this.veil.sync(views);
    this.life.sync(views);
    views.forEach((v, id) => {
      this.village.garrison[id] = v.visible ? v.dice : 0;
      if (!instant && v.visible && this.owners[id] !== undefined && this.owners[id] !== v.owner)
        this.conquest.begin(id, v.owner);
    });
    if (instant) this.village.update(Infinity);
    this.owners = views.map((v) => v.owner);
  }
  /** Hover, selection and targets come from the field. Here only: with a land chosen, the rest of the map steps back. */
  setFocus(f: BoardFocus): void {
    this.dimmed = f.selectedId !== null || f.fortifyFrom !== null;
  }
  update(tick: Tick): void {
    DIM.value += ((this.dimmed ? 1 : 0) - DIM.value) * Math.min(1, tick.dt * 9);
    this.realm.update(tick.dt);
    this.village.update(tick.dt);
    this.mills.update(tick.dt);
    this.veil.update(tick.dt);
    this.life.update(tick);
    this.conquest.update();
  }

  dispose(): void {
    DIM.value = 0;
    disposeGround(this.ground);
    this.ground.removeFromParent();
    for (const m of [this.things, this.rims]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.removeFromParent();
    }
    for (const p of [this.village, this.banners, this.mills, this.veil]) p.dispose();
    this.lands.dispose();
    this.realm.dispose();
  }
}
