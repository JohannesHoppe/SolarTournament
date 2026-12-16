import * as THREE from 'three';
import type { ShipType } from '../assets';
import type { DeathCause } from '../game/deaths';
import type { Probe } from '../game/items';
import type { Cabin, Destroyed, Sparks } from '../game/ports';
import { Fleet } from '../game/fleet';
import { Ship } from '../ship/ship';
import { nodeAssets } from './jobs';

export { testField } from './field';

const assets = nodeAssets();

/** A ship of a round in Node: a Host's (`local`) or one another browser or a bot runs. */
export function shipFor(id: string, type: ShipType = 'human', local = false): Ship {
  return new Ship(id, id, type, assets, local);
}

/** What a port was asked to do, in order: the method's name and its arguments. */
export type Call = readonly [string, ...unknown[]];

/** Sparks that keep every call (see game/ports), a vector's coordinates copied, as the effects would read them at once. */
export function recordingSparks(): Sparks & { calls: Call[] } {
  const calls: Call[] = [];
  const at = (v: THREE.Vector3) => [v.x, v.y, v.z];
  return {
    calls,
    sparks: (point, color, size) => void calls.push(['sparks', at(point), color.getHex(), size]),
    explosion: (center, radius, drift) => void calls.push(['explosion', at(center), radius, at(drift)]),
    debris: (point, normal, size) => void calls.push(['debris', at(point), at(normal), size]),
  };
}

/** A cabin that keeps every call (see game/ports); Nicole says what she is asked (`said`). */
export function recordingCabin(said = true): Cabin & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    flash: (now, text, seconds) => void calls.push(['flash', now, text, seconds]),
    damaged: () => void calls.push(['damaged']),
    say: (lines, urgency) => (calls.push(['say', lines, urgency]), said),
    linkHit: (strength, seconds) => void calls.push(['linkHit', strength, seconds]),
    play: (name, options) => void calls.push(['play', name, options]),
    beep: (frequency, duration, volume, delay) => void calls.push(['beep', frequency, duration, volume, delay]),
    jolt: (amount) => void calls.push(['jolt', amount]),
  };
}

/** A death as the round was told of it (see game/ports, Destroyed). */
export interface Death {
  victim: Ship;
  killer: Ship | null;
  cause: DeathCause | undefined;
  what?: string;
  impact?: number;
  note?: string;
}

/** A `Destroyed` that keeps every death it is told of, in order. */
export function destroyedLog(): { destroyed: Destroyed; deaths: Death[] } {
  const deaths: Death[] = [];
  return { deaths, destroyed: (victim, killer, cause, what, impact, note) => void deaths.push({ victim, killer, cause, what, impact, note }) };
}

/** A sponsor probe at `position`, as the round's probes keep it. */
export function probeAt(id: string, position: THREE.Vector3): Probe {
  return { id, kind: 'shield', luck: null, position: position.clone(), velocity: new THREE.Vector3(), mass: 50, slot: position.clone(), slotVelocity: new THREE.Vector3(), holder: null, astray: false } as unknown as Probe;
}

/** A battleship in the arena, its bow along -z at the center, unturned, come and in the fight from field time 0. */
export function battleship(): Fleet {
  const fleet = new Fleet(7);
  fleet.arrivesAt = 0;
  fleet.position.set(0, 0, 0);
  fleet.quaternion.identity();
  fleet.velocity.set(0, 0, 0);
  fleet.root.updateMatrixWorld();
  fleet.update(1, 0);
  return fleet;
}
