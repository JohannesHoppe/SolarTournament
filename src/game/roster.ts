import type * as THREE from 'three';
import type { Assets, ShipType } from '../assets';
import { ownerOf, type Session } from '../net/session';
import { Bot, BOT_NAMES, skillsOf, type Skills } from '../ship/bots';
import { Ship, type ShipState } from '../ship/ship';
import { assignTints, TINTS } from '../ship/tints';
import { outsideArena } from '../world/arena';
import type { ArenaProfile } from '../world/arenas';
import type { DeathCause } from './deaths';
import type { Flags } from './flags';
import { BOT_GEAR, hullLooks } from './hangar';
import { unpackItems } from './items';
import type { Course } from './race';
import { BOT_RESPAWN_SECONDS } from './sponsors';
import { DRILL_TORPEDOES } from './torpedoes';

/** The Hosts' tints are settled anew this often (s, real time, see Roster.tint). */
export const TINT_SECONDS = 0.5;

/** The round as the roster reads it each time: the round replaces its course, school and arena. */
export interface RosterWorld {
  /** The ship models a new ship is built from. */
  readonly assets: Assets;
  readonly time: number;
  readonly roundId: number;
  /** Online tournament this browser takes part in, or null offline. */
  readonly online: { readonly selfId: string; readonly session: Pick<Session, 'joinedTime'> } | null;
  /** The flight school or a job of the campaign, whose drills' ships fly lean. */
  readonly school: object | null;
  readonly course: Pick<Course, 'lapOf' | 'wayAt'> | null;
  readonly flags: Pick<Flags, 'rename'> | null;
  readonly venue: ArenaProfile;
  /** When each ship's last clone died in Last Clone Standing (game time, s). */
  readonly outAt: Map<Ship, number>;
  readonly me: Ship | null;
  /** The Host watches: its clone is not printed and not reported. */
  readonly spectating: boolean;
}

/** The round's ships in an order every browser shares: the Hosts by when they joined the tournament, then the bots as their browser lists them; alone (`session` missing) as they are. */
export function byJoining(ships: readonly Ship[], session: Pick<Session, 'joinedTime'> | undefined): readonly Ship[] {
  if (!session) return ships;
  const hosts = ships.filter((ship) => ship.kind === 'host').sort((a, b) => session.joinedTime(ownerOf(a.id)) - session.joinedTime(ownerOf(b.id)) || (a.id < b.id ? -1 : 1));
  return [...hosts, ...ships.filter((ship) => ship.kind !== 'host')];
}

/** What only the game does as ships come and go. */
export interface RosterCues {
  /** A fresh clone of a ship this browser runs (see Game.respawn). */
  respawn(ship: Ship): void;
  /** A ship leaves: no camera follows it, no cable holds it. */
  leaving(ship: Ship): void;
  /** What the round keeps of a ship by the ship itself goes with it, so a ship gone is not held. */
  forget(ship: Ship): void;
  /** A ship another browser runs broke up (see Combat.shipDestroyed). */
  destroyed(victim: Ship, killer: Ship | null, cause: DeathCause | null, blast: boolean): void;
}

/**
 * The round's ships: the own clone, the bots this browser runs and the ships of other browsers,
 * each in the scene with a drive light lent from a fixed set, the bots topped up or cut down to a
 * count (adopting the bots another browser ran), the Hosts' tints settled alike on every browser,
 * and a ship another browser saw die broken up here as its owner saw it.
 */
export class Roster {
  ships: Ship[] = [];
  bots: Bot[] = [];
  /** When the Hosts' tints are settled next (s, real time, see tint). */
  tintedAt = 0;

  /** What a bot dropped for a Host had counted, by its id: one that comes back counts on, so its torpedoes, items and wreckage never carry an id of its own from before. */
  private readonly counts = new Map<string, { round: number; deaths: number; torpedoes: number }>();

  constructor(
    private readonly world: RosterWorld,
    private readonly scene: Pick<THREE.Object3D, 'add' | 'remove'>,
    /** The drive lights, a fixed number in the scene (see lend). */
    private readonly lights: readonly THREE.PointLight[],
    private readonly cues: RosterCues,
  ) {}

  /**
   * Settles the tints of the round's Hosts (see assignTints) in the order they joined the
   * tournament, so every browser comes to the same; the Sovereign and the bots keep their own.
   * Join times settle over the first seconds in a room, so it runs again every TINT_SECONDS.
   */
  tint(now: number) {
    this.tintedAt = now + TINT_SECONDS;
    const hosts = byJoining(this.ships, this.world.online?.session).filter((ship) => ship.kind === 'host' && !ship.trophy);
    assignTints(hosts.map((ship) => ship.wish)).forEach((index, i) => hosts[i].setTint(TINTS[index].hex));
  }

  add(id: string, name: string, type: ShipType, isLocal: boolean): Ship {
    const ship = new Ship(id, name, type, this.world.assets, isLocal);
    // a drill's ships carry its lean load (see DRILL_TORPEDOES)
    if (this.world.school && !isLocal) {
      ship.lean = true;
      ship.torpedoes = DRILL_TORPEDOES;
    }
    this.ships.push(ship);
    this.scene.add(ship.root);
    this.lend(ship);
    return ship;
  }

  /**
   * Gives a ship one of the drive lights. The scene always holds the same number of lights,
   * free ones dark, because a change in the number of lights makes three.js recompile every
   * lit material, which stutters. So the lights stay children of the scene, never of a ship:
   * a hidden ship (dead, watched from its cockpit) would take its light out of the count.
   */
  private lend(ship: Ship) {
    const light = this.lights.find((l) => !this.ships.some((s) => s.engineLight === l));
    if (!light) return;
    ship.engineLight = light;
    ship.syncTransform();
  }

  /** A ship gives its drive light back, dark. */
  private giveBack(ship: Ship) {
    const light = ship.engineLight;
    if (!light) return;
    light.intensity = 0;
    ship.engineLight = null;
  }

  /** The ships this browser runs and reports; a watching Host's clone is not printed and not reported. */
  owned() {
    return this.ships.filter((ship) => ship.owner === null && !(this.world.spectating && ship === this.world.me));
  }

  /** A ship another browser runs, from a state with its name and type (see ShipState). */
  addRemote(state: ShipState, owner: string): Ship {
    const ship = this.add(state.id, state.n!, state.k!, false);
    ship.owner = owner;
    ship.alive = false;
    ship.root.visible = false;
    ship.applyState(state, this.world.time);
    return ship;
  }

  remove(ship: Ship) {
    if (ship.kind === 'bot' && ship.owner === null) this.counts.set(ship.id, { round: this.world.roundId, deaths: ship.deaths, torpedoes: ship.torpedoesFired });
    // gone from every screen: no camera follows it, no torpedo homes on it, no cable holds it
    ship.alive = false;
    this.cues.leaving(ship);
    this.giveBack(ship);
    this.scene.remove(ship.root);
    this.ships = this.ships.filter((s) => s !== ship);
    this.bots = this.bots.filter((b) => b.ship !== ship);
    this.cues.forget(ship);
    ship.dispose();
  }

  /** Every ship leaves the scene with the round. */
  clear() {
    for (const ship of this.ships) {
      this.giveBack(ship);
      this.scene.remove(ship.root);
      this.cues.forget(ship);
      ship.dispose();
    }
    this.ships = [];
    this.bots = [];
    this.counts.clear();
  }

  /**
   * Adds or removes own bots until this browser runs `count` of them. The first new ones adopt
   * the `heirs` (bots another browser ran, see Ship.adopt), which leave the scene in their favor.
   * Each new bot flies with the `skills` of its name (its own, see skillsOf; a guest's, Spare's).
   */
  setBotCount(count: number, heirs: readonly Ship[] = [], wanted: readonly string[] = BOT_NAMES, skills: (name: string) => Skills = skillsOf) {
    const world = this.world;
    while (this.bots.length > count) this.remove(this.bots[this.bots.length - 1].ship);
    const outAt = heirs.map((heir) => world.outAt.get(heir));
    for (const heir of heirs) this.remove(heir);
    const taken = new Set(this.ships.map((s) => s.name));
    const names = wanted.filter((n) => !taken.has(n) && !heirs.some((heir) => heir.name === n));
    for (let i = this.bots.length, next = 0, free = 0; i < count; i++) {
      const id = world.online ? `b:${world.online.selfId}:${i}` : `bot${i}`;
      const out = outAt[next];
      const heir = heirs[next++];
      const ship = heir ? this.add(id, heir.name, heir.type, false) : this.add(id, names[free++] ?? `Bot ${i + 1}`, i % 2 === 0 ? 'alien' : 'human', false);
      // a bot that takes over a Host's Magpie flies it as the Magpie it is
      ship.outfit(hullLooks(ship.type, BOT_GEAR));
      this.bots.push(new Bot(ship, skills(ship.name)));
      const count = this.counts.get(id);
      if (count) {
        ship.torpedoesFired = count.torpedoes;
        if (!heir && count.round === world.roundId) ship.deaths = count.deaths;
      }
      if (!heir) this.cues.respawn(ship);
      else {
        ship.adopt(heir, world.time, world.course ? world.course.lapOf(heir.gates) : -1);
        if (out !== undefined) world.outAt.set(ship, out);
        // its side, the core it tows, and the way of a track's branch it is on stay its own
        ship.team = heir.team;
        world.flags?.rename(heir.id, ship.id);
        if (world.course) ship.ways = world.course.wayAt(ship.ways, ship.gates, ship.flight.position);
        if (!ship.alive) ship.respawnAt = world.time + BOT_RESPAWN_SECONDS;
      }
    }
  }

  /** A ship another browser runs died there: it breaks up here where and as its owner saw it, carrying what its clone held then. */
  remoteDestroyed(victim: Ship, killer: Ship | null, deaths: number, position: THREE.Vector3 | null, velocity: THREE.Vector3 | null, nova: boolean, blast = false, held = 0) {
    victim.alive = false;
    // what its clone held as its owner saw it die, never what its last state here told: the
    // same probes fly out on every browser (see Probes.drop)
    ({ twin: victim.twin, plating: victim.plating, nova: victim.nova } = unpackItems(held));
    victim.root.visible = false;
    // the owner counted this death already; its wreckage is seeded with that count and flies
    // from where the owner saw the ship break up, not from where it was predicted here
    victim.deaths = deaths;
    if (position) victim.flight.position.copy(position);
    if (velocity) victim.flight.velocity.copy(velocity);
    // a ship blown apart outside the arena with nobody's kill: the Ministry's charge, as its owner saw it
    const venue = this.world.venue;
    const ministry = !killer && blast && !venue.open && outsideArena(victim.flight.position, venue.bounds);
    this.cues.destroyed(victim, killer, nova && killer ? 'nova' : ministry ? 'ministry' : null, blast);
  }
}
