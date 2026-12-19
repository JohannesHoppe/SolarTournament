import * as THREE from 'three';
import { BLACK_SHAKE } from '../campaign/campaign';
import { angleTo } from '../detthree';
import { devlog } from '../devlog';
import { t } from '../i18n/i18n';
import { IDLE, type Controls } from '../input/input';
import type { FlightMode } from '../recorder';
import type { Ring } from '../ship/bots';
import { AIM_ASSIST_ANGLE, AIM_ASSIST_RANGE, assistAim, BRAKE_BURN_ANGLE, BRAKE_REST, Brake, gateAssist, keepUpright, type LineStop, markOnLine, type Opening, standingStop } from '../ship/computer';
import { BOOST_RECHARGE } from '../ship/driveheat';
import { flyByNose, OVERDRIVE_DRIVE_COOLDOWN, OVERDRIVE_RECHARGE, OVERDRIVE_SECONDS, overdriveShove, type Ground } from '../ship/flight';
import { LASER_RANGE, Ship } from '../ship/ship';
import type { OnTarget } from '../view/hud';
import { reachIn, SIGHT_DEPTH } from '../world/air';
import type { AsteroidField } from '../world/asteroids';
import type { Wrecks } from '../world/wrecks';
import { aimGate, BOOST_CAP } from './botbrief';
import { outside } from './environment';
import type { Fleet } from './fleet';
import type { HookPlay } from './hooks';
import { FLING_STEER } from './hooks';
import type { Cabin, Destroyed, Sparks } from './ports';
import type { Course, RoundMode } from './race';
import { MAX_STEP } from './roundclock';
import type { RoundSolids } from './roundsolids';
import { TORPEDO_ARMING, TORPEDO_SIGHT, type Torpedo } from './torpedoes';
import { PLATING_COLOR } from './weapons';

/**
 * The own ship's flight computer as the Host flies it: the brake as a switch, the flip, the
 * autopilot (or free drift), the gate assist and the aim assist with what the crosshair shows,
 * the overdrive at whatever it shows, the dodge, the drive's first moment felt and a back-room
 * clone's trembling hands; and every ship's shove and thruster kick, which the bots fire too.
 */

/**
 * The brake as a switch (see Helm.brakeManeuver): steering past BRAKE_STEER (stick, both axes)
 * during the brake gives the Host the nose, the drive burning only while it points within BRAKE_AIM
 * (rad, 30°) of against the flight; steering past BRAKE_TAKEOVER during the turn back breaks it
 * off; the turn back is done within BRAKE_HOME (rad, about a degree) of the attitude remembered.
 */
export const BRAKE_STEER = 0.15;
export const BRAKE_AIM = 0.52;
export const BRAKE_TAKEOVER = 0.6;
export const BRAKE_HOME = 0.02;
/**
 * The dodge (a thruster key tapped twice, LB): the maneuvering thrusters fire all at once at
 * overload, 60 m/s sideways or up or down within 0.31 s at 20 g (see DODGE_THRUST in ship/ship):
 * strong enough to leave a line of fire, and to throw the ship back onto a racing line after a
 * missed ring. The autopilot lets the drift be for DODGE_DRIFT seconds, so the ship plainly leaves
 * the line of fire (about 60 m, nearly two ship lengths, before the autopilot takes the drift
 * out), and the thrusters need DODGE_RECHARGE seconds before the next one. It presses the clone
 * against the side of its seat at 20 g (see Ship.felt).
 */
export const DODGE_DRIFT = 1.2;
export const DODGE_RECHARGE = 1.5;

/** A drill's cruise (see Helm.cruising) eases the drive in over this much speed short of it (units/s, 10 m/s). */
const CRUISE_EASE = 200;

const homeTurn = { yaw: 0, pitch: 0, roll: 0, off: 0 };
const nose = new THREE.Vector3();
const retrograde = new THREE.Vector3();
const forward = new THREE.Vector3();
const toAim = new THREE.Vector3();
const muzzle = new THREE.Vector3();
const scratch = new THREE.Vector3();
const gravity = new THREE.Vector3();

/** The round as the flight computer reads it: the round replaces its field, ships, course, rings, school and the own ship. */
export interface HelmWorld {
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly field: AsteroidField;
  readonly torpedoes: { readonly list: readonly Torpedo[] };
  readonly time: number;
  readonly roundMode: RoundMode;
  readonly course: Course | null;
  /** A race's gates or the bases of Capture the Flag. */
  readonly rings: readonly Ring[];
  /** The flight school's (or a job's) drills: their rings standing and the opening flown for next. */
  readonly school: { readonly rings: readonly Ring[]; readonly nextOpening: Opening | null } | null;
  readonly wrecks: Pick<Wrecks, 'raycast'>;
  readonly fleet: Pick<Fleet, 'raycast' | 'velocity'> | null;
  readonly solids: Pick<RoundSolids, 'ray'>;
  readonly destroyed: Destroyed;
}

/** What the flight computer reads of the Host's hands and the round besides the world, and what only the game shows of it. */
export interface HelmCues {
  /** The round is played (not paused, not over). */
  readonly playing: boolean;
  /** The brake's key, and the flip's, held with the clone in its cockpit (no scene in person). */
  readonly brakeKey: boolean;
  readonly flipKey: boolean;
  /** A flight school drill (or a job's) asks for the drift (see Drill.keepsDrift). */
  readonly keepDrift: boolean;
  /** A drill's cruise (units/s, 0 for none, see Drill.cruise): the autopilot keeps the ship moving along the nose at least this fast without the drive's key. */
  readonly cruise: number;
  /** Nose and flight part: the HUD's Course marker flashes. */
  flashCourse(): void;
  /** An overdrive's shove leaves its exhaust trail behind the ship. */
  trail(ship: Ship): void;
  /** The aim assist pulled the nose along `line` (for the recorder). */
  aimed(line: THREE.Vector3): void;
}

/** The own ship's flight computer and the shoves and kicks of every ship (see the head of this file). */
export class Helm {
  /** X is held: the flight computer turns the own ship towards `flipGoal`, fixed when the flip started. */
  flipping = false;
  private readonly flipGoal = new THREE.Vector3();
  /** The nose points at the flip's goal (it beeps once when it gets there). */
  flipAligned = false;
  /**
   * The autopilot flies the own ship where its nose points (see flyByNose); in free drift the
   * input turns the nose and nothing else, and the ship slides on. On at the start of a round; T
   * switches to free drift and back at once.
   */
  autopilot = false;
  /** The nose is on a ship: the laser would hit now (see assistAim). */
  onTarget: OnTarget | null = null;
  /** The rival torpedo the aim assist holds, and the one the laser would hit now (see aimTarget): their marks turn orange. */
  aimLock: Torpedo | null = null;
  shotLock: Torpedo | null = null;
  /** The own drive burned in the last frame (see ignite). */
  private burning = false;
  /** When the next dodge is ready (game time, s). */
  private dodgeReadyAt = 0;
  /** Dodges the own pilot has fired, for the flight school's drill. */
  dodges = 0;
  /** The brake (it beeps once at rest). */
  readonly brake = new Brake();
  /**
   * The brake as a switch (see brakeManeuver): off, braking, or turning back to the attitude the
   * ship had when it began (`brakeHome`); and whether its key was down last frame.
   */
  brakePhase: 'off' | 'brake' | 'return' = 'off';
  private brakeHeld = false;
  readonly brakeHome = new THREE.Quaternion();
  /** The flight computer's output, reused from frame to frame. */
  private readonly computed: Controls = { ...IDLE };
  /** What the flight computer flew the own ship by in the last step, for the recorder. */
  flightMode: FlightMode = 'dead';
  /** The controls of a trembling hand (see tremble), filled anew each step. */
  private readonly trembled: Controls = { ...IDLE };
  /** The ground under the own ship while it rides it (see game/environment, outside). */
  private readonly hoverUnder: Ground = { normal: new THREE.Vector3(), gap: 0 };

  constructor(
    private readonly world: HelmWorld,
    private readonly hooks: Pick<HookPlay, 'flungUntil' | 'tethers'>,
    private readonly sparks: Sparks,
    private readonly cabin: Cabin,
    private readonly cues: HelmCues,
    /** The dice of a back-room clone's trembling hands. */
    private readonly chance: () => number = Math.random,
  ) {}

  /** A new round: no flip, no brake, free drift, the dodge ready. */
  reset() {
    this.flipping = false;
    this.brakePhase = 'off';
    this.autopilot = false;
    this.dodgeReadyAt = 0;
  }

  /** The Host's stick through a back-room clone's trembling hands, off by up to `amount` of a full deflection (see campaign/campaign, BLACK_SHAKE). */
  tremble(read: Readonly<Controls>, amount = BLACK_SHAKE): Controls {
    const shake = () => (this.chance() * 2 - 1) * amount;
    const hand = Object.assign(this.trembled, read);
    hand.yaw = Math.max(-1, Math.min(1, read.yaw + shake()));
    hand.pitch = Math.max(-1, Math.min(1, read.pitch + shake()));
    return hand;
  }

  /**
   * The brake, a switch like the hook, so the hands stay free: pressed, it remembers the ship's
   * whole attitude and brakes (see fly); pressed again, or at rest, it turns the ship
   * back to that attitude, so the Host looks exactly where it looked before; pressed during the
   * turn back, it brakes again towards the same attitude. The drive (W) breaks the whole maneuver
   * off at once, and so does steering past BRAKE_TAKEOVER during the turn back: the Host has the
   * nose then. Returns the phase this frame.
   */
  private brakeManeuver(controls: Readonly<Controls>): 'off' | 'brake' | 'return' {
    const me = this.world.me!;
    const live = this.cues.playing && me.alive;
    const held = live && this.cues.brakeKey;
    const pressed = held && !this.brakeHeld;
    this.brakeHeld = held;
    if (!live) return (this.brakePhase = 'off');
    if (pressed) {
      if (this.brakePhase === 'off') this.brakeHome.copy(me.flight.orientation);
      this.brakePhase = this.brakePhase === 'brake' ? 'return' : 'brake';
    }
    if (this.brakePhase !== 'off' && controls.thrust > 0) this.brakePhase = 'off';
    if (this.brakePhase === 'brake' && this.brake.rested) this.brakePhase = 'return';
    if (this.brakePhase === 'return' && Math.abs(controls.yaw) + Math.abs(controls.pitch) > BRAKE_TAKEOVER) this.brakePhase = 'off';
    return this.brakePhase;
  }

  /**
   * The own ship's flight computer. The brake (see brakeManeuver) turns the ship about flat and
   * burns against the flight with the full drive until the Host ends it or the ship is at rest;
   * the Host may steer meanwhile (to shoot, say), the drive burning only while the nose points
   * within BRAKE_AIM of against the flight, and let go of the stick the brake turns the nose back
   * against it; then the flight computer turns the ship back to the attitude it had. While the
   * flip is held, it only turns the nose against the flight and keeps it there; the pilot's drive
   * pushes once the nose points the right way. Otherwise it keeps the ship upright and, with the
   * autopilot, flies the ship where its nose points (see flyByNose).
   */
  fly(controls: Readonly<Controls>): Controls {
    const me = this.world.me!;
    const flight = me.flight;
    const phase = this.brakeManeuver(controls);
    if (phase === 'brake') {
      this.flightMode = 'brake';
      this.flipping = false;
      this.aimTarget();
      const rested = this.brake.rested;
      const out = this.brake.fly(flight, controls, me.drive * me.perks.drive, this.computed);
      if (this.brake.rested && !rested) this.cabin.beep(660, 0.08);
      if (Math.abs(controls.yaw) + Math.abs(controls.pitch) > BRAKE_STEER) {
        // the Host steers: the nose is the Host's, and the drive only burns against the flight
        out.yaw = controls.yaw;
        out.pitch = controls.pitch;
        if (flight.noseAngleTo(retrograde.copy(flight.velocity).negate()) > BRAKE_AIM) out.thrust = 0;
        return this.assistAim(out);
      }
      // the nose held against the flight, and the aim assist on a rival there: a ship on the tail
      // lies a few degrees off the line the brake flips onto, and a pointer that close to the
      // center is no steering yet (BRAKE_STEER)
      return this.assistAim(out);
    }
    this.brake.release();
    if (phase === 'return') {
      this.flightMode = 'brake';
      this.flipping = false;
      this.aimTarget();
      const turn = flight.attitude(this.brakeHome, 2.5, homeTurn);
      const out = Object.assign(this.computed, controls, { yaw: turn.yaw, pitch: turn.pitch, roll: turn.roll, thrust: 0 });
      if (turn.off < BRAKE_HOME) {
        this.brakePhase = 'off';
        this.cabin.beep(880, 0.06);
      }
      return out;
    }
    const flipping = this.cues.playing && this.cues.flipKey && me.alive;
    if (!flipping) {
      this.flipping = false;
      // flung off the hook: the flight computer turns the nose onto the new course, unless the
      // pilot steers, and the autopilot does not brake the swing meanwhile
      const flung = this.world.time < this.hooks.flungUntil && me.alive;
      // in free drift the pointer turns the nose and the ship slides on
      this.flightMode = !me.alive ? 'dead' : !this.autopilot ? 'free' : flung ? 'swing' : 'autopilot';
      const out = this.autopilot && me.alive && !flung ? this.trimDrift(this.cruising(controls)) : Object.assign(this.computed, controls);
      if (flung && Math.abs(controls.yaw) + Math.abs(controls.pitch) < FLING_STEER && flight.velocity.lengthSq() > 1) flight.steer(flight.velocity, 3, out);
      return this.assistAim(me.alive ? this.gateAssist(keepUpright(flight, out)) : keepUpright(flight, out));
    }
    this.flightMode = 'flip';
    if (!this.flipping) {
      // the goal is fixed when the flip starts: against the flight, or straight behind the nose
      // at rest; so a burn held past standstill speeds the ship up backwards instead of flipping again
      this.flipping = true;
      this.flipAligned = false;
      if (flight.velocity.lengthSq() > BRAKE_REST * BRAKE_REST) this.flipGoal.copy(flight.velocity).negate().normalize();
      else flight.forward(this.flipGoal).negate();
    }
    this.aimTarget();
    const aligned = flight.noseAngleTo(this.flipGoal) < BRAKE_BURN_ANGLE;
    if (aligned && !this.flipAligned) this.cabin.beep(660, 0.08);
    this.flipAligned = aligned;
    // a flat turn, the ship held upright meanwhile (see FlightModel.flip)
    const out = keepUpright(flight, flight.flip(this.flipGoal, 3, Object.assign(this.computed, controls)));
    // the drive only pushes once the nose points the right way, never sideways during the turn
    out.thrust = aligned ? controls.thrust : 0;
    return out;
  }

  /**
   * A drill's cruise (see HelmCues.cruise): with the autopilot, the drive burns along the nose as
   * far as the ship is slower than the cruise along it, easing in over CRUISE_EASE (units/s), so a
   * Host who only turns and slides never sits still; the Host's own drive held pushes as ever.
   */
  private cruising(controls: Readonly<Controls>): Readonly<Controls> {
    const cruise = this.world.school ? this.cues.cruise : 0;
    if (cruise <= 0 || controls.thrust >= 1) return controls;
    const flight = this.world.me!.flight;
    const ahead = flight.velocity.dot(flight.forward(nose));
    if (ahead >= cruise) return controls;
    return Object.assign(this.cruised, controls, { thrust: Math.max(controls.thrust, Math.min(1, (cruise - ahead) / CRUISE_EASE)) });
  }

  /** The controls a cruise hands on (see cruising), the same object every frame. */
  private readonly cruised: Controls = { ...IDLE };

  /**
   * The gate assist of the own ship (see ship/computer gateAssist): off the housings of the rings
   * standing (a race's gates, Capture the Flag's bases, a ring course's rings) and into the one it
   * flies for next (a race's gate it aims at, a ring course's next ring or pipe), as every bot's
   * flight computer has it.
   */
  private gateAssist(out: Controls): Controls {
    const world = this.world;
    const me = world.me!;
    const school = world.school;
    const rings = world.rings.length || !school ? world.rings : school.rings;
    const aim = world.course && !school && me.finish < 0 ? aimGate(me, world.course) : -1;
    const through = school ? school.nextOpening : world.course && aim >= 0 ? world.rings[world.course.ringIndex(aim, me.ways)] : null;
    return gateAssist(me.flight, rings, through, me.radius, out);
  }

  /**
   * Aim assist: a ship or a rival's torpedo in sight within AIM_ASSIST_ANGLE of the nose pulls the nose onto it,
   * the firmer the closer it already is, and the less the pilot steers away. The bots aim
   * with a computer too; the pilot still pulls the trigger. Sets `onTarget` to what the laser
   * would hit now.
   */
  private assistAim(out: Controls): Controls {
    const target = this.aimTarget();
    if (!target) return out;
    const flight = this.world.me!.flight;
    toAim.subVectors(target instanceof Ship ? target.flight.position : target.position, flight.position);
    this.cues.aimed(toAim);
    return assistAim(flight, toAim, out);
  }

  /**
   * The ship or rival torpedo in sight closest to the nose within AIM_ASSIST_ANGLE, not of the own
   * side, or null (`aimLock` the torpedo, when it is one); sets `onTarget` to what the laser would
   * hit now: the closest hull, whoever's, in sight within the laser's reach whose radius covers
   * the nose, as the laser's own hit test sees it, or a torpedo nearer than that hull, which the
   * beam takes first. Only the nose counts, never the pointer.
   * It runs while the brake or the flip turns the nose too, so the crosshair always tells.
   */
  aimTarget(): Ship | Torpedo | null {
    const world = this.world;
    const me = world.me!;
    const flight = me.flight;
    this.onTarget = null;
    this.aimLock = null;
    this.shotLock = null;
    if (!me.alive) return null;
    const nose = flight.forward(forward);
    let target: Ship | Torpedo | null = null;
    let angle = AIM_ASSIST_ANGLE;
    // the hull the laser would hit: the nose within its radius as seen from here, the closest
    let hit: Ship | null = null;
    let hitRange = LASER_RANGE;
    for (const ship of world.ships) {
      if (ship === me || !ship.alive) continue;
      const line = toAim.subVectors(ship.flight.position, flight.position);
      const range = line.length();
      if (range > LASER_RANGE) continue;
      const off = angleTo(nose, line);
      const onHull = off < ship.radius / Math.max(range, 1) && range < hitRange;
      // the assist never pulls the nose onto the own side, though the laser hits it as any other
      const assist = off < angle && range <= AIM_ASSIST_RANGE && !ship.allyOf(me);
      if ((!onHull && !assist) || !world.field.lineOfSight(flight.position, ship.flight.position)) continue;
      if (onHull) {
        hit = ship;
        hitRange = range;
      }
      if (assist) {
        target = ship;
        angle = off;
      }
    }
    if (hit) this.onTarget = hit.allyOf(me) ? 'friend' : hit.tailToward(toAim.subVectors(hit.flight.position, flight.position)) ? 'drive' : 'armor';
    // a torpedo is taken like a ship: the laser sets it off, so the assist pulls onto a rival's
    let shot: Torpedo | null = null;
    for (const torpedo of world.torpedoes.list) {
      // the own torpedo leaving the tube is not hit by the own laser (see Torpedoes.raycast)
      if (torpedo.shooter === me && world.time - torpedo.bornAt < TORPEDO_ARMING) continue;
      const line = toAim.subVectors(torpedo.position, flight.position);
      const range = line.length();
      if (range > LASER_RANGE) continue;
      const off = angleTo(nose, line);
      const onIt = off < TORPEDO_SIGHT / Math.max(range, 1) && range < hitRange;
      const rival = torpedo.shooter !== me && !torpedo.shooter.allyOf(me);
      const assist = rival && off < angle && range <= AIM_ASSIST_RANGE;
      if ((!onIt && !assist) || !world.field.lineOfSight(flight.position, torpedo.position)) continue;
      if (onIt) {
        shot = torpedo;
        hitRange = range;
      }
      if (assist) {
        target = torpedo;
        angle = off;
      }
    }
    if (shot) {
      this.onTarget = shot.shooter === me || shot.shooter.allyOf(me) ? 'friend-torpedo' : 'torpedo';
      if (this.onTarget === 'torpedo') this.shotLock = shot;
    }
    if (target && !(target instanceof Ship)) this.aimLock = target;
    return target;
  }

  /**
   * What the overdrive flies at (see overdriveShove): whatever the aim assist holds (a ship or a
   * torpedo), else the first thing the laser would hit on the nose's line (rock, ice, junk,
   * wreckage, the battleship, a ring and the other solids), with how it moves there, else the
   * point AIM_ASSIST_RANGE ahead, at rest. So after the shove the ship flies where the crosshair shows.
   */
  crosshairMark(): { position: THREE.Vector3; velocity: THREE.Vector3 } {
    const world = this.world;
    const me = world.me!;
    const mark = this.markAhead;
    const target = this.aimTarget();
    if (target) {
      const flight = target instanceof Ship ? target.flight : target;
      mark.position.copy(flight.position);
      mark.velocity.copy(flight.velocity);
      return mark;
    }
    const origin = me.nose(muzzle);
    const direction = me.flight.forward(forward);
    const reach = world.field.air ? reachIn(world.field.air, origin, direction, SIGHT_DEPTH, LASER_RANGE) : LASER_RANGE;
    return markOnLine(world.field, origin, direction, reach, this.markStops, mark);
  }
  /** What stops the overdrive's line besides rock (see crosshairMark): wreckage, the battleship, the other solids. */
  private readonly markStops: LineStop[] = [
    (origin, direction, reach, velocity) => {
      const wreck = this.world.wrecks.raycast(origin, direction, reach);
      if (wreck) velocity.copy(wreck.wreck.velocity);
      return wreck?.distance ?? null;
    },
    (origin, direction, reach, velocity) => {
      const hull = this.world.fleet?.raycast(origin, direction, reach, this.world.field.clock) ?? null;
      if (hull) velocity.copy(this.world.fleet!.velocity);
      return hull?.distance ?? null;
    },
    standingStop((origin, direction, reach) => this.world.solids.ray(origin, direction, reach)),
  ];
  private readonly markAhead = { position: new THREE.Vector3(), velocity: new THREE.Vector3() };

  /** E: the overdrive, a last resort, at whatever the crosshair shows; see OVERDRIVE_RECHARGE. */
  overdrive() {
    const me = this.world.me!;
    if (me.alive && me.perks.overdrive && this.world.time >= me.overdriveReadyAt) this.shove(me, this.crosshairMark());
  }

  /**
   * A ship's overdrive fires (see OVERDRIVE_RECHARGE): its shove onto the line to `mark` (null: along
   * the nose), and in a race the boost's heat and its cap (see BOOST_CAP), and a burnout past the
   * gauge's limit: the drive dark, the hull hurt.
   */
  shove(ship: Ship, mark: { position: THREE.Vector3; velocity: THREE.Vector3 } | null) {
    const world = this.world;
    const now = world.time;
    const race = world.roundMode === 'race' && !world.school;
    ship.overdriveReadyAt = now + (race ? BOOST_RECHARGE : OVERDRIVE_RECHARGE);
    // the shove onto the line, through the drive over OVERDRIVE_SECONDS (see overdriveSteps),
    // which the clone feels as it comes
    overdriveShove(ship.flight, mark, ship.overdrivePending);
    ship.overdriveLeft = OVERDRIVE_SECONDS;
    ship.overdriveCap = race ? Math.max(ship.flight.velocity.length(), BOOST_CAP) : Infinity;
    if (!race) ship.overheatDrive(now + OVERDRIVE_DRIVE_COOLDOWN);
    const burnt = race && ship.driveHeat.shove(now);
    devlog?.add({ kind: 'act', t: now, ship: ship.name, act: 'overdrive', detail: race ? `heat ${Math.round(ship.driveHeat.read(now))}${burnt ? ' burnt out' : ''}` : '' });
    this.cues.trail(ship);
    if (ship === world.me) {
      this.cabin.jolt(2);
      this.cabin.play('explosion', { volume: 1.4, rate: 0.7 });
      this.cabin.flash(now, burnt ? t('Drive burned out') : t('Overdrive'), burnt ? 2 : 1.2);
    }
    if (!burnt) return;
    // past the gauge's limit the drive burns out: dark for a while, the hull hurt (see Ship.burnOut)
    this.sparks.sparks(ship.toWorld(scratch.set(0, 0, ship.radius * 0.9)), PLATING_COLOR, 60);
    if (ship === world.me) this.cabin.beep(220, 0.3, 0.2);
    if (ship.burnOut(now) === 'destroyed') world.destroyed(ship, null, 'burnout');
  }

  /** A thruster key tapped twice, or LB: the dodge; see DODGE_RECHARGE. */
  dodge(direction: { x: number; y: number }) {
    const me = this.world.me!;
    if (!me.alive || !me.perks.dodge || this.world.time < this.dodgeReadyAt) return;
    this.dodgeReadyAt = this.world.time + DODGE_RECHARGE;
    this.dodges++;
    this.thrusterKick(me, direction);
    this.cabin.jolt(0.8);
    this.cabin.play('explosion', { volume: 0.5, rate: 2.6 });
  }

  /** A ship kicks its thrusters, sideways or up or down in its own frame: the dodge, and a bot's shove (see Bot.shove). */
  thrusterKick(ship: Ship, direction: { x: number; y: number }) {
    // it pushes over its fraction of a second (see Ship.dodgeStep), a damaged thruster weaker
    ship.kickJets(scratch.set(direction.x, direction.y, 0));
  }

  /** The drive lights: the first moment of a burn is felt, with a jolt and a thump through the hull. */
  ignite(controls: Readonly<Controls>) {
    const me = this.world.me!;
    const burning = me.alive && controls.thrust > 0.5 && !me.driveOffline(this.world.time) && !me.flight.limited;
    if (burning && !this.burning) {
      this.cabin.jolt(0.35);
      this.cabin.play('explosion', { volume: 0.45, rate: 0.45 });
    }
    this.burning = burning;
  }

  /** T: the autopilot on or off. */
  toggleAutopilot() {
    this.autopilot = !this.autopilot;
    // nose and flight part from here on: the Course marker shows where the ship really flies
    if (!this.autopilot) this.cues.flashCourse();
    this.cabin.beep(this.autopilot ? 880 : 440, 0.08);
  }

  /**
   * The autopilot: the ship flies where its nose points (see flyByNose). Right after a dodge and
   * on a swing the drift is the point: the input turns the nose as in free drift; so it is in a
   * flight school drill that asks for it (the hook's drift past its rock, see Drill.keepsDrift).
   */
  private trimDrift(controls: Readonly<Controls>): Controls {
    const out = Object.assign(this.computed, controls);
    const world = this.world;
    const me = world.me!;
    if (world.time < this.dodgeReadyAt - DODGE_RECHARGE + DODGE_DRIFT || this.hooks.tethers.has(me) || (world.school && this.cues.keepDrift)) {
      this.flightMode = 'swing';
      return out;
    }
    const ground = outside(world.field, me, MAX_STEP, gravity, this.hoverUnder);
    return flyByNose(me.flight, controls, gravity, out, ground);
  }
}
