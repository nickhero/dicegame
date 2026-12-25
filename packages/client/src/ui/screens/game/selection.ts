import {
  canAttackFrom,
  getAttackableTerritories,
  getValidTargets,
  isValidAttack,
  MAX_DICE_PER_TERRITORY,
  wouldBreakAlliance,
  type GameState,
} from '@dicewars/shared';
import type { BoardFocus } from '../../../world/contract';
import { alliedLands } from '../../hud/roster';

/** What a click on a territory means. `text` goes into the status line. */
export type Pick =
  | { type: 'refused'; text: string }
  | { type: 'selected'; id: number; text: string }
  | { type: 'cleared'; text: string }
  /** The land holds something that can be used: ask what to do. */
  | { type: 'powerUp'; id: number; canAttack: boolean }
  /** First tap of two on a touch screen: show the odds. */
  | { type: 'preview'; id: number; text: string }
  | { type: 'attack'; from: number; to: number }
  | { type: 'betray'; from: number; to: number; ally: number }
  | { type: 'fortify'; from: number; to: number };

export const PICK_TEXT = {
  start: 'Select a territory to attack from',
  target: 'Select an enemy territory to attack',
  cancelled: 'Selection cancelled. Pick a territory to attack from.',
  attackCancelled: 'Attack cancelled. Pick a territory to attack from.',
  notYours: "That's not your territory!",
  cannot: "Can't attack from there (need >1 die and an enemy neighbor)",
  invalid: 'Invalid target! Must be an adjacent enemy territory.',
  fortify: 'Select an adjacent territory to move dice to',
  noFortify: 'Dice can only move to your own land next door that has room for them',
  tapAgain: 'Tap again to attack',
} as const;

/** From where to where: what the player has chosen so far. Knows the rules, but no picture and no controller. */
export class Selection {
  selected: number | null = null;
  fortifyFrom: number | null = null;
  private preview: number | null = null;

  get open(): boolean {
    return this.selected !== null || this.fortifyFrom !== null;
  }

  pick(id: number, state: GameState, touch = false): Pick {
    if (this.fortifyFrom !== null) return this.pickFortify(id, state);
    return this.selected === null ? this.pickAttacker(id, state) : this.pickTarget(this.selected, id, state, touch);
  }

  private pickAttacker(id: number, state: GameState): Pick {
    const t = state.territories[id];
    if (t.owner !== state.currentPlayerIndex) return { type: 'refused', text: PICK_TEXT.notYours };
    if (t.powerUp === 'reinforce' || t.powerUp === 'fortify')
      return { type: 'powerUp', id, canAttack: canAttackFrom(id, state) };
    if (!canAttackFrom(id, state)) return { type: 'refused', text: PICK_TEXT.cannot };
    return this.attackFrom(id);
  }

  private pickTarget(from: number, id: number, state: GameState, touch: boolean): Pick {
    if (id === from) {
      this.reset();
      return { type: 'cleared', text: PICK_TEXT.attackCancelled };
    }
    const owner = state.territories[id].owner;
    if (owner === state.currentPlayerIndex) {
      if (canAttackFrom(id, state)) return this.attackFrom(id);
      this.reset();
      return { type: 'cleared', text: PICK_TEXT.cancelled };
    }
    if (!isValidAttack(from, id, state)) return { type: 'refused', text: PICK_TEXT.invalid };
    if (touch && this.preview !== id) {
      this.preview = id;
      return { type: 'preview', id, text: PICK_TEXT.tapAgain };
    }
    if (state.allianceState && wouldBreakAlliance(state.allianceState, state.currentPlayerIndex, owner))
      return { type: 'betray', from, to: id, ally: owner };
    return { type: 'attack', from, to: id };
  }

  private pickFortify(id: number, state: GameState): Pick {
    const from = this.fortifyFrom!;
    if (id === from) {
      this.reset();
      return { type: 'cleared', text: PICK_TEXT.start };
    }
    if (!this.receivers(state).includes(id)) return { type: 'refused', text: PICK_TEXT.noFortify };
    this.reset();
    return { type: 'fortify', from, to: id };
  }

  /** Starts an attack from this land, also when it was asked first what to do with it. */
  attackFrom(id: number): Pick {
    this.reset();
    this.selected = id;
    return { type: 'selected', id, text: PICK_TEXT.target };
  }
  startFortify(id: number): string {
    this.reset();
    this.fortifyFrom = id;
    return PICK_TEXT.fortify;
  }
  /** One step back. Null when nothing was chosen. */
  cancel(): string | null {
    if (!this.open) return null;
    const text = this.fortifyFrom !== null ? PICK_TEXT.start : PICK_TEXT.cancelled;
    this.reset();
    return text;
  }
  reset(): void {
    this.selected = this.fortifyFrom = this.preview = null;
  }

  targets(state: GameState): number[] {
    return this.selected === null ? [] : getValidTargets(this.selected, state).map((t) => t.id);
  }
  private receivers(state: GameState): number[] {
    const from = state.territories[this.fortifyFrom!];
    return from.dice < 2
      ? []
      : from.neighbors.filter(
          (n) => state.territories[n].owner === from.owner && state.territories[n].dice < MAX_DICE_PER_TERRITORY,
        );
  }

  /** What the board has to point out. `acting` false: not this player's moment, only the pointer shows. */
  focus(state: GameState, hoverId: number | null, acting: boolean): BoardFocus {
    if (!acting) return { selectedId: null, targets: [], attackable: [], hoverId, fortifyFrom: null, allied: [] };
    return {
      selectedId: this.selected,
      fortifyFrom: this.fortifyFrom,
      hoverId,
      targets: this.fortifyFrom !== null ? this.receivers(state) : this.targets(state),
      attackable: this.open ? [] : getAttackableTerritories(state).map((t) => t.id),
      allied: alliedLands(state, state.currentPlayerIndex),
    };
  }
}
