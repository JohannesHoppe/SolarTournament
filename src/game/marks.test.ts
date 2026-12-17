import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { G, type Ship } from '../ship/ship';
import { battleship, emptyField, groundPlace, overGround, probeAt, shipFor, testField } from '../test/round';
import { longTest } from '../test/timeout';
import { ARENA_LIMIT } from '../world/arena';
import { ARENAS, DEFAULT_ARENA, type ArenaProfile, type Reference } from '../world/arenas';
import { referencesOf } from '../world/reference';
import { LapTimer } from './laps';
import { AIM_DEPTH, GLIDE_SHOWN, JET_SHOWN, ON_TARGET_TICK, RADAR_TORPEDOES, RoundMarks, TORPEDO_MARK_RANGE, type MarkWorld } from './marks';
import { Course, GATE_RADIUS } from './race';
import type { Torpedo } from './torpedoes';

/** A torpedo of `shooter` at `at`, as the marks read it. */
const torpedoAt = (shooter: Ship, at: THREE.Vector3) => ({ shooter, position: at.clone() }) as unknown as Torpedo;

/** The marks over a round the test sets: the own clone at the center of an empty field, the camera on it; the round's parts as plain records. */
function marking(arena: ArenaProfile = DEFAULT_ARENA) {
  const me = shipFor('me', 'human', true);
  const world = {
    time: 0,
    me: me as Ship | null,
    ships: [me] as Ship[],
    field: emptyField(arena),
    eye: new THREE.Vector3(),
    course: null as Course | null,
    school: null as object | null,
    rings: [] as { center: THREE.Vector3 }[],
    flags: null as { cores: { home: boolean; position: THREE.Vector3 }[]; bases: THREE.Vector3[] } | null,
    fleet: null as ReturnType<typeof battleship> | null,
    torpedoes: { list: [] as Torpedo[] },
    probes: { list: [] as ReturnType<typeof probeAt>[] },
    wrecks: { raycast: () => null as { distance: number } | null },
    autopilot: true,
    sunDirection: new THREE.Vector3(1, 0, 0),
    lastGlide: -Infinity,
    storming: false,
    flaring: false,
    pocket: new THREE.Vector3(),
    shower: null,
    aimLock: null as Torpedo | null,
    shotLock: null as Torpedo | null,
    finds: [] as Reference[],
    laps: null as LapTimer | null,
    raceSeconds: 0,
    standings: () => world.ships,
  };
  const shown = { subject: me, target: null as Ship | null };
  const marks = new RoundMarks(world as unknown as MarkWorld, {
    subject: () => shown.subject,
    torpedoTarget: () => shown.target,
    itemName: (kind) => `item ${kind}`,
  });
  return { me, world, marks, shown };
}

/** A rival ship at `at`, alive and in the round. */
function rival(setup: ReturnType<typeof marking>, id: string, at: THREE.Vector3): Ship {
  const ship = shipFor(id);
  ship.flight.position.copy(at);
  setup.world.ships.push(ship);
  return ship;
}

describe('the ships the HUD marks', () => {
  it('in sight, the nearest rival cued; allies, the dead and the own ship never; a torpedo lock first', () => {
    const setup = marking();
    const { me, marks, shown } = setup;
    const far = rival(setup, 'far', new THREE.Vector3(0, 0, -4000));
    const near = rival(setup, 'near', new THREE.Vector3(0, 0, -2000));
    const ally = rival(setup, 'ally', new THREE.Vector3(0, 0, -500));
    const dead = rival(setup, 'dead', new THREE.Vector3(0, 0, -300));
    dead.alive = false;
    me.team = ally.team = 0;
    expect(marks.inSight(near)).toBe(true);
    // asked again in the same frame, the line of sight is kept
    expect(marks.inSight(near)).toBe(true);
    expect(marks.cueTarget(me)).toBe(near);
    shown.target = far;
    expect(marks.cueTarget(me)).toBe(far);
    me.alive = false;
    expect(marks.cueTarget(me)).toBeNull();
  });

  it('the radar senses from the shown pilot', () => {
    const setup = marking();
    const other = rival(setup, 'other', new THREE.Vector3(0, 0, -2000));
    expect(setup.marks.sensed(other)).toBe(true);
  });
});

describe("the rivals' torpedoes marked on screen", () => {
  it('within TORPEDO_MARK_RANGE, in the shooter tint, locked by the aim assist, in records kept from frame to frame', () => {
    const setup = marking();
    const { me, world, marks } = setup;
    const shooter = rival(setup, 'shooter', new THREE.Vector3(0, 0, -50000));
    const close = torpedoAt(shooter, new THREE.Vector3(0, 0, -TORPEDO_MARK_RANGE * 0.5));
    const beyond = torpedoAt(shooter, new THREE.Vector3(0, 0, -TORPEDO_MARK_RANGE * 1.5));
    const own = torpedoAt(me, new THREE.Vector3(0, 0, -100));
    world.torpedoes.list.push(close, beyond, own);
    world.aimLock = close;
    const first = marks.markTorpedoes(me);
    expect(first).toHaveLength(1);
    expect(first[0].position.equals(close.position)).toBe(true);
    expect(first[0].locked).toBe(true);
    expect(first[0].tint).toMatch(/^#/);
    const record = first[0];
    world.aimLock = null;
    const second = marks.markTorpedoes(me);
    expect(second).toBe(first);
    expect(second[0]).toBe(record);
    expect(second[0].locked).toBe(false);
    // a dead pilot marks none
    me.alive = false;
    expect(marks.markTorpedoes(me)).toHaveLength(0);
  });
});

describe("the radar's marks", () => {
  it('the center, the bases and cores away from home, the battleship, the flare, torpedoes up to their records, probes and a nova holder', () => {
    const setup = marking();
    const { me, world, marks } = setup;
    world.flags = { cores: [{ home: true, position: new THREE.Vector3() }, { home: false, position: new THREE.Vector3(5, 0, 0) }], bases: [new THREE.Vector3(-9, 0, 0), new THREE.Vector3(9, 0, 0)] };
    world.fleet = battleship();
    world.flaring = true;
    world.pocket.set(1, 2, 3);
    for (let i = 0; i < RADAR_TORPEDOES + 4; i++) world.torpedoes.list.push(torpedoAt(me, new THREE.Vector3(i, 0, 0)));
    const sealed = probeAt('sealed', new THREE.Vector3(0, 7, 0));
    (sealed as { luck: unknown }).luck = 'lucky';
    world.probes.list.push(probeAt('shield', new THREE.Vector3(0, 5, 0)), sealed);
    const holder = rival(setup, 'holder', new THREE.Vector3(0, 0, 40));
    holder.nova = true;
    const list = marks.radarMarks(me);
    const labels = list.map((mark) => mark.label);
    expect(labels[0]).toBe('Center');
    expect(labels.filter((label) => label.endsWith('base'))).toHaveLength(2);
    expect(labels.filter((label) => label.endsWith('core'))).toHaveLength(1);
    expect(labels).toContain('Battleship');
    expect(labels).toContain('Safe zone');
    // the flare's front where it is nearest the pilot, on its sphere
    expect(labels).toContain('Flare');
    expect(labels.filter((label) => label === 'Torpedo')).toHaveLength(RADAR_TORPEDOES);
    expect(labels).toContain('item shield');
    expect(labels).toContain('NOVA');
    expect(list[labels.indexOf('Safe zone')].position.toArray()).toEqual([1, 2, 3]);
    // the same records the next frame
    const again = marks.radarMarks(me);
    expect(again).toBe(list);
    expect(again[0]).toBe(list[0]);
  });
});

describe('the crosshair', () => {
  it("at a waypoint's distance, else at AIM_DEPTH, nearer at a wreck or a ship on the nose's line", () => {
    const setup = marking();
    const { me, world, marks } = setup;
    expect(marks.crosshair(new THREE.Vector3(0, 0, -1234)).z).toBeCloseTo(-1234, 6);
    expect(marks.crosshair(null).z).toBeCloseTo(-AIM_DEPTH, 6);
    world.wrecks.raycast = () => ({ distance: 3000 });
    expect(marks.crosshair(null).z).toBeCloseTo(-3000, 6);
    const ship = rival(setup, 'ahead', new THREE.Vector3(0, 0, -1000));
    expect(marks.crosshair(null).z).toBeCloseTo(-1000 + ship.radius, 6);
    expect(marks.aim.z).toBeCloseTo(-1000 + ship.radius, 6);
    expect(me.flight.position.length()).toBe(0);
  });
});

describe('the reference plane and the fixed references', () => {
  it('drops lines from the ships in sight, none in a solar storm, a race’s rings and the waypoint', () => {
    const setup = marking();
    const { me, world, marks } = setup;
    const other = rival(setup, 'other', new THREE.Vector3(0, 0, -2000));
    const waypoint = new THREE.Vector3(1, 1, 1);
    expect(marks.drops(me, waypoint)).toEqual([other.flight.position, waypoint]);
    world.storming = true;
    world.course = {} as Course;
    world.rings.push({ center: new THREE.Vector3(3, 0, 0) });
    expect(marks.drops(me, null)).toEqual([world.rings[0].center]);
    world.school = {};
    expect(marks.drops(me, null)).toEqual([]);
  });

  it("the arena's, the sun far off from the camera, the bases, the battleship and, in the campaign, the finds", () => {
    const setup = marking();
    const { world, marks } = setup;
    const arena = ARENAS.find((a) => a.id !== DEFAULT_ARENA.id)!;
    marks.enterArena(arena);
    const own = referencesOf(arena).length;
    world.eye.set(0, 0, 10);
    let references = marks.references();
    expect(references).toHaveLength(own + 1);
    expect(references[own].position.toArray()).toEqual([ARENA_LIMIT * 100, 0, 10]);
    world.flags = { cores: [], bases: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 0)] };
    world.fleet = battleship();
    world.finds.push({ glyph: 'sun', label: 'find', position: new THREE.Vector3(), distance: true } as unknown as Reference);
    expect(marks.references()).toHaveLength(own + 4);
    world.school = {};
    references = marks.references();
    expect(references).toHaveLength(own + 5);
    expect(references.at(-1)).toBe(world.finds[0]);
  });
});

describe('the readouts of a world', () => {
  it('nothing in free space', () => {
    const { me, marks } = marking();
    expect(marks.readout(me)).toEqual({ gravity: null, air: null, hover: null, scraping: false, grip: null });
  });

  it("over a moon's ground its pull, the height the hover field carries, the grip, and the scrape for GLIDE_SHOWN", () => {
    const setup = marking(groundPlace());
    const { me, world, marks } = setup;
    const normal = new THREE.Vector3();
    const height = overGround(world.field, me.flight.position, normal)!;
    me.flight.position.y -= height - me.radius * 2;
    world.time = 10;
    world.lastGlide = 10 - GLIDE_SHOWN / 2;
    const readout = marks.readout(me);
    expect(readout.gravity).toBeGreaterThan(0);
    expect(readout.gravity).toBeLessThan(1);
    expect(readout.hover).toBeCloseTo(me.radius, 0);
    expect(readout.scraping).toBe(true);
    expect(readout.grip! * G).toBeGreaterThan(0);
    world.lastGlide = 10 - GLIDE_SHOWN * 2;
    expect(marks.readout(me).scraping).toBe(false);
    // another pilot's never scrapes in the own HUD
    world.lastGlide = 10;
    expect(marks.readout(rival(setup, 'other', me.flight.position)).scraping).toBe(false);
  });

  it("in a planet's air its density", () => {
    const air = ARENAS.find((a) => a.layout.air)!;
    const { me, marks } = marking(air);
    expect(marks.readout(me).air).toBeGreaterThan(0);
  });
});

describe('where the flight crosses a ring', () => {
  it('inside the ring ahead, outside it beside, none for a ring behind or a dead pilot', () => {
    const { me, marks } = marking();
    me.flight.velocity.set(0, 0, -1000);
    const next = new THREE.Vector3(0, 0, -2000);
    const normal = new THREE.Vector3(0, 0, -1);
    const crossing = marks.crossing(me, next, normal, GATE_RADIUS);
    expect(crossing.point?.z).toBeCloseTo(-2000, 6);
    expect(crossing.inside).toBe(true);
    expect(marks.crossing(me, next.clone().setX(GATE_RADIUS * 2), normal, GATE_RADIUS).inside).toBe(false);
    expect(marks.crossing(me, new THREE.Vector3(0, 0, 2000), normal, GATE_RADIUS).point).toBeNull();
    me.alive = false;
    expect(marks.crossing(me, next, normal, GATE_RADIUS).point).toBeNull();
  });
});

describe("a race's plate", () => {
  let course: Course;
  beforeAll(() => {
    const field = testField();
    field.generate(ARENAS[0].layout);
    course = new Course(field, ARENAS[0].layout.seed);
  }, longTest(60_000));

  it('the start, then the next gate with lap and place and the lap clock against the best; a missed gate; the finish', () => {
    const setup = marking();
    const { me, world, marks } = setup;
    world.course = course;
    let board = marks.race(course, me);
    expect(board.next).toBe(0);
    expect(board.label).toBe('Start');
    expect(board.point!.equals(course.gatePoint(0, me.ways))).toBe(true);
    expect(board.step).toMatch(/^Race · lap 1\/\d+ · 1st$/);
    me.gates = 1;
    const laps = new LapTimer({ time: 61.5, splits: [] });
    world.laps = laps;
    board = marks.race(course, me);
    expect(board.text).toBe(`Gate 2 of ${course.count}`);
    laps.pass(0, 1);
    world.raceSeconds = 3;
    board = marks.race(course, me);
    expect(board.label).toBe(`Gate 2/${course.count}`);
    expect(board.text).toMatch(/^Gate 2 of \d+ · .+ · best .+$/);
    // past the next gate with the lap's skip spent: turn back
    me.skipLap = course.lapOf(me.gates);
    const gate = course.gatePoint(1, me.ways);
    const normal = course.gateNormal(1, me.ways);
    me.flight.position.copy(gate).addScaledVector(normal, GATE_RADIUS * 3);
    me.flight.velocity.copy(normal).multiplyScalar(500);
    board = marks.race(course, me);
    expect(board.missed).toBe(true);
    expect(board.label).toBe('Missed · turn back');
    me.finish = 123.4;
    board = marks.race(course, me);
    expect(board.point).toBeNull();
    expect(board.next).toBe(-1);
    expect(board.step).toBe('Finished · 1st');
    expect(board.text).toBe('123.4 s. Now hunt the others.');
  });
});

describe('the on-target tick, the heat sink and the jets', () => {
  it('ticks onto a hull at most every ON_TARGET_TICK, never onto the own side or while the crosshair already shows one', () => {
    const { marks } = marking();
    expect(marks.tick('armor', false, 1)).toBe(true);
    expect(marks.tick('armor', false, 1 + ON_TARGET_TICK / 2)).toBe(false);
    expect(marks.tick('drive', false, 2)).toBe(true);
    expect(marks.tick('friend', false, 5)).toBe(false);
    expect(marks.tick('friend-torpedo', false, 5)).toBe(false);
    expect(marks.tick('torpedo', true, 5)).toBe(false);
    expect(marks.tick(null, false, 5)).toBe(false);
  });

  it('the heat sink vents once as it runs full', () => {
    const { me, marks } = marking();
    me.venting = true;
    expect(marks.vented(me)).toBe(true);
    expect(marks.vented(me)).toBe(false);
    me.venting = false;
    expect(marks.vented(me)).toBe(false);
  });

  it('a jet at every nozzle of a living, shown ship puffing at least JET_SHOWN', () => {
    const setup = marking();
    const { me, marks } = setup;
    const other = rival(setup, 'other', new THREE.Vector3(100, 0, 0));
    me.jets[0] = 1;
    me.jets[1] = JET_SHOWN / 2;
    other.jets[2] = 0.5;
    const hidden = rival(setup, 'hidden', new THREE.Vector3());
    hidden.jets[0] = 1;
    hidden.root.visible = false;
    const jets: [string, number][] = [];
    marks.jets((mouth, direction, strength, ship) => {
      expect(direction.length()).toBeCloseTo(1, 6);
      expect(mouth.distanceTo(ship.flight.position)).toBeLessThan(ship.radius * 2);
      jets.push([ship.id, strength]);
    });
    expect(jets).toEqual([
      ['me', 1],
      ['other', 0.5],
    ]);
  });
});
