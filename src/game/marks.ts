import * as THREE from 'three';
import { msg, t, decimals } from '../i18n/i18n';
import type { Ring } from '../ship/bots';
import { gripAt, HOVER_HEIGHT, HOVER_REACH } from '../ship/flight';
import { detectable, G, Ship } from '../ship/ship';
import { shownTint } from '../ship/tints';
import type { OnTarget, TorpedoMark } from '../view/hud';
import type { RadarMark } from '../view/radar';
import { airAround, altitudeIn, density, RADAR_DEPTH } from '../world/air';
import { ARENA_LIMIT } from '../world/arena';
import { DEFAULT_ARENA, type ArenaProfile, type Reference } from '../world/arenas';
import { raySphere, type AsteroidField, type RayHit } from '../world/asteroids';
import { referencesOf } from '../world/reference';
import type { Wrecks } from '../world/wrecks';
import { aimGate, missedGate } from './botbrief';
import { headAt, headEnd, type Shower } from './comet';
import { TEAM_NAMES, TEAM_TINTS, type Flags } from './flags';
import type { Fleet } from './fleet';
import { SEALED_NAME, type ItemKind, type Probes } from './items';
import { lapClock, type LapTimer } from './laps';
import { pathCrossing, type Course } from './race';
import { ordinal } from './raceplay';
import { FLARE_RADIUS, flareCenter } from './survival';
import { LOCK_DISTANCE, type Homing, type Torpedo, type Torpedoes } from './torpedoes';

/** Rivals' torpedoes are marked on screen within this range (units, 3 km: as far as a torpedo locks), in sight. */
export const TORPEDO_MARK_RANGE = LOCK_DISTANCE;
/** The HUD marks where the own flight crosses the next ring's plane when it gets there within this time (s). */
export const CROSSING_HORIZON = 12;
/** The HOVER readout stays orange this long after the own hull last touched the ground (s, see readout). */
export const GLIDE_SHOWN = 0.2;
/** A nozzle puffing less than this share of its full push shows nothing (see jets). */
export const JET_SHOWN = 0.05;
/** Without a rock or ship in the way, the crosshair shows the nose at this distance (units, 2 km). */
export const AIM_DEPTH = 40000;
/** The on-target tick sounds at most this often (s), so a nose on the edge of a hull does not chatter. */
export const ON_TARGET_TICK = 0.25;
/** The radar marks at most this many torpedoes and probes (the records kept, see radarMarks). */
export const RADAR_TORPEDOES = 16;
export const RADAR_PROBES = 12;
/** No torpedo marked, while the sensors see none (see markTorpedoes). */
export const NO_TORPEDO_MARKS: readonly TorpedoMark[] = [];

const forward = new THREE.Vector3();
const flareAt = new THREE.Vector3();
const exhaust = new THREE.Vector3();
const mouth = new THREE.Vector3();
const worldPull = new THREE.Vector3();
const worldNormal = new THREE.Vector3();
/** A ray's hit into the field for the crosshair's depth, reused. */
const aimHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };

/** The round as the marks read it each frame: the round replaces its ships, its own ship, its course and its mode's state. */
export interface MarkWorld {
  /** The game's clock (s). */
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly field: AsteroidField;
  /** Where the camera stands. */
  readonly eye: THREE.Vector3;
  readonly course: Course | null;
  readonly school: object | null;
  /** The race's rings (see world/gates). */
  readonly rings: readonly Ring[];
  readonly flags: Flags | null;
  readonly fleet: Fleet | null;
  readonly torpedoes: Torpedoes;
  readonly probes: Probes;
  readonly wrecks: Wrecks;
  readonly autopilot: boolean;
  readonly sunDirection: THREE.Vector3;
  /** When the own hull last glided on a world's ground (game time, s; see ShipContacts). */
  readonly lastGlide: number;
  /** A solar storm blinds the sensors (see game/environment). */
  readonly storming: boolean;
  /** The solar flare's plasma is on screen, and the safe pocket it leaves (see game/survivalplay). */
  readonly flaring: boolean;
  readonly pocket: THREE.Vector3;
  /** The round's comet shower (see game/cometplay), or null. */
  readonly shower: Shower | null;
  /** The torpedoes the own ship's aim assist holds and the laser would hit (see game/helm). */
  readonly aimLock: Torpedo | null;
  readonly shotLock: Torpedo | null;
  /** The campaign's finds within their ping, as fixed references (see campaign/hunt). */
  readonly finds: readonly Reference[];
  /** The own lap timer of a race, and the seconds since BURN! (see game/laps). */
  readonly laps: LapTimer | null;
  readonly raceSeconds: number;
  standings(): readonly Ship[];
}

/** What other parts of the round answer: the pilot shown, what a torpedo locks on, an item's name. */
export interface MarkCues {
  /** The pilot the screen shows: the own clone, or the one a watching Host follows. */
  subject(): Ship;
  /** What a torpedo of `ship` would lock on now (see Weapons.torpedoTarget). */
  torpedoTarget(ship: Ship): Homing | null;
  /** What the HUD calls an item (see Arsenal.itemName). */
  itemName(kind: ItemKind): string;
}

/** Where the own flight crosses the next ring's plane (see crossing). */
export interface Crossing {
  /** The point, or null when the flight does not get there within CROSSING_HORIZON. */
  point: THREE.Vector3 | null;
  /** The flight crosses inside the ring. */
  inside: boolean;
}

/** The flight computer's readouts of a world for a ship (see readout); null where they do not act. */
export interface Readout {
  /** The pull of a world or a massive body (g). */
  gravity: number | null;
  /** The air's density as a share of the density under the cloud deck. */
  air: number | null;
  /** The height over the ground while the hover field carries the ship (units). */
  hover: number | null;
  /** The own hull scraped the ground within GLIDE_SHOWN. */
  scraping: boolean;
  /** The hardest turn the ship flies now (g). */
  grip: number | null;
}

/** A race in the HUD for its own racer (see race): where to fly, and the plate's words. */
export interface RaceBoard {
  /** The next gate's center, or null once the racer finished. */
  point: THREE.Vector3 | null;
  /** The next gate (its index; -1 once finished), and whether the racer missed it and has to turn back. */
  next: number;
  missed: boolean;
  /** The waypoint's label, the plate's step and text. */
  label: string;
  step: string;
  text: string;
}

/** What the screen shows at the hot jet of a ship's firing nozzle (see jets). */
export type Jet = (mouth: THREE.Vector3, direction: THREE.Vector3, strength: number, ship: Ship) => void;

/**
 * The marks the round's screen shows, worked out where Node can test them: which ships the HUD
 * marks (in sight and not running silent beyond its range) and which the radar senses, the
 * radar's marks of the field's center, the gate, the bases and cores, the battleship, the
 * flare, the comet, torpedoes, probes and a nova holder, the rivals' torpedoes marked on screen,
 * the ship whose range the HUD cues, the crosshair's depth, the fixed references and the drop
 * lines, where the flight crosses a ring's plane, the readouts of a world, a race's plate, the
 * on-target tick, the heat sink venting and the thrusters' jets. Every mark is kept from frame to
 * frame, so a frame builds none.
 */
export class RoundMarks {
  /** Where the crosshair shows the own nose this frame (see crosshair). */
  readonly aim = new THREE.Vector3();
  /** The radar's marks besides ships and rocks, reused from frame to frame. */
  private readonly marks: RadarMark[] = [
    { position: new THREE.Vector3(), label: t('Center'), color: '#4d91ff' },
    { position: new THREE.Vector3(), label: '', color: '#ff9d00' },
  ];
  private readonly torpedoMarks: RadarMark[] = Array.from({ length: RADAR_TORPEDOES }, () => ({ position: new THREE.Vector3(), label: t('Torpedo'), color: '#ff3b30' }));
  private readonly probeMarks: RadarMark[] = Array.from({ length: RADAR_PROBES }, () => ({ position: new THREE.Vector3(), label: '', color: '#3dff9a' }));
  /** Capture the Flag: each side's base and core, in its color. */
  private readonly flagMarks: RadarMark[] = TEAM_NAMES.flatMap((name, team) => [
    { position: new THREE.Vector3(), label: t('{side} base', { side: t(name) }), color: TEAM_TINTS[team] },
    { position: new THREE.Vector3(), label: t('{side} core', { side: t(name) }), color: TEAM_TINTS[team] },
  ]);
  /** The President's battleship, in the regime's red. */
  private readonly fleetMark: RadarMark = { position: new THREE.Vector3(), label: t('Battleship'), color: '#ff2a3a' };
  /** The comet of the round on the radar. */
  private readonly cometMark: RadarMark = { position: new THREE.Vector3(), label: t('Comet'), color: '#bfe6ff' };
  /** The ship holding a nova core, in white, so everyone sees where not to be. */
  private readonly novaMark: RadarMark = { position: new THREE.Vector3(), label: t('NOVA'), color: '#ffffff' };
  /** A solar flare: the nearest point of its front in the sun's orange, the safe pocket in the information blue. */
  private readonly flareMarks: RadarMark[] = [
    { position: new THREE.Vector3(), label: t('Flare'), color: '#ff9d00' },
    { position: new THREE.Vector3(), label: t('Safe zone'), color: '#4d91ff' },
  ];
  /** The marks the radar shows this frame (see radarMarks). */
  private readonly shownMarks: RadarMark[] = [];
  /** The torpedoes marked this frame, and the records they are kept in (see markTorpedoes). */
  private readonly torpedoMarkList: TorpedoMark[] = [];
  private readonly torpedoMarkPool: TorpedoMark[] = [];
  /** The sun as a fixed reference: always in the same direction, far beyond the arena. */
  private readonly sunReference: Reference = { glyph: 'sun', label: msg('Sun'), position: new THREE.Vector3(), distance: false };
  /** The bases of Capture the Flag and the President's battleship as fixed references. */
  private readonly baseReferences: Reference[] = [
    { glyph: 'base', label: msg('Orange base'), position: new THREE.Vector3(), distance: true },
    { glyph: 'base', label: msg('Blue base'), position: new THREE.Vector3(), distance: true },
  ];
  private readonly fleetReference: Reference = { glyph: 'battleship', label: msg('Battleship'), position: new THREE.Vector3(), distance: true };
  /** The arena's own fixed references, its center among them (see referencesOf). */
  private arenaReferences: Reference[] = referencesOf(DEFAULT_ARENA);
  /** The fixed references the HUD marks this frame (see references). */
  private readonly shownReferences: Reference[] = [];
  /** The points the reference plane drops lines from this frame (see drops). */
  private readonly dropPoints: THREE.Vector3[] = [];
  private readonly crossed: Crossing = { point: null, inside: false };
  private readonly crossingPoint = new THREE.Vector3();
  private readonly readings: Readout = { gravity: null, air: null, hover: null, scraping: false, grip: null };
  private readonly board: RaceBoard = { point: null, next: -1, missed: false, label: '', step: '', text: '' };
  /** When the on-target tick last sounded (see tick). */
  private tickedAt = -Infinity;
  /** Whether the own ship's heat sink vented last frame (see vented). */
  private wasVenting = false;
  /**
   * The line of sight from the camera to a ship (see AsteroidField.lineOfSight), cast once for as
   * long as neither the camera, the ship nor the field's clock moved: a frame asks it of every
   * ship three times (its marker, its drop line, the range cue).
   */
  private readonly sightMemo = { clock: NaN, stamp: 0, eye: new THREE.Vector3(), ships: new WeakMap<Ship, { stamp: number; at: THREE.Vector3; seen: boolean }>() };

  constructor(
    private readonly world: MarkWorld,
    private readonly cues: MarkCues,
  ) {}

  /** Whether the HUD marks a ship: its sensors find it from the camera (not running silent beyond SILENT_RANGE, see Ship.silent), in sight past the asteroids. */
  readonly inSight = (ship: Ship) => detectable(ship, this.world.eye, this.world.time) && this.cameraSees(ship);

  /** Whether the shown pilot's sensors see a ship past the asteroids (and through the haze, see world/air), for the radar. */
  readonly sensed = (ship: Ship) => {
    const from = this.cues.subject().flight.position;
    return detectable(ship, from, this.world.time) && this.world.field.lineOfSight(from, ship.flight.position, RADAR_DEPTH);
  };

  private cameraSees(ship: Ship): boolean {
    const memo = this.sightMemo;
    const field = this.world.field;
    const eye = this.world.eye;
    if (memo.clock !== field.clock || !memo.eye.equals(eye)) {
      memo.clock = field.clock;
      memo.eye.copy(eye);
      memo.stamp++;
    }
    const position = ship.flight.position;
    let kept = memo.ships.get(ship);
    if (kept && kept.stamp === memo.stamp && kept.at.equals(position)) return kept.seen;
    if (!kept) memo.ships.set(ship, (kept = { stamp: 0, at: new THREE.Vector3(), seen: false }));
    kept.stamp = memo.stamp;
    kept.at.copy(position);
    kept.seen = field.lineOfSight(eye, position);
    return kept.seen;
  }

  /** The arena's own fixed references from now on (see referencesOf). */
  enterArena(arena: ArenaProfile) {
    this.arenaReferences = referencesOf(arena);
  }

  /** The radar's marks: the field's center, in a race the next gate of the ship it shows, and what each mode adds. */
  radarMarks(subject: Ship): RadarMark[] {
    const world = this.world;
    const list = this.shownMarks;
    list.length = 0;
    list.push(this.marks[0]);
    const course = world.course;
    if (course && subject.finish < 0) {
      const gate = this.marks[1];
      const next = aimGate(subject, course);
      gate.position.copy(course.gatePoint(next, subject.ways));
      gate.label = t('Gate {n}', { n: next + 1 });
      list.push(gate);
    }
    // the bases, and the cores away from home
    const flags = world.flags;
    flags?.cores.forEach((core, team) => {
      const [base, mark] = [this.flagMarks[team * 2], this.flagMarks[team * 2 + 1]];
      base.position.copy(flags.bases[team]);
      list.push(base);
      if (core.home) return;
      mark.position.copy(core.position);
      list.push(mark);
    });
    if (world.fleet?.present(world.field.clock)) {
      this.fleetMark.position.copy(world.fleet.position);
      list.push(this.fleetMark);
    }
    // a solar flare: where its front is nearest, and the safe pocket
    if (world.flaring) {
      const [front, pocket] = this.flareMarks;
      const center = flareCenter(world.field.clock, flareAt);
      front.position.subVectors(subject.flight.position, center).setLength(FLARE_RADIUS).add(center);
      pocket.position.copy(world.pocket);
      list.push(front, pocket);
    }
    const shower = world.shower;
    if (shower) {
      headAt(shower.comet, Math.min(world.field.clock, headEnd(shower.comet)), this.cometMark.position);
      list.push(this.cometMark);
    }
    // torpedoes in flight, in red
    const torpedoes = world.torpedoes.list;
    for (let i = 0; i < torpedoes.length && i < this.torpedoMarks.length; i++) {
      const mark = this.torpedoMarks[i];
      mark.position.copy(torpedoes[i].position);
      list.push(mark);
    }
    // probes, in green, with what is inside
    const probes = world.probes.list;
    for (let i = 0; i < probes.length && i < this.probeMarks.length; i++) {
      const mark = this.probeMarks[i];
      const probe = probes[i];
      mark.position.copy(probe.position);
      mark.label = probe.luck === null ? this.cues.itemName(probe.kind) : t(SEALED_NAME);
      list.push(mark);
    }
    const holder = world.ships.find((ship) => ship.nova && ship.alive && ship !== subject);
    if (holder) {
      this.novaMark.position.copy(holder.flight.position);
      list.push(this.novaMark);
    }
    return list;
  }

  /**
   * The rivals' torpedoes the HUD marks for `subject`: in sight within TORPEDO_MARK_RANGE, in
   * their shooter's tint, locked while the own ship's aim assist holds one or the laser would hit
   * it (see Helm.aimTarget). The marks are reused from frame to frame.
   */
  markTorpedoes(subject: Ship): readonly TorpedoMark[] {
    const world = this.world;
    const marks = this.torpedoMarkList;
    marks.length = 0;
    if (!subject.alive) return marks;
    for (const torpedo of world.torpedoes.list) {
      if (torpedo.shooter === subject || torpedo.shooter.allyOf(subject)) continue;
      if (torpedo.position.distanceToSquared(subject.flight.position) > TORPEDO_MARK_RANGE * TORPEDO_MARK_RANGE) continue;
      if (!world.field.lineOfSight(world.eye, torpedo.position)) continue;
      const mark = (this.torpedoMarkPool[marks.length] ??= { position: new THREE.Vector3(), tint: '', locked: false });
      mark.position.copy(torpedo.position);
      mark.tint = shownTint(torpedo.shooter);
      mark.locked = subject === world.me && (torpedo === world.aimLock || torpedo === world.shotLock);
      marks.push(mark);
    }
    return marks;
  }

  /** The ship whose range and closure rate the HUD shows: what a torpedo would lock on now, else the nearest rival in sight. */
  cueTarget(subject: Ship): Ship | null {
    if (!subject.alive) return null;
    const locked = this.cues.torpedoTarget(subject);
    if (locked instanceof Ship) return locked;
    let nearest: Ship | null = null;
    let best = Infinity;
    for (const ship of this.world.ships) {
      if (ship === subject || !ship.alive || ship.allyOf(subject)) continue;
      const distance = ship.flight.position.distanceToSquared(subject.flight.position);
      if (distance < best && this.inSight(ship)) {
        nearest = ship;
        best = distance;
      }
    }
    return nearest;
  }

  /**
   * Where the crosshair shows the own nose (into `aim`), at the depth that matters: a flight
   * school marker's distance, or what the laser would hit. The chase camera sits above and behind
   * the ship and trails its turns, so the plain screen center would be off by degrees up close.
   */
  crosshair(waypoint: THREE.Vector3 | null): THREE.Vector3 {
    const world = this.world;
    const me = world.me!;
    const flight = me.flight;
    const direction = flight.forward(forward);
    let depth = waypoint ? waypoint.distanceTo(flight.position) : (world.field.raycast(flight.position, direction, AIM_DEPTH, false, aimHit)?.distance ?? AIM_DEPTH);
    if (!waypoint) {
      depth = world.wrecks.raycast(flight.position, direction, depth)?.distance ?? depth;
      for (const ship of world.ships) {
        if (ship === me || !ship.alive) continue;
        const distance = raySphere(flight.position, direction, ship.flight.position, ship.radius);
        if (distance !== null && distance < depth) depth = distance;
      }
    }
    return this.aim.copy(flight.position).addScaledVector(direction, depth);
  }

  /** The points the reference plane drops lines from (see view/plane): the other ships in sight (none in a solar storm), a race's rings and the waypoint. */
  drops(subject: Ship, waypoint: THREE.Vector3 | null): readonly THREE.Vector3[] {
    const world = this.world;
    const points = this.dropPoints;
    points.length = 0;
    if (!world.storming) for (const ship of world.ships) if (ship !== subject && ship.alive && this.inSight(ship)) points.push(ship.flight.position);
    if (world.course && !world.school) for (const ring of world.rings) points.push(ring.center);
    if (waypoint) points.push(waypoint);
    return points;
  }

  /** The fixed references the HUD marks (see world/reference): the arena's, the sun from wherever the camera is, the bases, the battleship, and the campaign's finds within their ping. */
  references(): readonly Reference[] {
    const world = this.world;
    const references = this.shownReferences;
    references.length = 0;
    for (const reference of this.arenaReferences) references.push(reference);
    // the sun lies beyond everything: its mark points along its direction from wherever the camera is
    this.sunReference.position.copy(world.sunDirection).multiplyScalar(ARENA_LIMIT * 100).add(world.eye);
    references.push(this.sunReference);
    for (let team = 0; world.flags && team < this.baseReferences.length; team++) {
      this.baseReferences[team].position.copy(world.flags.bases[team]);
      references.push(this.baseReferences[team]);
    }
    if (world.fleet?.present(world.field.clock)) {
      this.fleetReference.position.copy(world.fleet.position);
      references.push(this.fleetReference);
    }
    // the campaign's finds within their ping (see campaign/drillhost, Finds)
    if (world.school) for (const reference of world.finds) references.push(reference);
    return references;
  }

  /** Where the own flight crosses the plane of the next ring (`next`, its `normal`, its `radius`) within CROSSING_HORIZON, and whether inside it (see Hud.setGates). */
  crossing(me: Ship, next: THREE.Vector3 | null, normal: THREE.Vector3 | null, radius: number): Crossing {
    const off = next && normal && me.alive ? pathCrossing(me.flight.position, me.flight.velocity, next, normal, CROSSING_HORIZON, this.crossingPoint) : null;
    this.crossed.point = off === null ? null : this.crossingPoint;
    this.crossed.inside = off !== null && off < radius;
    return this.crossed;
  }

  /**
   * The flight computer's readouts of a world for the ship the camera follows, only where they
   * act: GRAV while a world or a massive body pulls, AIR while there is air (its density as a
   * share of the density under the cloud deck), HOVER while the hover field carries the ship
   * (orange while the hull scrapes the ground), and GRIP with any of them, the hardest turn the
   * ship flies now (see gripAt).
   */
  readout(ship: Ship): Readout {
    const world = this.world;
    const field = world.field;
    const flight = ship.flight;
    const pulled = field.fall > 0 || !!field.well || field.columns.length > 0;
    const gravity = pulled ? field.gravity(flight.position, worldPull).length() / G : null;
    const air = airAround(field.air, flight.position);
    const share = air ? density(altitudeIn(air, flight.position)) : null;
    const height = field.fall > 0 ? field.groundBelow(flight.position, worldNormal) : null;
    const readings = this.readings;
    readings.gravity = gravity;
    readings.air = share;
    readings.hover = height !== null && height - ship.radius < HOVER_HEIGHT * HOVER_REACH ? height - ship.radius : null;
    readings.scraping = ship === world.me && world.time - world.lastGlide < GLIDE_SHOWN;
    readings.grip = gravity !== null || share !== null ? gripAt(flight.velocity.length(), flight, ship !== world.me || world.autopilot) / G : null;
    return readings;
  }

  /**
   * The own racer's race in the HUD: the next gate with its label (at a branch on the way the
   * flight heads for, see Course.heading; the gate after a missed one while the skip is left),
   * and the plate's place, lap and words, with the running lap's clock against the arena's best.
   */
  race(course: Course, me: Ship): RaceBoard {
    const world = this.world;
    const board = this.board;
    const place = ordinal(world.standings().indexOf(me) + 1);
    if (me.finish >= 0) {
      board.point = null;
      board.next = -1;
      board.missed = false;
      board.label = '';
      board.step = t('Finished · {place}', { place });
      board.text = t('{time} s. Now hunt the others.', { time: decimals(me.finish, 1) });
      return board;
    }
    const lap = course.lapOf(me.gates);
    // coming up to a branch, the way the flight heads for is the one the line and the marks show
    if (me.alive) me.ways = course.heading(me.ways, me.gates, me.flight.position, me.flight.velocity);
    // past its next gate with the lap's skip still to spend, the racer flies on for the one after
    // it (see canSkip); past it with the skip spent, it has to turn back
    const next = aimGate(me, course);
    const skipping = next !== course.nextGate(me.gates);
    const missed = !skipping && missedGate(me, course);
    const gate = { n: next + 1, gates: course.count };
    board.next = next;
    board.missed = missed;
    board.label = missed ? t('Missed · turn back') : course.isFinish(next, lap) ? t('Finish') : next === 0 ? (me.gates === 0 ? t('Start') : t('Lap')) : t('Gate {n}/{gates}', gate);
    board.point = course.gatePoint(next, me.ways);
    // the running lap's clock, and the best lap of this arena to beat
    const laps = world.laps;
    const lapTime = laps?.lapTime(world.raceSeconds);
    const best = laps?.best ? ` · ${t('best {time}', { time: lapClock(laps.best.time) })}` : '';
    const timing = lapTime != null ? ` · ${lapClock(lapTime)}${best}` : '';
    board.text = missed
      ? t('Missed gate {n}: turn back and fly through it', gate)
      : skipping
        ? course.track
          ? t('Missed gate {missed}: fly on through gate {n}, your one skip this race', { missed: course.nextGate(me.gates) + 1, n: next + 1 })
          : t('Missed gate {missed}: fly on through gate {n}, your one skip this lap', { missed: course.nextGate(me.gates) + 1, n: next + 1 })
        : course.splits(next)
          ? `${t('Gate {n} of {gates} · two ways, either counts', gate)}${timing}`
          : `${t('Gate {n} of {gates}', gate)}${timing}`;
    board.step = course.track ? t('Race · {place}', { place }) : t('Race · lap {lap}/{laps} · {place}', { lap, laps: course.laps, place });
    return board;
  }

  /** Whether the nose coming onto a hull at `now` ticks: not onto one of the own side, not while the crosshair already shows one (`shown`), at most every ON_TARGET_TICK. */
  tick(onTarget: OnTarget | null, shown: boolean, now: number): boolean {
    if (!onTarget || onTarget === 'friend' || onTarget === 'friend-torpedo' || shown || now - this.tickedAt <= ON_TARGET_TICK) return false;
    this.tickedAt = now;
    return true;
  }

  /** Whether the own ship's heat sink ran full and began to vent this frame (see Ship.venting). */
  vented(me: Ship): boolean {
    const began = me.venting && !this.wasVenting;
    this.wasVenting = me.venting;
    return began;
  }

  /**
   * The hot jets from every living ship's firing nozzles (see Ship.fireJets): at the nozzles'
   * mouths along their exhaust, each nozzle puffing at least JET_SHOWN of its push; laid anew each
   * frame, so they stay on the hull however it moves.
   */
  jets(jet: Jet) {
    for (const ship of this.world.ships) {
      if (!ship.alive || !ship.root.visible) continue;
      const { nozzles } = ship.nozzles;
      for (let i = 0; i < nozzles.length; i++) {
        const strength = ship.jets[i];
        if (strength < JET_SHOWN) continue;
        jet(ship.toWorld(nozzles[i].mouth, mouth), exhaust.copy(nozzles[i].exhaust).applyQuaternion(ship.flight.orientation), strength, ship);
      }
    }
  }
}
