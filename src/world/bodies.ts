import * as THREE from 'three';
import type { Asteroid, TemplateKind } from './asteroids';
import { junkMass } from './junk';

/**
 * Bodies: everything a rope pulls or a bump shoves has a position, a velocity and a mass (kg).
 * What two bodies do to each other through a rope (see rope) or a contact (see contact) is
 * split by their masses, so a light body is thrown about and a heavy one barely moves; a body
 * of infinite mass (IMMOVABLE) does not move at all. What a contact does to a ship's hull is
 * one rule for every body it meets, by the same shares (see ship/impact, feltBlow).
 */
export interface Body {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly mass: number;
}

/** A body nothing moves: the tournament's rings, held in place by their stations. */
export const IMMOVABLE = Infinity;

/**
 * The masses of what flies (kg). An interceptor (35 m) is a fighter of 60 t, about three
 * times a fighter jet of today, for its reactor, drive and armor. A sponsor core (an armored
 * reactor canister 14 m long) a quarter of that; a sponsor probe's frame 300 kg (solar wings, a dish, a
 * beacon, its drive and clamps), with what it carries 0.4 to 4.3 t (see game/items, probeMass;
 * its thrusters throw it about at some 34 g, whatever it carries); a torpedo (5.5 m long, half a meter thick, see game/torpedoes) a
 * tonne (its 20 g motor makes about 196 kN); wreckage what it is (see world/wrecks: a hulk of 24 t and plates by their area); Scout One, the
 * campaign's scout, 12 t; the President's
 * battleship (1,150 m) 4.5 million t: a carrier of today, 330 m long, displaces some 100,000 t,
 * and a mass goes with the cube of the length, (1,150 / 330)³ × 100,000 t ≈ 4.2 million t,
 * rounded up for its heavy armor (its size is FLEET_SCALE in game/fleet).
 */
export const MASS = {
  ship: 60_000,
  /** Scout One, the PAAA 01's scout (the campaign's Ninth): long-legged and stripped for range, her holds empty, one sleeper in the pod, a fifth of an interceptor. */
  scout: 12_000,
  core: 15_000,
  probe: 300,
  torpedo: 1_000,
  battleship: 4.5e9,
} as const;

/**
 * Density of the field's pieces (kg/m³) over the volume of their mean radius: rock about
 * 2,000, ice 900, the world ship's hull sections (armor around empty holds) 500; junk 300 only
 * for a piece of it without a build (its pieces weigh what they are built of, see massOf). A
 * rock of 100 m is some 10 million tonnes,
 * millions of times a ship: on a rope or in a bump it does not move, and the field keeps its
 * motion (shared by every browser) as it is.
 */
const DENSITY: Record<TemplateKind, number> = { rock: 2000, ice: 900, debris: 300, hull: 500, rack: 400 };
/** Meters per world unit. */
const METERS = 0.05;

/**
 * The mass of a piece of the field (kg), from its mean radius and its kind's density; a piece of
 * the Satellite Junkyard's junk from what it is built of (see world/junk: thin sheets and a
 * dense core, far lighter than a body of the debris density as large).
 */
export function massOf(piece: Pick<Asteroid, 'meanRadius' | 'kind'> & { junk?: Asteroid['junk'] }): number {
  if (piece.junk) return junkMass(piece.junk.build, piece.junk.scale);
  const radius = piece.meanRadius * METERS;
  return ((4 / 3) * Math.PI * radius * radius * radius) * DENSITY[piece.kind];
}

/**
 * A jolt (the speed a blow, a cable's jerk, a coil or a shove gives a hull at once) reaches what
 * it carries over about this long (s): the clone through its seat's gel, a cable through its
 * stretch. Its peak is the jolt's speed over this time, falling off as it passes; a push that
 * lasts (the overdrive's, the dodge's, a cable's swing) passes on as it comes.
 */
export const JOLT_TIME = 0.2;

/** The share of an impulse between two bodies that the one of mass `mass` takes against one of mass `other`: its inverse mass over both. */
export function share(mass: number, other: number): number {
  const mine = 1 / mass;
  const theirs = 1 / other;
  return mine + theirs > 0 ? mine / (mine + theirs) : 0;
}

const line = new THREE.Vector3();
const relative = new THREE.Vector3();

/**
 * A rope of `length` between two bodies: it only pulls, never pushes. Slack, it does nothing;
 * beyond its length, the speed apart is taken from both and they are drawn back to its length,
 * each by its share (see share): momentum stays. `moveA`, `moveB`: whether that end is moved
 * here (a body run by another browser gets its share there). True when it was taut.
 */
export function rope(a: Body, b: Body, length: number, moveA = true, moveB = true): boolean {
  line.subVectors(b.position, a.position);
  const distance = line.length();
  if (distance <= length || distance < 1e-6) return false;
  line.divideScalar(distance);
  const toA = share(a.mass, b.mass);
  const toB = 1 - toA;
  const apart = -relative.subVectors(a.velocity, b.velocity).dot(line);
  const over = distance - length;
  if (moveA) {
    if (apart > 0) a.velocity.addScaledVector(line, apart * toA);
    a.position.addScaledVector(line, over * toA);
  }
  if (moveB) {
    if (apart > 0) b.velocity.addScaledVector(line, -apart * toB);
    b.position.addScaledVector(line, -over * toB);
  }
  return true;
}

const other = new THREE.Vector3();
const otherRelative = new THREE.Vector3();

/**
 * A rope wrapped around the field's pieces (see game/cable): `a`'s stretch of it runs to the
 * point `aTo`, `b`'s to `bTo`, and `length` is what is left of it for those two stretches.
 * Frictionless where it lies on a piece, it pulls both ends with the same tension, each along
 * its own stretch: beyond its length, the speed at which the two stretches grow together is
 * taken from both ends by their shares (see share), and they are drawn back to it; the pieces
 * it lies on, millions of times a ship's mass, take the rest of the jerk and do not move. True
 * when it was taut.
 */
export function ropeOver(a: Body, b: Body, aTo: Body, bTo: Body, length: number, moveA = true, moveB = true): boolean {
  line.subVectors(aTo.position, a.position);
  const toward = line.length();
  other.subVectors(bTo.position, b.position);
  const away = other.length();
  const over = toward + away - length;
  if (over <= 0 || toward < 1e-6 || away < 1e-6) return false;
  line.divideScalar(toward);
  other.divideScalar(away);
  const toA = share(a.mass, b.mass);
  const growing = -relative.subVectors(a.velocity, aTo.velocity).dot(line) - otherRelative.subVectors(b.velocity, bTo.velocity).dot(other);
  if (moveA) {
    if (growing > 0) a.velocity.addScaledVector(line, growing * toA);
    a.position.addScaledVector(line, over * toA);
  }
  if (moveB) {
    if (growing > 0) b.velocity.addScaledVector(other, growing * (1 - toA));
    b.position.addScaledVector(other, over * (1 - toA));
  }
  return true;
}

/**
 * A rope's pull on `a` alone, whose other end `b` another browser runs (as it last told of it):
 * the same rope, as a stiff, critically damped spring (ROPE_RATE), so that each end, pulled on
 * its own browser by its own share, takes its part whatever either frame rate; a rigid rope
 * there would let the end with more frames give in. Its damping goes by how fast the stretch
 * changed since the last frame (see stretched), not by this frame's velocities, which already
 * hold the frame's thrust. Only pulls; never more in a frame than the rigid rope would. True
 * when it was taut. A rope wrapped around the field's pieces (see game/cable) pulls `a`
 * towards `toward`, the point its stretch runs to, the rest of the rope (`beyond`) as long as
 * the other browser last had it. `cable` stands for this rope among all `a` hangs on.
 */
export function ropeFrom(a: Body, b: Body, length: number, dt: number, toward: Body = b, beyond = 0, cable: object = b): boolean {
  line.subVectors(toward.position, a.position);
  const distance = line.length();
  const over = distance + beyond - length;
  let cables = stretched.get(a);
  if (!cables) stretched.set(a, (cables = new WeakMap()));
  const before = cables.get(cable);
  cables.set(cable, Math.max(0, over));
  if (over <= 0 || distance < 1e-6 || dt <= 0) return false;
  line.divideScalar(distance);
  const growing = before === undefined ? 0 : (over - before) / dt;
  const apart = -relative.subVectors(a.velocity, toward.velocity).dot(line);
  const pull = Math.min(ROPE_RATE * ROPE_RATE * over + 2 * ROPE_RATE * growing, Math.max(0, apart) / dt + over / (dt * dt));
  if (pull > 0) a.velocity.addScaledVector(line, pull * dt * share(a.mass, b.mass));
  return true;
}

/** How far each of a body's ropes between two browsers was stretched last frame (see ropeFrom), by what stands for the rope: a ship may hang on several. */
const stretched = new WeakMap<Body, WeakMap<object, number>>();

/** The rate of a rope between two browsers (1/s): two interceptors burning their drives against each other stretch it some 2.5 m; slow enough that a browser at 20 frames a second pulls as hard as one at 120. */
const ROPE_RATE = 10;

/**
 * Two bodies touching, `normal` pointing from b to a: the speed at which they close is turned
 * around with `restitution` (the share of it they keep apart), and sliding along each other
 * bleeds off `friction` times that push; each body takes its share (see share). Returns how
 * fast they closed (units/s), 0 when they were parting.
 */
export function contact(a: Body, b: Body, normal: THREE.Vector3, restitution: number, friction: number, moveA = true, moveB = true): number {
  relative.subVectors(a.velocity, b.velocity);
  const approach = -relative.dot(normal);
  if (approach <= 0) return 0;
  const push = approach * (1 + restitution);
  // the change the relative velocity takes: out along the normal, and against the sliding
  relative.addScaledVector(normal, approach);
  const sliding = relative.length();
  const slide = sliding > 1e-6 ? Math.min(1, (friction * push) / sliding) : 0;
  const toA = share(a.mass, b.mass);
  if (moveA) a.velocity.addScaledVector(normal, push * toA).addScaledVector(relative, -slide * toA);
  if (moveB) b.velocity.addScaledVector(normal, -push * (1 - toA)).addScaledVector(relative, slide * (1 - toA));
  return approach;
}
