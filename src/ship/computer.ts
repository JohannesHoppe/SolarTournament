import * as THREE from 'three';
import type { Controls } from '../input/input';
import { MAIN_THRUST, MAX_SPEED, RCS_THRUST, type FlightModel } from './flight';
import { atan2, hypot } from '../detmath';
import { ringBand, ringRim } from '../world/gates';
import type { AsteroidField, RayHit } from '../world/asteroids';

/** The upright hold rolls at full rate from this roll error on (1/rad): firm, without overshooting. */
const UPRIGHT_GAIN = 1.2;
/** The upright hold fades out between these steepness values of the nose (sine of the climb angle: about 45° and 65°). */
const UPRIGHT_LET_GO = 0.7;
const UPRIGHT_FREE = 0.9;
/** The brake burns once the nose is this close to retrograde (rad); the flip lets the drive fire there too. */
export const BRAKE_BURN_ANGLE = 0.2;
/** The brake eases the burn over the last BRAKE_EASE seconds of full thrust (s). */
export const BRAKE_EASE = 0.3;
/** Below this speed the brake counts the ship as at rest (units/s, 1 m/s). */
export const BRAKE_REST = 20;
/** Once at rest, the brake only burns again above this speed (units/s, 2 m/s). */
const BRAKE_RESUME = 40;
/**
 * Below this speed the brake stops the ship with the thrusters alone and does not turn it
 * (units/s, 50 m/s): the thrusters take it out in about the time a flip would take. A brake
 * that started a flip goes on flipping and burning down to BRAKE_SETTLE (units/s, 15 m/s),
 * though the thrusters take out drift during the turn; only the last few m/s are left to the
 * thrusters, so a slow drift that wanders in direction cannot make the ship flip back and forth.
 */
const BRAKE_FINE = 1000;
const BRAKE_SETTLE = 300;

/** The aim assist takes ships within this angle of the nose (rad, about 4°) and this distance (units, 2 km). */
export const AIM_ASSIST_ANGLE = 0.07;
export const AIM_ASSIST_RANGE = 40000;

/** One more thing on the nose's line besides rock (see markOnLine): how far along it within `reach` it stops the line, its velocity into `velocity`, or null. */
export type LineStop = (origin: THREE.Vector3, direction: THREE.Vector3, reach: number, velocity: THREE.Vector3) => number | null;
/** A LineStop of something standing still, from how far along a line it stops it (or null). */
export const standingStop =
  (ray: (origin: THREE.Vector3, direction: THREE.Vector3, reach: number) => number | null): LineStop =>
  (origin, direction, reach, velocity) => {
    const at = ray(origin, direction, reach);
    if (at !== null) velocity.set(0, 0, 0);
    return at;
  };
const markHit: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };

/**
 * What lies on the nose's line from `origin` along `direction` within `reach`, for the overdrive
 * (see overdriveShove): the first of the field's rock and the `stops`, with how it moves there,
 * else the point AIM_ASSIST_RANGE ahead at rest; into `mark`.
 */
export function markOnLine(field: AsteroidField, origin: THREE.Vector3, direction: THREE.Vector3, reach: number, stops: readonly LineStop[], mark: { position: THREE.Vector3; velocity: THREE.Vector3 }) {
  mark.velocity.set(0, 0, 0);
  let found = false;
  const rock = field.raycast(origin, direction, reach, false, markHit);
  if (rock) {
    reach = rock.distance;
    found = true;
    if (rock.asteroid) field.surfaceVelocity(rock.asteroid, mark.position.copy(origin).addScaledVector(direction, reach), mark.velocity);
  }
  for (const stop of stops) {
    const at = stop(origin, direction, reach, mark.velocity);
    if (at === null) continue;
    reach = at;
    found = true;
  }
  mark.position.copy(origin).addScaledVector(direction, found ? reach : AIM_ASSIST_RANGE);
  return mark;
}
/** How hard the aim assist pulls at most (0..1), and the steering gain it pulls with. */
const AIM_ASSIST_STRENGTH = 0.85;
const AIM_ASSIST_GAIN = 6;

const up = new THREE.Vector3();
const assistSteer = { yaw: 0, pitch: 0 };

/**
 * Aim assist: a ship `toTarget` away (world, from the ship) within AIM_ASSIST_ANGLE of the nose
 * pulls the nose onto it, the firmer the closer it already is, and the less the commands in `out`
 * turn the nose elsewhere. The bots aim with a computer too; the pilot still pulls the trigger.
 */
export function assistAim(flight: FlightModel, toTarget: THREE.Vector3, out: Controls): Controls {
  const angle = flight.noseAngleTo(toTarget);
  if (angle >= AIM_ASSIST_ANGLE) return out;
  flight.steer(toTarget, AIM_ASSIST_GAIN, assistSteer);
  const pull = AIM_ASSIST_STRENGTH * (1 - angle / AIM_ASSIST_ANGLE) * (1 - THREE.MathUtils.smoothstep(hypot(out.yaw, out.pitch), 0.3, 0.8));
  out.yaw += (assistSteer.yaw - out.yaw) * pull;
  out.pitch += (assistSteer.pitch - out.pitch) * pull;
  return out;
}
const drift = new THREE.Vector3();
const retrograde = new THREE.Vector3();

/** The gate assist looks this far ahead (s): a flight that reaches the next ring's housings later is left alone. */
export const GATE_ASSIST_HORIZON = 3;
/** The gate assist moves the flight's crossing to this many ship radii inside the opening's rim (about 34 m on an interceptor). */
export const GATE_ASSIST_CLEAR = 2;
/** The least time the gate assist reckons with to the housings' face (s), so its push stays finite at the face itself. */
const GATE_ASSIST_LAST = 0.1;
/** A ring a ship flies for: its center, which way it faces (either way counts) and its opening's radius (units); a pipe's section (see Markers.pipe) with its `tube`, its wall's thickness and its length (units). */
export interface Opening {
  center: THREE.Vector3;
  facing: THREE.Vector3;
  radius: number;
  tube?: { wall: number; length: number };
}
const toOpening = new THREE.Vector3();
const nearAt = new THREE.Vector3();
const farAt = new THREE.Vector3();
const away = new THREE.Vector3();
const assistPush = new THREE.Vector3();
const coasting = new THREE.Vector3();
const drivePush = new THREE.Vector3();
const NO_PUSH = new THREE.Vector3();
/** The band of housings (or a pipe's wall) of the ring at hand (see ringBand). */
const band = { inner: 0, outer: 0, depth: 0 };

/** What the thrusters push a ship at most (units/s²): RCS_THRUST, less a damage. */
const thrusters = (flight: FlightModel) => RCS_THRUST * Math.max(flight.thrusterFactor, 0.05);

/** Where a ship's flight, flying on as it does under `push` (units/s²), lies across the axis of `gate` in `time` seconds (written into `out`, from the axis); how far from it. */
function across(flight: FlightModel, gate: Opening, time: number, push: THREE.Vector3, out: THREE.Vector3): number {
  out.copy(flight.position).addScaledVector(flight.velocity, time).addScaledVector(push, (time * time) / 2).sub(gate.center);
  return out.addScaledVector(gate.facing, -out.dot(gate.facing)).length();
}

/**
 * The push (units/s²) that keeps a ship's flight, flying on under `push` (units/s², the drive's),
 * off the housings of `gate`, its direction written into `out` (a unit vector across the axis), 0
 * when the flight meets none of them within GATE_ASSIST_HORIZON: the flight's way through the
 * housings' depth, from where the hull reaches their near face to where it leaves the far one,
 * moved inside the opening (GATE_ASSIST_CLEAR ship radii from the rim) or out past the ring (as far
 * beyond its outermost part), whichever is the shorter way; for the ring the ship flies `through`,
 * into the opening wherever the way meets the band of housings. The push covers that way in the
 * time left to the near face.
 */
function keepOff(flight: FlightModel, gate: Opening, through: boolean, shipRadius: number, push: THREE.Vector3, within: number, out: THREE.Vector3): number {
  const closing = flight.velocity.dot(gate.facing);
  const along = toOpening.subVectors(gate.center, flight.position).dot(gate.facing);
  // flying away from the ring's plane, or along it
  if (closing * along <= 0) return 0;
  if (gate.tube) {
    band.inner = gate.radius;
    band.outer = gate.radius + gate.tube.wall;
    band.depth = gate.tube.length;
  } else ringBand(gate.radius, band);
  const speed = Math.abs(closing);
  const near = Math.max(0, (Math.abs(along) - band.depth / 2 - shipRadius) / speed);
  if (near > within) return 0;
  const far = (Math.abs(along) + band.depth / 2) / speed;
  const inNear = across(flight, gate, near, push, nearAt);
  const inFar = across(flight, gate, far, push, farAt);
  const outer = (gate.tube ? band.outer : ringRim(gate.radius).outer) + shipRadius;
  const least = Math.min(inNear, inFar);
  const most = Math.max(inNear, inFar);
  const clear = gate.radius - shipRadius * GATE_ASSIST_CLEAR;
  // inside the opening all the way, or past the ring all the way
  if (most <= gate.radius - shipRadius || least >= outer) return 0;
  const inward = most - clear;
  const outward = outer + shipRadius * (GATE_ASSIST_CLEAR - 1) - least;
  const left = Math.max(GATE_ASSIST_LAST, near);
  // the way the thrusters can move the flight in the time left: a way they cannot cover gives way to the other one they can
  const reach = (thrusters(flight) * left * left) / 2;
  const preferIn = (through && least < band.outer + shipRadius) || inward <= outward;
  const into = preferIn ? inward <= reach || outward > reach : !(outward <= reach || inward > reach);
  const from = (into ? inNear >= inFar : inNear <= inFar) ? nearAt : farAt;
  if (from.lengthSq() < 1) return 0;
  out.copy(from).normalize();
  if (into) out.negate();
  return (2 * (into ? inward : outward)) / (left * left);
}

/** When the flight reaches the middle plane of `gate` (s), flying on as it does; Infinity when it flies away from it. */
function arrival(flight: FlightModel, gate: Opening): number {
  const time = toOpening.subVectors(gate.center, flight.position).dot(gate.facing) / flight.velocity.dot(gate.facing);
  return time > 0 ? time : Infinity;
}

/**
 * The push (units/s²) that keeps the flight, flying on under `push`, off every ring's housings
 * (see keepOff), the ring needing the most first; its direction in `out`. Of the rings besides
 * the one it flies `through`, only those it reaches first count: it turns for the rings after.
 */
function keepOffAll(flight: FlightModel, rings: readonly Opening[], through: Opening | null, shipRadius: number, push: THREE.Vector3, out: THREE.Vector3): number {
  let need = through ? keepOff(flight, through, true, shipRadius, push, GATE_ASSIST_HORIZON, out) : 0;
  const first = Math.min(GATE_ASSIST_HORIZON, through ? arrival(flight, through) : Infinity);
  for (const ring of rings) {
    if (ring.center === through?.center) continue;
    const more = keepOff(flight, ring, false, shipRadius, push, first, away);
    if (more > need) {
      need = more;
      out.copy(away);
    }
  }
  return need;
}

/**
 * The gate assist: where the flight, flying on as it does, would strike the housings of a ring
 * (`rings`, the rings standing, and `through`, the one the ship flies for next) within
 * GATE_ASSIST_HORIZON, the flight computer keeps it off them (see keepOff): into the opening of
 * the ring it flies for, past or through any other by the shorter way. The thrusters push the
 * flight clear before the housings' face (the ring needing the most of it first), never harder
 * than they give (RCS_THRUST, less a damage); where they could not against the drive's push (a
 * Host turning for the next bend early), the drive is held back while it lasts. What else asks
 * of the thrusters (the Host's own, the autopilot's taking out of drift) keeps the share the
 * assist leaves. Every ship's flight computer has it, a Host's and a bot's alike. Writes into
 * `out`.
 */
export function gateAssist(flight: FlightModel, rings: readonly Opening[], through: Opening | null, shipRadius: number, out: Controls): Controls {
  if (!through && !rings.length) return out;
  // the drive's push as commanded (along the nose; at the speed limit none of it along the flight, see FlightModel.update)
  flight.forward(drivePush).multiplyScalar(MAIN_THRUST * flight.driveFactor * THREE.MathUtils.clamp(out.thrust, 0, 1));
  const speed = flight.velocity.length();
  if (speed >= MAX_SPEED) {
    const faster = drivePush.dot(flight.velocity) / speed;
    if (faster > 0) drivePush.addScaledVector(flight.velocity, -faster / speed);
  }
  let need = keepOffAll(flight, rings, through, shipRadius, out.thrust > 0 ? drivePush : NO_PUSH, assistPush);
  // the drive held back where the thrusters alone could not keep the flight clear against its push, and the flight coasting needs less
  if (out.thrust > 0 && need > thrusters(flight)) {
    const coast = keepOffAll(flight, rings, through, shipRadius, NO_PUSH, coasting);
    if (coast < need) {
      out.thrust = 0;
      need = coast;
      assistPush.copy(coasting);
    }
  }
  if (need <= 0) return out;
  const push = Math.min(1, need / thrusters(flight));
  flight.toLocalDirection(assistPush, assistPush);
  // strafeZ pushes along the nose (-Z)
  out.strafeX = assistPush.x * push + out.strafeX * (1 - push);
  out.strafeY = assistPush.y * push + out.strafeY * (1 - push);
  out.strafeZ = -assistPush.z * push + out.strafeZ * (1 - push);
  const total = hypot(out.strafeX, out.strafeY, out.strafeZ);
  if (total > 1) {
    out.strafeX /= total;
    out.strafeY /= total;
    out.strafeZ /= total;
  }
  return out;
}

/**
 * The Host does not roll; the flight computer keeps the ship upright to the arena (its north pole
 * is up), so there is always a horizon. In steep climbs and dives it lets go, so a loop is not
 * fought halfway through. Writes the roll into `out`.
 */
export function keepUpright(flight: FlightModel, out: Controls): Controls {
  flight.toLocalDirection(up.set(0, 1, 0), up);
  // the ship's nose is -Z, so |up.z| is how steeply it points up or down
  const hold = 1 - THREE.MathUtils.smoothstep(Math.abs(up.z), UPRIGHT_LET_GO, UPRIGHT_FREE);
  out.roll = THREE.MathUtils.clamp(atan2(up.x, up.y) * UPRIGHT_GAIN, -1, 1) * hold;
  return out;
}

/**
 * The brake (while it is on, a switch the Host taps on and off, see Helm.brakeManeuver in game/helm): the flight computer turns the ship about flat and burns against the flight
 * until it is at rest, the thrusters pushing against the flight while the nose swings round and
 * taking out the drift across the nose once it points back; slow, the thrusters stop it alone. At rest it holds still until gravity has pulled the ship clearly out of rest.
 */
export class Brake {
  /** The ship is at rest. */
  rested = false;
  /** The brake is flipping the ship to burn (see BRAKE_FINE). */
  private flipping = false;

  /** The brake let go. */
  release() {
    this.rested = this.flipping = false;
  }

  /**
   * Writes the commands for one step into `out`, from the Host's `controls` and the health of
   * the drive (`drive`: its health times the hangar's step, as FlightModel.driveFactor carries it; a damaged drive pushes less, so the burn eases off later; an upgraded one pushes more, so it eases off sooner).
   */
  fly(flight: FlightModel, controls: Readonly<Controls>, drive: number, out: Controls): Controls {
    const speed = flight.velocity.length();
    // at rest the brake holds still until gravity has pulled the ship clearly out of rest, so
    // it does not flicker between resting and burning; the ship rights itself meanwhile
    if (speed < (this.rested ? BRAKE_RESUME : BRAKE_REST)) {
      this.rested = true;
      this.flipping = false;
      keepUpright(flight, Object.assign(out, controls)).thrust = 0;
      return out;
    }
    this.rested = false;
    // the drift in ship space (the nose is -Z): +Z is the speed the drive brakes once flipped
    flight.toLocalDirection(flight.velocity, drift);
    retrograde.copy(flight.velocity).negate();
    const aligned = flight.noseAngleTo(retrograde) < BRAKE_BURN_ANGLE;
    this.flipping = speed > BRAKE_FINE || (this.flipping && speed > BRAKE_SETTLE);
    if (this.flipping) {
      // a flat turn, the ship held upright meanwhile, so it swings round about the arena's up
      keepUpright(flight, flight.flip(retrograde, 3, Object.assign(out, controls)));
      // the burn eases off at the end, so the ship comes to rest instead of reversing
      out.thrust = aligned ? Math.min(1, Math.max(0, drift.z) / (MAIN_THRUST * Math.max(drive, 0.05) * BRAKE_EASE)) : 0;
    } else {
      // the last few m/s: the nose stays where it is and the thrusters stop the ship, so a slow
      // drift that wanders in direction cannot make the ship flip back and forth
      keepUpright(flight, Object.assign(out, controls)).thrust = 0;
      out.strafeZ = THREE.MathUtils.clamp(drift.z / (RCS_THRUST * BRAKE_EASE), -1, 1);
    }
    if (this.flipping && !aligned) {
      // while the nose swings round, the thrusters push straight against the flight, along all
      // three axes at once: taking out only the drift across the swinging nose would drag the
      // flight round with it, bending it off its line instead of stopping it
      // (strafeZ pushes along the nose, -Z)
      const push = Math.min(1, speed / (RCS_THRUST * BRAKE_EASE)) / speed;
      out.strafeX = -drift.x * push;
      out.strafeY = -drift.y * push;
      out.strafeZ = drift.z * push;
      return out;
    }
    // the thrusters take out the drift across the nose, which the drive cannot reach
    out.strafeX = THREE.MathUtils.clamp(-drift.x / (RCS_THRUST * BRAKE_EASE), -1, 1);
    out.strafeY = THREE.MathUtils.clamp(-drift.y / (RCS_THRUST * BRAKE_EASE), -1, 1);
    return out;
  }
}
