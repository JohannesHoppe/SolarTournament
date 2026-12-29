import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOOST_RADIUS, canSkip, Course, GATE_RADIUS, GATES, LAPS, lapOf, modeOfRound, pathCrossing, ROUND_MODES, takesStart } from './race';
import { raceWorld } from '../test/track';
import { ARENAS, RACE_ARENAS } from '../world/arenas';
import { junkField, testField } from '../test/field';
import { MAX_SPEED, turnRadius } from '../ship/flight';
import { bendRadius } from './racingline';
import { densityIn } from '../world/air';
import { touchRing } from '../world/gates';
import { ROUND_SECONDS } from '../music/songs';

const course = (arena = ARENAS[0]) => {
  const field = testField();
  field.generate(arena.layout);
  return new Course(field, arena.layout.seed);
};

/** A short hash per arena of the numbers `read` takes from its course, each arena's field fresh. */
function hashPerArena(read: (field: ReturnType<typeof testField>, course: Course, v: THREE.Vector3) => number[]): Record<string, string> {
  const hashes: Record<string, string> = {};
  const v = new THREE.Vector3();
  for (const arena of RACE_ARENAS) {
    const field = testField();
    field.generate(arena.layout);
    hashes[arena.id] = createHash('sha256').update(Float64Array.from(read(field, new Course(field, arena.layout.seed), v))).digest('hex').slice(0, 16);
  }
  return hashes;
}

describe('the race course', () => {
  it('is the same on every browser for the same arena', () => {
    const a = course();
    const b = course();
    expect(a.points.map((p) => p.toArray())).toEqual(b.points.map((p) => p.toArray()));
    expect(a.points).toHaveLength(GATES);
  });

  it('lays out the very same course in every arena, gates and racing line to the last bit', () => {
    const hashes = hashPerArena((field, { points, line }, v) => {
      const values: number[] = points.flatMap((p) => p.toArray());
      for (let s = 0; s < line.length; s += 400) values.push(...line.clear(s, field, v).toArray());
      return values;
    });
    expect(hashes).toEqual({
      belt: '62939f5acd7e3a74',
      rings: '7ecc92701b3a6aaf',
      junkyard: '37a6246587b522e3',
      giant: '7e467fcf70662eda',
      derelict: 'b85ad9dcd96b2eef',
      crack: '10f331ef438e512c',
      throat: '5c8c7ac694c3203c',
    });
  });

  it('bows its racing line around the rock the same way as the field moves on, to the last bit', () => {
    const hashes = hashPerArena((field, { line }, v) => {
      const values: number[] = [];
      for (const time of [0, 0.5, 40, 41, 120, 300]) {
        field.setClock(time);
        for (let s = 0; s < line.length; s += 500) values.push(...line.clear(s, field, v).toArray());
      }
      return values;
    });
    expect(hashes).toEqual({
      belt: 'a9bb263323df6189',
      rings: '6341a6975bbe27b8',
      junkyard: '5cd21510ee4d6ade',
      giant: '9a6892a3a356f2a6',
      derelict: '777d0a716818840b',
      crack: '9596d7592bb9a672',
      throat: '4ab2c884b68d6e2e',
    });
  });

  it("dives through the Rings of Saturn's layer of grains, its gates above, within and below it", () => {
    const rings = ARENAS.find((arena) => arena.id === 'rings')!;
    const layer = rings.grains!;
    const heights = course(rings).points.map((point) => point.y);
    expect(heights.some((y) => y > layer)).toBe(true);
    expect(heights.some((y) => y < -layer)).toBe(true);
    expect(heights.some((y) => Math.abs(y) < layer)).toBe(true);
  });

  it('keeps its gates clear of rock as the field starts out', () => {
    for (const arena of ARENAS) {
      const field = testField();
      field.generate(arena.layout);
      const gates = new Course(field, arena.layout.seed);
      const blocked = gates.points.filter((point) => field.overlap(point, GATE_RADIUS));
      expect(blocked.length, arena.id).toBe(0);
    }
  });

  it("starts a racer's new clone clear of the gate it passed, of its housings and of rock, past its plane", () => {
    // a ship's hit radius (17 m)
    const ship = 340;
    for (const arena of ARENAS) {
      const field = testField();
      field.generate(arena.layout);
      const gates = new Course(field, arena.layout.seed);
      for (let passed = 1; passed <= GATES; passed++) {
        const gate = passed - 1;
        for (let slot = 0; slot < 8; slot++) {
          const at = gates.startOf(passed, slot, new THREE.Vector3());
          expect(touchRing(gates.points[gate], gates.normals[gate], GATE_RADIUS, at.clone(), ship, new THREE.Vector3()), `${arena.id} gate ${gate} slot ${slot}`).toBe(false);
          expect(field.overlap(at, ship), `${arena.id} gate ${gate} slot ${slot}`).toBeFalsy();
          expect(at.clone().sub(gates.points[gate]).dot(gates.normals[gate])).toBeGreaterThan(0);
        }
      }
    }
  });

  it('counts a gate either way, but only inside its ring', () => {
    const c = course();
    const gate = c.points[0];
    const normal = c.normals[0];
    const before = gate.clone().addScaledVector(normal, -500);
    const after = gate.clone().addScaledVector(normal, 500);
    expect(c.crossing(0, before, after)).toBeCloseTo(0);
    expect(c.crossing(0, after, before)).toBeCloseTo(0);
    expect(c.crossing(0, before, before.clone().addScaledVector(normal, 400))).toBeNull();
    const side = new THREE.Vector3(0, 1, 0).cross(normal).normalize();
    expect(c.crossing(0, before.clone().addScaledVector(side, GATE_RADIUS * 1.5), after.clone().addScaledVector(side, GATE_RADIUS * 1.5))).toBeNull();
    // how far off the center it went through decides whether the coil fires
    expect(c.crossing(0, before.clone().addScaledVector(side, BOOST_RADIUS / 2), after.clone().addScaledVector(side, BOOST_RADIUS / 2))).toBeCloseTo(BOOST_RADIUS / 2);
    expect(c.crossing(0, before.clone().addScaledVector(side, BOOST_RADIUS * 2), after.clone().addScaledVector(side, BOOST_RADIUS * 2))!).toBeGreaterThan(BOOST_RADIUS);
  });

  it('bends gently enough everywhere to be flown at the speed limit with the autopilot, in an air with its lift', () => {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const arena of RACE_ARENAS) {
      // the line bots fly and the HUD shows: the loop bowed around the field's rock
      const field = testField();
      field.generate(arena.layout);
      const { line } = new Course(field, arena.layout.seed);
      let worst = Infinity;
      for (let s = 0; s < line.length; s += 400) {
        const bend = bendRadius(line.clear(s - 1000, field, a), line.clear(s, field, b), line.clear(s + 1000, field, c));
        // a quarter more room than the tightest turn at the limit in the air there, for a pilot who is not perfect
        const tightest = turnRadius(MAX_SPEED, { driveFactor: 1, thrusterFactor: 1, airDensity: densityIn(field.air, b) }) * 1.25;
        worst = Math.min(worst, bend / tightest);
      }
      expect(worst, arena.id).toBeGreaterThan(1);
    }
  });

  it("bends gently enough all round long in the Satellite Junkyard, its gates kept off the junk's paths", () => {
    // the junk crosses the loop at 25 m/s: a piece crossing a gate would pin the line in it while
    // it bows round the piece, so the bend bound holds every 5 s of a round and its slack (the
    // intro, the last racers' finish), not only as the field starts out
    const junkyard = RACE_ARENAS.find((arena) => arena.id === 'junkyard')!;
    const field = junkField();
    field.generate(junkyard.layout);
    const { line } = new Course(field, junkyard.layout.seed);
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    // a quarter more room than the tightest turn at the limit, as above (the junkyard has no air)
    const tightest = turnRadius(MAX_SPEED) * 1.25;
    for (let t = 0; t <= ROUND_SECONDS + 30; t += 5) {
      field.setClock(t);
      let least = Infinity;
      for (let s = 0; s < line.length; s += 400) least = Math.min(least, bendRadius(line.clear(s - 1000, field, a), line.clear(s, field, b), line.clear(s + 1000, field, c)));
      expect(least / tightest, `field time ${t} s`).toBeGreaterThan(1);
    }
  });

  it('bends in the Throat where only the air carves a ship round at the speed limit', () => {
    // its tightest bend: tighter than the autopilot turns at the limit without air, wider than with Titan's
    const throat = RACE_ARENAS.find((arena) => arena.id === 'throat')!;
    const field = testField();
    field.generate(throat.layout);
    const { line } = new Course(field, throat.layout.seed);
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let least = Infinity;
    for (let s = 0; s < line.length; s += 400) least = Math.min(least, bendRadius(line.clear(s - 1000, field, a), line.clear(s, field, b), line.clear(s + 1000, field, c)));
    expect(least).toBeLessThan(turnRadius(MAX_SPEED));
  });
});

describe('the mode of a round', () => {
  it('follows the room: one mode, or every mode in turn starting with a deathmatch', () => {
    expect(modeOfRound('race', 3)).toBe('race');
    expect(modeOfRound('deathmatch', 3)).toBe('deathmatch');
    const turns = ROUND_MODES.map((_, round) => modeOfRound('mixed', round));
    expect(turns[0]).toBe('deathmatch');
    expect(new Set(turns)).toEqual(new Set(ROUND_MODES));
    expect(modeOfRound('mixed', ROUND_MODES.length)).toBe('deathmatch');
  });
});

describe('the start of a round', () => {
  it('online, is kept once known: the lead smooths it by a jitter, but an end it brings forward never moves it', () => {
    // the first clock of a round names its start
    expect(takesStart(true, null, 100, 0.25)).toBe(true);
    expect(takesStart(true, 100, 100.1, 0.25)).toBe(true);
    // a race all finished, a side that won: the end comes 200 s sooner, the start stays
    expect(takesStart(true, 100, -100, 0.25)).toBe(false);
    expect(takesStart(true, 100, 130, 0.25)).toBe(false);
  });

  it('solo, follows the end: a pause or a skipped intro moves both', () => {
    expect(takesStart(false, 100, 160, 0.25)).toBe(true);
  });
});

describe('leaving a gate out', () => {
  it('allows one skip a lap, never the pink gate, and a new one in the next lap', () => {
    // in lap 1 (gates 1..8 passed means the next is gate 2..8, then the pink one)
    expect(canSkip(1, -1)).toBe(true);
    expect(canSkip(5, -1)).toBe(true);
    // the pink gate (next index 0) starts and counts the laps: never left out
    expect(canSkip(0, -1)).toBe(false);
    expect(canSkip(GATES, -1)).toBe(false);
    // spent in lap 1: no second skip in it, a fresh one in lap 2
    expect(canSkip(3, lapOf(3))).toBe(false);
    expect(canSkip(GATES + 2, lapOf(3))).toBe(true);
  });
});

describe("a track's branches and its run", () => {
  const { course: crack } = raceWorld('crack');
  /** The gates of each branch, in order. */
  const branchGates = Array.from({ length: crack.branches }, (_, b) => Array.from({ length: crack.count }, (_, gate) => gate).filter((gate) => crack.branchOf(gate) === b));
  const at = new THREE.Vector3();

  it('stands a gate of a branch on both ways, and a racer passing it on one keeps that way for its branch alone', () => {
    expect(crack.branches).toBe(2);
    for (const [b, gates] of branchGates.entries()) {
      expect(gates.length).toBeGreaterThan(0);
      const bit = 1 << b;
      for (const gate of gates) {
        expect(crack.gatePoint(gate, bit).distanceTo(crack.gatePoint(gate, 0))).toBeGreaterThan(GATE_RADIUS * 2);
        expect(crack.gateNormal(gate, bit).length()).toBeCloseTo(1, 6);
        expect(crack.passedOn(0, gate, true)).toBe(bit);
        expect(crack.passedOn(3, gate, false)).toBe(3 & ~bit);
        // flown through on the other way: counted there, not on the track's own
        const point = crack.gatePoint(gate, bit);
        const normal = crack.gateNormal(gate, bit);
        expect(crack.crossing(gate, at.copy(point).addScaledVector(normal, -100), point.clone().addScaledVector(normal, 100), true)).toBeCloseTo(0, 3);
        expect(crack.crossing(gate, at.copy(point).addScaledVector(normal, -100), point.clone().addScaledVector(normal, 100))).toBeNull();
      }
      // the track splits before a branch's first gate only
      expect(crack.splits(gates[0])).toBe(true);
      for (const gate of gates.slice(1)) expect(crack.splits(gate)).toBe(false);
    }
    // a gate outside the branches stands on one way, whatever the racer's
    const plain = Array.from({ length: crack.count }, (_, gate) => gate).find((gate) => crack.branchOf(gate) < 0)!;
    expect(crack.passedOn(2, plain, true)).toBe(2);
    expect(crack.splits(plain)).toBe(false);
    expect(crack.crossing(plain, at, at, true)).toBeNull();
    expect(crack.gatePoint(plain, 3)).toBe(crack.gatePoint(plain, 0));
    // each way has its own line, and a lap through it its own gates
    expect(crack.lineOf(1)).not.toBe(crack.lineOf(0));
    expect(crack.lineOf(99)).toBe(crack.line);
    expect(crack.lap(1).points[branchGates[0][0]]).toBe(crack.gatePoint(branchGates[0][0], 1));
    expect(crack.lap().points).toHaveLength(crack.count);
  });

  it('lists every ring on every way once, and finds a gate among them on the way flown', () => {
    const rings = crack.allRings();
    expect(rings).toHaveLength(crack.count + branchGates.flat().length);
    for (let gate = 0; gate < crack.count; gate++) {
      for (const ways of [0, 1, 2, 3]) expect(rings[crack.ringIndex(gate, ways)].center).toBe(crack.gatePoint(gate, ways));
    }
  });

  it('takes a bot coming up to a branch the way its nerve picks, and keeps it within the branch; one whose way nobody knows is on the way whose gate lies nearer', () => {
    const [first, second] = branchGates[0];
    // both branches of the Crack are a shorter, riskier way
    expect(crack.choose(0, first, true)).toBe(1);
    expect(crack.choose(1, first, false)).toBe(0);
    // within the branch: the way taken, however near the other's gate
    for (const risky of [true, false]) for (const ways of [0, 1]) expect(crack.choose(ways, second, risky)).toBe(ways);
    expect(crack.wayAt(0, second, crack.gatePoint(second, 1))).toBe(1);
    expect(crack.wayAt(1, second, crack.gatePoint(second, 0))).toBe(0);
    expect(crack.wayAt(1, first, crack.gatePoint(first, 0))).toBe(1);
    // outside the branches the way is left as it is
    expect(crack.choose(2, 0, true)).toBe(2);
  });

  it('shows a racer coming up to a branch the line of the way its flight heads for, and keeps it while the flight is undecided', () => {
    const [first] = branchGates[0];
    const own = crack.gatePoint(first, 0);
    const other = crack.gatePoint(first, 1);
    const from = own.clone().add(other).multiplyScalar(0.5).addScaledVector(crack.gateNormal(first, 0), -6000);
    const toward = (point: THREE.Vector3) => point.clone().sub(from).normalize().multiplyScalar(2000);
    expect(crack.heading(0, first, from, toward(other))).toBe(1);
    expect(crack.heading(1, first, from, toward(own))).toBe(0);
    // flying for the gate it is on already, or at rest: as it is
    expect(crack.heading(1, first, from, toward(other))).toBe(1);
    expect(crack.heading(1, first, from, new THREE.Vector3())).toBe(1);
    // a gate not first of a branch: as it is
    expect(crack.heading(0, 1, from, toward(other))).toBe(0);
  });

  it('runs a track once: never skipping its start or finish, its last stretch its last quarter, done at the finish', () => {
    const last = crack.count - 1;
    expect(crack.track).toBe(true);
    expect(crack.home).toBe(Infinity);
    expect(crack.lapOf(last)).toBe(1);
    expect(crack.nextGate(crack.count + 2)).toBe(2);
    expect(crack.canSkip(0, 0)).toBe(false);
    expect(crack.canSkip(last, 0)).toBe(false);
    expect(crack.canSkip(2, 0)).toBe(true);
    expect(crack.canSkip(2, 1)).toBe(false);
    expect(crack.finalStretch(Math.ceil(crack.count * 0.75))).toBe(true);
    expect(crack.finalStretch(Math.floor(crack.count * 0.5))).toBe(false);
    expect(crack.isFinish(last, 1)).toBe(true);
    expect(crack.isFinish(0, 1)).toBe(false);
    // a loop: its pink gate of the last lap
    const loop = course();
    expect(loop.isFinish(0, LAPS)).toBe(true);
    expect(loop.isFinish(0, LAPS - 1)).toBe(false);
    // the pink gate passed counts first: the last lap begins with the gate after it
    expect(loop.finalStretch(GATES * (LAPS - 1) + 1)).toBe(true);
    expect(loop.finalStretch(GATES * (LAPS - 1))).toBe(false);
    expect(loop.lapOf(GATES + 1)).toBe(2);
    expect(loop.canSkip(1, 0)).toBe(canSkip(1, 0));
  });

  it('lights the next gate, the one after it, a gate that fired, and the start and finish each their own way', () => {
    const loop = course();
    /** The glow of each gate's windings: of the meshes drawing one, the material of the one whose instance stands at the gate and glows. */
    const glows = () => {
      const at = new THREE.Matrix4();
      const found = new Array<THREE.Material | null>(GATES).fill(null);
      loop.root.traverse((object) => {
        if (!(object instanceof THREE.InstancedMesh) || !object.visible || !(object.material as THREE.MeshStandardMaterial).emissiveMap) return;
        for (let k = 0; k < object.count; k++) {
          object.getMatrixAt(k, at);
          const place = new THREE.Vector3().setFromMatrixPosition(at);
          const gate = found.findIndex((_, i) => loop.gatePoint(i, 0).distanceTo(place) < 1);
          expect(found[gate]).toBeNull();
          found[gate] = object.material as THREE.Material;
        }
      });
      expect(found).not.toContain(null);
      return found;
    };
    const faint = glows()[3];
    loop.highlight(3, 0);
    const before = glows();
    expect(new Set([before[0], before[3], before[4], faint]).size).toBe(4);
    expect(before.filter((glow) => glow === faint)).toHaveLength(GATES - 3);
    loop.highlight(4, 0);
    const after = glows();
    expect([after[3], after[4], after[5]]).toEqual([faint, before[3], before[4]]);
    // a gate that fired glows its own way until its flash is over
    loop.flash(4, 0);
    loop.highlight(4, 0.01);
    expect(new Set([...after, glows()[4]]).size).toBe(5);
    loop.highlight(4, 10);
    expect(glows()).toEqual(after);
    loop.dispose();
    expect(loop.root.children).toHaveLength(0);
  });
});

describe('where a flight crosses a ring', () => {
  it('meets the plane ahead within the horizon, and nowhere behind or beyond it', () => {
    const out = new THREE.Vector3();
    const ring = new THREE.Vector3(0, 0, -1000);
    const facing = new THREE.Vector3(0, 0, 1);
    expect(pathCrossing(new THREE.Vector3(30, 40, 0), new THREE.Vector3(0, 0, -100), ring, facing, 20, out)).toBeCloseTo(50, 6);
    expect(out.z).toBeCloseTo(-1000, 6);
    // the same either way the ring faces
    expect(pathCrossing(new THREE.Vector3(30, 40, 0), new THREE.Vector3(0, 0, -100), ring, facing.clone().negate(), 20, out)).toBeCloseTo(50, 6);
    // too slow to get there in time, flying away, or along the plane
    expect(pathCrossing(new THREE.Vector3(), new THREE.Vector3(0, 0, -10), ring, facing, 20, out)).toBeNull();
    expect(pathCrossing(new THREE.Vector3(), new THREE.Vector3(0, 0, 100), ring, facing, 20, out)).toBeNull();
    expect(pathCrossing(new THREE.Vector3(), new THREE.Vector3(100, 0, 0), ring, facing, 20, out)).toBeNull();
  });
});
