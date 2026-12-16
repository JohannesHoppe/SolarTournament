import * as THREE from 'three';
import type { AsteroidField } from '../world/asteroids';
import { Bot, evenSkills, type Ring } from '../ship/bots';
import { FlightModel, MAX_SPEED } from '../ship/flight';
import type { Controls } from '../input/input';
import { bounceOff, impactDamage } from '../ship/impact';
import { MAX_HEAT, MAX_HULL, RADIATE, type Ship } from '../ship/ship';
import { airStep, type AirHull } from '../world/air';
import { glide, groundBlow, outside } from '../world/hover';
import { approachGate, coilPush, ringCrossing } from '../game/race';
import { PIPE_TUBE, touchPipe } from '../game/school';
import { touchRing } from '../world/gates';
import { STOCK } from '../game/hangar';
import type { RacingLine } from '../game/racingline';

/** A ship's hit radius (units, 17 m), as the game's hulls have it. */
export const SHIP_RADIUS = 340;
/** The simulation steps at 30 frames a second, a slow browser's rate. */
export const STEP = 1 / 30;
/** A crossing of a ring's plane beside it counts as a miss within this many of its radii of its center. */
const MISS_REACH = 4;

/** A course to fly: rings in order, each at a point facing along `normals`, with a coil in its core, and the ideal line the racer flies along (gate i of the line is ring i, around for rings past its last gate). */
export interface Rings {
  points: readonly THREE.Vector3[];
  normals: readonly THREE.Vector3[];
  radius: number;
  core: number;
  line: RacingLine;
  /** How far from the field's center the racing bot ranges, as the game sets it for a race (see Course.home, Bot.home); the bot's own default without it. */
  home?: number;
  /** Markers without a coil's housings (the curve drill's spheres): nothing at them is solid, and the racer flies the line alone, with no approach to a ring's center. */
  open?: boolean;
  /** Nothing at the marks is solid, though the racer comes at each as at a ring's opening: a pair of beacon buoys (see Markers.buoy), a point it dashes for. */
  bare?: boolean;
  /** The marks are pipes (see Markers.pipe): their walls are what is solid, not a ring's housings. */
  pipes?: boolean;
  /** Every ring stands all the flight long (a race's gates, a mission's race lap after lap); without it a ring passed is gone, as the flight school's are. */
  loop?: boolean;
}

/** How a flight went: the rings passed, how far off each center, how often it missed the next ring (crossed its plane beside it, the way the course goes, within MISS_REACH of its radius), the seconds it took, the hull left, and whether the ship was lost (its hull gone on rock, or in a massive body). */
export interface Flight {
  passed: number;
  offs: number[];
  missed: number;
  /** How often the hull struck a ring's housing or a pipe's wall. */
  housings: number;
  seconds: number;
  hull: number;
  crashed: boolean;
}

/**
 * What flies a ship along a course, step by step: the commands for the flight model, from the
 * flight as it is, the ring it heads for, the seconds flown and the gravity at the ship.
 */
export type Driver = (flight: FlightModel, next: number, seconds: number, gravity: THREE.Vector3) => Readonly<Controls>;

/** Looks at a flight after each step (of `step` seconds) and ends it by returning true. */
export type Each = (flight: FlightModel, step: number) => boolean;

/** A ship at `start`, facing `facing`, drifting that way at `drift` (units/s). */
export function startFlight(start: THREE.Vector3, facing: THREE.Vector3, drift = 0): FlightModel {
  const flight = new FlightModel();
  flight.reset(start, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(start, facing.clone().add(start), new THREE.Vector3(0, 1, 0))));
  flight.velocity.copy(facing).setLength(drift);
  return flight;
}

/**
 * A racing bot of the given skill flies a course of rings in a field (see flyCourse), from
 * `start` facing `facing` and drifting that way at `drift` (units/s). `each` sees the flight
 * after every step and ends it by returning true. With `cap` (units/s) it holds its speed under
 * it as a careful Host does: the drive off over it, the thrusters braking over a tenth more.
 */
export function flyRings(field: AsteroidField, rings: Rings, start: THREE.Vector3, facing: THREE.Vector3, skill: number, speed: number, limit: number, drift = 0, each?: Each, cap = Infinity): Flight {
  const flight = startFlight(start, facing, drift);
  // the hull's heat the bot reads, as its HUD shows it (see flyCourse)
  const ship = { id: 'pilot', flight, perks: STOCK, radius: SHIP_RADIUS, alive: true, protectedUntil: 0, strain: 0, extreme: 0, heat: 0, allyOf: () => false, get cooling() { return coolingAt(field, flight.position); } } as unknown as Ship;
  const bot = new Bot(ship, evenSkills(skill));
  bot.raceSpeed = speed;
  if (rings.home !== undefined) bot.home = rings.home;
  const goal = new THREE.Vector3();
  // the rings' housings it steers clear of, as the game tells its racers of a race's gates (see Bot.rings), and the one it flies through (a pipe with its tube)
  const openings = marksOf(rings);
  const housings: Ring[] = rings.pipes ? [] : openings;
  return flyCourse(field, rings, flight, (flight, next, seconds) => {
    // as the game's racers do: along the line, and near a ring for its center where the way would clip the rim
    rings.line.target(flight.position, next % rings.line.gateCount, flight.velocity.length(), field, goal);
    bot.waypoint = rings.open ? goal : approachGate(rings.points[next], rings.normals[next], rings.radius, flight.position, flight.velocity, SHIP_RADIUS, goal);
    bot.rings = rings.loop ? housings : housings.slice(next);
    bot.through = openings[next] ?? null;
    const controls = bot.think(seconds, [ship], field);
    const fast = flight.velocity.length();
    if (fast <= cap) return controls;
    // braking along the flight: the thrusters push against it in the ship’s frame (forward is -z)
    const back = flight.toLocalDirection(flight.velocity).normalize().negate();
    return fast > cap * 1.1 ? { ...controls, thrust: 0, strafeX: back.x, strafeY: back.y, strafeZ: -back.z } : { ...controls, thrust: 0 };
  }, limit, undefined, each, ship);
}

const ZERO = new THREE.Vector3();

/** The marks of `rings` as the flight computer's gate assist takes them (see Opening): a ring's opening, a pipe's bore with its tube; none where nothing is solid. */
export function marksOf(rings: Rings): Ring[] {
  if (rings.open || rings.bare) return [];
  return rings.points.map((center, i) => ({ center, facing: rings.normals[i], radius: rings.radius, tube: rings.pipes ? PIPE_TUBE : undefined }));
}

/** Whether a ship at `position` touches a mark of `rings` from `from` on (a ring's housings, or a pipe's wall): moves it out and sets `normal` when it does. */
function touchesMark(rings: Rings, from: number, position: THREE.Vector3, normal: THREE.Vector3): boolean {
  if (rings.open || rings.bare) return false;
  for (let i = from; i < rings.points.length; i++) {
    const touched = rings.pipes ? touchPipe(rings.points[i], rings.normals[i], position, SHIP_RADIUS, normal) : touchRing(rings.points[i], rings.normals[i], rings.radius, position, SHIP_RADIUS, normal);
    if (touched) return true;
  }
  return false;
}

/** How fast the radiators shed heat, as the game has it (see Ship.cooling): what they radiate into space, the sunlight of a race's arenas a sliver nothing notices. */
const coolingAt = (_field: AsteroidField, _position: THREE.Vector3) => RADIATE;

/**
 * A ship flies a course of rings in a field, with the game's flight model, gravity, coils and
 * collisions with rock and with the rings' housings or the pipes' walls (it bounces off and the
 * hull takes what an impact does, see RoundSolids.touchesRing), and in a planet's air
 * its drag and heat (the radiators shed what they can, what they cannot burns the hull, see
 * Environment.friction in game/environment), as `driver` commands it, until it passed every ring, was lost, or `limit`
 * seconds are up. The field's rocks move on with the time. Only this ship's flight counts: no
 * other ships. `onMiss` hears of every miss; `each` sees the flight after every step and ends it
 * by returning true; `hot`, if given, holds the hull's heat as it goes (a racing bot reads it).
 */
export function flyCourse(field: AsteroidField, rings: Rings, flight: FlightModel, driver: Driver, limit: number, onMiss?: (ring: number, off: number) => void, each?: Each, hot: { heat: number } = { heat: 0 }): Flight {
  const gravity = new THREE.Vector3();
  const before = new THREE.Vector3();
  const path = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const surface = new THREE.Vector3();
  const offs: number[] = [];
  let hull = MAX_HULL;
  // the hull's radiators as the air reads them (see world/air, AirHull): their heat, their crust of cloud, the fins' turn
  const radiators: AirHull = { flight, perks: STOCK, finSpin: new THREE.Vector3(), clog: 0, heat: hot.heat, overheated: false, cooling: coolingAt(field, flight.position) };
  let seconds = 0;
  let missed = 0;
  let housings = 0;
  const result = (crashed: boolean): Flight => ({ passed: offs.length, offs, missed, housings, seconds, hull, crashed });
  while (offs.length < rings.points.length && seconds < limit) {
    const next = offs.length;
    outside(field, flight.position, flight.velocity, SHIP_RADIUS, STEP, gravity, flight);
    const controls = driver(flight, next, seconds, gravity);
    before.copy(flight.position);
    flight.update(STEP, controls, gravity);
    field.update(STEP);
    seconds += STEP;
    if (field.insideWell(flight.position, SHIP_RADIUS)) return result(true);
    if (field.air) {
      // the radiators shed, then the air heats them by the speed through it, clogs them under a
      // deck that clogs, and burns what they cannot hold, as the game steps a ship (see
      // Ship.update, Environment.friction in game/environment, world/air airStep)
      radiators.heat = Math.max(0, hot.heat - radiators.cooling * STEP);
      radiators.overheated = false;
      hull -= airStep(radiators, field.air, STEP, MAX_HEAT);
      hot.heat = radiators.heat;
      if (hull <= 0) return result(true);
    }
    // as the game does: a fast ship stops where its path first touched rock, and bounces off
    const moved = flight.position.distanceTo(before);
    const hit = moved > SHIP_RADIUS ? field.raycast(before, path.subVectors(flight.position, before).divideScalar(moved), moved) : null;
    if (hit) flight.position.copy(before).addScaledVector(path, Math.max(0, hit.distance - 1));
    const rock = field.overlap(flight.position, SHIP_RADIUS);
    const touched = !!rock && !!field.resolve(rock, flight.position, SHIP_RADIUS, normal);
    // a world's ground: the hull glides over it, and what the hover field left of its speed into it hurts as on rock (see ShipContacts.glideOver)
    if (touched && rock.ground) {
      hull -= impactDamage(groundBlow(glide(flight.velocity, normal, STEP), field.fall));
      if (hull <= 0) return result(true);
    } else if (touched && rock) {
      field.surfaceVelocity(rock, surface.copy(flight.position).addScaledVector(normal, -SHIP_RADIUS), surface);
      hull -= impactDamage(bounceOff(flight.velocity, surface, normal));
      if (hull <= 0) return result(true);
    }
    // the housings of the rings still standing (all of them on a loop), or the pipes' walls, as the game's are solid (see RoundSolids.touchesRing)
    if (!touched && touchesMark(rings, rings.loop ? 0 : next, flight.position, normal)) {
      hull -= impactDamage(bounceOff(flight.velocity, ZERO, normal));
      housings++;
      if (hull <= 0) return result(true);
    }
    if (each?.(flight, STEP)) return result(false);
    // where it crossed the next ring's plane, inside the ring or beside it
    const off = ringCrossing(rings.points[next], rings.normals[next], Infinity, before, flight.position);
    if (off === null) continue;
    // a miss: the way through the ring's plane beside it, coming at it the way the course goes
    // and near it (crossings on the way back, or far out, are not attempts)
    if (off >= rings.radius) {
      if (off < rings.radius * MISS_REACH && path.subVectors(flight.position, before).dot(rings.normals[next]) > 0) {
        missed++;
        onMiss?.(next, off);
      }
      continue;
    }
    offs.push(off);
    if (off < rings.core) coilPush(flight.velocity, rings.normals[next], MAX_SPEED);
  }
  return result(false);
}
