import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARMOR_DAMAGE, DODGE_SECONDS, DODGE_THRUST, LASER_COOLDOWN, MAX_HEAT, MAX_HULL, OVERHEAT_RESUME, PLATE_POINTS, PLATES, REPAIR_SECONDS, Ship } from './ship';
import { BURNOUT_DAMAGE, BURNOUT_SECONDS } from './driveheat';
import { ramDamage } from './impact';
import { nodeAssets } from '../test/jobs';
import { IDLE } from '../input/input';
import { acos } from '../detmath';
import { setFromAxisAngle } from '../detthree';

/**
 * The damage model of a whole Ship (README, Damage): a beam from the front or a flank only
 * scorches the armor, five from behind wreck the drive and its reactor, a ram breaks what it
 * strikes, a fresh clone is protected, plating and repairs, the laser's heat.
 */

const assets = nodeAssets();
const gravity = new THREE.Vector3();
const STEP = 1 / 60;

/** A fresh clone of the human interceptor at the origin, its nose along -z, spawned at game time `now`. */
function fresh(now = 0): Ship {
  const ship = new Ship('host', 'Kessler', 'human', assets, false);
  ship.spawn(new THREE.Vector3(), new THREE.Quaternion(), now);
  return ship;
}

/** A beam's origin this far out (units) in a direction of the ship's own frame, and its direction towards the ship. */
const from = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(5000);
const towards = (origin: THREE.Vector3) => origin.clone().negate().normalize();

describe('a ship under fire', () => {
  it('a fresh clone is protected for its first seconds, and then takes the hit', () => {
    const ship = fresh(0);
    const origin = from(0, 0, -1);
    expect(ship.laserHit(origin, towards(origin), 1).status).toBe('protected');
    expect(ship.hull).toBe(MAX_HULL);
    expect(ship.laserHit(origin, towards(origin), 10)).toEqual({ status: 'hit', zone: 'armor' });
    expect(ship.hull).toBe(MAX_HULL - ARMOR_DAMAGE);
    // the armor takes it whole: no hole, the drive untouched
    expect(ship.holes).toHaveLength(0);
    expect(ship.drive).toBe(1);
  });

  it('fifty beams on the nose wreck a ship, the fiftieth the one that destroys it', () => {
    const ship = fresh(-100);
    const origin = from(0, 0, -1);
    for (let i = 1; i < MAX_HULL / ARMOR_DAMAGE; i++) expect(ship.laserHit(origin, towards(origin), i).status).toBe('hit');
    expect(ship.laserHit(origin, towards(origin), 60).status).toBe('destroyed');
    expect(ship.alive).toBe(false);
    expect(ship.deaths).toBe(1);
    expect(ship.root.visible).toBe(false);
    // a dead hull takes nothing more
    expect(ship.laserHit(origin, towards(origin), 61).status).toBe('protected');
  });

  it('a beam into a flank shakes the thrusters too', () => {
    const ship = fresh(-100);
    const origin = from(1, 0, 0);
    expect(ship.laserHit(origin, towards(origin), 0)).toEqual({ status: 'hit', zone: 'thrusters' });
    expect(ship.thrusters).toBeCloseTo(0.9, 12);
    expect(ship.hull).toBe(MAX_HULL - ARMOR_DAMAGE);
  });

  it('five beams from behind wreck the drive, the fifth sending its reactor critical; each leaves two holes that vent', () => {
    const ship = fresh(-100);
    // a little off the axis, within the rear cone, so the beam passes off the center and spins the hull
    const origin = from(0.2, 0.1, 1);
    for (let i = 0; i < 4; i++) {
      const hit = ship.laserHit(origin, towards(origin), i);
      expect(hit).toEqual({ status: 'hit', zone: 'drive' });
      expect(ship.drive).toBeCloseTo(1 - 0.2 * (i + 1), 9);
    }
    expect(ship.holes).toHaveLength(8);
    // the exit hole vents more than the entry, and both fade
    const [entry, exit] = ship.holes.slice(-2);
    expect(ship.ventStrength(exit, 3)).toBeGreaterThan(ship.ventStrength(entry, 3));
    expect(ship.ventStrength(exit, 3 + 20)).toBeLessThan(0.01);
    // the decompression kicked the hull into a spin
    expect(ship.flight.angularVelocity.length()).toBeGreaterThan(0);
    expect(ship.laserHit(origin, towards(origin), 4)).toEqual({ status: 'destroyed', zone: 'reactor' });
    // the hull keeps its last eight holes, the oldest vented long since
    expect(ship.holes).toHaveLength(8);
  });

  it('the escaping air pushes a hull it vents from', () => {
    const ship = fresh(-100);
    const origin = from(0.3, 0, 1);
    ship.laserHit(origin, towards(origin), 0);
    ship.flight.angularVelocity.set(0, 0, 0);
    const quiet = fresh(-100);
    for (let t = 0; t < 1; t += STEP) {
      ship.update(STEP, t, IDLE, gravity);
      quiet.update(STEP, t, IDLE, gravity);
    }
    expect(quiet.flight.velocity.length()).toBe(0);
    expect(ship.flight.velocity.length()).toBeGreaterThan(0);
    expect(ship.flight.angularVelocity.length()).toBeGreaterThan(0);
  });
});

describe('a ship rammed', () => {
  it('a ram breaks what it strikes: the nose least, the drive most, a slow bump nothing', () => {
    const closing = 1500; // 75 m/s
    const struck = (direction: THREE.Vector3) => {
      const ship = fresh(-100);
      return { ship, hit: ship.rammed(direction, closing, 0) };
    };
    // the rammer comes along `direction` towards the ship: into its nose from ahead (+z), its flank from the side, its drive from behind (-z)
    const nose = struck(new THREE.Vector3(0, 0, 1));
    const flank = struck(new THREE.Vector3(-1, 0, 0));
    const drive = struck(new THREE.Vector3(0, 0, -1));
    expect(nose.hit.zone).toBe('nose');
    expect(flank.hit.zone).toBe('flank');
    expect(drive.hit.zone).toBe('drive');
    expect(MAX_HULL - nose.ship.hull).toBeCloseTo(ramDamage(closing, 'nose').hull, 9);
    expect(MAX_HULL - flank.ship.hull).toBeCloseTo(ramDamage(closing, 'flank').hull, 9);
    expect(MAX_HULL - drive.ship.hull).toBeCloseTo(ramDamage(closing, 'drive').hull, 9);
    expect(nose.ship.hull).toBeGreaterThan(flank.ship.hull);
    expect(flank.ship.hull).toBeGreaterThan(drive.ship.hull);
    expect(flank.ship.thrusters).toBeLessThan(1);
    expect(drive.ship.drive).toBeLessThan(1);
    expect(nose.ship.drive).toBe(1);

    const bump = fresh(-100);
    expect(bump.rammed(new THREE.Vector3(-1, 0, 0), 100, 0)).toEqual({ status: 'hit', zone: 'flank' });
    expect(bump.hull).toBe(MAX_HULL);
  });

  it('a ram into a drive that crushes it sends its reactor critical; a fresh clone is spared', () => {
    const ship = fresh(-100);
    expect(ship.rammed(new THREE.Vector3(0, 0, -1), 4000, 0).status).toBe('destroyed');
    const protectedShip = fresh(0);
    expect(protectedShip.rammed(new THREE.Vector3(0, 0, -1), 4000, 1)).toEqual({ status: 'protected', zone: 'drive' });
    expect(protectedShip.hull).toBe(MAX_HULL);
  });
});

describe('plating, repairs and the drive burnt out', () => {
  it('plating burns away plate by plate, the outer first, and passes on what it cannot take', () => {
    const ship = fresh(-100);
    ship.plating = PLATES;
    expect(ship.absorb(PLATE_POINTS / 2)).toBe(0);
    expect(ship.plating).toBe(PLATES);
    expect(ship.absorb(PLATE_POINTS)).toBe(0);
    expect(ship.plating).toBe(1);
    expect(ship.plateLeft).toBeCloseTo(PLATE_POINTS / 2, 12);
    expect(ship.absorb(10)).toBeCloseTo(10 - PLATE_POINTS / 2, 12);
    expect(ship.plating).toBe(0);
    expect(ship.absorb(3)).toBe(3);
  });

  it(`a repair seals the holes at once and makes hull, drive and thrusters whole over ${REPAIR_SECONDS} s`, () => {
    const ship = fresh(-100);
    const origin = from(0, 0, 1);
    ship.laserHit(origin, towards(origin), 0);
    ship.laserHit(origin, towards(origin), 0);
    ship.thrusters = 0.5;
    ship.hull = 40;
    ship.repair();
    expect(ship.holes).toHaveLength(0);
    let t = 0;
    for (; t < REPAIR_SECONDS / 2; t += STEP) ship.update(STEP, t, IDLE, gravity);
    // halfway, about halfway mended
    expect(ship.hull).toBeGreaterThan(60);
    expect(ship.hull).toBeLessThan(MAX_HULL);
    for (; t < REPAIR_SECONDS + 0.1; t += STEP) ship.update(STEP, t, IDLE, gravity);
    expect(ship.hull).toBeCloseTo(MAX_HULL, 9);
    expect(ship.drive).toBeCloseTo(1, 9);
    expect(ship.thrusters).toBeCloseTo(1, 9);
  });

  it('a drive burnt out goes dark for its seconds and costs the hull from inside, protection or not', () => {
    const ship = fresh(0);
    expect(ship.burnOut(1)).toBe('hit');
    expect(ship.hull).toBe(MAX_HULL - BURNOUT_DAMAGE);
    expect(ship.driveOffline(1 + BURNOUT_SECONDS - 0.01)).toBe(true);
    expect(ship.driveColdFor(1 + BURNOUT_SECONDS - 1)).toBeCloseTo(1, 9);
    expect(ship.driveOffline(1 + BURNOUT_SECONDS)).toBe(false);
    // a dark drive gives no thrust under a full throttle
    const burning = { ...IDLE, thrust: 1 };
    ship.update(STEP, 2, burning, gravity);
    expect(ship.flight.velocity.length()).toBe(0);
    ship.alive = false;
    expect(ship.burnOut(3)).toBe('protected');
  });

  it('the hangar\'s plating perk lessens a structural blow by its factor', () => {
    const ship = fresh(-100);
    ship.perks = { ...ship.perks, damage: 0.5 };
    expect(ship.structural(10, 0)).toBe('hit');
    expect(ship.hull).toBe(MAX_HULL - 5);
  });
});

describe('the laser\'s heat', () => {
  it('a held trigger fires at the cooldown\'s cadence until the laser overheats, which locks it until it has cooled', () => {
    const ship = fresh(0);
    const fire = { ...IDLE, fire: true };
    // the trigger held from the spawn is ignored until it is let go
    expect(ship.update(STEP, 0, fire, gravity)).toBe(false);
    ship.update(STEP, STEP, IDLE, gravity);
    let shots = 0;
    let t = 2 * STEP;
    const firstShot = t;
    for (; t < firstShot + 3 && !ship.overheated; t += STEP) if (ship.update(STEP, t, fire, gravity)) shots++;
    expect(ship.overheated).toBe(true);
    expect(ship.heat).toBeGreaterThanOrEqual(MAX_HEAT);
    // five shots of 20 heat fill it, less what the radiators shed between them
    expect(shots).toBeGreaterThanOrEqual(5);
    expect(shots).toBeLessThanOrEqual(6);
    // never faster than the cooldown
    expect(t - firstShot).toBeGreaterThanOrEqual((shots - 1) * LASER_COOLDOWN - STEP);
    // locked while hot; the held trigger fires again in the very step it has cooled to OVERHEAT_RESUME
    let locked = 0;
    let fired = false;
    for (; !fired && t < firstShot + 20; t += STEP) {
      const hot = ship.overheated;
      fired = ship.update(STEP, t, fire, gravity);
      if (hot && !fired) locked += STEP;
    }
    expect(fired).toBe(true);
    // from its limit down to OVERHEAT_RESUME at the radiators' 20 a second: 3.5 s
    expect(locked).toBeGreaterThan(3);
    expect(locked).toBeLessThan(4);
    expect(ship.heat).toBeLessThanOrEqual(OVERHEAT_RESUME + 20);
  });
});

describe('the dodge', () => {
  it(`kicks the hull ${(DODGE_THRUST * DODGE_SECONDS * 0.05).toFixed(0)} m/s across in ${DODGE_SECONDS.toFixed(2)} s along its own frame, a hurt thruster weaker`, () => {
    const ship = fresh(-100);
    // turned a quarter about the up axis: its own right (+x) points along world -z
    setFromAxisAngle(ship.flight.orientation, new THREE.Vector3(0, 1, 0), Math.PI / 2);
    ship.kickJets(new THREE.Vector3(2, 0, 0));
    expect(ship.dodging).toBe(true);
    let t = 0;
    for (; ship.dodging; t += STEP) {
      ship.dodgeStep(STEP);
      ship.fireJets(STEP, t);
    }
    expect(t).toBeGreaterThanOrEqual(DODGE_SECONDS);
    expect(t).toBeLessThan(DODGE_SECONDS + 2 * STEP);
    const v = ship.flight.velocity;
    expect(v.z).toBeCloseTo(-DODGE_THRUST * DODGE_SECONDS, 0);
    expect(Math.abs(v.x)).toBeLessThan(1e-6);
    // some nozzles fired while it lasted, eased in
    expect(Math.max(...ship.jets)).toBeGreaterThan(0.1);

    const hurt = fresh(-100);
    hurt.thrusters = 0;
    hurt.kickJets(new THREE.Vector3(0, 1, 0));
    for (let s = 0; hurt.dodging; s += STEP) {
      hurt.dodgeStep(STEP);
      hurt.fireJets(STEP, s);
    }
    expect(hurt.flight.velocity.y).toBeCloseTo(0.25 * DODGE_THRUST * DODGE_SECONDS, 0);
  });

  it('on another browser\'s ship only fires the nozzles: its own browser moves it', () => {
    const ship = fresh(-100);
    ship.owner = 'peer';
    ship.kickJets(new THREE.Vector3(1, 0, 0));
    for (let t = 0; ship.dodging; t += STEP) {
      ship.dodgeStep(STEP);
      ship.fireJets(STEP, t);
    }
    expect(ship.flight.velocity.length()).toBe(0);
  });
});

describe('another browser\'s ship', () => {
  it('flies on from its last state as predicted, the correction blended in, and jumps only when far off', () => {
    const sender = fresh(-100);
    sender.flight.velocity.set(1000, 0, 0);
    const state = sender.toState(0, true);
    const seen = new Ship('peer:1', 'Rival', 'human', assets, false);
    seen.owner = 'peer';
    seen.spawn(new THREE.Vector3(), new THREE.Quaternion(), -100);
    seen.applyState(state, 0);
    // a second on, it has flown on its 1,000 units (50 m) as predicted
    for (let t = STEP; t <= 1 + 1e-9; t += STEP) seen.updateRemote(STEP, t);
    expect(seen.flight.position.x).toBeCloseTo(1000, -1);
    expect(Math.abs(seen.flight.position.y)).toBeLessThan(1e-6);
    // a state far from where it is shown sets it there at once
    sender.flight.position.set(50000, 0, 0);
    sender.flight.velocity.set(0, 0, 0);
    seen.applyState(sender.toState(1.1, true), 1.1);
    seen.updateRemote(STEP, 1.1 + STEP);
    expect(seen.flight.position.x).toBeCloseTo(50000, 3);
    // a small gap is closed over a few frames, never at once
    sender.flight.position.set(50100, 0, 0);
    seen.applyState(sender.toState(1.2, true), 1.2);
    seen.updateRemote(STEP, 1.2 + STEP);
    expect(seen.flight.position.x).toBeGreaterThan(50000);
    expect(seen.flight.position.x).toBeLessThan(50100);
    for (let t = 1.2 + 2 * STEP; t < 2; t += STEP) seen.updateRemote(STEP, t);
    expect(seen.flight.position.x).toBeCloseTo(50100, 1);
  });

  it('turns on with the spin it was told, between two states', () => {
    const sender = fresh(-100);
    sender.flight.angularVelocity.set(0, 1, 0);
    const seen = new Ship('peer:2', 'Rival', 'human', assets, false);
    seen.owner = 'peer';
    seen.spawn(new THREE.Vector3(), new THREE.Quaternion(), -100);
    seen.applyState(sender.toState(0, true), 0);
    for (let t = STEP; t <= 0.5 + 1e-9; t += STEP) seen.updateRemote(STEP, t);
    // half a radian about the up axis
    const forward = seen.flight.forward(new THREE.Vector3());
    const turned = acos(Math.max(-1, Math.min(1, -forward.z)));
    expect(turned).toBeCloseTo(0.5, 1);
  });
});
