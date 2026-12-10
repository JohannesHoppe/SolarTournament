import * as THREE from 'three';
import { sin } from '../detmath';
import { quaternionAngleTo } from '../detthree';
import { describe, expect, it } from 'vitest';
import { AWAY, BLOCKS, breakHead, headEnd, NOVA_BREAK, COMET_REACH, COMET_SPEED, COMET_WARNING, COMET_WINDOWS, cometAt, cometEnd, cometPhase, cometsOf, cometStart, dustVelocity, roundComets, headAt, headVelocity, HEAD_MASS, HEAD_RADIUS, jetAt, jetFlow, jetHalf, jetLength, jetLight, jetStrength, lagOf, makeComet, OUTFLOW, PIECE_RADIUS, routeNearest, runDown, shareOf, Shower, SHOWER_LENGTH, SHOWER_PIECES, TAIL_SEGMENTS, tailAt, tailAxis, tailDepth, tailLight, TAILS, type Comet } from './comet';
import { SUN_DIRECTION } from '../world/space';
import { Fleet } from './fleet';
import { arenaById, ARENAS } from '../world/arenas';
import { ARENA_LIMIT } from '../world/arena';
import { testField } from '../test/field';

const layoutOf = (id: string) => ARENAS.find((arena) => arena.id === id)!.layout;

describe('the comets of a round', () => {
  it('are the same for the same room and round on every browser, and differ from round to round', () => {
    expect(cometsOf(1234, 3)).toEqual(cometsOf(1234, 3));
    const rounds = Array.from({ length: 12 }, (_, round) => JSON.stringify(cometsOf(1234, round).map((comet) => [comet.at, comet.nearest])));
    expect(new Set(rounds).size).toBeGreaterThan(6);
  });

  it('come in their windows, cross the field near its center along the horizon, and leave before the round ends', () => {
    let seen = 0;
    for (let seed = 1; seed < 200; seed++) {
      for (const comet of cometsOf(seed, 0)) {
        seen++;
        // a route off the center reaches the edge's sphere a little later
        expect(COMET_WINDOWS.some((w) => comet.edge >= w.from - 0.2 && comet.edge <= w.to + 1)).toBe(true);
        expect(comet.direction.length()).toBeCloseTo(1);
        expect(Math.abs(comet.direction.y)).toBeLessThan(sin(0.61));
        expect(comet.nearest.length()).toBeLessThanOrEqual(16000 + 1e-6);
        expect(comet.nearest.dot(comet.direction)).toBeCloseTo(0, 3);
        // without a well the route is straight
        expect(headAt(comet, comet.at + 10, new THREE.Vector3()).distanceTo(comet.nearest.clone().addScaledVector(comet.direction, 10 * COMET_SPEED))).toBeLessThan(1);
        expect(comet.swallowed).toBe(Infinity);
        expect(cometStart(comet)).toBeGreaterThan(60);
        expect(cometEnd(comet)).toBeLessThan(5 * 60 + 8);
      }
    }
    // about one comet a round, sometimes none, sometimes two
    expect(seen / 199).toBeGreaterThan(0.9);
    expect(seen / 199).toBeLessThan(1.4);
  });

  it('are bent by the black hole and swallowed at its horizon, their shower after them', () => {
    const well = layoutOf('hole').well!;
    let seen = 0;
    for (let seed = 1; seed < 80; seed++) {
      for (const comet of cometsOf(seed, 2, well)) {
        seen++;
        expect(comet.swallowed).toBeLessThan(comet.at + COMET_REACH / COMET_SPEED);
        expect(comet.swallowed).toBeGreaterThan(comet.edge);
        const head = headAt(comet, comet.swallowed, new THREE.Vector3());
        expect(head.distanceTo(well.position)).toBeLessThan(well.radius);
        // the route bends: by the time it is swallowed it has fallen off the straight line
        const straight = comet.nearest.clone().addScaledVector(comet.direction, (comet.swallowed - comet.at) * COMET_SPEED);
        expect(straight.distanceTo(head)).toBeGreaterThan(HEAD_RADIUS);
        // the head stays where it went; the shower's pieces follow it in, every one gone at the end
        expect(headAt(comet, comet.swallowed + 5, new THREE.Vector3()).distanceTo(head)).toBeLessThan(1);
        const shower = new Shower(comet);
        const end = cometEnd(comet);
        for (let i = 0; i < SHOWER_PIECES; i++) expect(shower.gone(i, end)).toBe(true);
        expect(end).toBeLessThan(5 * 60 + 8);
      }
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('never come to the flight school, nor outside a round, so nothing there warns of one', () => {
    const wells = [null, ...ARENAS.map((arena) => arena.layout.well ?? null)];
    for (let seed = 1; seed < 60; seed++) {
      for (let round = 0; round < 4; round++) {
        for (const well of wells) {
          const comets = roundComets(seed, round, well, true);
          expect(comets).toEqual([]);
          for (let clock = 0; clock < 6 * 60; clock += 0.5) expect(cometAt(comets, clock)).toBeNull();
        }
      }
      expect(roundComets(seed, -1, null, false)).toEqual([]);
    }
    // 59 seeds by four rounds by eight wells, six minutes each: a few seconds on a busy machine
  });

  it('come to a round as cometsOf lays them out, each followed from its warning to the end of its shower and then let go', () => {
    let seen = 0;
    for (let seed = 1; seed < 60; seed++) {
      const comets = roundComets(seed, 1, null, false);
      expect(comets).toEqual(cometsOf(seed, 1));
      for (const comet of comets) {
        seen++;
        expect(cometAt(comets, cometStart(comet) - COMET_WARNING - 0.1)).not.toBe(comet);
        expect(cometAt(comets, comet.edge - COMET_WARNING)).toBe(comet);
        expect(cometAt(comets, comet.at)).toBe(comet);
        expect(cometAt(comets, cometEnd(comet) + 0.1)).not.toBe(comet);
      }
    }
    expect(seen).toBeGreaterThan(30);
  });

  it("dive through the field into Jupiter's depths, coming from above its cloud deck", () => {
    const well = layoutOf('giant').well!;
    for (let seed = 1; seed < 80; seed++) {
      for (const comet of cometsOf(seed, 2, well)) {
        // it crosses the field's middle first, through its nearest point, then falls in
        const there = new THREE.Vector3();
        const when = routeNearest(comet, comet.nearest, comet.start, comet.swallowed, there);
        expect(there.distanceTo(comet.nearest)).toBeLessThan(200);
        expect(comet.swallowed).toBeGreaterThan(when + 3);
        expect(comet.swallowed).toBeLessThan(comet.at + COMET_REACH / COMET_SPEED);
        expect(cometEnd(comet)).toBeLessThan(5 * 60 + 8);
        for (let time = comet.from; time < comet.swallowed; time += 1) expect(headAt(comet, time, new THREE.Vector3()).distanceTo(well.position)).toBeGreaterThan(well.radius);
        expect(headAt(comet, cometStart(comet), new THREE.Vector3()).length()).toBeGreaterThan(ARENA_LIMIT * 0.9);
      }
    }
  });
});

describe("a comet's shower", () => {
  it('is laid out the same everywhere, trailing the head within its length', () => {
    const comet = cometsOf(77, 2)[0] ?? cometsOf(78, 2)[0];
    const a = new Shower(comet);
    const b = new Shower(comet);
    expect([...a.behind]).toEqual([...b.behind]);
    expect([...a.offsets]).toEqual([...b.offsets]);
    const head = headAt(comet, comet.at, new THREE.Vector3());
    const piece = new THREE.Vector3();
    for (let i = 0; i < SHOWER_PIECES; i++) {
      a.pieceAt(i, comet.at, piece);
      const behind = head.clone().sub(piece).dot(comet.direction);
      expect(behind).toBeGreaterThan(0);
      expect(behind).toBeLessThanOrEqual(SHOWER_LENGTH);
    }
  });
});

/** Flies a field from `from` to `to` at a frame step, the comet running down what is in its way. */
function fly(field: ReturnType<typeof testField>, comet: Comet, dt: number, from: number, to: number) {
  for (let time = from; time < to; time += dt) {
    field.setClock(time);
    runDown(comet, field, time, () => {});
  }
  field.setClock(to);
}

describe("a comet's head", () => {
  it('breaks the same rocks at the same field times on every browser, however their frames fall', () => {
    const belt = layoutOf('belt');
    const [a, b] = [testField(), testField()];
    a.generate(belt);
    b.generate(belt);
    // a comet straight through the first rock of the field, as each browser makes it for itself
    const target = [...a.asteroids.values()][0];
    const at = 40;
    const comet = () => makeComet(at, new THREE.Vector3(1, 0.1, 0.3).normalize(), a.positionOf(target, at, new THREE.Vector3()), 5);
    const [one, two] = [comet(), comet()];
    fly(a, one, 1 / 60, 30, 50);
    fly(b, two, 1 / 23, 30, 50);
    expect(a.snapshot().x.length).toBeGreaterThan(0);
    expect(b.snapshot().x).toEqual(a.snapshot().x);
    // the head broke up on the same rock at the same field time, and its fragments fly alike
    expect(two.broken).toBe(one.broken);
    expect(b.snapshot().m).toEqual(a.snapshot().m);
    // two Belt fields generated and flown for 20 seconds: a few seconds on a busy machine
  });

  it('grinds a fragment in its way to dust, and the fragments of a rock it breaks with it: no piece of a piece is ever born', () => {
    const belt = layoutOf('rings');
    const field = testField();
    field.generate(belt);
    // pieces of ice lighter than the head, which it runs down instead of breaking up on them
    const [first, second] = [...field.asteroids.values()].filter((a) => !a.solid && field.bodyMass(a) < HEAD_MASS / 4);
    // a fragment of a rock broken before the comet comes
    field.setClock(10);
    field.shatter(second.id, 10);
    const fragment = field.asteroids.get(`${second.id}.0`)!;
    const ground: string[] = [];
    for (const [target, at] of [
      [first, 40],
      [fragment, 70],
    ] as const) {
      const comet = makeComet(at, new THREE.Vector3(1, 0.1, 0.3).normalize(), field.positionOf(target, at, new THREE.Vector3()), 5);
      const struck: string[] = [];
      for (let time = at - 10; time < at + 10; time += 1 / 60) {
        field.setClock(time);
        runDown(comet, field, time, (rock) => struck.push(rock.id));
      }
      expect(struck).toContain(target.id);
      ground.push(...struck.filter((id) => id.includes('.')));
    }
    expect(field.asteroids.has(first.id) || field.asteroids.has(fragment.id)).toBe(false);
    // what the head met of a broken rock went to dust: nothing of the second generation, the rock's pieces in its way gone too
    expect([...field.asteroids.values()].some((a) => a.generation === 2)).toBe(false);
    expect(ground).toContain(fragment.id);
    expect(ground.some((id) => id.startsWith(`${first.id}.`))).toBe(true);
    const state = field.snapshot();
    for (const id of ground) expect(state.d).toContain(id);
    // a newcomer's field from the snapshot holds the same pieces
    const newcomer = testField();
    newcomer.restore(JSON.parse(JSON.stringify(state)), belt);
    expect([...newcomer.asteroids.keys()].sort()).toEqual([...field.asteroids.keys()].sort());
  });

  it('breaks up on a rock heavier than itself: the rock breaks and its fragments carry the head\'s momentum on along its course', () => {
    const belt = layoutOf('belt');
    const field = testField();
    field.generate(belt);
    const target = [...field.asteroids.values()].find((a) => !a.solid && field.bodyMass(a) > HEAD_MASS)!;
    const mass = field.bodyMass(target);
    const at = 40;
    const course = new THREE.Vector3(1, 0.1, 0.3).normalize();
    const comet = makeComet(at, course, field.positionOf(target, at, new THREE.Vector3()), 5);
    // the field's motion of the rock before, to tell the head's push from it
    const before = target.velocity.clone();
    const broken: string[] = [];
    for (let time = at - 12; time < at + 2; time += 1 / 60) {
      field.setClock(time);
      runDown(comet, field, time, (rock) => broken.push(rock.id));
    }
    // it met the rock, or another as heavy on its way, and went no farther
    expect(comet.broken).toBeLessThan(at + 1);
    const struck = broken[broken.length - 1];
    expect(field.asteroids.has(struck)).toBe(false);
    const fragments = [...field.asteroids.values()].filter((a) => a.id.startsWith(`${struck}.`));
    expect(fragments.length).toBeGreaterThan(1);
    // each fragment took the head's momentum by the rock's share: 600 m/s times the head's share of both masses
    if (struck === target.id) {
      const kick = COMET_SPEED * (HEAD_MASS / (HEAD_MASS + mass));
      for (const fragment of fragments) {
        expect(fragment.shovedBy).toBe(comet.seed);
        expect(fragment.velocity.clone().sub(before).dot(course)).toBeGreaterThan(kick * 0.5);
      }
    }
    // the head breaks up nowhere twice, and runs down nothing more
    const count = broken.length;
    for (let time = at + 2; time < at + 10; time += 1 / 60) {
      field.setClock(time);
      runDown(comet, field, time, (rock) => broken.push(rock.id));
    }
    expect(broken.length).toBe(count);
  });

  it("breaks apart in a nova core's blast within NOVA_BREAK, alike on every browser, its blocks flying on along its course", () => {
    const course = new THREE.Vector3(1, 0, 0);
    const comet = () => makeComet(40, course, new THREE.Vector3(), 9);
    const [one, two, far] = [comet(), comet(), comet()];
    const at = 38;
    const head = headAt(one, at, new THREE.Vector3());
    // a nova 400 m off breaks it, the same field time on every browser; one 600 m off does not
    const near = head.clone().add(new THREE.Vector3(0, 8000, 0));
    expect(NOVA_BREAK).toBeGreaterThan(8000);
    expect(NOVA_BREAK).toBeLessThan(12000);
    expect(breakHead(one, at, near)).toBe(true);
    expect(breakHead(two, at, near)).toBe(true);
    expect(breakHead(far, at, head.clone().add(new THREE.Vector3(0, 12000, 0)))).toBe(false);
    expect(one.broken).toBe(at);
    expect(headEnd(one)).toBe(at);
    // a head broken once breaks no more
    expect(breakHead(one, at + 1, headAt(one, at + 1, new THREE.Vector3()))).toBe(false);
    // its blocks fly on at the head's speed along its course, spread out by the blast at most 25 m/s
    const a = new Shower(one);
    const b = new Shower(two);
    const block = new THREE.Vector3();
    const other = new THREE.Vector3();
    expect(a.blockAt(0, at - 0.1, block)).toBeNull();
    for (let i = 0; i < BLOCKS; i++) {
      expect(a.blockAt(i, at + 5, block)).not.toBeNull();
      b.blockAt(i, at + 5, other);
      expect(block.toArray()).toEqual(other.toArray());
      const along = block.clone().sub(head).dot(course);
      expect(along).toBeGreaterThan(COMET_SPEED * 5 - 500 * 5 - 1);
      expect(block.distanceTo(headAt(one, at + 5, other))).toBeLessThanOrEqual(500 * 5 + 1);
    }
    // a block that burst flies no more
    a.blockStop(3);
    expect(a.blockAt(3, at + 6, block)).toBeNull();
  });

  it('gives what it breaks up on the momentum it has as fast as a well sped it up', () => {
    const derelict = layoutOf('derelict');
    const field = testField();
    field.generate(derelict);
    const hull = [...field.asteroids.values()].find((rock) => rock.solid)!;
    const at = 40;
    const through = field.positionOf(hull, at, new THREE.Vector3());
    const direction = new THREE.Vector3(0, 0, 1);
    // a heavy body 1.5 km beyond the hull on the head's line pulls it in faster
    const well = { position: through.clone().addScaledVector(direction, 30000), radius: 2000, surfaceGravity: 1.1e5 };
    const comet = makeComet(at, direction, through, 9, well);
    fly(field, comet, 1 / 60, 25, 45);
    const moved = field.asteroids.get(hull.id)!;
    expect(moved.shovedBy).toBe(9);
    const fast = headVelocity(comet, comet.broken, new THREE.Vector3()).length();
    expect(fast).toBeGreaterThan(COMET_SPEED * 1.05);
    const keep = HEAD_MASS / (HEAD_MASS + field.bodyMass(moved));
    expect(moved.velocity.length() / (fast * keep)).toBeCloseTo(1, 3);
  });

  it("breaks up on the wreck's hull, which takes its momentum the same way on every browser, and a newcomer's snapshot carries it", () => {
    const derelict = layoutOf('derelict');
    const [a, b, c] = [testField(), testField(), testField()];
    for (const field of [a, b]) field.generate(derelict);
    const hull = [...a.asteroids.values()].find((rock) => rock.solid)!;
    const at = 40;
    const before = a.positionOf(hull, 60, new THREE.Vector3());
    // a comet grazing the piece, off its center
    const height = hull.semiAxes.y * hull.object.matrixWorld.getMaxScaleOnAxis();
    const through = a.positionOf(hull, at, new THREE.Vector3()).add(new THREE.Vector3(0, height * 0.5, 0));
    // each browser follows a comet of its own
    const [one, other] = [makeComet(at, new THREE.Vector3(0, 0, 1), through, 9), makeComet(at, new THREE.Vector3(0, 0, 1), through, 9)];
    fly(a, one, 1 / 60, 30, 60);
    fly(b, other, 1 / 23, 30, 60);
    const moved = a.asteroids.get(hull.id)!;
    expect(moved.shovedBy).toBe(9);
    // it broke up where it struck, before it reached the line through the piece's center
    expect(one.broken).toBeLessThan(at);
    expect(other.broken).toBe(one.broken);
    // the piece moves on with the head's momentum: both masses at the speed that keeps it
    const speed = COMET_SPEED * (HEAD_MASS / (HEAD_MASS + a.bodyMass(moved)));
    expect(moved.velocity.length()).toBeCloseTo(speed, 3);
    expect(moved.object.position.distanceTo(before)).toBeGreaterThan(speed * 10);
    // the world ship goes along as one body, every section alike, none turning
    for (const section of a.welded(moved)) {
      expect(section.velocity.distanceTo(moved.velocity)).toBeLessThan(1e-9);
      expect(section.spinRate).toBe(0);
    }
    expect(a.welded(moved).length).toBeGreaterThan(1);
    expect(b.asteroids.get(hull.id)!.object.position.distanceTo(moved.object.position)).toBeLessThan(1e-6);
    expect(quaternionAngleTo(b.asteroids.get(hull.id)!.object.quaternion, moved.object.quaternion)).toBeLessThan(1e-6);
    // a newcomer at field time 60 takes the motion from the snapshot
    c.restore(JSON.parse(JSON.stringify(a.snapshot())), derelict);
    c.setClock(80);
    a.setClock(80);
    expect(c.asteroids.get(hull.id)!.object.position.distanceTo(a.asteroids.get(hull.id)!.object.position)).toBeLessThan(1e-6);
  });

  it("breaks up on a world's ground without moving it: the ground of a race world stays where it lies", () => {
    const crack = arenaById('crack')!.layout;
    const field = testField();
    field.generate(crack);
    const ground = [...field.asteroids.values()].find((rock) => rock.ground)!;
    const before = ground.object.position.clone();
    // a comet diving into the canyon's floor
    const at = 40;
    const comet = makeComet(at, new THREE.Vector3(0.3, -0.6, 0.7).normalize(), new THREE.Vector3(0, -18000, 0), 9);
    fly(field, comet, 1 / 60, 30, 60);
    expect(comet.broken).toBeLessThan(Infinity);
    const after = field.asteroids.get(ground.id)!;
    expect(after.object.position.distanceTo(before)).toBe(0);
    expect(Number.isFinite(after.object.quaternion.x + after.velocity.length())).toBe(true);
  });

  it('is gone for a newcomer who joins just after it broke up on the hull, which it never shoves twice', () => {
    const derelict = layoutOf('derelict');
    const [lead, newcomer] = [testField(), testField()];
    lead.generate(derelict);
    const hull = [...lead.asteroids.values()].find((rock) => rock.solid)!;
    const at = 40;
    const height = hull.semiAxes.y * hull.object.matrixWorld.getMaxScaleOnAxis();
    const through = lead.positionOf(hull, at, new THREE.Vector3()).add(new THREE.Vector3(0, height * 0.5, 0));
    const comet = makeComet(at, new THREE.Vector3(0, 0, 1), through, 9);
    fly(lead, comet, 1 / 60, 30, 60);
    // the newcomer joins a fifth of a second after the head broke up, its own comet whole as roundComets builds it
    const joined = comet.broken + 0.2;
    const early = testField();
    early.generate(derelict);
    fly(early, makeComet(at, new THREE.Vector3(0, 0, 1), through, 9), 1 / 60, 30, joined);
    newcomer.restore(JSON.parse(JSON.stringify(early.snapshot())), derelict);
    const late = makeComet(at, new THREE.Vector3(0, 0, 1), through, 9);
    fly(newcomer, late, 1 / 60, joined, 60);
    expect(late.broken).toBeCloseTo(comet.broken, 3);
    lead.setClock(60);
    expect(newcomer.asteroids.get(hull.id)!.velocity.distanceTo(lead.asteroids.get(hull.id)!.velocity)).toBeLessThan(1e-3);
    expect(newcomer.snapshot().x).toEqual(lead.snapshot().x);
  });
});

describe("the President's battleship and a comet", () => {
  /**
   * Flies a battleship through a round's first 140 s past `comet`, the lead browser seeing it
   * coming or not; returns whether its head or a piece of its shower struck it, and where the
   * battleship was at field time `at`.
   */
  const sail = (comet: Comet | null, seen: boolean, at: number) => {
    const fleet = new Fleet(7);
    const shower = comet && new Shower(comet);
    const piece = new THREE.Vector3();
    const where = new THREE.Vector3();
    let struck = false;
    for (let time = 0; time < 140; time += 0.1) {
      fleet.lead(0.1, time, [], comet && seen ? [comet] : []);
      fleet.update(time, time);
      if (Math.abs(time - at) < 0.05) where.copy(fleet.position);
      if (!comet || !shower || time < cometStart(comet) || !fleet.present(time)) continue;
      if (fleet.touches(headAt(comet, time, piece), HEAD_RADIUS)) struck = true;
      for (let i = 0; i < SHOWER_PIECES; i += 5) if (fleet.touches(shower.pieceAt(i, time, piece), PIECE_RADIUS)) struck = true;
    }
    return { struck, where };
  };

  it('burns out of the way of a comet whose route runs right through it, in time for its head and shower', () => {
    // a comet whose head passes right where the battleship on its orbit is at that moment
    const at = 100;
    const comet = makeComet(at, new THREE.Vector3(0.6, 0.1, 0.8).normalize(), sail(null, false, at).where, 3);
    expect(sail(comet, false, at).struck).toBe(true);
    expect(sail(comet, true, at).struck).toBe(false);
  });
});

describe("a comet's tails", () => {
  const head = new THREE.Vector3(1000, 2000, -3000);
  const away = SUN_DIRECTION.clone().negate();
  const across = new THREE.Vector3().crossVectors(SUN_DIRECTION, new THREE.Vector3(0, 1, 0)).normalize();
  const at = (direction: THREE.Vector3, meters: number, from = head) => from.clone().addScaledVector(direction, meters * 20);

  it('stream away from the sun whichever way the comet flies, 25 km long', () => {
    for (const course of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.3, 1).normalize(), away.clone(), SUN_DIRECTION.clone()]) {
      expect(tailDepth(head, course, 1, at(away, 3000))).toBeGreaterThan(0.8);
      expect(tailDepth(head, course, 1, at(away, 24000))).toBeGreaterThan(0);
      expect(tailDepth(head, course, 1, at(away, 26000))).toBe(0);
      // towards the sun there is none
      expect(tailDepth(head, course, 1, at(SUN_DIRECTION, 3000))).toBe(0);
    }
  });

  it('lie apart from the route, where the shower flies, once it is out of the coma', () => {
    for (const meters of [600, 1200, 1800]) expect(tailDepth(head, across, 1, at(across, -meters))).toBe(0);
  });

  it('bend the dust tail back along the route, the ion tail not', () => {
    // 15 km down, the dust tail's axis lies 30 % of its 22 km times (15/22)², about 3 km, back along the route
    const lagged = at(across, -3000, at(away, 15000));
    expect(tailDepth(head, across, 1, lagged)).toBeGreaterThan(0.1);
    expect(tailDepth(head, across.clone().negate(), 1, lagged)).toBe(0);
  });

  it('are drawn in with the comet', () => {
    expect(tailDepth(head, across, 0.1, at(away, 3000))).toBe(0);
  });

  it('run along their own points: the way each runs is the slope of where it lies', () => {
    const lag = lagOf(across, new THREE.Vector3());
    const [a, b, axis] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let t = 0; t < TAILS.length; t++) {
      for (const s of [0.05, 0.3, 0.6, 0.9]) {
        tailAt(t, s + 1e-4, head, lag, 1, a).sub(tailAt(t, s - 1e-4, head, lag, 1, b)).normalize();
        expect(tailAxis(t, s, lag, axis).distanceTo(a)).toBeLessThan(1e-4);
      }
    }
  });

  it('rise out of the coma and fade out towards their end, as strong as they show', () => {
    for (let t = 0; t < TAILS.length; t++) {
      expect(tailLight(t, 0, 1)).toBe(0);
      expect(tailLight(t, 1, 1)).toBe(0);
      const lights = Array.from({ length: TAIL_SEGMENTS + 1 }, (_, k) => tailLight(t, shareOf(k), 1));
      const peak = lights.indexOf(Math.max(...lights));
      expect(shareOf(peak)).toBeLessThan(0.1);
      for (let k = peak; k < TAIL_SEGMENTS; k++) expect(lights[k + 1]).toBeLessThanOrEqual(lights[k]);
      expect(tailLight(t, 0.3, 0.5)).toBeCloseTo(tailLight(t, 0.3, 1) / 2, 12);
      expect(tailLight(t, 0.3, 0)).toBe(0);
    }
  });
});

describe('how a comet shows', () => {
  const course = new THREE.Vector3(1, 0, 0.2).normalize();
  const phase = (comet: Comet, time: number) => cometPhase(comet, time, { flying: false, stretch: 0, flashing: false, flash: 0, drawnIn: 0, strength: 0, scale: 0 });

  it('fades its tails in as it comes and shows them whole while it flies', () => {
    const comet = makeComet(40, course, new THREE.Vector3(), 9);
    expect(phase(comet, comet.start).strength).toBe(0);
    expect(phase(comet, comet.start + 1).strength).toBeCloseTo(0.5, 6);
    const flying = phase(comet, comet.start + 5);
    expect(flying).toMatchObject({ flying: true, stretch: 0, flashing: false, drawnIn: 1, strength: 1, scale: 1 });
  });

  it('draws the head out over its last seconds before a well swallows it, flashes where it went and draws its tails in after it', () => {
    const swallowed = 50;
    const comet: Comet = { ...makeComet(40, course, new THREE.Vector3(), 9), swallowed };
    expect(phase(comet, swallowed - 3).stretch).toBe(0);
    const late = phase(comet, swallowed - 1).stretch;
    expect(late).toBeGreaterThan(0);
    expect(late).toBeLessThan(1);
    expect(phase(comet, swallowed).flying).toBe(false);
    const after = phase(comet, swallowed + 0.5);
    expect(after.flashing).toBe(true);
    expect(after.flash).toBeGreaterThan(0);
    expect(after.flash).toBeLessThan(1);
    expect(phase(comet, swallowed + 5).flashing).toBe(false);
    // the tails drawn in as the shower follows the head in, gone once its end is in
    const half = phase(comet, swallowed + SHOWER_LENGTH / COMET_SPEED / 2);
    expect(half.drawnIn).toBeCloseTo(0.5, 6);
    expect(half.strength).toBeCloseTo(0.5, 6);
    const gone = phase(comet, swallowed + SHOWER_LENGTH / COMET_SPEED + 1);
    expect(gone.drawnIn).toBe(0);
    expect(gone.strength).toBe(0);
    expect(gone.scale).toBeGreaterThan(0);
  });

  it('flashes where its head broke up, without being drawn out', () => {
    const comet = makeComet(40, course, new THREE.Vector3(), 9);
    comet.broken = 45;
    const after = phase(comet, 45.3);
    expect(after).toMatchObject({ flying: false, stretch: 0, flashing: true });
  });

  it('carries the dust in its tails with the head, streaming away from the sun', () => {
    const comet = makeComet(40, course, new THREE.Vector3(), 9);
    const dust = dustVelocity(comet, 40, new THREE.Vector3());
    const outflow = dust.sub(headVelocity(comet, 40, new THREE.Vector3()));
    expect(outflow.length()).toBeCloseTo(OUTFLOW, 0);
    expect(outflow.normalize().dot(AWAY)).toBeGreaterThan(0.9999);
  });
});

describe("a comet's jets", () => {
  const start = new THREE.Vector3(500, -200, 300);

  it('stream only from a vent the sun shines into, breathing slowly', () => {
    expect(jetStrength(SUN_DIRECTION.clone().negate(), 10, 0)).toBe(0);
    const up = SUN_DIRECTION.clone();
    for (let j = 0; j < 5; j++) {
      for (const time of [0, 3, 7.5]) {
        const strength = jetStrength(up, time, j);
        expect(strength).toBeGreaterThanOrEqual(0.5);
        expect(strength).toBeLessThanOrEqual(1);
      }
    }
  });

  it('leave the vent turned towards the sun and bend back away from it along their own points', () => {
    const normal = new THREE.Vector3(0, 1, 0);
    const flow = jetFlow(normal, new THREE.Vector3());
    expect(flow.length()).toBeCloseTo(1, 12);
    expect(flow.dot(SUN_DIRECTION)).toBeGreaterThan(normal.dot(SUN_DIRECTION));
    const length = jetLength(3);
    const [point, axis, a, b, ignored] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    jetAt(start, flow, length, 0, point, axis);
    expect(point.distanceTo(start)).toBe(0);
    expect(axis.distanceTo(flow)).toBeLessThan(1e-12);
    for (const s of [0.2, 0.5, 0.9]) {
      jetAt(start, flow, length, s + 1e-4, a, ignored);
      jetAt(start, flow, length, s - 1e-4, b, ignored);
      jetAt(start, flow, length, s, point, axis);
      expect(axis.distanceTo(a.sub(b).normalize())).toBeLessThan(1e-4);
    }
    // its far end pushed back away from the sun
    jetAt(start, flow, length, 1, point, axis);
    expect(axis.dot(AWAY)).toBeGreaterThan(flow.dot(AWAY));
  });

  it('reach each a length of their own up to 1 km, fanning out and fading towards their end', () => {
    const lengths = Array.from({ length: 12 }, (_, j) => jetLength(j));
    for (const length of lengths) {
      expect(length).toBeGreaterThanOrEqual(20000 * 0.45);
      expect(length).toBeLessThanOrEqual(20000);
    }
    expect(new Set(lengths).size).toBe(lengths.length);
    expect(jetHalf(0)).toBe(60);
    expect(jetHalf(1)).toBe(1400);
    for (let s = 0; s < 1; s += 0.1) expect(jetHalf(s + 0.1)).toBeGreaterThan(jetHalf(s));
    expect(jetLight(1, 0)).toBe(0);
    expect(jetLight(1, 1)).toBe(0);
    expect(jetLight(1, 0.1)).toBeGreaterThan(0);
    expect(jetLight(0, 0.1)).toBe(0);
  });
});
