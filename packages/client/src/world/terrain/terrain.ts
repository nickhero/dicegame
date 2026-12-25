import * as THREE from 'three';
import type { BoardContext, BoardFocus, TerritoryView, Tick, WorldPart } from '../contract';
import type { WorldLayout } from '../core/layout';
import { Conquest } from './conquest';
import { Ground } from './ground';
import { Groves } from './groves';
import { landOf } from './land';
import { DIM } from './objectShader';
import { rngOf } from './random';
import { buildRims } from './rims';
import { Veil } from './veil';

/** Height of the walkable ground: flat on every land, below zero in the sea. */
export const makeHeight = (layout: WorldLayout): ((x: number, z: number) => number) => landOf(layout).heightAt;

/** The lands as tables in the sea, a grove on each, and the clouds over what nobody may see. */
export class Terrain implements WorldPart {
  private readonly ground: Ground;
  private readonly groves: Groves;
  private readonly rims: THREE.Mesh;
  private readonly veil: Veil;
  private readonly conquest: Conquest;
  private owners: number[] = [];
  private dimmed = false;

  constructor(ctx: BoardContext) {
    const { layout, field, stage } = ctx,
      land = landOf(layout);
    this.ground = new Ground(land, field);
    stage.add(this.ground.mesh);
    this.groves = new Groves(land, field);
    stage.add(this.groves.group);
    this.veil = new Veil(layout, land.heightAt, field);
    stage.add(this.veil.mesh, { shadow: false, mirror: false });
    this.rims = buildRims(land, field);
    stage.glow.add(this.rims);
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
    this.conquest = new Conquest(stage, (id) => field.waveFront(id), spots);
  }

  /** Call after the field knows the new owners: it says where a conquest starts. */
  sync(views: readonly TerritoryView[], instant: boolean): void {
    this.veil.sync(views);
    if (!instant)
      views.forEach((v, id) => {
        if (v.visible && this.owners[id] !== undefined && this.owners[id] !== v.owner) this.conquest.begin(id, v.owner);
      });
    this.owners = views.map((v) => v.owner);
  }
  /** Hover, selection and targets come from the field. Here only: with a land chosen, the rest of the map steps back. */
  setFocus(f: BoardFocus): void {
    this.dimmed = f.selectedId !== null || f.fortifyFrom !== null;
  }
  update({ dt }: Tick): void {
    DIM.value += ((this.dimmed ? 1 : 0) - DIM.value) * Math.min(1, dt * 9);
    this.veil.update(dt);
    this.conquest.update();
  }

  dispose(): void {
    DIM.value = 0;
    this.rims.geometry.dispose();
    (this.rims.material as THREE.Material).dispose();
    this.rims.removeFromParent();
    for (const p of [this.ground, this.groves, this.veil]) p.dispose();
  }
}
