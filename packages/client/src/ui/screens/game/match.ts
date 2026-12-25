import { SPEED_CONFIGS, type GameState, type SpeedMode } from '@dicewars/shared';
import type { App } from '../../../app/app';
import type { Routes } from '../../../app/routes';
import type { Screen } from '../../../app/screen';
import type { GameControllerEvents, IGameController } from '../../../controllers/GameController';
import { askBetrayal, askExit, askProposal, askRestart, askSurrender } from '../../hud/dialogs';
import { Hud } from '../../hud/hud';
import { landCard } from '../../hud/landCard';
import { weakMark } from '../../hud/marks';
import { oddsChip } from '../../hud/oddsView';
import { powerMenu } from '../../hud/powerMenu';
import { realmOf } from '../../hud/roster';
import { openHelp } from '../../help';
import { closeAllDialogs, cue, isDialogOpen, toast } from '../../kit';
import { landNames } from '../../names';
import { openSettings } from '../../settings';
import { Chronicle, chatLine, LINE_COLOR } from './chronicle';
import { TurnClock } from './clock';
import { connectionLine, errorToast, MatchControl } from './control';
import { MatchFlow, type Fighters } from './flow';
import { commandFor, type Command } from './keys';
import { firstLand, landTowards, landWords, type Direction } from './pointer';
import { oddsOf } from './odds';
import { weakLands } from './picture';
import { ProposalDesk } from './proposals';
import { isMyTurn, isOver, type Seat } from './rules';
import { tensionOf } from './tension';

export interface MatchSetup {
  state: GameState;
  seat: Seat;
  fog: boolean;
  speed: SpeedMode;
  undoEnabled: boolean;
  seed?: number;
  /** Makes the controller that reports to these events. */
  connect(events: GameControllerEvents): IGameController;
  /** The board stands and the camera has arrived. */
  ready?(): void;
  /** Closes the books of a decided match. Called once, before the finale: what comes after it can no longer lose the match. */
  outcome(state: GameState, winner: number | null, stats?: Record<string, unknown>): Routes['gameOver'];
  /** Shows the result: after the last picture, or as soon as the player has seen enough. */
  over(result: Routes['gameOver']): void;
  leave(): void;
  restart?(): void;
}

const SPEEDS: readonly SpeedMode[] = ['normal', 'fast', 'instant'];
/** Rest in ms after a fight or a new turn before Space may end the turn. */
const CALM = 700;
/** How long the banner of a fight stays, in ms: over the pause until the next one when others fight. */
const VERDICT = 450,
  SERIES = 1500;

/** A running match on the screen: ties the flow of pictures, the orders of the player and the interface together. */
export class Match implements Screen {
  readonly el: HTMLElement;
  readonly hud: Hud;
  readonly flow: MatchFlow;
  readonly control: MatchControl;
  readonly clock = new TurnClock();
  readonly offline = new Set<number>();
  private readonly names: string[];
  private readonly chronicle: Chronicle;
  private readonly desk: ProposalDesk;
  private readonly off: (() => void)[] = [];
  private controller: IGameController;
  private considering = false;
  private touch = false;
  /** The land was reached with the arrow keys, not with the pointer. */
  private keyed = false;
  private calmAt = 0;
  private card = '';
  private hideBanner = 0;
  private gone = false;
  private result: Routes['gameOver'] | null = null;
  private closed = false;

  constructor(
    private readonly app: App,
    private readonly o: MatchSetup,
  ) {
    const { state, seat } = o,
      { world } = app;
    this.names = landNames(state.territories);
    this.hud = new Hud({
      tools: {
        pause: () => this.control.togglePause(),
        speed: () => this.control.setSpeed(SPEEDS[(SPEEDS.indexOf(this.flow.speed) + 1) % 3]),
        mute: () => this.mute(),
        look: () => this.look(),
        help: () => this.help(),
        settings: () => openSettings(app),
        restart: () => void this.restart(),
        surrender: () => void this.surrender(),
        exit: () => void this.exit(),
      },
      undo: () => void this.control.undo(),
      endTurn: () => void this.control.endTurn(),
      consider: (on) => {
        this.considering = on;
        this.draw();
      },
      propose: (p) => void this.control.propose(p),
      chat: seat.online ? (text) => this.control.chat(text) : undefined,
      screenPos: (id) => world.screenPos(id),
      insets: (i) => world.setInsets(i),
      board: world,
      players: state.players.length,
      seed: o.seed,
    });
    this.el = this.hud.el;
    this.chronicle = new Chronicle(
      this.names,
      (text, color) => this.hud.chronicle.add(text, color),
      (id) => this.flow.sees(id),
    );
    this.flow = new MatchFlow(
      state,
      seat,
      {
        board: world,
        chronicle: this.chronicle,
        cinematic: () => app.settings.get().cinematic,
        shown: (s) => {
          this.app.audio.setTension(tensionOf(s, seat.player));
          this.desk.review();
          this.draw();
        },
        turnBegan: (s, mine) => this.turnBegan(s, mine),
        battleBegan: (f) => this.battleBegan(f),
        battleEnded: () => this.battleEnded(),
        playerFell: (s, player) => this.fell(s, player),
        pactsChanged: (formed) => {
          if (formed) cue('alliance.formed');
        },
        decided: (s, winner, stats) => {
          this.result = o.outcome(s, winner, stats);
          this.control.selection.reset();
          this.rest();
        },
        over: () => this.finish(),
      },
      { fog: o.fog, speed: o.speed },
    );
    this.desk = new ProposalDesk({
      ask: (p) => {
        cue('alliance.offer');
        return askProposal(p, this.flow.shownState.players[p.fromPlayer]?.name ?? 'Player');
      },
      isOpen: (p) => this.control.isOpen(p),
      answer: (p, yes) => this.control.answer(p, yes),
      hold: (on) => this.control.hold(on),
      occupied: isDialogOpen,
    });
    this.controller = o.connect(this.events());
    this.control = new MatchControl(this.controller, this.flow, seat, {
      toast,
      cue,
      status: (text) => this.hud.status.set(text),
      changed: () => this.draw(),
      closeMenu: () => this.hud.marks.closeMenu(),
      askBetrayal,
      powerUpMenu: (id, canAttack) => this.openMenu(id, canAttack),
      powerUpUsed: (type, id, from) => world.powerUpUsed(type, id, from),
    });
  }

  /** What the controllers report. */
  events(): GameControllerEvents {
    const live = () => this.controller.getState(),
      { flow, chronicle } = this;
    return {
      onStateUpdate: (s) => flow.state(s),
      onBattleResult: (b) => flow.battle(b, live()),
      onTurnChanged: (t) => {
        flow.turnChanged(t);
        this.control.breathe();
      },
      onGameOver: (winner, stats) => flow.over(live(), winner, stats),
      onEventLog: (text, color = 0xcccccc) => flow.line({ text, color }, true),
      onAIAction: (a) => flow.action(a),
      onInstantBatch: (b) => flow.batch(b),
      onToast: (text, kind) => toast(text, kind),
      onAllianceProposal: (p) => this.desk.offer(p),
      onError: (e) => {
        const t = errorToast(e);
        toast(t.text, t.kind);
      },
      onPlayerDisconnected: (player, seconds) => {
        this.offline.add(player);
        chronicle.add(connectionLine(this.nameOf(player), seconds));
        cue('player.left');
        this.draw();
      },
      onPlayerReconnected: (player) => {
        this.offline.delete(player);
        if (player === this.o.seat.player) return;
        chronicle.add(connectionLine(this.nameOf(player)));
        cue('player.joined');
        this.draw();
      },
      onChat: (c) => {
        chronicle.add(chatLine(c));
        if (c.playerIndex !== this.o.seat.player) cue('ui.chat');
      },
    };
  }
  /** After a lost connection: a new controller, the same match. */
  resume(make: (events: GameControllerEvents) => IGameController): void {
    this.controller.destroy();
    this.controller = make(this.events());
    this.control.replace(this.controller);
    this.flow.state(this.controller.getState());
    this.decided();
  }
  /** Is the match over? Also when the news of it got lost with the connection, or when its last fight is still to be seen. */
  private decided(): boolean {
    const s = this.controller.getState();
    if (isOver(s)) this.flow.over(s, s.winner);
    return this.result !== null;
  }
  private finish(): void {
    if (this.gone || this.closed || !this.result) return;
    this.closed = true;
    this.o.over(this.result);
  }
  private nameOf(player: number): string {
    return this.flow.shownState.players[player]?.name ?? 'Player';
  }

  // ─── Screen ─────────────────────────────────────────────────────────

  async enter(): Promise<void> {
    const {
        app,
        flow,
        o: { seat },
      } = this,
      seen = (e: PointerEvent) => {
        this.touch = e.pointerType === 'touch';
      };
    addEventListener('pointerdown', seen, true);
    this.off.push(
      () => removeEventListener('pointerdown', seen, true),
      app.settings.on(() => this.draw()),
    );
    this.hud.attach();
    app.audio.setScene('board');
    await app.world.open(
      flow.shownState,
      {
        onHover: (id) => {
          this.keyed = false;
          if (id !== null || !this.touch) this.control.hover(id);
        },
        onPick: (id) => {
          if (this.touch) this.control.hover(id);
          this.control.pick(id, this.touch);
        },
        onCancel: () => {
          if (!this.control.cancel()) this.control.skip();
          if (this.touch) this.control.hover(null);
        },
        onBattleBeat: (b) => this.hud.battle.onBeat(b),
        onTray: (at) => this.hud.tray(at),
        onMood: (m) => this.hud.banner.setMood(m),
      },
      flow.visible(),
    );
    if (seat.online) this.chronicle.add({ text: '🌐 Online game started', color: LINE_COLOR.good });
    flow.begin();
    this.rest();
    if (seat.online) {
      const t = setInterval(() => this.tick(), 250);
      this.off.push(() => clearInterval(t));
    }
    await app.world.arrive(this.ownLands(flow.shownState));
    if (this.gone || this.decided()) return;
    const s = flow.shownState;
    this.turnBegan(s, isMyTurn(s, seat));
    this.o.ready?.();
  }

  leave(): void {
    this.gone = true;
    this.off.forEach((f) => f());
    clearTimeout(this.hideBanner);
    this.desk.clear();
    this.flow.stop();
    this.controller.destroy();
    this.hud.remove();
    closeAllDialogs();
    this.app.audio.setTension(0);
  }

  key(e: KeyboardEvent): boolean {
    const {
      control,
      flow,
      o: { seat, undoEnabled },
    } = this;
    // a button that was reached with the Tab key wants these for itself
    if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLElement && e.target.closest('button'))
      return false;
    const command = commandFor(e, {
      online: seat.online,
      spectator: seat.spectator,
      battle: flow.fighting,
      choosing: control.selection.open,
      menu: this.hud.marks.menuOpen,
      acting: control.acting,
      undoEnabled,
      pointing: this.keyed && control.hoverId !== null,
      calm: performance.now() > this.calmAt,
    });
    if (!command) return false;
    this.obey(command);
    return true;
  }
  private help(): void {
    const { seat, undoEnabled } = this.o;
    openHelp({ undo: undoEnabled, online: seat.online, spectator: seat.spectator });
  }
  private obey(c: Command): void {
    const { control } = this;
    switch (c) {
      case 'skip':
        control.skip();
        break;
      case 'left':
      case 'right':
      case 'up':
      case 'down':
        this.point(c);
        break;
      case 'choose':
        if (control.hoverId !== null) control.pick(control.hoverId);
        this.tell();
        break;
      case 'chat':
        this.hud.chronicle.chat?.open();
        break;
      case 'cancel':
      case 'closeMenu':
        control.cancel();
        break;
      case 'exit':
        void this.exit();
        break;
      case 'help':
        this.help();
        break;
      case 'normal':
      case 'fast':
      case 'instant':
        control.setSpeed(c);
        break;
      case 'pause':
        control.togglePause();
        this.rest();
        break;
      case 'mute':
        this.mute();
        break;
      case 'look':
        this.look();
        break;
      case 'nearer':
        this.app.world.zoomBy(1.35);
        break;
      case 'farther':
        this.app.world.zoomBy(1 / 1.35);
        break;
      case 'whole':
        this.app.world.toggleWhole();
        break;
      case 'restart':
        void this.restart();
        break;
      case 'surrender':
        void this.surrender();
        break;
      case 'undo':
        void control.undo();
        break;
      case 'endTurn':
        void control.endTurn();
        break;
      case 'chronicle':
        cue('ui.toggle');
        this.hud.chronicle.toggle();
        break;
    }
  }

  /** One land further. While an attack or a move is being aimed only the lands count that can be its goal. */
  private point(dir: Direction): void {
    const { control, flow } = this,
      { selection } = control,
      s = control.state,
      aim = selection.focus(s, null, control.acting),
      chosen = selection.selected ?? selection.fortifyFrom,
      at = control.hoverId;
    const lands = chosen === null ? s.territories.map((t) => t.id) : [chosen, ...aim.targets],
      from = at !== null && lands.includes(at) ? at : chosen;
    if (!flow.fighting) {
      this.keyed = true;
      // a button that still has the focus would get the Enter that is meant for the land
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && this.el.contains(focused)) focused.blur();
      control.hover(
        from === null
          ? firstLand(s, this.o.seat.player, aim.attackable)
          : landTowards(dir, from, lands, (id) => this.app.world.screenPos(id)),
      );
      if (control.hoverId !== null) this.app.world.reveal([control.hoverId]);
      this.tell();
    }
  }
  /** Says the land the arrow keys point at. */
  private tell(): void {
    const {
        control,
        flow,
        o: { seat },
      } = this,
      id = control.hoverId;
    if (id === null || !this.keyed) return;
    const s = control.acting ? control.state : flow.shownState,
      from = control.selection.selected,
      seen = flow.visible(s),
      aim = control.selection.focus(s, id, control.acting);
    this.hud.spoken.textContent = landWords({
      state: s,
      id,
      name: this.names[id],
      visible: !seen || seen.has(id),
      player: seat.player,
      odds: from !== null && aim.targets.includes(id) ? oddsOf(s, from, id) : undefined,
      ready: aim.attackable.includes(id),
    });
  }

  /** The lands of the player at this computer; none for a spectator. */
  private ownLands(s: GameState): number[] {
    const { player } = this.o.seat;
    return player === undefined ? [] : s.territories.filter((t) => t.owner === player).map((t) => t.id);
  }

  // ─── Moments ────────────────────────────────────────────────────────

  private turnBegan(s: GameState, mine: boolean): void {
    const { player } = this.o.seat;
    this.peace();
    if (this.o.seat.spectator) return;
    if (!mine) {
      if (this.flow.speed === 'normal') cue('turn.other');
      return;
    }
    this.calmAt = performance.now() + CALM;
    this.app.world.visit(this.ownLands(s));
    cue('turn.mine');
    this.hud.announcer.say({ title: 'Your Turn', sub: `Turn ${s.turnNumber}`, player: player ?? s.currentPlayerIndex });
  }

  private battleBegan(f: Fighters): void {
    const { hud } = this;
    clearTimeout(this.hideBanner);
    hud.fight(true, !f.spotlight);
    this.showCard(null);
    hud.announcer.clear();
    hud.chart.ping(...f.lands);
    hud.battle.begin(f.attacker, f.defender, { local: this.o.seat.player, small: !f.spotlight });
    hud.status.set(
      `${f.attacker.name} attacks ${f.defender.name}`,
      this.touch ? { key: 'Tap', text: 'skip' } : { key: this.o.seat.spectator ? 'Click' : 'Space', text: 'skip' },
    );
  }
  private battleEnded(): void {
    this.calmAt = performance.now() + CALM;
    clearTimeout(this.hideBanner);
    this.hideBanner = window.setTimeout(
      () => this.peace(),
      isMyTurn(this.flow.shownState, this.o.seat) ? VERDICT : SERIES * SPEED_CONFIGS[this.flow.speed].multiplier,
    );
  }
  /** The banner of the turn hangs again where the one of the fight was. */
  private peace(): void {
    clearTimeout(this.hideBanner);
    this.hud.fight(false);
    this.hud.battle.hide();
    this.rest();
  }
  private fell(s: GameState, player: number): void {
    const own = player === this.o.seat.player;
    this.hud.announcer.say({
      title: own ? 'Your realm has fallen' : `${s.players[player]?.name ?? 'A player'} has fallen`,
      player,
      small: true,
    });
  }
  private tick(): void {
    this.hud.banner.setClock(this.clock.left());
    this.drawRoster();
  }

  // ─── Questions ──────────────────────────────────────────────────────

  /** The computer players wait as long as the player thinks about a question. */
  private async whileHeld(question: () => Promise<boolean>): Promise<boolean> {
    const held = this.control.paused;
    this.control.hold(true);
    const yes = await question();
    if (!held && !this.gone) this.control.hold(false);
    return yes && !this.gone;
  }
  private async exit(): Promise<void> {
    const { seat } = this.o;
    if (!this.decided() && !seat.spectator && !(await this.whileHeld(() => askExit(seat.online)))) return;
    // a decided match, also one that ended behind the question, leads to its result
    if (this.decided()) this.finish();
    else this.o.leave();
  }
  private async restart(): Promise<void> {
    if (!this.o.restart || !(await this.whileHeld(askRestart))) return;
    this.decided();
    this.o.restart();
  }
  private async surrender(): Promise<void> {
    if (!this.control.acting) {
      toast('You can only surrender on your turn', 'info');
      return;
    }
    if (await askSurrender(this.o.seat.online)) await this.control.surrender();
  }
  private openMenu(id: number, canAttack: boolean): void {
    const { marks } = this.hud,
      type = this.flow.shownState.territories[id].powerUp as 'reinforce' | 'fortify';
    cue('ui.open');
    this.showCard(null);
    marks.openMenu(
      id,
      powerMenu({
        type,
        land: this.names[id],
        canAttack,
        onAttack: () => {
          marks.closeMenu();
          this.control.attackFrom(id);
        },
        onUse: () => {
          marks.closeMenu();
          if (type === 'fortify') this.control.startFortify(id);
          else void this.control.usePowerUp('reinforce', id);
        },
      }),
    );
  }
  private mute(): void {
    const { settings } = this.app;
    settings.set({ muted: !settings.get().muted });
  }

  private look(): void {
    const { settings } = this.app;
    cue('ui.toggle');
    settings.set({ look: settings.get().look === 'map' ? 'diorama' : 'map' });
  }

  // ─── Drawing ────────────────────────────────────────────────────────

  private rest(): void {
    if (this.flow.fighting) return;
    const { seat } = this.o;
    if (this.result) {
      this.hud.status.set(this.control.restStatus(), { key: this.touch ? 'Tap' : 'Esc', text: 'skip' });
      return;
    }
    if (seat.spectator && !seat.online)
      this.hud.status.set(this.control.paused ? 'Paused' : 'Spectating', {
        key: 'Space',
        text: this.control.paused ? 'resume' : 'pause',
      });
    else this.hud.status.set(this.control.restStatus());
  }

  private drawRoster(): void {
    const { seat } = this.o;
    this.hud.roster.update(this.flow.shownState, {
      localPlayer: seat.player,
      offline: this.offline,
      pactTurns: !seat.online,
    });
  }

  /** Everything that follows from the state, the selection and the pointer. */
  draw(): void {
    if (!this.control || this.gone) return;
    const {
        hud,
        control,
        flow,
        o: { seat, undoEnabled },
      } = this,
      s = flow.shownState,
      live = control.state,
      { acting, selection } = control,
      current = s.players[s.currentPlayerIndex],
      mine = isMyTurn(s, seat);
    const focus = selection.focus(live, control.hoverId, acting),
      weak = acting && seat.player !== undefined ? weakLands(live, seat.player) : [];
    this.app.world.setFocus(focus);
    const seen = flow.visible();
    hud.chart.update(s.territories.map((t) => (!seen || seen.has(t.id) ? t.owner : null)));
    this.drawRoster();
    hud.banner.update({ player: s.currentPlayerIndex, name: current?.name ?? '?', turn: s.turnNumber, mine });
    hud.actions.update({
      mine,
      acting,
      canUndo: undoEnabled && control.canUndo,
      spent: acting && !selection.open && focus.attackable.length === 0,
      weak: weak.length,
      gain: seat.player === undefined ? 0 : realmOf(s, seat.player).largest,
    });
    hud.tools.update({
      online: seat.online,
      spectator: seat.spectator,
      paused: control.paused,
      speed: flow.speed,
      muted: this.app.settings.get().muted,
      look: this.app.settings.get().look,
      canSurrender: seat.player === undefined || !s.players[seat.player]?.isAlive ? null : acting,
    });
    hud.marks.set(
      selection.selected !== null
        ? focus.targets.map((id) => {
            const o = oddsOf(live, selection.selected!, id);
            return { id, key: `odds${o.percent}`, make: () => oddsChip(o) };
          })
        : this.considering || (acting && !selection.open && !focus.attackable.length)
          ? weak.map((id) => ({ id, key: 'weak', make: weakMark }))
          : [],
    );
    this.showCard(control.hoverId);
  }

  /** What there is to say about a land stands in the rail, so that nothing covers the board. */
  private showCard(id: number | null): void {
    const {
        control,
        flow,
        hud,
        o: { seat },
      } = this,
      state = control.acting ? control.state : flow.shownState,
      from = control.selection.selected,
      land = id === null ? undefined : state.territories[id];
    if (id === null || !land || flow.fighting || hud.marks.menuOpen) {
      this.card = '';
      hud.about(null);
      return;
    }
    const odds =
        control.acting && from !== null && control.selection.targets(state).includes(id)
          ? oddsOf(state, from, id)
          : undefined,
      seen = flow.visible(state),
      visible = !seen || seen.has(id),
      key = JSON.stringify([id, land.owner, land.dice, land.powerUp, visible, odds]);
    if (key === this.card) return;
    this.card = key;
    hud.about(landCard({ state, id, name: this.names[id], visible, player: seat.player, odds }));
  }
}
