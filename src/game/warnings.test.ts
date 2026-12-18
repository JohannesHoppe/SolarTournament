import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { freshScars, stoneSeconds } from '../campaign/scars';
import { COMPUTER, TIPS } from '../music/lines';
import { MAIN_THRUST, METERS_PER_UNIT } from '../ship/flight';
import { MAX_HEAT, type Ship } from '../ship/ship';
import { emptyField, groundPlace, overGround, recordingCabin, shipFor, testField, type Call } from '../test/round';
import { altitudeIn, finHold, safeSpeed } from '../world/air';
import { ARENA_GRACE } from '../world/arena';
import { arenaById, DEFAULT_ARENA, type ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import { type Alarm, Alarms, ESCAPE_EVERY, FIELD_CRITICAL, HULL_CRITICAL, IMPACT_CRITICAL, WELL_WARNING } from './alarms';
import type { Bot } from '../ship/bots';
import { Coach } from './coach';
import { wellMu } from './orbit';
import type { Torpedo } from './torpedoes';
import { TORPEDO_BREAK } from './torpedoes';
import {
  AIR_COOL,
  AIR_GLOW,
  AIR_HOT,
  CLOG_CAUTION,
  CLOG_QUIET,
  CLOG_WARNING,
  CROSSING_RANGE,
  CROSSING_SPEED,
  FLIP_SECONDS,
  groundHurts,
  IMPACT_MARGIN,
  SUN_TIP_HEAT,
  TORPEDO_CRITICAL,
  TORPEDO_MARK_SECONDS,
  TORPEDO_MARKS,
  TORPEDO_WARNING,
  Warnings,
  type WarningWorld,
  WellWatch,
} from './warnings';

const giant = arenaById('giant')!;
const hole = arenaById('hole')!;
/** How deep the own ship flies under Jupiter's deck in the air's tests (units, 2 km): the safe speed there is under the limit. */
const DEPTH = 40000;

/** The own cockpit of a round the test sets: the own Host's ship and a rival's, what the HUD, the radio and the link were asked to show. */
function cockpit(venue: ArenaProfile = DEFAULT_ARENA, field: AsteroidField = emptyField(venue)) {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  // far off, out of every range, until a test brings it in
  rival.flight.position.set(1e6, 0, 0);
  const torpedoes: Torpedo[] = [];
  const world = {
    me: me as Ship | null,
    field,
    venue,
    ships: [me, rival] as Ship[],
    torpedoes: { list: torpedoes },
    school: null as unknown,
    roundMode: 'deathmatch' as WarningWorld['roundMode'],
    drone: null as Ship | null,
    sparring: null as Bot | null,
    sparringArmed: false as boolean,
    alarms: new Alarms(),
    time: 0,
    autopilot: true as boolean,
    campaignHull: false as boolean,
    campaign: { scars: freshScars() },
    modules: new Set(['threat', 'wells']),
    aid(module: string) {
      return this.modules.has(module);
    },
  } satisfies WarningWorld & { modules: Set<string> };
  const parts = {
    arsenal: { novaNear: (_ship: Ship, _range: number) => null as Ship | null },
    cometPlay: { alarm: () => {} },
    lastStanding: { alarm: () => {}, glow: 0 },
    environment: { storming: false },
    coach: new Coach(),
  };
  const cabin = recordingCabin();
  const cues: Call[] = [];
  const shown: Alarm[][] = [];
  const dice = { next: 0.99 };
  const warnings = new Warnings(world, parts, cabin, {
    showAlarms: (list) => void shown.push(list.map((alarm) => ({ ...alarm }))),
    setLock: (text, shooter) => void cues.push(['setLock', text, shooter]),
    setFlareHeat: (heat) => void cues.push(['setFlareHeat', heat]),
    setEscape: (load, calm) => void cues.push(['setEscape', load, calm]),
    setOrbit: (state, _orbit, horizon) => void cues.push(['setOrbit', state, horizon]),
    showOrbitPath: (well) => void cues.push(['showOrbitPath', well]),
    glitch: (strength, seconds) => void cues.push(['glitch', strength, seconds]),
    dropout: (seconds) => void cues.push(['dropout', seconds]),
    sayingAny: () => false,
    distance: (units) => `${Math.round(units * METERS_PER_UNIT)} m`,
  }, () => dice.next);
  return { warnings, world, parts, me, rival, torpedoes, cabin, cues, shown, dice };
}
type Cockpit = ReturnType<typeof cockpit>;

/** The alarms raised since the last look, ranked, and a fresh frame begun. */
function raised(c: Cockpit): Map<string, Alarm> {
  const alarms = c.world.alarms;
  alarms.finish();
  const out = new Map(alarms.list.map((alarm) => [alarm.id, { ...alarm, direction: alarm.direction.clone() }]));
  alarms.begin();
  return out;
}

/** What Nicole was asked to say, in order. */
const said = (c: Cockpit) => c.cabin.calls.filter((call) => call[0] === 'say').map((call) => call[1]);
/** The cues of one kind, in order. */
const cuesOf = (c: Cockpit, kind: string) => c.cues.filter((call) => call[0] === kind);

describe('the ground ahead', () => {
  const field = emptyField(groundPlace());
  const at = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const height = overGround(field, at, normal)!;
  const down = normal.clone().negate();

  it('hurts only a ship flying into it faster than the hover field\'s cushion forgives', () => {
    expect(height).not.toBeNull();
    expect(groundHurts(field, at, down, 4000, height - 50)).toBe(true);
    expect(groundHurts(field, at, down, 10, height - 50)).toBe(false);
    // along the ground nothing strikes it
    const along = new THREE.Vector3(1, 0, 0).addScaledVector(normal, -normal.x).normalize();
    expect(groundHurts(field, at, along, 4000, 10)).toBe(false);
    // where no ground lies under the point, none is met
    expect(groundHurts(field, new THREE.Vector3(1e8, 0, 0), down, 4000, 10)).toBe(false);
  });
});

describe('the impact warning', () => {
  const field = testField();
  field.generate(DEFAULT_ARENA.layout);
  const rock = [...field.asteroids.values()].find((piece) => !piece.ground)!;
  const speed = 2000;
  const nose = new THREE.Vector3(0, 0, -1);
  /** Within this many seconds of the rock the warning comes: a flip at full rate, the burn to rest, the margin. */
  const window = FLIP_SECONDS + speed / MAIN_THRUST / 2 + IMPACT_MARGIN;

  /** The own ship flying nose first at the rock, `seconds` from meeting its surface. */
  function towards(c: Cockpit, seconds: number) {
    const flight = c.me.flight;
    flight.position.copy(rock.object.position).addScaledVector(nose, -(rock.radius + speed * 30));
    flight.velocity.copy(nose).multiplyScalar(speed);
    const hit = field.raycast(flight.position, nose, speed * 40, true)!;
    flight.position.addScaledVector(nose, hit.distance - c.me.radius - speed * seconds);
  }

  it('comes before the last chance to flip and brake, at once critical within IMPACT_CRITICAL', () => {
    const c = cockpit(DEFAULT_ARENA, field);
    towards(c, window + 0.2);
    c.warnings.pilot(1 / 60, 0);
    expect(c.warnings.impactAhead).toBe(false);
    towards(c, window - 0.2);
    c.warnings.pilot(1 / 60, 0);
    expect(c.warnings.impactAhead).toBe(true);
    const shown = c.shown.at(-1)!.find((alarm) => alarm.id === 'impact')!;
    expect(shown.level).toBe('warning');
    expect(shown.seconds).toBeCloseTo(window - 0.2, 1);
    towards(c, IMPACT_CRITICAL - 0.2);
    c.warnings.pilot(1 / 60, 0);
    expect(c.shown.at(-1)!.find((alarm) => alarm.id === 'impact')!.level).toBe('critical');
  });

  it('comes earlier by the Host\'s Stone Memory in the campaign\'s hull', () => {
    const c = cockpit(DEFAULT_ARENA, field);
    c.world.campaign.scars.stone = 1000;
    const earlier = stoneSeconds(c.world.campaign.scars);
    expect(earlier).toBeGreaterThan(0);
    towards(c, window + earlier / 2);
    c.warnings.pilot(1 / 60, 0);
    expect(c.warnings.impactAhead).toBe(false);
    c.world.campaignHull = true;
    c.warnings.pilot(1 / 60, 0);
    expect(c.warnings.impactAhead).toBe(true);
  });

  it('drops the music out a breath before death, and frays the link in a panic', () => {
    const c = cockpit(DEFAULT_ARENA, field);
    c.dice.next = 0;
    towards(c, 0.5);
    c.warnings.pilot(1 / 60, 0);
    expect(cuesOf(c, 'dropout')).toHaveLength(1);
    expect(cuesOf(c, 'glitch')).toHaveLength(1);
    // the silence comes again only after its cooldown
    c.warnings.pilot(1 / 60, 0.1);
    expect(cuesOf(c, 'dropout')).toHaveLength(1);
  });
});

describe('the cockpit\'s alarms', () => {
  it('flash the laser\'s and the drive\'s heat, the g-load, and Nicole\'s tip of a hot laser and a burning sun', () => {
    const c = cockpit();
    c.me.overheated = true;
    c.me.extreme = 0.5;
    c.warnings.pilot(1 / 60, 0);
    const shown = new Set(c.shown.at(-1)!.map((alarm) => alarm.id));
    expect(shown.has('laser')).toBe(true);
    expect(shown.has('gload')).toBe(true);
    expect(said(c)).toContain(TIPS.hot);
    // the flight school teaches on its own: no tips there
    const school = cockpit();
    school.world.school = {};
    school.me.overheated = true;
    school.warnings.pilot(1 / 60, 0);
    expect(said(school)).not.toContain(TIPS.hot);
  });

  it('tip the Host to take cover from a sun that outruns the radiators once it heated the hull to SUN_TIP_HEAT', () => {
    const c = cockpit();
    Object.defineProperty(c.me, 'sunHeat', { get: () => 1e6 });
    c.me.heat = SUN_TIP_HEAT - 1;
    c.warnings.pilot(1 / 60, 0);
    expect(said(c)).not.toContain(TIPS.sun);
    c.me.heat = SUN_TIP_HEAT;
    c.warnings.pilot(1 / 60, 0.1);
    expect(said(c)).toContain(TIPS.sun);
  });

  it('count down the Ministry\'s charge beyond the field\'s edge, critical within FIELD_CRITICAL; the flight school has no charge', () => {
    const c = cockpit();
    c.me.outsideSince = 0;
    c.warnings.pilot(1 / 60, 1);
    let field = c.shown.at(-1)!.find((alarm) => alarm.id === 'field')!;
    expect(field.level).toBe('warning');
    expect(field.seconds).toBe(ARENA_GRACE - 1);
    c.warnings.pilot(1 / 60, ARENA_GRACE - FIELD_CRITICAL + 1);
    field = c.shown.at(-1)!.find((alarm) => alarm.id === 'field')!;
    expect(field.level).toBe('critical');
    c.world.school = {};
    c.warnings.pilot(1 / 60, ARENA_GRACE);
    field = c.shown.at(-1)!.find((alarm) => alarm.id === 'field')!;
    expect(field.seconds).toBeNull();
    expect(field.level).toBe('warning');
  });

  it('say a failing hull once, beat the heart with it, and show nothing for a dead clone', () => {
    const c = cockpit();
    c.me.hull = HULL_CRITICAL;
    c.warnings.pilot(1 / 60, 0);
    c.warnings.pilot(1 / 60, 0.1);
    expect(said(c).filter((line) => line === COMPUTER.hullCritical)).toHaveLength(1);
    expect(c.shown.at(-1)!.some((alarm) => alarm.id === 'hull')).toBe(true);
    // the heart pounds: two beats, then the next only after its pause
    expect(c.cabin.calls.filter((call) => call[0] === 'beep' && (call[1] === 55 || call[1] === 48))).toHaveLength(2);
    c.me.alive = false;
    c.warnings.pilot(1 / 60, 5);
    expect(c.shown.at(-1)).toEqual([]);
  });

  it('glow with the larger of a flare\'s and the air\'s heat', () => {
    const c = cockpit();
    c.parts.lastStanding.glow = 0.4;
    c.warnings.pilot(1 / 60, 0);
    expect(cuesOf(c, 'setFlareHeat').at(-1)).toEqual(['setFlareHeat', 0.4]);
  });
});

describe('the torpedo alarm', () => {
  /** A torpedo homing on the own ship `distance` ahead of it, closing at `closing` (units/s). */
  function torpedoAt(c: Cockpit, distance: number, closing: number): Torpedo {
    const torpedo = { target: c.me, position: new THREE.Vector3(0, 0, -distance), velocity: new THREE.Vector3(0, 0, closing) } as unknown as Torpedo;
    c.torpedoes.length = 0;
    c.torpedoes.push(torpedo);
    return torpedo;
  }

  it('sounds within TORPEDO_WARNING with the seconds to its hit, critical within TORPEDO_CRITICAL, and needs the threat module', () => {
    const c = cockpit();
    torpedoAt(c, TORPEDO_WARNING + 10, 1000);
    c.warnings.torpedoAlarm(c.me);
    expect(raised(c).has('torpedo')).toBe(false);
    torpedoAt(c, TORPEDO_WARNING - 10, 1000);
    c.warnings.torpedoAlarm(c.me);
    const alarm = raised(c).get('torpedo')!;
    expect(alarm.level).toBe('warning');
    expect(alarm.seconds).toBeCloseTo((TORPEDO_WARNING - 10) / 1000, 6);
    torpedoAt(c, TORPEDO_CRITICAL - 10, 1000);
    c.warnings.torpedoAlarm(c.me);
    expect(raised(c).get('torpedo')!.level).toBe('critical');
    c.world.modules.delete('threat');
    c.warnings.torpedoAlarm(c.me);
    expect(raised(c).has('torpedo')).toBe(false);
  });

  it('is counted down by Nicole: her tip the first time, the marks while TORPEDO_MARK_SECONDS remain, "Break!" once', () => {
    const c = cockpit();
    torpedoAt(c, 25000, 1000);
    c.warnings.torpedoAlarm(c.me);
    // a Host who has not heard it yet hears the coach's tip instead of the call
    expect(said(c)).toEqual([TIPS.torpedo]);
    const torpedo = c.torpedoes[0];
    torpedo.position.set(0, 0, -(TORPEDO_MARKS[0][0] - 10));
    c.warnings.torpedoAlarm(c.me);
    expect(said(c).at(-1)).toBe(TORPEDO_MARKS[0][1]);
    // a mark passed with too little time left to say it goes unsaid
    torpedo.position.set(0, 0, -(TORPEDO_MARKS[1][0] - 10));
    torpedo.velocity.set(0, 0, (TORPEDO_MARKS[1][0] - 10) / (TORPEDO_MARK_SECONDS - 0.1));
    c.warnings.torpedoAlarm(c.me);
    expect(said(c)).toHaveLength(2);
    torpedo.velocity.set(0, 0, (TORPEDO_MARKS[1][0] - 10) / TORPEDO_BREAK);
    c.warnings.torpedoAlarm(c.me);
    c.warnings.torpedoAlarm(c.me);
    expect(said(c).filter((line) => line === COMPUTER.torpedoBreak)).toHaveLength(1);
  });

  it('starts over for another torpedo; the call is made where the tip was heard, the marks behind it unsaid', () => {
    const c = cockpit();
    c.world.school = {};
    torpedoAt(c, TORPEDO_MARKS[2][0] - 10, 100);
    c.warnings.torpedoAlarm(c.me);
    expect(said(c)).toEqual([COMPUTER.torpedo]);
    raised(c);
    // one that turned away (no closing speed) is no countdown
    c.torpedoes[0].velocity.set(0, 0, -100);
    c.warnings.torpedoAlarm(c.me);
    expect(raised(c).get('torpedo')!.seconds).toBeNull();
    torpedoAt(c, TORPEDO_MARKS[2][0] - 10, 100);
    c.warnings.torpedoAlarm(c.me);
    expect(said(c)).toEqual([COMPUTER.torpedo, COMPUTER.torpedo]);
    raised(c);
    c.torpedoes.length = 0;
    c.warnings.torpedoAlarm(c.me);
    expect(raised(c).has('torpedo')).toBe(false);
  });
});

describe('the air\'s alarms', () => {
  /** The own ship 2 km under Jupiter's deck, flying along x at `speed` (units/s). */
  function inAir(speed: number) {
    const c = cockpit(giant);
    c.me.flight.position.set(0, -DEPTH, 0);
    c.me.flight.velocity.set(speed, 0, 0);
    return c;
  }
  const air = emptyField(giant).air!;
  const altitude = altitudeIn(air, new THREE.Vector3(0, -DEPTH, 0));

  it('heat a hull too fast for its depth: caution, warning from AIR_HOT, critical while it burns; Nicole once a level until it cooled', () => {
    const probe = inAir(0);
    const safe = safeSpeed(air, altitude, probe.me.cooling);
    const c = inAir(safe * 3);
    c.warnings.airAlarm(c.me);
    let alarm = raised(c).get('air')!;
    expect(alarm.level).toBe('caution');
    expect(alarm.text).toContain(String(Math.round(safe * METERS_PER_UNIT)));
    expect(c.warnings.airGlow).toBe(AIR_GLOW.caution);
    expect(said(c)).toEqual([COMPUTER.airHot]);
    c.me.heat = AIR_HOT;
    c.warnings.airAlarm(c.me);
    expect(raised(c).get('air')!.level).toBe('warning');
    c.me.heat = MAX_HEAT;
    c.warnings.airAlarm(c.me);
    alarm = raised(c).get('air')!;
    expect(alarm.level).toBe('critical');
    expect(alarm.direction.y).toBeGreaterThan(0);
    expect(said(c)).toEqual([COMPUTER.airHot, COMPUTER.airBurn]);
    // slower, and cooled below AIR_COOL: the next heating is warned of again
    c.me.flight.velocity.set(0, 0, 0);
    c.me.heat = AIR_COOL - 1;
    c.warnings.airAlarm(c.me);
    expect(raised(c).has('air')).toBe(false);
    c.me.heat = 0;
    c.me.flight.velocity.set(safe * 3, 0, 0);
    c.warnings.airAlarm(c.me);
    expect(said(c)).toEqual([COMPUTER.airHot, COMPUTER.airBurn, COMPUTER.airHot]);
  });

  it('warn of clogged radiators from CLOG_CAUTION, Nicole once a dive from CLOG_WARNING, again once under CLOG_QUIET', () => {
    const c = inAir(0);
    c.me.clog = CLOG_CAUTION - 0.01;
    c.warnings.airAlarm(c.me);
    expect(raised(c).has('clog')).toBe(false);
    c.me.clog = CLOG_CAUTION;
    c.warnings.airAlarm(c.me);
    expect(raised(c).get('clog')!.level).toBe('caution');
    c.me.clog = CLOG_WARNING;
    c.warnings.airAlarm(c.me);
    c.warnings.airAlarm(c.me);
    expect(raised(c).get('clog')!.level).toBe('warning');
    // the reactor's waste heat a clog holds in heats the hull too (see world/air): only the clog's line counted here
    const clogLines = () => said(c).filter((line) => line === COMPUTER.clog);
    expect(clogLines()).toHaveLength(1);
    c.me.clog = CLOG_QUIET - 0.01;
    c.warnings.airAlarm(c.me);
    c.me.clog = CLOG_WARNING;
    c.warnings.airAlarm(c.me);
    expect(clogLines()).toHaveLength(2);
  });

  it('warn a hull short of a fin too fast for its thrusters to hold its nose, naming the speed', () => {
    const probe = inAir(0);
    probe.me.perks.fins = 1;
    const hold = finHold(altitude, 1, probe.me.flight.thrusterFactor);
    const c = inAir(hold * 1.05);
    c.me.perks.fins = 1;
    c.warnings.airAlarm(c.me);
    c.warnings.airAlarm(c.me);
    expect(raised(c).get('fin')!.text).toContain(String(Math.floor(hold * METERS_PER_UNIT)));
    expect(said(c).filter((line) => line === COMPUTER.finFast)).toHaveLength(1);
  });

  it('are quiet out of the air and for a dead clone', () => {
    const c = cockpit();
    c.warnings.airAlarm(c.me);
    expect(c.warnings.airGlow).toBe(0);
    const dead = inAir(1e5);
    dead.me.alive = false;
    dead.warnings.airAlarm(dead.me);
    expect(raised(dead).size).toBe(0);
  });
});

describe('the well\'s alarm', () => {
  const mu = wellMu(hole.layout.well!);

  it('is quiet in a stable orbit flown in free drift, the readout and its line shown', () => {
    const c = cockpit(hole);
    c.world.autopilot = false;
    const distance = 24000;
    c.me.flight.position.set(0, distance, 0);
    c.me.flight.velocity.set(Math.sqrt(mu / distance), 0, 0);
    expect(c.warnings.wellAlarm(c.me)).toBe(0);
    expect(c.warnings.orbitState).toBe('stable');
    expect(raised(c).has('well')).toBe(false);
    expect(cuesOf(c, 'setEscape').at(-1)?.[2]).toBe(true);
    expect(cuesOf(c, 'showOrbitPath').at(-1)?.[1]).toBe(c.world.field.well);
    expect(said(c)).toEqual([COMPUTER.orbitStable]);
  });

  it('calls a ship at rest near the hole, once a level, and has no gauge without the wells module', () => {
    const c = cockpit(hole);
    c.me.flight.position.set(0, 16000, 0);
    const load = c.warnings.wellAlarm(c.me);
    expect(load).toBeGreaterThan(0);
    const alarm = raised(c).get('well')!;
    expect(alarm.direction.y).toBeLessThan(0);
    const lines = said(c).length;
    expect(lines).toBe(1);
    c.warnings.wellAlarm(c.me);
    expect(said(c)).toHaveLength(lines);
    c.world.modules.delete('wells');
    c.warnings.wellAlarm(c.me);
    expect(cuesOf(c, 'setEscape').at(-1)?.[1]).toBeNull();
    expect(raised(c).has('well')).toBe(true);
  });

  it('flies ahead what still gets the ship out, past the point of no return nothing', () => {
    const c = cockpit(hole);
    c.me.drive = 0;
    c.me.flight.position.set(0, 4000, 0);
    c.warnings.pilot(1 / 60, 0);
    const alarm = c.shown.at(-1)!.find((shown) => shown.id === 'well')!;
    expect(alarm.level).toBe('critical');
    expect(said(c)).toContain(COMPUTER.wellLost);
  });

  it('is read alike without the cockpit (WellWatch): the orbit held in free drift alone, the call the drive below WARNING, quiet in a stable orbit', () => {
    const c = cockpit(hole);
    const well = c.world.field.well!;
    const watch = new WellWatch();
    const distance = 24000;
    c.me.flight.position.set(0, distance, 0);
    c.me.flight.velocity.set(Math.sqrt(mu / distance), 0, 0);
    watch.read(c.me, well, true, false, 0);
    expect([watch.state, watch.level, watch.call]).toEqual(['stable', null, null]);
    watch.read(c.me, well, true, true, 0);
    expect(watch.state).toBe('ready');
    watch.read(c.me, well, false, false, 0);
    expect(watch.state).toBeNull();
    // at rest, outwards from the hole until the alarm is only a caution: the drive still gets the ship out
    c.me.flight.velocity.set(0, 0, 0);
    let y = 4000;
    do {
      c.me.flight.position.set(0, (y += 500), 0);
      watch.read(c.me, well, true, true, 0);
    } while (watch.level !== 'caution' && y < 200000);
    expect(watch.load).toBeLessThan(WELL_WARNING);
    expect(watch.call).toBe('drive');
    // deep in with a dead drive: nothing gets it out, and that stands until the next look ESCAPE_EVERY later
    const deep = new WellWatch();
    c.me.drive = 0;
    c.me.flight.position.set(0, 4000, 0);
    deep.read(c.me, well, true, true, 0);
    expect([deep.level, deep.call]).toEqual(['critical', 'lost']);
    c.me.drive = 1;
    deep.read(c.me, well, true, true, ESCAPE_EVERY / 2);
    expect(deep.load).toBeGreaterThanOrEqual(WELL_WARNING);
    expect(deep.call).toBe('lost');
    c.me.alive = false;
    deep.read(c.me, well, true, true, ESCAPE_EVERY);
    expect([deep.load, deep.state, deep.call]).toEqual([0, null, null]);
  });

  it('hides the gauge and the orbit without a well, or for a dead clone', () => {
    const c = cockpit();
    expect(c.warnings.wellAlarm(c.me)).toBe(0);
    expect(cuesOf(c, 'setEscape').at(-1)).toEqual(['setEscape', null, undefined]);
    expect(c.warnings.orbitState).toBeNull();
  });
});

describe('a nose on the own ship', () => {
  /** The rival `distance` ahead of the own ship, its nose on it. */
  function facing(c: Cockpit, distance: number) {
    c.rival.flight.position.set(0, 0, -distance);
    c.rival.flight.orientation.set(0, 1, 0, 0);
  }

  it('is LOCKED with the shooter marked, ON YOUR TAIL from behind, and nothing in a storm or without the threat module', () => {
    const c = cockpit();
    facing(c, 2000);
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)).toEqual(['setLock', 'LOCKED', c.rival]);
    expect(raised(c).get('lock')!.level).toBe('warning');
    // behind the own ship, its nose on the drive
    c.rival.flight.position.set(0, 0, 2000);
    c.rival.flight.orientation.set(0, 0, 0, 1);
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)).toEqual(['setLock', 'ON YOUR TAIL', c.rival]);
    expect(said(c)).toEqual([TIPS.tail]);
    c.parts.environment.storming = true;
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)).toEqual(['setLock', '', null]);
    c.parts.environment.storming = false;
    c.world.modules.delete('threat');
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)).toEqual(['setLock', '', null]);
  });

  it('is never the target drone\'s or the unarmed sparring bot\'s', () => {
    const c = cockpit();
    facing(c, 2000);
    c.world.drone = c.rival;
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)).toEqual(['setLock', '', null]);
    c.world.drone = null;
    c.world.sparring = { ship: c.rival } as Bot;
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)).toEqual(['setLock', '', null]);
    c.world.sparringArmed = true;
    c.warnings.lockWarning();
    expect(cuesOf(c, 'setLock').at(-1)?.[1]).toBe('LOCKED');
  });
});

describe('a nova core close by', () => {
  it('is a critical alarm towards its holder, Nicole urging the pilot away once each time a holder comes close', () => {
    const c = cockpit();
    c.rival.flight.position.set(3000, 0, 0);
    c.parts.arsenal.novaNear = () => c.rival;
    c.warnings.novaAlarm(c.me);
    c.warnings.novaAlarm(c.me);
    const alarm = raised(c).get('nova')!;
    expect(alarm.level).toBe('critical');
    expect(alarm.text).toContain('150 m');
    expect(said(c)).toEqual([COMPUTER.novaNear]);
    c.parts.arsenal.novaNear = () => null;
    c.warnings.novaAlarm(c.me);
    c.parts.arsenal.novaNear = () => c.rival;
    c.warnings.novaAlarm(c.me);
    expect(said(c)).toEqual([COMPUTER.novaNear, COMPUTER.novaNear]);
  });
});

describe('Nicole\'s free drift tip', () => {
  it('comes in a deathmatch with the autopilot on, for an enemy close by crossing the own flight fast', () => {
    const c = cockpit();
    c.rival.flight.position.set(CROSSING_RANGE / 2, 0, 0);
    c.rival.flight.velocity.set(0, 0, CROSSING_SPEED * 2);
    c.world.roundMode = 'race';
    c.warnings.crossingTip(c.me);
    expect(said(c)).toEqual([]);
    c.world.roundMode = 'deathmatch';
    c.rival.flight.velocity.set(0, 0, CROSSING_SPEED / 2);
    c.warnings.crossingTip(c.me);
    expect(said(c)).toEqual([]);
    c.rival.flight.velocity.set(0, 0, CROSSING_SPEED * 2);
    c.warnings.crossingTip(c.me);
    expect(said(c)).toEqual([TIPS.crossing]);
  });
});
