import * as THREE from 'three';
import { exp } from '../detmath';

/**
 * The light an explosion or a hit throws on whatever is near it: on in an instant, glowing out for
 * most of a second and cooling from white-hot to ember while it does, so rock and hulls flare up
 * out of the dark and sink back into it. A fixed number of lights, always in the scene (a change in
 * their number compiles every lit material anew); one that is off costs a pixel nothing
 * (view/lightreach). Looks only.
 */

/** How many burn at once; a new one takes the dimmest. */
const LIGHTS = 3;
/** A flash is at its full in this time (s), and falls to a third every GLOW seconds after. */
const RISE = 0.05;
const GLOW = 0.22;
/** A blast larger than this (units, 250 m: the battleship's end, a nova is smaller) glows out as many times slower as it is larger: so much gas cools slowly. */
const SLOW_FROM = 5000;
/** How long one is reckoned at all (s): by then it gives under a hundredth. */
const LIFE = 1.1;
/** An explosion lights what lies this many of its radii off as brightly as the sun does at the Belt, and nothing beyond REACH of them. */
const SUNLIKE = 3.5;
const REACH = 16;
/** The brightness of that sun (three.js's units, see world/light). */
const SUN = 3.2;
/** A flash closer to a burning one than this share of its reach feeds it, so a laser held on a hull is one glow and no strobe. */
const FEEDS = 0.12;
/** A hit's light: as an explosion of this many times its sparks' size, standing off the surface by this many, this much of it in the shooter's color. */
const HIT_SIZE = 3.5;
const HIT_OFF = 7;
const HIT_TINT = 0.6;
const STILL = new THREE.Vector3();
const hitAt = new THREE.Vector3();
const hitColor = new THREE.Color();
/** What a flash cools towards, times its own color. */
const EMBER = new THREE.Color(1, 0.38, 0.12);

/** How brightly a flash burns `age` seconds after it went off (0 to 1). */
export function flashAt(age: number): number {
  if (age <= 0 || age >= LIFE) return 0;
  return age < RISE ? age / RISE : exp(-(age - RISE) / GLOW);
}

/** The dark before a nova's light: how long (s), and what is left of the light in it. */
export const DARK_BEFORE = 0.1;
const DARK_SHARE = 0.06;
/** The world's brightness `since` seconds after a nova went off: nearly black for a breath of a few frames, then as ever, so its shell stands out of the dark. */
export const novaLight = (since: number) => (since >= 0 && since < DARK_BEFORE ? DARK_SHARE : 1);

class Flash {
  readonly light = new THREE.PointLight(0xffffff, 0, 1, 2);
  readonly color = new THREE.Color();
  readonly drift = new THREE.Vector3();
  age = LIFE;
  power = 0;
  /** How many times slower than a fighter's it glows out (see SLOW_FROM). */
  slow = 1;

  now() {
    return this.power * flashAt(this.age);
  }
}

export class BlastLights {
  readonly group = new THREE.Group();
  private readonly flashes = Array.from({ length: LIGHTS }, () => new Flash());

  /** `eye` is where the picture is seen from, the side a hit's light stands off the surface on. */
  constructor(
    private readonly still: () => boolean,
    private readonly eye: THREE.Vector3,
  ) {
    for (const { light } of this.flashes) this.group.add(light);
  }

  /** An explosion of `radius` (units) at `at`, drifting on, or a hit's sparks of that size, in `color`. None where motion is to be reduced. */
  flash(at: THREE.Vector3, radius: number, drift: THREE.Vector3, color: THREE.Color) {
    if (this.still()) return;
    const power = SUN * (SUNLIKE * radius) * (SUNLIKE * radius);
    let taken = this.flashes[0];
    for (const flash of this.flashes) {
      if (flash.age < LIFE && flash.light.position.distanceTo(at) < flash.light.distance * FEEDS) {
        // fed, it never falls back to its rise
        if (flash.now() > power) return;
        taken = flash;
        break;
      }
      if (flash.now() < taken.now()) taken = flash;
    }
    const burning = taken.now();
    // one still burning beside it goes on from as bright as it is
    taken.age = burning > 0 && taken.light.position.distanceTo(at) < taken.light.distance * FEEDS ? RISE * Math.min(1, burning / power) : 0;
    taken.power = power;
    taken.slow = Math.max(1, radius / SLOW_FROM);
    taken.color.copy(color);
    taken.drift.copy(drift);
    taken.light.position.copy(at);
    taken.light.distance = REACH * radius;
  }

  /** The light of a hit on a surface at `at`, its sparks `size` units: white-hot in the shooter's `color`, standing off the surface towards the eye, for one lying on it would only graze the stones round it. */
  hit(at: THREE.Vector3, size: number, color: THREE.Color) {
    hitColor.set(0xffffff).lerp(color, HIT_TINT);
    this.flash(hitAt.subVectors(this.eye, at).setLength(HIT_OFF * size).add(at), HIT_SIZE * size, STILL, hitColor);
  }

  update(dt: number) {
    for (const flash of this.flashes) {
      if (flash.age >= LIFE) continue;
      flash.age += flash.age < RISE ? dt : dt / flash.slow;
      const share = flashAt(flash.age);
      flash.light.position.addScaledVector(flash.drift, dt);
      flash.light.intensity = flash.power * share;
      flash.light.color.copy(flash.color).multiply(EMBER).lerp(flash.color, share);
    }
  }

  /** All dark at once: a round left. */
  clear() {
    for (const flash of this.flashes) {
      flash.age = LIFE;
      flash.light.intensity = 0;
    }
  }
}
