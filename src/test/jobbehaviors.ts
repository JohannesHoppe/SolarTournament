import * as THREE from 'three';
import { atan2, cos, hypot, sin } from '../detmath';
import { COURIER_PLACES, MINING_PLACES, TARGET_ZONE, YARD_MIDDLE } from '../campaign/missions';
import { GROUND, RACK_HEIGHT } from '../world/yard';
import { LIGHT_STEP, WALL_TOP } from '../world/wall';
import { MAX_HEAT } from '../ship/ship';
import { LASER_RANGE } from '../ship/ship';
import { HOOK_FLING } from '../game/school';
import { HOOK_RANGE } from '../game/hook';
import { CHARGE_BLAST } from '../game/charges';
import { wellMu } from '../game/orbit';
import type { Asteroid } from '../world/asteroids';
import type { Ship } from '../ship/ship';
import { HATCHES, TOWER_HALF } from '../world/bridgetower';
import { GROOVE_WAY, inGrooves, surfaceHeight as phobosHeight } from '../world/phobos';
import { standard, type Behavior, type Intent } from './jobhost';
import type { JobWorld } from './jobs';

/**
 * What the simulated Host (see jobhost) does in a drill that asks for a maneuver of its own, by
 * job and by the drill's place in it; every other drill it flies as the default does. Each is a
 * pilot's way of doing what the drill's line asks, read off what the HUD and the window show.
 */

/** It fires while its laser is cooler than this (see Ship.heat), so it never locks up. */
const HOT = MAX_HEAT - 30;
/** It keeps this far off a rock's surface to wait for a glint among its pieces (units, 100 m). */
const CUT_STANDOFF = 2000;
/** It sets a charge this far off a rock's mean surface (units, 25 m): well within CHARGE_REACH. */
const CHARGE_STANDOFF = 500;
/** It waits for its charge this much farther off than the blast reaches (units, 50 m). */
const BLAST_MARGIN = 1000;
/** A marker on a rock sits on its middle as the step began; the rock may have drifted a little since (units, 2.5 m). */
const MARKER_SLACK = 50;
/** On target: the nose within this share of the target's apparent size. */
const ON = 0.6;

const aim = new THREE.Vector3();
const away = new THREE.Vector3();

/** Whether the nose points at a sphere (center, radius) closely enough to hit it. */
function onTarget(world: JobWorld, center: THREE.Vector3, radius: number): boolean {
  const flight = world.me.flight;
  const distance = center.distanceTo(flight.position);
  return flight.noseAngleTo(aim.subVectors(center, flight.position)) < (radius * ON) / Math.max(distance, 1);
}

/** Fire while on target, in reach, and the laser cool enough. */
const fireAt = (world: JobWorld, center: THREE.Vector3, radius: number) =>
  onTarget(world, center, radius) && center.distanceTo(world.me.flight.position) < LASER_RANGE * world.me.perks.laserReach * 0.95 && !world.me.overheated && world.me.heat < HOT;

/** The rock whose middle the marker sits on, if any: a marker on a rock asks for it cut. */
function rockAt(world: JobWorld, point: THREE.Vector3 | null): Asteroid | null {
  if (!point) return null;
  for (const rock of world.field.asteroids.values()) if (!rock.solid && rock.object.position.distanceTo(point) < MARKER_SLACK) return rock;
  return null;
}

/**
 * Breaking rock for its ore (First Cut, Cut and Haul, the mining runs): on a marker on a rock it
 * flies close in on the side it comes from and sets a charge (see game/charges), then flies clear
 * of the blast on the same side and waits for it; a marker on a glint of ore is flown through.
 */
const mine: Behavior = (world, pilot) => {
  // a charge of its own ticking close by: clear of its blast first, whatever the marker shows
  for (const set of world.charges.set) {
    const at = world.charges.positionOf(set, world.field, aim);
    if (at && at.distanceTo(world.me.flight.position) < CHARGE_BLAST + world.me.radius + BLAST_MARGIN) {
      world.note = `clear of the charge on ${set.rock}`;
      return { goto: at.clone().add(away.subVectors(world.me.flight.position, at).setLength(CHARGE_BLAST + world.me.radius + BLAST_MARGIN * 2)), look: at.clone() };
    }
  }
  const glint = world.waypoint;
  const rock = rockAt(world, glint);
  if (!glint) return standard(world, pilot);
  if (!rock) {
    // a glint still among the pieces it sprang from is waited for off them, until it drifts clear;
    // one come to rest against a rock that breaks is freed with a charge
    const among = world.field.overlap(glint, world.me.radius + 100);
    // a glint come to rest against a rock that breaks (on the ground under it, or in it) is freed with a charge
    const blocking = glintAtRest(glint) && world.chargesLeft > 0 ? blocker(world, glint) : null;
    if (blocking) return charge(world, blocking);
    if (!among || among.ground) return { goto: glint, cruise: 1200 };
    const center = among.object.position;
    world.note = `waiting for a glint in ${among.id}`;
    return { goto: center.clone().add(aim.subVectors(world.me.flight.position, center).setLength(among.radius + CUT_STANDOFF)), look: glint };
  }
  return charge(world, rock);
};

/** The piece of rock that breaks nearest a glint and close enough to keep the hull off it, if any. */
function blocker(world: JobWorld, glint: THREE.Vector3): Asteroid | null {
  let best: Asteroid | null = null;
  let nearest = world.me.radius * 2 + 100;
  for (const rock of world.field.asteroids.values()) {
    const gap = rock.object.position.distanceTo(glint) - rock.radius;
    if (gap < nearest && world.field.chargesFor(rock) > 0) {
      nearest = gap;
      best = rock;
    }
  }
  return best;
}

/** A glint that has not moved since the step before (come to rest on a world's ground). */
function glintAtRest(glint: THREE.Vector3): boolean {
  const was = lastGlint.get(glint);
  lastGlint.set(glint, glint.clone());
  return !!was && was.distanceTo(glint) < 0.01;
}
const lastGlint = new WeakMap<THREE.Vector3, THREE.Vector3>();

/** Flies close in to a rock on the side it comes from and sets a charge (see game/charges), then clear of the blast on the same side to wait for it. */
function charge(world: JobWorld, rock: Asteroid): Intent {
  const center = rock.object.position;
  const away = aim.subVectors(world.me.flight.position, center).normalize();
  // a charge of its own already ticking on the rock: clear of the blast, and wait
  if (world.charges.set.some((charge) => charge.rock === rock.id)) {
    world.note = `clear of the charge on ${rock.id}`;
    return { goto: center.clone().addScaledVector(away, rock.radius + CHARGE_BLAST + BLAST_MARGIN), look: center };
  }
  const spot = center.clone().addScaledVector(away, rock.meanRadius + CHARGE_STANDOFF);
  const close = world.charges.rockFor(world.field, world.me.flight.position, world.me.radius) === rock;
  world.note = `charge ${rock.id} r${Math.round(rock.radius)} at ${Math.round(center.distanceTo(world.me.flight.position))}`;
  return { goto: spot, look: center, charge: close && world.chargesLeft > 0, cruise: 1500 };
}

/** The hulls drifting at Patience, each shot before it strikes her (Docking Lane). */
const shootDrones: Behavior = (world, pilot) => (world.drone?.alive ? { fight: true, prey: world.drone, goto: world.waypoint } : standard(world, pilot));

/** The tug's winch on the hull's tail: shot at until the cable snaps (Repo Men). */
const shootWinch: Behavior = (world) => {
  const winch = world.waypoint;
  if (!winch || world.attempt?.reach === 0) return { fight: true, goto: winch };
  return { look: winch, fire: fireAt(world, winch, 400) };
};

/** The gel, left alone: the clone takes it (the launch ring's choice). */
const gel: Behavior = () => ({ idle: true });

/** Scout One scanned: the crosshair held on her from well within the scan's reach (The Drain). */
const scan: Behavior = (world, pilot) => {
  const scout = world.drone;
  if (!scout) return standard(world, pilot);
  const at = scout.flight.position;
  const spot = at.clone().add(aim.subVectors(world.me.flight.position, at).setLength(15000));
  return { goto: spot, look: at };
};

/** The hook fired once the nose is on what it is to bite, within its reach (its rock, the comet, Scout One). */
function hookOn(world: JobWorld, center: THREE.Vector3, radius: number): boolean {
  const distance = center.distanceTo(world.me.flight.position) - radius;
  return !world.hooked && distance < HOOK_RANGE * 0.8 && onTarget(world, center, radius);
}

/**
 * Swinging round a rock on the hook (Swing Shift, as the flight school's hook drill): the hook on
 * the rock it is put before, the drive along the swing until it is fast enough, and let go while
 * the swing carries it away from the rock.
 */
const swing: Behavior = (world, pilot) => {
  const rock = world.waypoint;
  const flight = world.me.flight;
  if (!rock) return { idle: true };
  if (!world.hooked) {
    if (pilot.memo.flung) return { goto: rock.clone().add(aim.subVectors(flight.position, rock).setLength(30000)) };
    const radius = rockAt(world, rock)?.radius ?? 1000;
    return { look: rock, hook: hookOn(world, rock, radius) };
  }
  const outward = aim.subVectors(flight.position, rock).normalize();
  const fast = flight.velocity.length() > HOOK_FLING * 1.15;
  if (fast && flight.velocity.dot(outward) > -0.2 * flight.velocity.length()) {
    pilot.memo.flung = true;
    return { hook: true, look: flight.position.clone().add(flight.velocity) };
  }
  // the drive along the swing
  return burnAlong(world);
};

/** The drive held along the flight (more swing on the hook). */
function burnAlong(world: JobWorld): Intent {
  return { through: true, goto: world.me.flight.position.clone().addScaledVector(world.me.flight.velocity, 3) };
}

/**
 * On the hook of the comet (Ride the Comet): hooked from within reach, then held on to, the nose on
 * the comet, sliding about it on the cable as a Host jinks: across the cable at RIDE_SLIDE, the way
 * turned now and then (every RIDE_SWITCH seconds), so a piece aimed where the hull would drift
 * meets empty space; never so fast that the swing's pull snaps the cable.
 */
const RIDE_SLIDE = 600;
const RIDE_SWITCH = [1.5, 3] as const;
const ride: Behavior = (world, pilot) => {
  const comet = world.waypoint;
  if (!comet) return { idle: true };
  const flight = world.me.flight;
  const memo = pilot.memo as { comet?: THREE.Vector3; at?: number; drift?: THREE.Vector3; side?: THREE.Vector3; switchAt?: number };
  // the comet's drift (Patience pushes it), read off its marker
  memo.drift ??= new THREE.Vector3();
  if (memo.comet && world.now > memo.at!) memo.drift.subVectors(comet, memo.comet).divideScalar(world.now - memo.at!);
  memo.comet = comet.clone();
  memo.at = world.now;
  const radius = rockAt(world, comet)?.radius ?? 2000;
  if (!world.hooked) {
    const reach = radius + HOOK_RANGE * 0.5;
    if (comet.distanceTo(flight.position) > reach) return { goto: comet.clone().add(aim.subVectors(flight.position, comet).setLength(reach * 0.9)), look: comet };
    return { look: comet, hook: hookOn(world, comet, radius), moving: memo.drift };
  }
  const cable = away.subVectors(flight.position, comet).normalize();
  if (!memo.side || world.now > memo.switchAt!) {
    // a new way across the cable, as the thumb falls
    memo.side = randomAcross(cable);
    memo.switchAt = world.now + between(RIDE_SWITCH);
  }
  // the way kept across the cable as the swing turns it
  memo.side.addScaledVector(cable, -memo.side.dot(cable)).normalize();
  world.note = `ride ${memo.side.toArray().map((v) => v.toFixed(1))}`;
  return { goto: flight.position.clone().addScaledVector(memo.side, NEAR_POINT * 2), look: comet, cruise: RIDE_SLIDE, moving: memo.drift };
};

/** A random direction square to `axis` (unit length). */
function randomAcross(axis: THREE.Vector3): THREE.Vector3 {
  const out = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
  out.addScaledVector(axis, -out.dot(axis));
  return out.lengthSq() < 1e-6 ? out.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize() : out.normalize();
}

/** Scout One towed off the comet's route (The Feeders' Comet, the tow): hooked, then pulled away square to the route. */
const TOW_ROUTE = new THREE.Vector3(-1, 0.15, -0.4).normalize();
const TOW_AWAY = new THREE.Vector3().crossVectors(TOW_ROUTE, new THREE.Vector3(0, 1, 0)).normalize();
const tow: Behavior = (world) => {
  const scout = world.drone;
  if (!scout) return { idle: true };
  const at = scout.flight.position;
  const flight = world.me.flight;
  if (world.hookedShip !== scout) {
    const reach = HOOK_RANGE * 0.5;
    if (at.distanceTo(flight.position) > reach) return { goto: at.clone().add(aim.subVectors(flight.position, at).setLength(reach * 0.8)), look: at };
    return { look: at, hook: hookOn(world, at, scout.radius) };
  }
  return { goto: at.clone().addScaledVector(TOW_AWAY, 12000), cruise: 800 };
};

/** Scout One on the hook at once, the orbit then flown in free drift (Orbit): she drifts ahead on the nose as it begins. */
const towInOrbit: Behavior = (world) => {
  const scout = world.drone;
  if (scout && world.hookedShip !== scout) return { idle: true, hook: onTarget(world, scout.flight.position, scout.radius * 2) };
  return circle(world);
};

/**
 * Into an orbit about the hole, as the flight school's orbit drill is flown (see courses.test.ts):
 * along the circle it is on at the speed of a circular orbit there, until the readout says the
 * orbit is ready; then free drift, hands off.
 */
function circle(world: JobWorld): Intent {
  const well = world.field.well;
  if (!well || world.orbit === 'ready' || world.orbit === 'stable') return { idle: true };
  const flight = world.me.flight;
  const out = aim.subVectors(flight.position, well.position);
  const radius = out.length();
  const along = flight.velocity.clone().addScaledVector(out, -flight.velocity.dot(out) / (radius * radius));
  if (along.lengthSq() < 1) along.crossVectors(out, new THREE.Vector3(0, 1, 0));
  const speed = Math.sqrt(wellMu(well) / radius);
  return { goto: flight.position.clone().addScaledVector(along.normalize(), speed * 2), through: true, cruise: speed, moving: new THREE.Vector3() };
}

/** Low and fast along a groove beyond Stickney's rim, for the camera drone (Groove Shoot). */
const GROOVE_OVER = 500;
const groove: Behavior = (world, pilot) => {
  const flight = world.me.flight;
  if (world.waypoint) return { goto: world.waypoint };
  // along the grooves, the way that stays among them
  const way = (pilot.memo.way as THREE.Vector3 | undefined) ?? GROOVE_WAY.clone();
  const ahead = flight.position.clone().addScaledVector(way, 3000);
  if (!inGrooves(ahead.x, ahead.z)) way.negate();
  pilot.memo.way = way;
  ahead.copy(flight.position).addScaledVector(way, 3000);
  ahead.y = phobosHeight(ahead.x, ahead.z) + GROOVE_OVER;
  return { goto: ahead, through: true, cruise: 900 };
};

/**
 * Up into the bridge tower from its open bottom and through the hatch of every deck in turn (The
 * Memorial); a guard in sight is shot first, outside the tower within CLIMB_FIGHT, inside it only
 * one that comes within CLIMB_FIGHT_INSIDE, so the climb is never flown with a gun at its back.
 */
const CLIMB_FIGHT = 20000;
const CLIMB_FIGHT_INSIDE = 20000;
/** Farther than this from the point under the tower's bottom (units, 150 m), the clone flies to it at speed. */
const CLIMB_NEAR = 3000;
/**
 * Within this of an opening's middle across (units, 20 m), the clone rises into the tower or
 * through a hatch, aiming for the middle 900 over it, so it is within 11 m of it in the hatch's
 * plane, the hatch leaving 16.5 m beside a hull 27 m across; never closer than the flight's stop
 * pad, at which the flight to the point under it comes to rest.
 */
const CLIMB_ALIGN = 400;
/** Faster than this (units/s, 20 m/s) the clone comes to rest where it is before it rises into the tower or through a hatch: the next deck is 80 m on. */
const CLIMB_SPEED = 400;
/** The tower's openings stand still: a goal that jumps from under a hatch to over it is no motion to match (see readGoal in test/jobhost). */
const TOWER_STILL = new THREE.Vector3();
const climb: Behavior = (world, pilot) => {
  const attempt = world.attempt;
  const target = world.waypoint;
  if (!attempt?.live || !target) return standard(world, pilot);
  const flight = world.me.flight;
  const next = attempt.next;
  // the tower's middle from the hatches' world positions
  const base = target.clone().sub(next < HATCHES.length ? HATCHES[next] : new THREE.Vector3(0, (HATCHES.length + 0.5) * 1600, 0));
  const inside = Math.abs(flight.position.x - base.x) < TOWER_HALF && Math.abs(flight.position.z - base.z) < TOWER_HALF && flight.position.y > base.y - 400;
  const reach = inside ? CLIMB_FIGHT_INSIDE : CLIMB_FIGHT;
  const guard = world.hostiles.find((ship) => ship.flight.position.distanceTo(flight.position) < reach && world.field.lineOfSight(flight.position, ship.flight.position) && world.school.hullRay(flight.position, aim.subVectors(ship.flight.position, flight.position).normalize(), ship.flight.position.distanceTo(flight.position)) === null);
  if (guard) {
    world.note = `guard ${guard.name} first`;
    return { fight: true, prey: guard };
  }
  if (!inside) {
    const below = base.clone().add(new THREE.Vector3(HATCHES[0].x, -3000, 0));
    // to the point under the open bottom first (at speed from wherever a fight left the clone),
    // then straight up into it slowly, once the hull is under the opening's middle
    const off = hypot(flight.position.x - below.x, flight.position.z - below.z);
    if (off > CLIMB_ALIGN) return { goto: below, cruise: flight.position.distanceTo(below) > CLIMB_NEAR ? 1500 : 600, moving: TOWER_STILL };
    if (flight.velocity.length() > CLIMB_SPEED) return { goto: below, cruise: 300, moving: TOWER_STILL };
    return { goto: below.setY(base.y + 800), cruise: 300, moving: TOWER_STILL };
  }
  if (next >= HATCHES.length) return { goto: target, cruise: 300, moving: TOWER_STILL };
  const hatch = target;
  const under = hatch.clone().setY(hatch.y - 800);
  if (flight.velocity.length() > CLIMB_SPEED && flight.position.y < hatch.y - 500) return { goto: under, cruise: 300, moving: TOWER_STILL };
  if (flight.position.y < hatch.y - 500 && hypot(flight.position.x - hatch.x, flight.position.z - hatch.z) > CLIMB_ALIGN) return { goto: under, cruise: 300, moving: TOWER_STILL };
  return { goto: hatch.clone().setY(hatch.y + 900), cruise: 300, moving: TOWER_STILL };
};

/**
 * A smuggling run: to the drop, the drive cold while a patrol is near enough to see it burn (with
 * room for the patrol's circle); out of their sight it empties its heat sink (see Ship.sink) with
 * a shot whenever it holds more than SINK_LOW and its gun is as cool (a gun locked by its heat
 * opens the radiators, see Ship.cool), so the silence lasts past the patrols.
 */
const PATROL_SIGHT = 48000;
const SINK_LOW = 0.15;
const smuggle: Behavior = (world) => {
  const near = world.formation.some((patrol) => patrol.flight.position.distanceTo(world.me.flight.position) < PATROL_SIGHT);
  return { goto: world.waypoint, quiet: near, fire: !near && world.me.sink > MAX_HEAT * SINK_LOW && world.me.heat < MAX_HEAT * SINK_LOW };
};

/** Bringing Patience her papers (Last Light): silent past the pickets as past a smuggling run's patrols while they circle, and once they have seen the ship, the fight. */
const coastIn: Behavior = (world, pilot) => (world.formation.length ? smuggle(world, pilot) : standard(world, pilot));

/**
 * Dodging the tourists' fire about the yard (Live Target), as a Host jinks: a point somewhere in
 * the zone's inner JINK_ROOM flown for at JINK_CRUISE, a new one once near it or after JINK_LEG
 * seconds, and the slide keys held hard to one side on top of the flight, then to the other (and now
 * and then up or down), the side switched every JINK_SWITCH seconds: the gunners lead the flight
 * the ship had a second ago, and each jink takes it off that line (see missions, TARGET_LAG).
 */
const JINK_ROOM = 0.6;
/** 60 m/s: a Host's pace in a yard 1.5 km across. */
const JINK_CRUISE = 1200;
const JINK_LEG = [4, 8] as const;
const JINK_SWITCH = [1, 2] as const;
/** The points it flies for lie this high over the racks' tops at least, clear of the field's pieces by JINK_CLEAR (units, 75 m). */
const JINK_OVER = 1000;
const JINK_CLEAR = 1500;
const between = (range: readonly [number, number]) => range[0] + Math.random() * (range[1] - range[0]);

/** A point to fly for in the yard's zone (see jink), clear of the racks and the depot. */
function yardPoint(world: JobWorld): THREE.Vector3 {
  const point = new THREE.Vector3();
  for (let tries = 0; tries < 30; tries++) {
    point.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
    if (point.lengthSq() > 1) continue;
    point.multiplyScalar(TARGET_ZONE * JINK_ROOM).add(YARD_MIDDLE);
    point.y = Math.max(point.y, GROUND + RACK_HEIGHT + JINK_OVER);
    if (point.distanceTo(YARD_MIDDLE) < TARGET_ZONE * JINK_ROOM && !world.field.overlap(point, JINK_CLEAR)) return point;
  }
  return point.copy(YARD_MIDDLE).setY(GROUND + RACK_HEIGHT + JINK_OVER * 3);
}

const jink: Behavior = (world, pilot) => {
  if (!world.attempt?.live) return standard(world, pilot);
  const memo = pilot.memo as { to?: THREE.Vector3; until?: number; side?: THREE.Vector3; switchAt?: number };
  if (!memo.to || memo.to.distanceTo(world.me.flight.position) < NEAR_POINT || world.now > memo.until!) {
    memo.to = yardPoint(world);
    memo.until = world.now + between(JINK_LEG);
  }
  if (!memo.side || world.now > memo.switchAt!) {
    // the other way, now and then up or down too: left, right, up, down as the thumb falls
    const turn = (memo.side ? atan2(memo.side.y, memo.side.x) + Math.PI : 0) + (Math.random() - 0.5) * Math.PI;
    memo.side = new THREE.Vector3(cos(turn), sin(turn), 0);
    memo.switchAt = world.now + between(JINK_SWITCH);
  }
  world.note = `jink ${memo.side.toArray().map((v) => v.toFixed(1))} to ${memo.to.toArray().map(Math.round)}`;
  return { goto: memo.to, cruise: JINK_CRUISE, slide: memo.side };
};
/** A point it flies for counts as reached within this (units, 150 m). */
const NEAR_POINT = 3000;

/**
 * Leading Hedda's barge over the Solar Wall (Wall Run): the barge follows the hull's own way, so
 * the Host lays that way where the searchlights' cones (the HUD draws them) never reach. Below
 * the top edge's level a cone's lower rim stays above the lane, so the way runs under it to the
 * wall; it climbs over the edge midway between two lights, where their cones, tilting at most
 * some 23° along the wall, never turn; and down again under the cones on the far side, out
 * until the barge is through. Slowly, so the way it lays is the way it means, point by point.
 */
const WALL_UNDER = 1500;
const WALL_OVER = 650;
const WALL_NEAR = 1200;
const WALL_OUT = 8000;
const WALL_RUN = 900;
const WALL_POINT = 400;
const WALL_WAY = [
  new THREE.Vector3(-WALL_OUT, WALL_TOP - WALL_UNDER, LIGHT_STEP / 2),
  new THREE.Vector3(-WALL_NEAR, WALL_TOP + WALL_OVER, LIGHT_STEP / 2),
  new THREE.Vector3(WALL_NEAR, WALL_TOP + WALL_OVER, LIGHT_STEP / 2),
  new THREE.Vector3(WALL_OUT, WALL_TOP - WALL_UNDER, LIGHT_STEP / 2),
  new THREE.Vector3(WALL_OUT * 5, WALL_TOP - WALL_UNDER, LIGHT_STEP / 2),
];
const leadBarge: Behavior = (world, pilot) => {
  if (!world.attempt?.live) return standard(world, pilot);
  const memo = pilot.memo as { leg?: number };
  memo.leg ??= 0;
  const flight = world.me.flight;
  if (memo.leg < WALL_WAY.length - 1 && flight.position.distanceTo(WALL_WAY[memo.leg]) < WALL_POINT) memo.leg++;
  world.note = `wall leg ${memo.leg}`;
  return { goto: WALL_WAY[memo.leg], cruise: WALL_RUN };
};

/**
 * A shakedown's drone (Blackout's first torpedo): held off where the clone is, the nose on it; the
 * middling Host does not try the new key, so the beat passes on its clock (see campaign/missions,
 * shakedown).
 */
const watchDrone: Behavior = (world) => ({ goto: null, look: world.waypoint });

/**
 * The Saw Brothers (2.3): "two of them down", so it flies at the brother at the saw, not at the
 * rig he saws, and fights him once he is in sight (the way to the rig itself can lie round its
 * rock, where a middling Host waits on a detour while the rig is sawn off).
 */
const atTheSaw: Behavior = (world) => {
  const flight = world.me.flight;
  const brother = world.hostiles.reduce<Ship | null>((best, ship) => (!best || ship.flight.position.distanceTo(flight.position) < best.flight.position.distanceTo(flight.position) ? ship : best), null);
  return { fight: true, goto: brother?.flight.position ?? world.waypoint };
};

/**
 * Venting the warren (Pest Control): to a standoff over the next lock shut, off its side and above
 * it so the beam meets the lock and not the roof first, then the nose on it and the laser fired.
 */
const VENT_STANDOFF = 3000;
const vent: Behavior = (world) => {
  const lock = world.waypoint;
  if (!lock) return { idle: true };
  const spot = lock.clone().add(away.set(0, 0.8, -0.6).normalize().multiplyScalar(VENT_STANDOFF));
  if (world.me.flight.position.distanceTo(spot) > VENT_STANDOFF * 0.5) return { goto: spot, look: lock };
  return { goto: spot, look: lock, fire: fireAt(world, lock, 300) };
};

/** Crisp's stunt (Stunt Double): straight at the billboard's face at full speed, through it. */
const ram: Behavior = (world) => ({ goto: world.waypoint, through: true });

/** Into a stable orbit about the hole, as Nicole shows her wells at the Drain's start (see circle). */
const orbitHole: Behavior = (world) => circle(world);

/**
 * The jobs whose behavior is a knack of the middling Host's beyond what the drill's marker, line
 * and HUD tell (sliding about the yard, flying at the brother rather than the rig): a casual Host
 * (see jobhost, CASUAL) flies them by the marker alone. Every other behavior only works the
 * drill's own key where its line says (a charge, the hook, the scan, a shot at the marked lock)
 * or follows what the HUD draws (the searchlights' cones over the Wall, the hatches marked one
 * after the other), and is the casual Host's too.
 */
export const CASUAL_DROPS: readonly string[] = ['liveTarget', 'sawBrothers'];

/**
 * Where a job can be won two ways, the casual Host's: at Last Light it comes for Patience
 * shooting, is seen by the pickets and has to win the fight the middling Host slips past.
 */
const CASUAL_WAYS: Record<string, Record<number, Behavior>> = {
  lastLight: { 0: (world, pilot) => (world.formation.length ? { goto: world.waypoint, fire: true } : standard(world, pilot)) },
};

/** Granary's sensor cones look down from their tugs, as the HUD draws them: the way to the comet leads over them, OVER_CONES up (units, 600 m), and down onto it once it lies below. */
const OVER_CONES = 12000;
const overCones: Behavior = (world, pilot) => {
  const comet = world.waypoint;
  if (!comet) return standard(world, pilot);
  const at = world.me.flight.position;
  const beside = hypot(comet.x - at.x, comet.z - at.z);
  world.note = beside > CUT_STANDOFF * 2 ? 'over the cones' : 'down onto the comet';
  return { goto: beside > CUT_STANDOFF * 2 ? new THREE.Vector3(comet.x, OVER_CONES, comet.z) : comet };
};

/** How far off the hull it hangs at a hatch it is asked to come alongside (units, 25 m). */
const ALONGSIDE = 500;
const beside = new THREE.Vector3();
const outward = new THREE.Vector3();
/** To a moored hull's hatch: beside it, clear of the hull, where the standard Host would keep over it as over an escort's. */
const alongside: Behavior = (world) => {
  if (!world.waypoint) return { brake: true };
  world.school.touchesHull(beside.copy(world.waypoint), ALONGSIDE, outward);
  return { goto: beside };
};

/** The behaviors of a job as a Host of `casual` hands has them (see CASUAL_DROPS, CASUAL_WAYS). */
export const behaviorsOf = (job: string, casual = false): Record<number, Behavior> | undefined => (casual && CASUAL_DROPS.includes(job) ? undefined : ((casual && CASUAL_WAYS[job]) || BEHAVIORS[job]));

export const BEHAVIORS: Record<string, Record<number, Behavior>> = {
  goodNightMa: { 3: alongside },
  automaticRenewal: { 0: alongside },
  liveTarget: { 0: jink },
  firstCut: { 0: mine },
  dockingLane: { 0: shootDrones },
  rheasilvia: { 0: gel },
  sawBrothers: { 0: atTheSaw },
  cutAndHaul: { 0: mine },
  repoMen: { 0: shootWinch },
  grooveShoot: { 0: groove },
  swingShift: { 0: swing },
  rideComet: { 0: ride },
  blackout: { 0: watchDrone },
  theDrain: { 0: orbitHole, 1: scan },
  feedersComet: { 1: tow },
  lastOrbit: { 0: towInOrbit },
  theMemorial: { 0: climb },
  wallRun: { 0: leadBarge },
  lastLight: { 0: coastIn },
  granary: { 2: overCones },
  pestControl: { 1: vent },
  stuntDouble: { 0: ram },
  ...Object.fromEntries(COURIER_PLACES.map(([place]) => [`smuggle:${place}`, { 0: smuggle }])),
  ...Object.fromEntries(MINING_PLACES.map((place) => [`mining:${place}`, { 0: mine }])),
};
