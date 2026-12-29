import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { cos, sin } from '../detmath';
import { BOOST_KEEP, Bot, evenSkills, HOME_RADIUS, raceSpeedOf, RISKY_DARING, type Ring } from '../ship/bots';
import { MAX_SPEED } from '../ship/flight';
import type { Ship } from '../ship/ship';
import { battleship, probeAt, shipFor, testField, type Call } from '../test/round';
import { arenaById, DEFAULT_ARENA } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import { novaNear } from './arsenal';
import { aimGate, approach, BOOST_CLEAR, BOUNDS_HOME, BotBrief, FLEET_HOME, JUMPER_NOTICE, missedGate, NOVA_FLEE, PREY_LEASH, PROBE_LURE, shipAhead, type BriefParts, type BriefWorld, type Raiders, type Rivals } from './botbrief';
import { FLAG_RAID_SPEED } from './flagplay';
import { NOVA_RADIUS, Probes } from './items';
import { GATE_RADIUS, type Course } from './race';
import { RacingLine } from './racingline';
import { lookingAt } from './spawn';
import { FLARE_KEEP } from './survival';
import { BOT_TORPEDO_RATE } from './weapons';

const DT = 1 / 60;
const NOW = 10;
const empty = testField();
const valhalla = arenaById('valhalla')!;

/** A loop of `n` gates on a circle of `radius` about the field's middle, facing along it: a course as the briefing reads it, every gate a ring. */
function loopCourse(n = 12, radius = 200000, extra: Partial<Record<keyof Course, unknown>> = {}) {
  const points = Array.from({ length: n }, (_, i) => new THREE.Vector3(sin((i / n) * Math.PI * 2) * radius, 0, cos((i / n) * Math.PI * 2) * radius));
  const normals = points.map((point, i) => points[(i + 1) % n].clone().sub(point).normalize());
  const line = new RacingLine(points, true);
  const rings: Ring[] = points.map((center, i) => ({ center, facing: normals[i], radius: GATE_RADIUS }));
  const course = {
    count: n,
    home: 77777,
    branches: 0,
    lineOf: () => line,
    nextGate: (gates: number) => gates % n,
    gatePoint: (gate: number) => points[gate],
    gateNormal: (gate: number) => normals[gate],
    canSkip: () => false,
    ringIndex: (gate: number) => gate,
    choose: (ways: number) => ways,
    ...extra,
  } as unknown as Course;
  return { course, rings, points, normals, line };
}

/** A round as a bot's briefing reads it: the own Host, a bot and a rival in an empty field, what the parts were asked. */
function briefing(over: Partial<{ -readonly [K in keyof BriefWorld]: BriefWorld[K] }> = {}) {
  const me = shipFor('me', 'human', true);
  const ship = shipFor('bot0');
  const rival = shipFor('bot1');
  for (const [i, each] of [me, ship, rival].entries()) each.spawn(new THREE.Vector3(i * 40000, 0, 0), new THREE.Quaternion(), 0);
  const bot = new Bot(ship, evenSkills(0.5));
  const calls: Call[] = [];
  const world: { -readonly [K in keyof BriefWorld]: BriefWorld[K] } = {
    ships: [me, ship, rival],
    field: empty,
    course: null,
    rings: [],
    school: null,
    probes: new Probes(),
    fleet: null,
    survival: false,
    flags: null,
    venue: DEFAULT_ARENA,
    overWorld: false,
    sunDirection: new THREE.Vector3(1, 0, 0),
    online: null,
    roundMode: 'deathmatch',
    jumpers: null,
    racers: null,
    sparring: null,
    sparringArmed: false,
    ease: 0.3,
    ...over,
  };
  const pocket = new THREE.Vector3(1, 2, 3);
  const siegePoint = new THREE.Vector3(5, 5, 5);
  const shaded = new THREE.Vector3(7, 7, 7);
  const parts = {
    arsenal: { novaNear: (subject: Ship, range: number) => novaNear(world.ships, subject, range) },
    fleetPlay: { danger: () => null, shade: () => shaded as THREE.Vector3 | null, siege: () => siegePoint },
    lastStanding: { flee: () => null, pocketRadius: 30000, pocket },
    cometPlay: { danger: () => null },
    flagPlay: { role: (subject: Bot) => void calls.push(['role', subject.ship.id]) },
    weapons: { botTorpedo: (subject: Bot) => (calls.push(['torpedo', subject.ship.id]), true), botDecoy: (subject: Ship) => void calls.push(['decoy', subject.id]) },
    hooks: { botHook: (subject: Bot) => void calls.push(['hook', subject.ship.id]) },
    helm: {
      thrusterKick: (subject: Ship, direction: { x: number; y: number }) => void calls.push(['kick', subject.id, direction.x, direction.y]),
      shove: (subject: Ship) => void calls.push(['shove', subject.id]),
    },
  } satisfies BriefParts;
  const dice = { next: 0.99 };
  const brief = new BotBrief(world, parts, () => dice.next);
  return { brief, world, parts, me, ship, rival, bot, calls, dice, pocket, siegePoint, shaded };
}

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

describe('what a bot is told on its turn', () => {
  it('flees a nova core only within NOVA_FLEE of its blast\'s radius, as a Host\'s eyes would see it coming', () => {
    const { brief, bot, ship, rival } = briefing();
    rival.nova = true;
    rival.flight.position.copy(ship.flight.position).add(new THREE.Vector3(NOVA_RADIUS * NOVA_FLEE * 0.9, 0, 0));
    brief.think(bot, true, NOW);
    expect(bot.flee).toBe(rival.flight.position);
    rival.flight.position.copy(ship.flight.position).add(new THREE.Vector3(NOVA_RADIUS * NOVA_FLEE * 1.1, 0, 0));
    brief.think(bot, true, NOW);
    expect(bot.flee).toBeNull();
  });

  it('is told nothing new between its turns', () => {
    const { brief, bot, ship, rival } = briefing();
    rival.nova = true;
    rival.flight.position.copy(ship.flight.position).add(new THREE.Vector3(1000, 0, 0));
    brief.think(bot, false, NOW);
    expect(bot.flee).toBeNull();
  });

  it('goes for a probe only within PROBE_LURE and in sight, not one behind rock', () => {
    const { brief, bot, ship, world } = briefing();
    const probes = world.probes as Probes;
    const far = probeAt('far', ship.flight.position.clone().add(new THREE.Vector3(0, PROBE_LURE * 1.1, 0)));
    probes.list.push(far);
    brief.think(bot, true, NOW);
    expect(bot.lure).toBeNull();
    const near = probeAt('near', ship.flight.position.clone().add(new THREE.Vector3(0, PROBE_LURE * 0.9, 0)));
    probes.list.push(near);
    brief.think(bot, true, NOW);
    expect(bot.lure).toBe(near.position);
    world.field = Object.assign(Object.create(empty) as AsteroidField, { lineOfSight: () => false });
    brief.think(bot, true, NOW);
    expect(bot.lure).toBeNull();
  });

  it('keeps home by the round: an edge of its own, the battleship\'s orbit, the flare\'s pocket, the course, else HOME_RADIUS', () => {
    const plain = briefing();
    plain.brief.think(plain.bot, true, NOW);
    expect([plain.bot.home, plain.bot.homeAt, plain.bot.flat, plain.bot.roof, plain.bot.glide]).toEqual([HOME_RADIUS, null, false, Infinity, false]);

    const world = briefing({ venue: valhalla, overWorld: true });
    world.brief.think(world.bot, true, NOW);
    expect(world.bot.home).toBe(valhalla.bounds!.radius * BOUNDS_HOME);
    expect([world.bot.flat, world.bot.roof, world.bot.glide]).toEqual([true, valhalla.bounds!.ceiling ?? Infinity, true]);

    const fleet = briefing({ fleet: battleship() });
    fleet.brief.think(fleet.bot, true, NOW);
    expect(fleet.bot.home).toBe(FLEET_HOME);
    expect(fleet.bot.siege).toBe(fleet.siegePoint);

    const flare = briefing({ survival: true });
    flare.brief.think(flare.bot, true, NOW);
    expect(flare.bot.home).toBe(Math.min(HOME_RADIUS, 30000 * FLARE_KEEP));
    expect(flare.bot.homeAt).toBe(flare.pocket);

    const { course } = loopCourse();
    const race = briefing({ course });
    race.brief.think(race.bot, true, NOW);
    expect(race.bot.home).toBe(77777);
  });

  it('takes the shade a burning sun drives it to, unless its siege\'s hold lies in the battleship\'s shadow', () => {
    const { brief, bot, shaded } = briefing();
    brief.think(bot, true, NOW);
    expect(bot.shade).toBe(shaded);
    const fleet = briefing({ fleet: battleship() });
    fleet.bot.siege = fleet.siegePoint;
    fleet.world.field = Object.assign(Object.create(empty) as AsteroidField, { blocked: () => true });
    fleet.brief.think(fleet.bot, true, NOW);
    expect(fleet.bot.shade).toBeNull();
  });

  it('flies a course\'s next gate along its line, clear of the coil\'s housings, and nothing once finished', () => {
    const { course, rings } = loopCourse();
    const { brief, bot, ship } = briefing({ course, rings });
    ship.gates = 3;
    brief.think(bot, true, NOW);
    expect(bot.through).toBe(rings[3]);
    expect(bot.waypoint).toBe(brief.point(bot));
    expect(bot.rings).toBe(rings);
    ship.finish = 40;
    brief.think(bot, true, NOW);
    expect([bot.through, bot.waypoint]).toEqual([null, null]);
  });

  it('steers clear of a mission\'s rings still standing where the round has none of its own', () => {
    const school = { hullRay: () => null, rings: [{ center: new THREE.Vector3(), facing: new THREE.Vector3(0, 0, 1), radius: 500 }] };
    const { brief, bot } = briefing({ school });
    brief.think(bot, true, NOW);
    expect(bot.rings).toBe(school.rings);
  });

  it('takes its way at a branch of a track by its daring', () => {
    const choose = vi.fn((ways: number) => ways | 1);
    const { course } = loopCourse(12, 200000, { branches: 1, choose });
    const { brief, bot, ship } = briefing({ course });
    brief.think(bot, false, NOW);
    expect(choose).toHaveBeenCalledWith(0, 0, bot.skills.daring >= RISKY_DARING);
    expect(ship.ways).toBe(1);
  });

  it('raids at the raiders\' pace in Capture the Flag, told its role; races at its own elsewhere', () => {
    const flags = { cores: [] } as unknown as NonNullable<BriefWorld['flags']>;
    const { brief, bot, calls } = briefing({ flags });
    brief.think(bot, true, NOW);
    expect(bot.raceSpeed).toBe(FLAG_RAID_SPEED);
    expect(of(calls, 'role')).toEqual([['role', 'bot0']]);
    const plain = briefing();
    plain.bot.raceSpeed = 0;
    plain.brief.think(plain.bot, true, NOW);
    expect(plain.bot.raceSpeed).toBe(raceSpeedOf(plain.bot.skills));
  });

  it('goes easy as the round does, and on nobody online', () => {
    const solo = briefing();
    solo.brief.think(solo.bot, false, NOW);
    expect(solo.bot.ease).toBe(0.3);
    const online = briefing({ online: {} });
    online.brief.think(online.bot, false, NOW);
    expect(online.bot.ease).toBe(0);
  });

  it('keeps a point of its own until the round is cleared', () => {
    const { brief, bot } = briefing();
    const point = brief.point(bot);
    expect(brief.point(bot)).toBe(point);
    brief.clear();
    expect(brief.point(bot)).not.toBe(point);
  });
});

describe('a mission\'s raiders and rivals', () => {
  function raid(rock: string | null, guard = false): Raiders {
    return { bots: [], rock, rig: new THREE.Vector3(20000, 0, 0), hold: 8000, hits: 0, guard, hooks: false, spares: false, blanks: false };
  }

  it('saw at their rig from their hold, heeding only the ships within JUMPER_NOTICE', () => {
    const jumpers = raid(null);
    const { brief, bot, ship, me, rival } = briefing({ jumpers });
    jumpers.bots.push(bot);
    me.flight.position.copy(ship.flight.position).add(new THREE.Vector3(JUMPER_NOTICE * 1.5, 0, 0));
    rival.flight.position.copy(ship.flight.position).add(new THREE.Vector3(0, JUMPER_NOTICE * 0.5, 0));
    const think = vi.spyOn(bot, 'think');
    brief.think(bot, true, NOW);
    expect(think.mock.calls[0][1]).toEqual([ship, rival]);
    expect(bot.siege).toBe(jumpers.rig);
    expect(bot.homeAt).toBe(jumpers.rig);
    expect(bot.siegeClear).toBe(true);
    expect(bot.siegeHold.distanceTo(jumpers.rig)).toBeCloseTo(jumpers.hold, 3);
  });

  it('with a harpoon, heed no ship while their prey gets away', () => {
    const jumpers = raid(null);
    const { brief, bot, ship, rival } = briefing({ jumpers });
    jumpers.bots.push(bot);
    rival.flight.position.copy(ship.flight.position).add(new THREE.Vector3(0, JUMPER_NOTICE * 0.5, 0));
    jumpers.rig.copy(ship.flight.position).add(new THREE.Vector3(PREY_LEASH * 1.1, 0, 0));
    const think = vi.spyOn(bot, 'think');
    brief.think(bot, true, NOW);
    expect(think.mock.calls[0][1]).toContain(rival);
    jumpers.hooks = true;
    brief.think(bot, true, NOW);
    expect(think.mock.calls[1][1]).toEqual([ship]);
    jumpers.rig.copy(ship.flight.position).add(new THREE.Vector3(PREY_LEASH * 0.9, 0, 0));
    brief.think(bot, true, NOW);
    expect(think.mock.calls[2][1]).toContain(rival);
  });

  it('take a rig for in sight only when its rock is the first thing in the way', () => {
    const jumpers = raid('rock-of-the-rig');
    const { brief, bot } = briefing({ jumpers });
    jumpers.bots.push(bot);
    brief.think(bot, true, NOW);
    expect(bot.siegeClear).toBe(false);
  });

  it('guarding, heed every ship and saw at nothing', () => {
    const jumpers = raid(null, true);
    const { brief, bot, world } = briefing({ jumpers });
    jumpers.bots.push(bot);
    const think = vi.spyOn(bot, 'think');
    brief.think(bot, true, NOW);
    expect(think.mock.calls[0][1]).toBe(world.ships);
    expect(bot.siege).toBeNull();
  });

  it('race their rings, counting one crossed inside, and loiter once every lap is flown', () => {
    const rings = [new THREE.Vector3(0, 0, -10000), new THREE.Vector3(0, 0, -20000)];
    const normals = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, -1)];
    const racers: Rivals = { bots: [], rings, normals, radius: 500, line: new RacingLine(rings, true), laps: 1, passed: [0], sides: [NaN], openings: [{ center: rings[0], facing: normals[0], radius: 500 }], finished: 0, spares: false };
    const { brief, bot, ship } = briefing({ racers });
    racers.bots.push(bot);
    ship.flight.position.set(0, 0, -9900);
    brief.think(bot, false, NOW);
    expect(bot.through).toBe(racers.openings[0]);
    expect(bot.waypoint).toBe(brief.point(bot));
    ship.flight.position.set(0, 100, -10100);
    brief.think(bot, false, NOW);
    expect(racers.passed[0]).toBe(1);
    ship.flight.position.set(3000, 0, -19900);
    brief.think(bot, false, NOW);
    ship.flight.position.set(3000, 0, -20100);
    brief.think(bot, false, NOW);
    expect(racers.passed[0]).toBe(1);
    ship.flight.position.set(0, 0, -19900);
    brief.think(bot, false, NOW);
    ship.flight.position.set(0, 0, -20100);
    brief.think(bot, false, NOW);
    expect([racers.passed[0], racers.finished]).toEqual([2, 1]);
    brief.think(bot, false, NOW);
    expect([bot.through, bot.waypoint]).toEqual([null, null]);
  });
});

describe('what a bot thinks', () => {
  it('holds the sparring bot\'s fire while it is unarmed', () => {
    const { brief, bot, world } = briefing();
    world.sparring = bot;
    const think = bot.think.bind(bot);
    vi.spyOn(bot, 'think').mockImplementation((...args) => ({ ...think(...args), fire: true }));
    expect(brief.think(bot, false, NOW).fire).toBe(false);
    world.sparringArmed = true;
    expect(brief.think(bot, false, NOW).fire).toBe(true);
  });

  it('saves a nova core for a crowd, counting how long it has held it', () => {
    const { brief, bot, ship } = briefing({ fleet: battleship() });
    const think = bot.think.bind(bot);
    vi.spyOn(bot, 'think').mockImplementation((...args) => ({ ...think(...args), fire: true }));
    ship.nova = true;
    expect(brief.think(bot, false, NOW).fire).toBe(false);
    expect(bot.novaSince).toBe(NOW);
    ship.nova = false;
    expect(brief.think(bot, false, NOW + 1).fire).toBe(true);
    expect(bot.novaSince).toBe(Infinity);
  });
});

describe('what a bot does besides flying', () => {
  it('sends a torpedo now and then at its target, never from the clamps, the sparring bot or without one', () => {
    const { brief, bot, ship, rival, world, calls, dice } = briefing();
    ship.torpedoes = 2;
    bot.target = rival;
    dice.next = DT * BOT_TORPEDO_RATE * 1.01;
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'torpedo')).toHaveLength(0);
    dice.next = DT * BOT_TORPEDO_RATE * 0.99;
    brief.act(bot, true, DT, NOW);
    expect(of(calls, 'torpedo')).toHaveLength(0);
    world.sparring = bot;
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'torpedo')).toHaveLength(0);
    world.sparring = null;
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'torpedo')).toEqual([['torpedo', 'bot0']]);
    bot.target = null;
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'torpedo')).toHaveLength(1);
  });

  it('hooks, drops its decoys and kicks its thrusters for a shove, all held in the clamps', () => {
    const { brief, bot, ship, calls } = briefing();
    ship.decoys = 1;
    bot.shove = { x: 1, y: 0 };
    brief.act(bot, true, DT, NOW);
    expect(calls).toEqual([]);
    brief.act(bot, false, DT, NOW);
    expect(calls).toEqual([
      ['hook', 'bot0'],
      ['decoy', 'bot0'],
      ['kick', 'bot0', 1, 0],
    ]);
  });

  it('boosts in a race on a straight line, its nose on its flight, never into a ship close ahead (BOOST_CLEAR)', () => {
    const { course, line } = loopCourse();
    const { brief, bot, ship, rival, me, calls, world } = briefing({ course, roundMode: 'race' });
    me.alive = false;
    ship.gates = 1;
    const at = line.clear(line.progress(course.gatePoint(0, 0), 1, 0) + 2000, empty, new THREE.Vector3());
    ship.flight.position.copy(at);
    const s = line.progress(at, 1, 0);
    const along = line.clear(s + 1200, empty, new THREE.Vector3()).sub(line.clear(s, empty, new THREE.Vector3())).normalize();
    ship.flight.orientation.copy(lookingAt(at, at.clone().add(along), new THREE.Vector3(0, 1, 0)));
    ship.flight.velocity.copy(along).multiplyScalar(MAX_SPEED * 0.5);
    rival.flight.position.copy(at).addScaledVector(along, BOOST_CLEAR * 0.5);
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'shove')).toHaveLength(0);
    rival.flight.position.copy(at).addScaledVector(along, BOOST_CLEAR * 1.5);
    world.school = { hullRay: () => null, rings: [] };
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'shove')).toHaveLength(0);
    world.school = null;
    brief.act(bot, false, DT, NOW);
    expect(of(calls, 'shove')).toEqual([['shove', 'bot0']]);
    expect(bot.boostUntil).toBe(NOW + BOOST_KEEP);
  });

  it('boosts on no bend tighter than BOOST_BEND, and with its nose off its flight not at all', () => {
    const { course, line } = loopCourse(12, 20000);
    const { brief, bot, ship, calls } = briefing({ course, roundMode: 'race' });
    ship.gates = 1;
    const at = line.clear(line.progress(course.gatePoint(0, 0), 1, 0) + 500, empty, new THREE.Vector3());
    const s = line.progress(at, 1, 0);
    const along = line.clear(s + 1200, empty, new THREE.Vector3()).sub(line.clear(s, empty, new THREE.Vector3())).normalize();
    ship.flight.position.copy(at);
    ship.flight.orientation.copy(lookingAt(at, at.clone().add(along), new THREE.Vector3(0, 1, 0)));
    ship.flight.velocity.copy(along).multiplyScalar(MAX_SPEED * 0.5);
    brief.boost(bot, course, NOW);
    ship.flight.velocity.set(0, MAX_SPEED * 0.5, 0);
    brief.boost(bot, course, NOW);
    ship.flight.velocity.set(0, 0, 0);
    brief.boost(bot, course, NOW);
    expect(of(calls, 'shove')).toHaveLength(0);
  });
});

describe('the gate a racer flies for', () => {
  it('is its next, or past it with the lap\'s skip to spend, the one after', () => {
    const { course, points, normals } = loopCourse();
    const ship = shipFor('racer');
    ship.gates = 2;
    ship.flight.position.copy(points[2]).addScaledVector(normals[2], -1000);
    expect([missedGate(ship, course), aimGate(ship, course)]).toEqual([false, 2]);
    ship.flight.position.copy(points[2]).addScaledVector(normals[2], GATE_RADIUS * 2);
    ship.flight.velocity.copy(normals[2]);
    expect(missedGate(ship, course)).toBe(true);
    expect(aimGate(ship, course)).toBe(2);
    const skipping = { ...course, canSkip: () => true, nextGate: course.nextGate, gatePoint: course.gatePoint, gateNormal: course.gateNormal, count: course.count } as unknown as Course;
    expect(aimGate(ship, skipping)).toBe(3);
    const out = new THREE.Vector3();
    expect(approach(skipping, ship, out)).toBe(out);
  });

  it('a shove would ram a ship on the nose\'s line close ahead, never one beside it, behind it or dead', () => {
    const ship = shipFor('a');
    const other = shipFor('b');
    ship.spawn(new THREE.Vector3(), new THREE.Quaternion(), 0);
    other.spawn(new THREE.Vector3(), new THREE.Quaternion(), 0);
    const nose = ship.flight.forward(new THREE.Vector3());
    other.flight.position.copy(nose).multiplyScalar(BOOST_CLEAR * 0.5);
    expect(shipAhead(ship, [ship, other])).toBe(true);
    other.flight.position.copy(nose).multiplyScalar(-BOOST_CLEAR * 0.5);
    expect(shipAhead(ship, [ship, other])).toBe(false);
    other.flight.position.copy(nose).multiplyScalar(BOOST_CLEAR * 0.5).add(new THREE.Vector3(0, ship.radius * 5, 0));
    expect(shipAhead(ship, [ship, other])).toBe(false);
    other.flight.position.copy(nose).multiplyScalar(BOOST_CLEAR * 0.5);
    other.alive = false;
    expect(shipAhead(ship, [ship, other])).toBe(false);
  });
});
