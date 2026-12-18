import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_SPEED, type Ground } from '../ship/flight';
import { PLUME_BURN, PLUME_HEAT } from '../ship/plume';
import { LASER_RANGE, MAX_HEAT, MAX_HULL, type Ship } from '../ship/ship';
import { destroyedLog, emptyField, groundPlace, overGround, recordingCabin, recordingSparks, shipFor, type Call } from '../test/round';
import { ARENA_GRACE, ARENA_LIMIT } from '../world/arena';
import { arenaById, DEFAULT_ARENA, PLACES, type ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import { BELT_INNER } from '../world/belt';
import { SUN_DIRECTION, sunToward } from '../world/space';
import { outside as outsideOn } from '../world/hover';
import type { AlarmRaise } from './alarms';
import { Environment, outside, PLUME_WARNING, STORM_PERIOD, STORM_SECONDS, shaded, underDeck, type EnvironmentWorld } from './environment';

const giant = arenaById('giant')!;
const corona = arenaById('corona')!;

/** The surroundings of a round the test sets: the own Host's ship and a rival's, one bot, what they raised, showed, said and who died. */
function surroundings(venue: ArenaProfile = DEFAULT_ARENA, field: AsteroidField = { clock: 0, air: null } as unknown as AsteroidField) {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  const bot = { blind: false };
  const raised: AlarmRaise[] = [];
  const log = destroyedLog();
  const world = {
    me: me as Ship | null,
    field,
    venue,
    school: null as unknown,
    ships: [me, rival] as Ship[],
    bots: [bot],
    alarms: { raise: (report: AlarmRaise) => void raised.push({ ...report, direction: report.direction?.clone() }) },
    destroyed: log.destroyed,
  } satisfies EnvironmentWorld;
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const glitches: Call[] = [];
  const dice = { next: 0.99 };
  const environment = new Environment(world, sparks, cabin, { glitch: (strength, seconds) => void glitches.push(['glitch', strength, seconds]) }, () => dice.next);
  return { environment, world, me, rival, bot, raised, deaths: log.deaths, sparks, cabin, glitches, dice };
}

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

describe('what pulls from outside', () => {
  it('is the field\'s gravity, the hover field and the air\'s drag, as world/hover reckons them', () => {
    const field = emptyField(giant);
    const ship = shipFor('me');
    ship.flight.position.set(0, -2000, 0);
    ship.flight.velocity.set(3000, 0, 0);
    const under: Ground = { normal: new THREE.Vector3(), gap: 0 };
    const pull = new THREE.Vector3();
    expect(outside(field, ship, 1 / 60, pull, under)).toBeNull();
    const expected = new THREE.Vector3();
    outsideOn(field, ship.flight.position, ship.flight.velocity, ship.radius, 1 / 60, expected);
    expect(pull.toArray()).toEqual(expected.toArray());
    expect(ship.flight.airDensity).toBeGreaterThan(0);
  });

  it('hands back the ground the ship rides, copied into `under`', () => {
    const field = emptyField(groundPlace());
    const ship = shipFor('me');
    const normal = new THREE.Vector3();
    // over the ground somewhere near the field's middle, low enough for the hover field to carry it
    const height = overGround(field, ship.flight.position, normal);
    expect(height).not.toBeNull();
    ship.flight.position.addScaledVector(normal, ship.radius + 100 - height!);
    const under: Ground = { normal: new THREE.Vector3(), gap: 0 };
    const ground = outside(field, ship, 1 / 60, new THREE.Vector3(), under);
    expect(ground).toBe(under);
    expect(under.normal.length()).toBeCloseTo(1, 6);
    // far above it nothing carries the ship
    ship.flight.position.addScaledVector(normal, 1e6);
    expect(outside(field, ship, 1 / 60, new THREE.Vector3(), under)).toBeNull();
  });

  it('under the deck is a point under an air\'s cloud deck only', () => {
    const field = emptyField(giant);
    expect(underDeck(field, new THREE.Vector3(0, -2000, 0))).toBe(true);
    expect(underDeck(field, new THREE.Vector3(0, 2000, 0))).toBe(false);
    expect(underDeck(emptyField(DEFAULT_ARENA), new THREE.Vector3(0, -2000, 0))).toBe(false);
  });

  it('shades a ship under the cloud deck, or behind whatever blocks the sun within the laser\'s reach, towards the place\'s own sun', () => {
    expect(shaded(emptyField(giant), new THREE.Vector3(0, -2000, 0), sunToward(giant.sun))).toBe(true);
    const looked: unknown[][] = [];
    const field = { air: null, blocked: (...args: unknown[]) => (looked.push(args), looked.length > 1) } as unknown as AsteroidField;
    const at = new THREE.Vector3(0, 2000, 0);
    expect(shaded(field, at, sunToward(DEFAULT_ARENA.sun))).toBe(false);
    expect(shaded(field, at, sunToward(DEFAULT_ARENA.sun))).toBe(true);
    expect(looked[0]).toEqual([at, SUN_DIRECTION, LASER_RANGE, true]);
    const caloris = { direction: new THREE.Vector3(1, 0, 0) };
    expect(sunToward(caloris)).toBe(caloris.direction);
  });
});

describe('solar storms', () => {
  it('blind the sensors and the bots for STORM_SECONDS of every STORM_PERIOD of field time, told once', () => {
    const field = { clock: STORM_PERIOD - STORM_SECONDS - 0.5, air: null };
    const { environment, bot, cabin } = surroundings(corona, field as unknown as AsteroidField);
    environment.weather(1 / 60, 10);
    expect(environment.storming).toBe(false);
    expect(bot.blind).toBe(false);
    field.clock = STORM_PERIOD - STORM_SECONDS + 0.5;
    environment.weather(1 / 60, 11);
    environment.weather(1 / 60, 12);
    expect(environment.storming).toBe(true);
    expect(bot.blind).toBe(true);
    expect(of(cabin.calls, 'flash')).toEqual([['flash', 11, 'SOLAR STORM · SENSORS BLIND', STORM_SECONDS]]);
    expect(of(cabin.calls, 'linkHit')).toEqual([['linkHit', 0.6, 1.2]]);
    field.clock = STORM_PERIOD + 1;
    environment.weather(1 / 60, 13);
    expect(environment.storming).toBe(false);
    expect(bot.blind).toBe(false);
  });

  it('crackle on the link now and then while they last', () => {
    const { environment, glitches, dice } = surroundings(corona, { clock: STORM_PERIOD - 1, air: null } as unknown as AsteroidField);
    environment.weather(0.1, 0);
    expect(glitches).toEqual([]);
    dice.next = 0;
    environment.weather(0.1, 0.1);
    expect(glitches).toEqual([['glitch', 0.25, 0.1]]);
  });

  it('never come where the arena has none', () => {
    const { environment, bot, cabin } = surroundings(DEFAULT_ARENA, { clock: STORM_PERIOD - 1, air: null } as unknown as AsteroidField);
    environment.weather(1 / 60, 0);
    expect(environment.storming).toBe(false);
    expect(bot.blind).toBe(false);
    expect(cabin.calls).toEqual([]);
  });
});

describe('heat from outside', () => {
  it('the Corona\'s sun burns a hull its full radiators cannot shed, as cause sun', () => {
    const { environment, me, deaths } = surroundings(corona);
    me.sunlight = corona.sunlight;
    me.heat = MAX_HEAT;
    me.hull = 1e-9;
    expect(me.sunExcess).toBeGreaterThan(0);
    environment.friction(me, 1 / 60, 100);
    expect(deaths.map((d) => [d.victim.id, d.killer, d.cause])).toEqual([['me', null, 'sun']]);
    // in a shadow it takes nothing
    const shaded = surroundings(corona);
    shaded.me.sunlight = corona.sunlight;
    shaded.me.inShadow = true;
    shaded.me.heat = MAX_HEAT;
    shaded.me.hull = 1e-9;
    shaded.environment.friction(shaded.me, 1 / 60, 100);
    expect(shaded.deaths).toEqual([]);
  });

  it('an air burns a hull too fast and too deep in it, as cause air; out of an air the fins hold nothing', () => {
    const field = emptyField(giant);
    const { environment, me, deaths } = surroundings(giant, field);
    // deep down, fast, its radiators clogged through and full
    me.flight.position.set(0, -150000, 0);
    me.flight.velocity.set(MAX_SPEED, 0, 0);
    me.clog = 1;
    me.heat = MAX_HEAT;
    me.hull = 1e-9;
    environment.friction(me, 1 / 60, 100);
    expect(deaths.map((d) => d.cause)).toEqual(['air']);
    const vacuum = surroundings(DEFAULT_ARENA, emptyField(DEFAULT_ARENA));
    vacuum.me.finSpin.set(1, 2, 3);
    vacuum.environment.friction(vacuum.me, 1 / 60, 100);
    expect(vacuum.me.finSpin.toArray()).toEqual([0, 0, 0]);
    expect(vacuum.deaths).toEqual([]);
  });

  it('a drive\'s plume grills the ship behind it, the alarm pointing at the drive, a death the burner\'s kill', () => {
    const { environment, me, rival, raised, deaths } = surroundings();
    // the rival's nose along -z: its plume streams along +z, where the own ship sits
    rival.flight.position.set(0, 0, 0);
    rival.flight.throttle = 1;
    me.flight.position.set(0, 0, 3000);
    environment.scorch(me, 1 / 60, 100);
    expect(me.heat).toBeGreaterThan(0);
    expect(me.hull).toBeLessThan(MAX_HULL);
    expect(raised).toHaveLength(1);
    expect(raised[0].id).toBe('plume');
    expect(raised[0].level).toBe('warning');
    expect(raised[0].direction!.toArray()).toEqual([0, 0, -3000]);
    me.hull = 1e-9;
    environment.scorch(me, 1 / 60, 100.1);
    expect(deaths.map((d) => [d.victim.id, d.killer?.id, d.cause])).toEqual([['me', 'rival', 'plume']]);
  });

  it('the plume alarm is a caution under PLUME_WARNING', () => {
    const { environment, raised } = surroundings();
    environment.plumeAlarm(PLUME_WARNING - 0.01, 'hot', new THREE.Vector3(1, 0, 0));
    environment.plumeAlarm(PLUME_WARNING, 'hotter', new THREE.Vector3(1, 0, 0));
    expect(raised.map((r) => r.level)).toEqual(['caution', 'warning']);
  });

  it('no plume grills in the flight school, a dead ship or one out of every plume', () => {
    const school = surroundings();
    school.world.school = {};
    school.rival.flight.throttle = 1;
    school.me.flight.position.set(0, 0, 3000);
    school.environment.scorch(school.me, 1 / 60, 100);
    expect(school.me.heat).toBe(0);
    const cold = surroundings();
    cold.me.flight.position.set(0, 0, 3000);
    cold.environment.scorch(cold.me, 1 / 60, 100);
    expect(cold.me.heat).toBe(0);
    expect(cold.raised).toEqual([]);
    cold.rival.flight.throttle = 1;
    cold.me.alive = false;
    cold.environment.scorch(cold.me, 1 / 60, 100);
    expect(cold.me.heat).toBe(0);
  });

  it('plasma on the hull fills the radiators up to their limit, says its word to the own pilot and shakes the link', () => {
    const { environment, me, rival, cabin, deaths, dice } = surroundings();
    environment.burn(me, 1, MAX_HEAT * 10, PLUME_BURN, 'Burnt by {name}', rival, 'plume', 0.1, 100);
    expect(me.heat).toBe(MAX_HEAT);
    expect(me.overheated).toBe(true);
    expect(of(cabin.calls, 'flash')).toEqual([['flash', 100, 'Burnt by rival', 0.2]]);
    expect(of(cabin.calls, 'linkHit')).toEqual([]);
    dice.next = 0;
    environment.burn(me, 0.5, PLUME_HEAT, PLUME_BURN, null, null, 'flare', 1 / 60, 101);
    expect(of(cabin.calls, 'linkHit')).toEqual([['linkHit', 0.4, 0.15]]);
    expect(of(cabin.calls, 'flash')).toHaveLength(1);
    // a ship another browser runs: no word, no shake; a dead one takes nothing
    rival.heat = 0;
    environment.burn(rival, 1, PLUME_HEAT, PLUME_BURN, 'Burnt', null, 'flare', 1 / 60, 102);
    expect(rival.heat).toBeGreaterThan(0);
    expect(of(cabin.calls, 'flash')).toHaveLength(1);
    me.hull = 1e-9;
    environment.burn(me, 1, PLUME_HEAT, PLUME_BURN, null, null, 'flare', 1 / 60, 103);
    expect(deaths.map((d) => d.cause)).toEqual(['flare']);
    environment.burn(me, 1, PLUME_HEAT, PLUME_BURN, null, null, 'flare', 1 / 60, 104);
    expect(deaths).toHaveLength(1);
  });
});

describe("the Ministry's charge", () => {
  it('goes off after ARENA_GRACE outside the arena, blowing the ship apart', () => {
    const { environment, me, deaths, sparks } = surroundings();
    me.flight.position.set(ARENA_LIMIT + 1000, 0, 0);
    environment.keepInArena(me, 100);
    expect(me.outsideSince).toBe(100);
    environment.keepInArena(me, 100 + ARENA_GRACE - 0.1);
    expect(me.alive).toBe(true);
    // back inside, the charge is disarmed
    me.flight.position.set(0, 0, 0);
    environment.keepInArena(me, 100 + ARENA_GRACE - 0.05);
    expect(me.outsideSince).toBeNull();
    me.flight.position.set(ARENA_LIMIT + 1000, 0, 0);
    environment.keepInArena(me, 200);
    environment.keepInArena(me, 200 + ARENA_GRACE);
    expect(me.alive).toBe(false);
    expect(deaths.map((d) => d.cause)).toEqual(['ministry']);
    expect(of(sparks.calls, 'explosion')).toHaveLength(1);
    environment.keepInArena(me, 300);
    expect(deaths).toHaveLength(1);
  });

  it('a ship that reaches the belt is blown at once; the flight school waits for it until there', () => {
    const { environment, me, deaths, world } = surroundings();
    world.school = {};
    me.flight.position.set(ARENA_LIMIT + 1000, 0, 0);
    environment.keepInArena(me, 0);
    environment.keepInArena(me, ARENA_GRACE * 10);
    expect(me.alive).toBe(true);
    me.flight.position.set(BELT_INNER + 1, 0, 0);
    environment.keepInArena(me, ARENA_GRACE * 10);
    expect(deaths.map((d) => d.cause)).toEqual(['ministry']);
  });

  it('a place of the campaign has no edge', () => {
    const place = PLACES.find((p) => p.open)!;
    const { environment, me } = surroundings(place);
    me.flight.position.set(BELT_INNER * 2, 0, 0);
    environment.keepInArena(me, 0);
    environment.keepInArena(me, ARENA_GRACE * 2);
    expect(me.alive).toBe(true);
    expect(me.outsideSince).toBeNull();
  });
});
