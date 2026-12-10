import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FlightModel } from './flight';
import { gateAssist, GATE_ASSIST_HORIZON, type Opening } from './computer';
import { IDLE, type Controls } from '../input/input';
import { touchRing } from '../world/gates';
import { touchPipe, PIPE_BORE, PIPE_TUBE, RING_RADIUS } from '../game/school';
import { STEP } from '../test/cockpit';
import { hypot } from '../detmath';

/** An interceptor's hit radius (units, 17 m). */
const HULL = 340;
/** 1 m/s in units/s. */
const MS = 20;
const NO_PULL = new THREE.Vector3();
const AHEAD = new THREE.Vector3(0, 0, -1);

/** A ring at the origin facing +z (either way counts), its opening RING_RADIUS. */
const ring = (z = 0): Opening => ({ center: new THREE.Vector3(0, 0, z), facing: new THREE.Vector3(0, 0, 1), radius: RING_RADIUS });

/** A ship at `position` flying at `velocity` (units/s), its nose along `nose` (ahead, -z, by default). */
function ship(position: THREE.Vector3, velocity: THREE.Vector3, nose = AHEAD) {
  const flight = new FlightModel();
  flight.reset(position, new THREE.Quaternion().setFromUnitVectors(AHEAD, nose.clone().normalize()));
  flight.velocity.copy(velocity);
  return flight;
}

/** The thrusters' push the assist commands, in the world (units: shares of their full push). */
function worldPush(flight: FlightModel, out: Controls) {
  return new THREE.Vector3(out.strafeX, out.strafeY, -out.strafeZ).applyQuaternion(flight.orientation);
}

/** A ship coasting through `gates` (the first the one it flies for) from `start` at `velocity`, its nose along `nose`, with the gate assist or without: whether it struck a housing (or a pipe's wall), and how far off the first gate's center it crossed its plane. */
function pass(gates: Opening[], start: THREE.Vector3, velocity: THREE.Vector3, assist: boolean, nose = AHEAD) {
  const flight = ship(start, velocity, nose);
  const normal = new THREE.Vector3();
  const gate = gates[0];
  let struck = false;
  let off = NaN;
  for (let t = 0; t < 2 * GATE_ASSIST_HORIZON; t += STEP) {
    const out = assist ? gateAssist(flight, gates, gate, HULL, { ...IDLE }) : { ...IDLE };
    const side = flight.position.z - gate.center.z;
    flight.update(STEP, out, NO_PULL);
    if (side > 0 && flight.position.z - gate.center.z <= 0) off = hypot(flight.position.x - gate.center.x, flight.position.y - gate.center.y);
    const probe = flight.position.clone();
    struck ||= gate.tube ? touchPipe(gate.center, gate.facing, probe, HULL, normal) : touchRing(gate.center, gate.facing, gate.radius, probe, HULL, normal);
  }
  return { struck, off };
}

describe('the gate assist', () => {
  it('pushes a flight that would clip the rim of the ring it flies for into the opening, within the thrusters', () => {
    // 2 s out at 150 m/s, crossing 115 m off the center: the hull's edge in the housings
    const flight = ship(new THREE.Vector3(2300, 0, 6000), new THREE.Vector3(0, 0, -150 * MS));
    const out = gateAssist(flight, [], ring(), HULL, { ...IDLE });
    const push = worldPush(flight, out);
    expect(push.x).toBeLessThan(0);
    expect(push.length()).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.abs(push.y) + Math.abs(push.z)).toBeLessThan(1e-9);
  });

  it('leaves alone a flight through the middle, one passing beside the ring, one flying away and one beyond its horizon', () => {
    const quiet = (position: THREE.Vector3, velocity: THREE.Vector3) => {
      const out = gateAssist(ship(position, velocity), [ring()], ring(), HULL, { ...IDLE, thrust: 1 });
      expect([out.strafeX, out.strafeY, out.strafeZ, out.thrust]).toEqual([0, 0, 0, 1]);
    };
    const fast = new THREE.Vector3(0, 0, -150 * MS);
    quiet(new THREE.Vector3(0, 0, 6000), fast);
    quiet(new THREE.Vector3(6000, 0, 6000), fast);
    quiet(new THREE.Vector3(2300, 0, 6000), fast.clone().negate());
    quiet(new THREE.Vector3(2300, 0, 150 * MS * (GATE_ASSIST_HORIZON + 1)), fast);
    // no rings at all
    const out = gateAssist(ship(new THREE.Vector3(2300, 0, 6000), fast), [], null, HULL, { ...IDLE });
    expect(out.strafeX).toBe(0);
  });

  it('saves a pass that would strike the housings, whichever way the nose points', () => {
    for (const nose of [AHEAD, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)]) {
      for (const offset of [2150, 2300, 2500]) {
        const start = new THREE.Vector3(offset, 0, 6000);
        const velocity = new THREE.Vector3(0, 0, -150 * MS);
        expect(pass([ring()], start, velocity, false, nose).struck, `${offset} without`).toBe(true);
        const saved = pass([ring()], start, velocity, true, nose);
        expect(saved.struck, `${offset} with`).toBe(false);
        expect(saved.off).toBeLessThan(RING_RADIUS - HULL);
      }
    }
  });

  it('holds the drive back where its push would carry the flight onto the housings faster than the thrusters keep it off', () => {
    // a second out, 90 m off the center and clear, the nose turned outwards and the drive burning
    const outwards = gateAssist(ship(new THREE.Vector3(1800, 0, 3000), new THREE.Vector3(0, 0, -150 * MS), new THREE.Vector3(1, 0, 0)), [], ring(), HULL, { ...IDLE, thrust: 1 });
    expect(outwards.thrust).toBe(0);
    // the nose turned inwards: the drive helps
    const inwards = gateAssist(ship(new THREE.Vector3(1800, 0, 3000), new THREE.Vector3(0, 0, -150 * MS), new THREE.Vector3(-1, 0, 0)), [], ring(), HULL, { ...IDLE, thrust: 1 });
    expect(inwards.thrust).toBe(1);
  });

  it('keeps the flight off another ring it reaches first, never off one beyond the ring it flies for', () => {
    const fast = new THREE.Vector3(0, 0, -150 * MS);
    // the ring it flies for far ahead, another on the way with its rim on the flight
    const before = gateAssist(ship(new THREE.Vector3(2300, 0, 6000), fast), [ring()], ring(-40000), HULL, { ...IDLE });
    expect(before.strafeX).not.toBe(0);
    // through the middle of the ring it flies for, another ring after it with its rim on the flight
    const after = gateAssist(ship(new THREE.Vector3(0, 0, 6000), fast), [new THREE.Vector3(-2300, 0, -2000)].map((center) => ({ ...ring(), center })), ring(), HULL, { ...IDLE });
    expect(after.strafeX).toBe(0);
    // a ring flown past beside: out past it, the shorter way
    const beside = gateAssist(ship(new THREE.Vector3(3000, 0, 6000), fast), [ring()], null, HULL, { ...IDLE });
    expect(worldPush(ship(new THREE.Vector3(), fast), beside).x).toBeGreaterThan(0);
  });

  it('keeps a flight in a pipe’s bore all its length, out of its far mouth too', () => {
    const pipe: Opening = { ...ring(), radius: PIPE_BORE, tube: PIPE_TUBE };
    // drifting across at 23.5 m/s: in at the near mouth, onto the wall before the far one
    const start = new THREE.Vector3(0, 0, 6000);
    const velocity = new THREE.Vector3(470, 0, -150 * MS);
    expect(pass([pipe], start, velocity, false).struck).toBe(true);
    expect(pass([pipe], start, velocity, true).struck).toBe(false);
  });
});
