import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hypot } from '../detmath';
import { syncShare } from '../net/plausible';
import { testField } from '../test/field';
import { arenaById } from './arenas';
import { KNOCKED, type Asteroid, type ShovedState } from './asteroids';
import { syncField, SYNC_SLICES } from './fieldsync';

// every step of a piece's conic goes through kepler: counted, to hold the work a motion costs
const steps = vi.hoisted(() => ({ count: 0 }));
vi.mock('./orbits', async (actual) => {
  const orbits = await actual<typeof import('./orbits')>();
  return { ...orbits, kepler: (...args: Parameters<typeof orbits.kepler>) => (steps.count++, orbits.kepler(...args)) };
});
const { kepler } = await import('./orbits');

/** Steps of its conic goneAt may take for one motion: the first, the periapsis's two, and halving down to it. */
const MOST_STEPS = 48;
const SWALLOW_STEP = 0.1;
const take = (state: ShovedState) => syncShare(hypot(state.v[0], state.v[1], state.v[2]), state.s[3]) <= 1;

const layout = arenaById('hole')!.layout;
const radius = layout.well!.radius;
const mu = layout.well!.surfaceGravity * radius * radius;

function eventHorizon() {
  const field = testField();
  field.generate(layout);
  const root = field.roots.find((id) => field.asteroids.get(id)!.orbitMu !== 0)!;
  return { field, root, piece: field.asteroids.get(root)! };
}

/** A motion straight away from the hole at `r0`, just under its escape speed by `short` (the share missing), in the world's axes as the piece's own drift. */
function nearEscape(piece: Asteroid, direction: THREE.Vector3, r0: number, short: number): ShovedState {
  const p = direction.clone().normalize().multiplyScalar(r0);
  const turn = piece.orbitAxis.clone().multiplyScalar(piece.orbitRate).cross(p);
  const v = direction.clone().normalize().multiplyScalar(Math.sqrt((2 * mu) / r0) * (1 - short)).sub(turn);
  return { id: piece.id, b: 0, p: p.toArray(), v: v.toArray(), q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: KNOCKED };
}

/** A real hole catches what passes within this many of its horizon's radii (see world/asteroids, CAPTURE). */
const CAPTURE = 2;
/** Where firstInside found its conic gone. */
const gone = new THREE.Vector3();

/**
 * The first step of the contacts' grid its conic is gone at, stepped one by one (the reference):
 * inside the hole, or at or past its nearest pass where that lies within CAPTURE of the hole's
 * radii; null within `most` steps.
 */
function firstInside(piece: Asteroid, most: number): number | null {
  const start = piece.orbitAxis.clone().multiplyScalar(piece.orbitRate).cross(piece.basePosition).add(piece.velocity);
  const p = gone;
  const v = new THREE.Vector3();
  let inbound = piece.basePosition.dot(start) < 0;
  for (let k = 1; k <= most; k++) {
    kepler(piece.orbitMu, piece.basePosition, start, k * SWALLOW_STEP, p, v);
    if (p.lengthSq() < radius * radius) return k;
    const out = p.dot(v) >= 0;
    if (out && inbound && p.length() < CAPTURE * radius) return k;
    inbound = !out;
  }
  return null;
}

describe('a piece falling into the Event Horizon', () => {
  it('is swallowed at the first step of the grid its conic is inside the hole, as stepped one by one', () => {
    const { field, root, piece } = eventHorizon();
    const home = piece.basePosition.clone();
    // its orbit's own speed taken out but a share `kept`, and a push towards the hole or away
    const turn = piece.orbitAxis.clone().multiplyScalar(piece.orbitRate).cross(home);
    let swallowed = 0;
    let caught = 0;
    // its orbit's speed cut to the share that leaves its nearest pass `q` of the way in: 1.5 and
    // 1.9 of the hole's radii (caught there), 2.2 (slinging round it)
    const share = (q: number) => Math.sqrt((2 * q) / (1 + q));
    const r0 = home.length();
    for (const [kept, inwards] of [
      [share((1.5 * radius) / r0), 0],
      [share((1.9 * radius) / r0), 0],
      [share((2.2 * radius) / r0), 0],
      [0.2, 0],
      [0.25, 300],
      [-0.15, 1500],
      [0.3, -300],
      [0.1, -1500],
      [0.2, 3000],
      [0.5, 200],
      [0.25, -4000],
    ]) {
      const v = home.clone().normalize().multiplyScalar(-inwards).addScaledVector(turn, kept - 1);
      field.move({ id: root, b: 10, p: home.toArray(), v: v.toArray(), q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: KNOCKED });
      const k = firstInside(piece, 200_000);
      if (k === null) expect(piece.crumbles).toBe(piece.wornOut);
      else {
        swallowed++;
        if (gone.length() >= radius) caught++;
        expect(piece.crumbles).toBe(Math.min(piece.wornOut, 10 + k * SWALLOW_STEP));
      }
    }
    expect(swallowed).toBeGreaterThan(4);
    // the two passing within twice the radius caught short of the horizon, the one beyond not
    expect(caught).toBe(2);
  });

  it('costs a bounded number of steps for a motion sent just under the escape speed, in the lead sync and a snapshot', () => {
    const { field, root, piece } = eventHorizon();
    const slice = (state: ShovedState) => ({ t: field.clock, i: field.roots.indexOf(root) % SYNC_SLICES, f: [{ r: root, x: [], d: [], a: [[root, piece.hitPoints] as [string, number]], m: [state] }] });
    // along the orbit's axis the turn adds nothing: under the take rule's speed, so it is taken
    for (const short of [0.05, 1e-3, 1e-6, 1e-12]) {
      const state = nearEscape(piece, piece.orbitAxis, 6e5, short);
      expect(take(state)).toBe(true);
      steps.count = 0;
      const result = syncField(field, slice(state), take);
      expect(result.set).toBe(1);
      expect(steps.count).toBeLessThan(MOST_STEPS + 8);
      steps.count = 0;
      const restored = field.restore({ ...field.snapshot(), m: [state] }, layout, take);
      expect(restored).toBeDefined();
      expect(field.asteroids.get(root)!.velocity.toArray()).toEqual(state.v);
      expect(steps.count).toBeLessThan(MOST_STEPS + 8);
      field.rebuildFamily(root, []);
    }
  });

  it('takes a snapshot motion only within the bounds of the lead sync', () => {
    const { field, root, piece } = eventHorizon();
    const generated = piece.velocity.clone();
    // off the orbit's axis the turn's speed makes it far faster than any ram: refused
    const state = nearEscape(piece, piece.basePosition, 8e5, 0.05);
    expect(take(state)).toBe(false);
    field.restore({ ...field.snapshot(), m: [state] }, layout, take);
    expect(field.asteroids.get(root)!.velocity.toArray()).toEqual(generated.toArray());
  });
});
