import * as THREE from 'three';
import { angleTo } from '../detthree';
import { t } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import type { Online } from '../net/online';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { CAPTURE_POINTS, GRAB_POINTS, RETURN_POINTS, TEAM_NAMES, type FlagEvent, type Flags } from './flags';
import { HOOK_RANGE } from './hook';
import type { Cabin } from './ports';

/**
 * Bots of Capture the Flag: one in FLAG_GUARDS of each side guards its base and hunts a thief
 * of its core, the others raid. They fly for a core at FLAG_RAID_SPEED (units/s, 120 m/s),
 * slow enough to turn for home, and home at FLAG_HOME_SPEED (220 m/s), close to the limit.
 */
export const FLAG_GUARDS = 3;
export const FLAG_RAID_SPEED = 2400;
export const FLAG_HOME_SPEED = 4400;
/** A carrier whose flight is more than this off the way home (rad, about 35°) eases off to FLAG_RAID_SPEED for the turn, so the core in tow does not whip around. */
export const FLAG_TOW_TURN = 0.6;
/** A raider swings out this far beyond the other side's base, and as far to one side, before it dives through the core (units, 200 m). */
export const FLAG_SWING = 4000;
/** What each event of Capture the Flag is worth to the ship that did it (each browser scores its own). */
export const FLAG_POINTS: Record<FlagEvent['kind'], number> = { grab: GRAB_POINTS, return: RETURN_POINTS, capture: CAPTURE_POINTS, drop: 0 };

/** Where a carrier bot heads, and the swing of a raid to one side of the core. */
const toAim = new THREE.Vector3();
const swing = new THREE.Vector3();

/** The captures of Capture the Flag, both sides named: Orange 2 : 1 Blue. */
export function flagScore(flags: Pick<Flags, 'captures'>) {
  const [orange, blue] = flags.captures;
  return `${t(TEAM_NAMES[0])} ${orange} : ${blue} ${t(TEAM_NAMES[1])}`;
}

/** Two rising beeps for a capture and a finish. */
export function fanfare(cabin: Pick<Cabin, 'beep'>) {
  cabin.beep(1320, 0.1, 0.18);
  cabin.beep(1760, 0.2, 0.18, 0.12);
}

/** The round as Capture the Flag reads it each time: the round replaces its ships, own ship and bots. */
export interface FlagWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly bots: readonly Bot[];
  readonly roundOver: boolean;
  readonly online: Pick<Online, 'isLead'> | null;
  /** The round as it stands, ranked (see RacePlay.standings). */
  standings(): readonly Ship[];
  /** The point of its own a bot steers by, kept for it (a raider's swing, a racer's aim, a part of the battleship). */
  botPoint(bot: Bot): THREE.Vector3;
}

/** What only the game does and shows of Capture the Flag: a ship printed at its base, the points' popup, the snapped cable, the capture's broadcast, the mode's plate. */
export interface FlagCues {
  /** Lets go of the cables of a ship whose clone is printed anew (see Game.dropCables). */
  dropCables(ship: Ship): void;
  /** Prints a ship this browser runs at its side's base (see Game.respawn). */
  respawn(ship: Ship): void;
  /** Points at a point of the world (see Hud.popup). */
  popup(point: THREE.Vector3, text: string): void;
  /** The own carrier's tow cable snapped (see HookPlay.snapCue). */
  snapped(): void;
  /** A capture by `ship`: the announcer calls it. */
  captured(ship: Ship): void;
  /** The own side captured: Nicole's chatter. */
  cheer(): void;
  /** The own pilot captured: the moment for the broadcast (see Broadcast.moment). */
  moment(): void;
  /** The mode's plate on the HUD and the waypoint where to fly (null: none). */
  plate(step: string, text: string, goal: THREE.Vector3 | null, label?: string): void;
}

/**
 * Capture the Flag as a round plays it: the lead's rules applied and the cores moved, the sides
 * taken, the events scored and told, what each bot does, and the mode's plate.
 */
export class FlagPlay {
  constructor(
    private readonly world: FlagWorld,
    private readonly cabin: Pick<Cabin, 'flash' | 'say' | 'beep'>,
    private readonly cues: FlagCues,
  ) {}

  /**
   * Capture the Flag as it runs: the lead browser (or a solo round) applies the rules, every
   * browser moves the cores, takes the sides and hears the events; a ship that gets its first
   * side is printed at its base.
   */
  play(flags: Flags, dt: number, now: number) {
    const world = this.world;
    const ships = world.standings();
    if (!world.roundOver && (!world.online || world.online.isLead)) flags.lead(ships, now);
    flags.update(dt, ships, now);
    for (const ship of world.ships) {
      const team = flags.teamOf(ship.id);
      // a side not known (yet: the lead's word comes a moment after its field) leaves the ship on the one it has
      if (team === ship.team || team < 0) continue;
      const fresh = ship.team < 0;
      ship.team = team;
      if (!fresh || !ship.alive) continue;
      // every browser sees the side given, and lets go of the cables on the clone printed anew
      this.cues.dropCables(ship);
      if (ship.owner === null) this.cues.respawn(ship);
    }
    for (const event of flags.takeEvents()) this.event(flags, event);
  }

  /** Something happened to a core: points for the own ship that did it (each browser scores its own), and word of it. */
  private event(flags: Flags, event: FlagEvent) {
    const world = this.world;
    const ship = event.ship ? (world.ships.find((s) => s.id === event.ship) ?? null) : null;
    if (ship && ship.owner === null) ship.score += FLAG_POINTS[event.kind];
    const me = world.me!;
    const ours = event.team === me.team;
    const named = { side: t(TEAM_NAMES[event.team]) };
    const who = ship === me ? t('You') : (ship?.name ?? t('Someone'));
    const now = world.time;
    if (ship === me && FLAG_POINTS[event.kind]) this.cues.popup(me.flight.position, `+${FLAG_POINTS[event.kind]}`);
    if (event.kind === 'grab') {
      const took = ours ? t('{who} took your core', { who }) : t('{who} took the {side} core', { who, ...named });
      this.cabin.flash(now, ship === me ? t('You have their core · bring it home') : took, 3);
      if (ship === me) this.cabin.say(COMPUTER.coreGrabbed, 'urgent');
      else if (ours) this.cabin.say(COMPUTER.coreTaken, 'urgent');
    } else if (event.kind === 'drop') {
      // a carrier still alive lost it because its tow cable snapped
      if (ship === me && me.alive) this.cues.snapped();
      else this.cabin.flash(now, ours ? t('Your core adrift') : t('{side} core adrift', named), 2);
    } else if (event.kind === 'return') {
      const home = ours ? t('Your core back home') : t('{side} core back home', named);
      this.cabin.flash(now, ship ? `${home} · ${who}` : home, 2);
    } else {
      const side = 1 - event.team;
      this.cabin.flash(now, t('{side} captures · {score}', { side: t(TEAM_NAMES[side]), score: flagScore(flags) }), 4);
      if (ship) this.cues.captured(ship);
      if (side === me.team) this.cues.cheer();
      else this.cabin.say(COMPUTER.theyCaptured, 'urgent');
      if (ship === me) this.cues.moment();
      fanfare(this.cabin);
    }
  }

  /**
   * What a bot of Capture the Flag does: with the other side's core in tow it flies home, through
   * the middle of its base's ring and on until the core on its cable is through (see
   * Flags.homeRun); its
   * own core adrift it fetches; every other bot goes for the other side's core, the rest guard
   * the base or escort a carrier of their own. A thief of the own core is hunted by the guards.
   */
  role(bot: Bot, flags: Flags) {
    const ship = bot.ship;
    const side = ship.team;
    if (side < 0) return;
    const own = flags.cores[side];
    const theirs = flags.cores[1 - side];
    if (theirs.carrier === ship.id) {
      bot.waypoint = flags.homeRun(side, ship, this.world.botPoint(bot));
      // the core on its rope would whip around in a tight turn: it eases off until it is round
      const turn = angleTo(ship.flight.velocity, toAim.subVectors(bot.waypoint, ship.flight.position));
      bot.raceSpeed = turn > FLAG_TOW_TURN ? FLAG_RAID_SPEED : FLAG_HOME_SPEED;
      return;
    }
    // every FLAG_GUARDS-th bot of a side guards (counted by hand: this runs on every bot's turn)
    let rank = 0;
    for (const other of this.world.bots) {
      if (other === bot) break;
      if (other.ship.team === side) rank++;
    }
    const guard = rank % FLAG_GUARDS === 0;
    if (own.carrier && guard) {
      bot.prey = null;
      for (const s of this.world.ships) if (s.id === own.carrier) bot.prey = s;
    }
    if (!own.home && !own.carrier) bot.waypoint = own.position;
    else if (!guard && !theirs.carrier) bot.waypoint = theirs.home ? this.raidPoint(bot, theirs.position) : theirs.position;
    else bot.lure = theirs.carrier ? theirs.position : flags.bases[side];
  }

  /**
   * A raider does not fly straight at a core at home: it would have to turn around under the
   * guards' fire. It swings out beyond the base first, off to one side, and dives through the
   * core from there, already on its way home.
   */
  raidPoint(bot: Bot, core: THREE.Vector3): THREE.Vector3 {
    const out = bot.ship.flight.position.length() > core.length() + FLAG_SWING / 2;
    if (out) return core;
    swing.set(0, 1, 0).cross(core).setLength(FLAG_SWING);
    return this.world.botPoint(bot).copy(core).setLength(core.length() + FLAG_SWING).add(swing);
  }

  /** Capture the Flag in the HUD: the score, the own side, both cores, and where to fly; returns that point for the crosshair. */
  show(flags: Flags, me: Ship): THREE.Vector3 | null {
    const step = t('Capture the Flag · {score}', { score: flagScore(flags) });
    const side = me.team;
    if (side < 0) {
      this.cues.plate(step, t('Waiting for a side…'), null);
      return null;
    }
    const own = flags.cores[side];
    const theirs = flags.cores[1 - side];
    const where = (core: (typeof flags.cores)[number]) =>
      core.home ? t('at home') : !core.carrier ? t('adrift') : core.carrier === me.id ? t('in your tow') : t('with {name}', { name: this.world.ships.find((s) => s.id === core.carrier)?.name ?? t('someone') });
    let goal = theirs.position;
    let label = t('Their core');
    if (theirs.carrier === me.id) {
      goal = flags.bases[side];
      label = own.home ? t('Home') : t('Home · get your core back first');
    } else if (!own.home) {
      goal = own.position;
      label = own.carrier ? t('Thief') : t('Your core');
    }
    // a core the hook may bite from here: the harpoon takes it from afar
    if (me.alive && flags.hookable(me).some((mark) => mark.position === goal) && me.flight.position.distanceTo(goal) < HOOK_RANGE) label = goal === own.position ? t('Your core · in hook range') : t('Their core · in hook range');
    this.cues.plate(step, t('You fly for {side} · your core {own} · theirs {theirs}', { side: t(TEAM_NAMES[side]), own: where(own), theirs: where(theirs) }), goal, label);
    return goal;
  }
}
