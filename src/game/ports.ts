import type * as THREE from 'three';
import type { Ship } from '../ship/ship';
import type { Urgency } from '../sound/speaker';
import type { DeathCause } from './deaths';

/**
 * What the parts of a round that Node runs (contacts, weapons, blasts) hand to the screen and the
 * headset, through two narrow ports the game builds once: the rules never reach for the renderer,
 * the HUD or Web Audio themselves, and a test or the job harness passes ports that record or do nothing.
 */

/** What a blow or a beam shows in the world: looks only (see view/effects). */
export interface Sparks {
  sparks(point: THREE.Vector3, color: THREE.Color, size: number): void;
  explosion(center: THREE.Vector3, radius: number, drift: THREE.Vector3): void;
  debris(point: THREE.Vector3, normal: THREE.Vector3, size: number): void;
}

/** What the own pilot sees, hears and feels of an event: the HUD's flash, Nicole's voice, the sound through the hull, the link's shake and the camera's kick. */
export interface Cabin {
  /** A message flashed on the HUD from `now` for `seconds`. */
  flash(now: number, text: string, seconds?: number): void;
  /** The HUD's damage flash. */
  damaged(): void;
  /** Nicole says a line (or one of several); false when she held it back. */
  say(lines: string | string[], urgency?: Urgency): boolean;
  /** A blow shakes the link to the clone: the picture breaks up, the radio drops out. */
  linkHit(strength: number, seconds: number): void;
  play(name: string, options?: { volume?: number; rate?: number }): void;
  beep(frequency: number, duration?: number, volume?: number, delay?: number): void;
  /** The camera's kick grows by `amount`, up to its cap. */
  jolt(amount: number): void;
}

/** A ship this browser runs broke up (see Combat.shipDestroyed). */
export type Destroyed = (victim: Ship, killer: Ship | null, cause?: DeathCause, what?: string, impact?: number, note?: string) => void;

/** Sparks that show nothing: for a world nobody watches (the job harness, a test). */
export const NO_SPARKS: Sparks = {
  sparks() {},
  explosion() {},
  debris() {},
};

/** A cabin nobody sits in: Nicole holds every line back. */
export const NO_CABIN: Cabin = {
  flash() {},
  damaged() {},
  say: () => false,
  linkHit() {},
  play() {},
  beep() {},
  jolt() {},
};
