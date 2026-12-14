import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { testField } from '../test/round';
import { ringRay } from '../world/gates';
import type { Wrecks } from '../world/wrecks';
import { makeComet, Shower } from './comet';
import { CORE_REACH, type Flags } from './flags';
import type { Probes } from './items';
import type { Course } from './race';
import { RoundSolids, type SolidsWorld } from './roundsolids';
import type { FlightSchool } from './school';
import type { Torpedo, Torpedoes } from './torpedoes';

const v = (x: number, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RADIUS = 2000;
const SHIP = 300;
const field = testField();

/** A round with one ring at the origin facing along z, a hauler's hull as a ball of 500 units where placed, and nothing else unless given. */
function round(world: Partial<{ -readonly [K in keyof SolidsWorld]: SolidsWorld[K] }> = {}, hull: THREE.Vector3 | null = null) {
  const school = {
    touchesHull: (position: THREE.Vector3, radius: number, normal: THREE.Vector3) => {
      if (!hull || hull.distanceTo(position) >= 500 + radius) return false;
      normal.subVectors(position, hull).normalize();
      position.copy(hull).addScaledVector(normal, 500 + radius);
      return true;
    },
    hullRay: (origin: THREE.Vector3, direction: THREE.Vector3, max: number) => {
      if (!hull) return null;
      const along = hull.clone().sub(origin).dot(direction) - 500;
      return along >= 0 && along < max ? along : null;
    },
    eachRing: () => {},
    touchesRing: () => false,
  } as unknown as FlightSchool;
  const full: SolidsWorld = {
    rings: [{ center: v(0), facing: v(0, 0, 1), radius: RADIUS }],
    school,
    flags: null,
    wrecks: { overlap: () => null } as unknown as Wrecks,
    probes: { list: [] } as unknown as Probes,
    torpedoes: { list: [] } as unknown as Torpedoes,
    shower: null,
    field,
    course: null,
    ...world,
  };
  return new RoundSolids(full);
}

/** Where a beam from the ring's middle out along +x meets its housing. */
const housing = ringRay(v(0), v(0, 0, 1), RADIUS, v(0), v(1), 1e6)!;

describe('the round\'s solids', () => {
  it('finds the ring\'s housing along a beam out of its middle', () => {
    expect(housing).toBeGreaterThan(RADIUS * 0.9);
  });

  it('pushes a ship out of a ring\'s housing along its outward normal, and lets it fly through the opening', () => {
    const solids = round();
    const normal = v(0);
    expect(solids.touchesRing(v(0), SHIP, normal)).toBe(false);
    const position = v(housing + 50);
    expect(solids.touchesRing(position, SHIP, normal)).toBe(true);
    expect(normal.length()).toBeCloseTo(1, 6);
    expect(position.x).not.toBe(housing + 50);
    expect(solids.touchesRing(position.clone().addScaledVector(normal, 1), SHIP, v(0))).toBe(false);
    expect(solids.gateStruck).toBe(-1);
  });

  it('names the race\'s gate a ship struck, and none once it flies clear', () => {
    const solids = round({ course: {} as Course });
    expect(solids.touchesRing(v(housing + 50), SHIP, v(0))).toBe(true);
    expect(solids.gateStruck).toBe(0);
    expect(solids.touchesRing(v(0), SHIP, v(0))).toBe(false);
    expect(solids.gateStruck).toBe(-1);
  });

  it('stops a beam at the nearest of ring, hull and core', () => {
    const core = { position: v(housing * 0.5), velocity: v(0) };
    const flags = { cores: [core] } as unknown as Flags;
    expect(round().ray(v(0), v(1), 1e6)).toBeCloseTo(housing, 3);
    expect(round({ flags }).ray(v(0), v(1), 1e6)).toBeCloseTo(housing * 0.5 - CORE_REACH, 3);
    expect(round({ rings: [] }, v(housing * 0.25)).ray(v(0), v(1), 1e6)).toBeCloseTo(housing * 0.25 - 500, 3);
    expect(round({ rings: [] }).ray(v(0), v(1), 1e6)).toBeNull();
  });

  it('lets a torpedo pass its own salvo and go off on another shooter\'s', () => {
    const shooter = {};
    const torpedo = { position: v(0, 5000), shooter } as unknown as Torpedo;
    const solids = round({ torpedoes: { list: [torpedo] } as unknown as Torpedoes });
    expect(solids.touchesSolid(v(0, 5000), 10, torpedo)).toBe(false);
    expect(solids.touchesSolid(v(0, 5000), 10, null)).toBe(true);
    expect(solids.touchesSolid(v(0, 5000), 10)).toBe(true);
  });

  it('holds the comet\'s head solid only while it flies whole', () => {
    const comet = makeComet(100, v(1, 0.1, 0.3).normalize(), v(0), 5);
    const shower = new Shower(comet);
    const solids = round({ shower });
    field.clock = 100;
    const head = solids.headNow(v(0), v(0));
    expect(head).not.toBeNull();
    expect(solids.grinds(head!.clone(), 10)).toBe(true);
    comet.broken = 50;
    expect(solids.headNow(v(0))).toBeNull();
    field.clock = 0;
  });

  it('builds what a probe and its slot bounce off once', () => {
    const solids = round();
    const slot = solids.slotSolids();
    expect(solids.slotSolids()).toBe(slot);
    const probe = solids.probeSolids();
    expect(solids.probeSolids()).toBe(probe);
    expect(probe.length).toBeGreaterThan(slot.length);
    expect(probe.slice(0, slot.length)).toEqual(slot);
  });

  it('bursts the shower on the ring\'s housing and on wreckage, never in the open', () => {
    const wreck = { mesh: { position: v(0, 9000) }, radius: 100, velocity: v(0) };
    const solids = round({ wrecks: { overlap: (p: THREE.Vector3) => (p.y > 8000 ? wreck : null) } as unknown as Wrecks });
    const at = v(0);
    expect(solids.showerBursts(v(housing + 50), 10, at)).toBe(true);
    expect(solids.showerBursts(v(0, 9000), 10, at)).toBe(true);
    expect(solids.showerBursts(v(0, 0, 9000), 10, at)).toBe(false);
  });
});
