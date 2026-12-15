import * as THREE from 'three';
import type { Ship } from '../ship/ship';
import type { Homing, Torpedo } from './torpedoes';

/**
 * Decoys: hot lures a clone drops (an item, two from a sponsor probe, see game/items). One flies
 * off the ship's stern, DECOY_BACK slower than the ship (units/s, 30 m/s), and burns for
 * DECOY_LIFE seconds; while it burns it draws one torpedo homing on that ship within DECOY_LURE of
 * it (units, 1 km), the nearest, launched before the drop or after, which turns to it and goes off
 * on it as on its target (see lure). One decoy, one torpedo: once the torpedo it drew is gone, the
 * decoy is spent, so a salvo larger than the decoys a ship drops gets through. Every browser drops
 * the decoys every other one tells of, so every torpedo turns alike, and the shooter's browser
 * decides where it goes off, as ever.
 */
export const DECOY_LIFE = 6;
export const DECOY_LURE = 20000;
export const DECOY_BACK = 600;
/** A probe carries this many, a clone holds at most this many. */
export const DECOYS_PER_PROBE = 2;
export const DECOYS_HELD = 3;
/** A bot drops a decoy when a torpedo homing on it is within this share of the lure's reach (see game/weapons, Weapons.botDecoy), at this rate a second once it is: a Host who hears TORPEDO INBOUND, a moment late. */
export const BOT_DECOY_AT = 0.6;
const BOT_DECOY_RATE = 3;
/** The decoy's size as a torpedo's seeker and fuse see it (units, 10 m), and as it glows. */
const DECOY_RADIUS = 200;

/** A decoy as a torpedo homes on it. */
export class Decoy implements Homing {
  readonly radius = DECOY_RADIUS;
  readonly flight: { position: THREE.Vector3; velocity: THREE.Vector3 };
  alive = true;
  /** The torpedo it drew (see lure), or null while it draws none. */
  drawn: Torpedo | null = null;
  constructor(
    readonly id: string,
    readonly name: string,
    /** The ship that dropped it: the torpedoes homing on that one turn to it. */
    readonly owner: Ship,
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    readonly bornAt: number,
    readonly glow: THREE.Sprite,
  ) {
    this.flight = { position: position.clone(), velocity: velocity.clone() };
    glow.position.copy(position);
  }
}

/** Where a ship drops a decoy and how it flies off: from its stern, its velocity less DECOY_BACK along its nose. */
export function decoyLaunch(ship: Ship, position: THREE.Vector3, velocity: THREE.Vector3) {
  const back = ship.flight.forward(new THREE.Vector3()).negate();
  position.copy(ship.flight.position).addScaledVector(back, ship.radius * 1.5);
  velocity.copy(ship.flight.velocity).addScaledVector(back, DECOY_BACK);
}

/**
 * A decoy drawing no torpedo turns the one homing on its ship nearest to it within DECOY_LURE to
 * itself; returns it, or null. A torpedo it drew that lost sight of it (behind a rock) lets it draw
 * another.
 */
export function lure(decoy: Decoy, torpedoes: readonly Torpedo[]): Torpedo | null {
  if (decoy.drawn && decoy.drawn.target === decoy) return null;
  decoy.drawn = null;
  let nearest: Torpedo | null = null;
  let best = DECOY_LURE * DECOY_LURE;
  for (const torpedo of torpedoes) {
    if (torpedo.target !== decoy.owner) continue;
    const distance = torpedo.position.distanceToSquared(decoy.flight.position);
    if (distance > best) continue;
    best = distance;
    nearest = torpedo;
  }
  if (nearest) {
    nearest.target = decoy;
    decoy.drawn = nearest;
  }
  return nearest;
}

/** Whether a bot holding a decoy drops one this step of `dt`: a torpedo homing on it within BOT_DECOY_AT of the lure's reach, a moment late (BOT_DECOY_RATE a second). */
export function botDrops(ship: Ship, torpedoes: readonly Torpedo[], dt: number): boolean {
  for (const torpedo of torpedoes) {
    if (torpedo.target !== ship || torpedo.position.distanceTo(ship.flight.position) > DECOY_LURE * BOT_DECOY_AT) continue;
    return Math.random() < dt * BOT_DECOY_RATE;
  }
  return false;
}

/** The decoys in flight: they drift and glow, and go out after DECOY_LIFE. */
export class Decoys {
  readonly group = new THREE.Group();
  readonly list: Decoy[] = [];
  private readonly material: THREE.SpriteMaterial;

  constructor(texture: THREE.Texture) {
    this.material = new THREE.SpriteMaterial({ map: texture, color: new THREE.Color(1, 0.55, 0.85).multiplyScalar(3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  }

  /** A decoy dropped by `owner` at a point, flying with a velocity; it lures at once (see lure). */
  drop(id: string, owner: Ship, position: THREE.Vector3, velocity: THREE.Vector3, now: number, torpedoes: readonly Torpedo[]): Decoy {
    const glow = new THREE.Sprite(this.material);
    glow.scale.setScalar(DECOY_RADIUS * 6);
    this.group.add(glow);
    const decoy = new Decoy(id, owner.name, owner, position, velocity, now, glow);
    this.list.push(decoy);
    lure(decoy, torpedoes);
    return decoy;
  }

  /** The decoys drift and burn down; while one burns it draws a torpedo that comes for its ship within reach, launched before it was dropped or after; one whose torpedo is gone is spent. */
  update(dt: number, now: number, torpedoes: readonly Torpedo[]) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const decoy = this.list[i];
      if (decoy.drawn && !torpedoes.includes(decoy.drawn)) {
        this.remove(decoy);
        continue;
      }
      decoy.flight.position.addScaledVector(decoy.flight.velocity, dt);
      decoy.glow.position.copy(decoy.flight.position);
      lure(decoy, torpedoes);
      // it flickers as it burns down
      const left = 1 - (now - decoy.bornAt) / DECOY_LIFE;
      decoy.glow.scale.setScalar(DECOY_RADIUS * (4 + 2 * left + Math.random()));
      if (left <= 0) this.remove(decoy);
    }
  }

  remove(decoy: Decoy) {
    decoy.alive = false;
    this.group.remove(decoy.glow);
    const index = this.list.indexOf(decoy);
    if (index >= 0) this.list.splice(index, 1);
  }

  clear() {
    for (const decoy of [...this.list]) this.remove(decoy);
  }
}
