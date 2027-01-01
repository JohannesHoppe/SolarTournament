import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { evenSkills, RACE_SPEED, raceSpeedOf } from '../ship/bots';
import { RacingLine } from '../game/racingline';
import { type Attempt, clearOfRock, type Drill, FlightSchool, judge, Markers, markOpening, PIPE_BORE, RING_RADIUS, type SchoolContext } from '../game/school';
import { gateAssist, type Opening } from '../ship/computer';
import { FlightModel } from '../ship/flight';
import { IDLE } from '../input/input';
import { CAMPAIGN, HEDDA, QUILL, RASK } from '../music/lines';
import { raySphere } from '../world/asteroids';
import { arenaById } from '../world/arenas';
import { DETAIL } from '../world/rocks';
import { testField } from '../test/field';
import { flyRings, SHIP_RADIUS } from '../test/pilot';
import { POST_AT, POST_HALF } from '../world/callisto';
import { fluxStatic } from '../world/io';
import { BORE_CLEAR, BORES, ECHO_SIX, JACK_WATCH, DEAL_START, BARGE_FROM, BARGE_TO, BLACKOUT_AT, convoyAt, ECHO_EIGHT, ECHO_NINE, ECHO_TEN, ECHO_ELEVEN, SCOUT_AT, HEART_COURSE, HEART_LAPS, HEART_START, TERMINATOR_COURSE, TERMINATOR_LAPS, TERMINATOR_START, ECHO_MERCURY, CLOUD_COURSE, CLOUD_LAPS, CLOUD_START, ECHO_VENUS, HAUMEA_COURSE, HAUMEA_LAPS, HAUMEA_START, FUEL_FROM, DEN_AT, LAST_START, PICKET_SIGHT, picketsAt, ECHO_SEVEN, freighterAt, FLUX_COURSE, FLUX_LAPS, FLUX_START, HEAT_COURSE, HEAT_LAPS, HEAT_START, doseRate, ECHO_FOUR, ECHO_THREE, ECHO_TWO, GRAND_COURSE, GRAND_LAPS, GRAND_START, MISSIONS, OPENINGS, PEAK_COURSE, PEAK_LAPS, PEAK_START, SPRINT_COURSE, SPRINT_START, SPRINT_TIME, tankerAt, TIGER_COURSE, TIGER_NORMALS, TIGER_START, TIGER_TIME, DROP_COURSE, DROP_START, GEYSER_COURSE, GEYSER_NORMALS, GEYSER_START, GEYSER_TIME, TOWER_AT, SPRINT_GOLD, TIGER_GOLD, GEYSER_GOLD, COURIER_PLACES, courierLimit, courierTimes, layCourier, MINING_PLACES, ON_PAD, TARGET_ZONE, YARD_MIDDLE, liveTarget, TARGET_HITS, TARGET_PAY, TARGET_WARMUP, TARGET_CRUISE, targetFine, LAMPS, LAMP_FAR, LAMP_VIA, WREN_START, PRINT_START } from './missions';
import { PSYCHE_FALL } from '../world/yard';
import { bridgeTower, HATCH_HALF, LOG } from '../world/bridgetower';
import { BOOST_RADIUS } from '../game/race';
import { CHARGE_BLAST } from '../game/charges';
import { ARENA_LIMIT } from '../world/arena';
import { faceAt } from '../world/miranda';
import { surfaceHeight as plutoHeight } from '../world/pluto';
import { DECK } from '../world/venus';
import { VALVE_LOCKS, WARREN_AT, warren } from '../world/warren';
import { BILLBOARD_HALF } from '../world/yacht';
import { P0, VALVE_STICK, VALVES } from './vent';
import { doneJobs } from './boardrows';
import { bars, cloneNumber, complete, FIRST_CLONE, freshCampaign, sideJobAt, sideTrips } from './campaign';

/** A middling bot: what a Host is asked to fly, it must manage (see CLAUDE.md, Plausibility). */
const SKILL = 0.5;
/** A mission's racers' course as the drill hands it to spawnRacers: their marks, facings and openings' radius. */
interface Racers {
  rings: THREE.Vector3[];
  normals: THREE.Vector3[];
  radius: number;
}
/** The Peak Run's laps are flown within this many seconds by a middling bot (its rivals fly at skill 0.2). */
const PEAK_SECONDS = 240;
/** The Stickney Grand's three laps are flown within this many seconds by a middling bot. */
const GRAND_SECONDS = 360;
/** The Flux Tube Race's two laps are flown within this many seconds by a middling bot. */
const FLUX_SECONDS = 240;
/** The Qualifying Heat's three laps over Kraken Mare are flown within this many seconds by a middling bot. */
const HEAT_SECONDS = 420;
/** The Heart Run's two laps: long enough for a middling bot. */
const HEART_SECONDS = 300;
/** The Terminator Run's laps are flown within this many seconds by a middling bot. */
const TERMINATOR_SECONDS = 300;
/** The Cloud Line's laps are flown within this many seconds by a middling bot. */
const CLOUD_SECONDS = 300;

/** A middling bot flies a mission's race (see flyRace): every lap through every mark, nothing missed, without a crash. */
function expectRaced(arena: string, course: readonly THREE.Vector3[], laps: number, radius: number, seconds: number, from?: readonly [number, number, number], marks: Marks = 'rings') {
  const { flight, total } = flyRace(arena, course, laps, radius, seconds, from, marks);
  expect(flight.passed, `${flight.passed} of ${total} in ${flight.seconds.toFixed(0)} s`).toBe(total);
  expect(flight.missed).toBe(0);
  expect(flight.crashed).toBe(false);
}

/**
 * A middling bot flies a mission's time trial at `arena` (see timeTrial): from `from`, through each
 * coil of `course` along its normal, every one of them inside the arena, within the clock `time`
 * after the first (the burn up to it, 1 km from rest, takes some 6 s more), without a miss or a crash.
 */
function flyTrial(arena: string, course: readonly THREE.Vector3[], normals: readonly THREE.Vector3[], from: readonly [number, number, number], time: number, skill = SKILL, startInside = true): number {
  const field = testField(DETAIL);
  field.generate(arenaById(arena as never)!.layout);
  const start = new THREE.Vector3(...from);
  for (const coil of course) expect(coil.length()).toBeLessThan(ARENA_LIMIT);
  if (startInside) expect(start.length()).toBeLessThan(ARENA_LIMIT);
  const points = course.map((coil) => coil.clone());
  const line = new RacingLine(points, false, start);
  // when the first coil's plane is crossed the way it faces: the trial's clock starts there
  let flown = 0;
  let first = NaN;
  let side = NaN;
  const clock = (flight: { position: THREE.Vector3 }, step: number) => {
    flown += step;
    const now = trialSide.copy(flight.position).sub(course[0]).dot(normals[0]);
    if (Number.isNaN(first) && side < 0 && now >= 0) first = flown;
    side = now;
    return false;
  };
  const speed = skill === SKILL ? RACE_SPEED : raceSpeedOf(evenSkills(skill));
  const flight = flyRings(field, { points, normals: normals.map((normal) => normal.clone()), radius: RING_RADIUS, core: BOOST_RADIUS, line, open: false }, start, normals[0], skill, speed, time + 6, 0, clock);
  expect(flight.passed, `${flight.passed} of ${points.length} in ${flight.seconds.toFixed(1)} s`).toBe(points.length);
  expect(flight.missed).toBe(0);
  expect(flight.crashed).toBe(false);
  return flight.seconds - first;
}
const trialSide = new THREE.Vector3();

/** What stands at a race's marks: rings of the Games, pipes or pairs of buoys (see missions, race); the rings' housings and the pipes' walls are solid all race long. */
type Marks = 'rings' | 'pipes' | 'buoys';

/**
 * A middling bot flies a mission's race at `arena`: every lap through every mark of `course`
 * (its openings `radius`, `marks` standing there), laid clear of rock as the game lays them,
 * facing along the loop, from the place's start or `from`; how it went.
 */
function flyRace(arena: string, course: readonly THREE.Vector3[], laps: number, radius: number, seconds: number, from?: readonly [number, number, number], marks: Marks = 'rings') {
  const field = testField(DETAIL);
  field.generate(arenaById(arena as never)!.layout);
  const count = course.length;
  const rings = course.map((mark) => clearOfRock(field, mark.clone(), radius * 2));
  const facings = rings.map((_, i) => rings[(i + 1) % count].clone().sub(rings[(i + count - 1) % count]).normalize());
  // every lap as one course: the same marks over again, the closed loop's line through them
  const points = Array.from({ length: count * laps }, (_, i) => rings[i % count]);
  const normals = Array.from({ length: count * laps }, (_, i) => facings[i % count]);
  const line = new RacingLine(rings, true);
  const start = new THREE.Vector3(...(from ?? arenaById(arena as never)!.start!.at));
  const flight = flyRings(field, { points, normals, radius, core: 0, line, open: false, pipes: marks === 'pipes', bare: marks === 'buoys', loop: true }, start, rings[0].clone().sub(start).normalize(), SKILL, RACE_SPEED, seconds);
  return { flight, total: points.length };
}

describe('the races of the campaign', () => {
  it('the Peak Run on Rheasilvia is flown by a middling bot: both laps through the bore of every pipe round the claims, nothing missed, without a crash', () => {
    const { flight, total } = flyRace('rheasilvia', PEAK_COURSE, PEAK_LAPS, PIPE_BORE, PEAK_SECONDS, PEAK_START.at, 'pipes');
    expect(flight.passed, `${flight.passed} of ${total} in ${flight.seconds.toFixed(0)} s`).toBe(total);
    expect(flight.missed).toBe(0);
  });

  it('the Valhalla Sprint on Callisto is flown by a middling bot: from its start through every coil in a straight line over the ridges, the clock beaten, without a crash', () => {
    flyTrial('callisto', SPRINT_COURSE, SPRINT_COURSE.map(() => new THREE.Vector3(-1, 0, 0)), SPRINT_START.at, SPRINT_TIME);
  });

  it('the Tiger Stripes on Enceladus are flown by a middling bot: down one stripe and up the next through every coil, the ad’s clock beaten, without a crash', () => {
    flyTrial('enceladus', TIGER_COURSE, TIGER_NORMALS, TIGER_START.at, TIGER_TIME);
  });

  it('the Verona Drop on Miranda is flown by a middling bot: down the face through every buoy, under 150 m/s and never 300 m off the face, without a crash', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('miranda')!.layout);
    const start = new THREE.Vector3(...DROP_START.at);
    for (const buoy of DROP_COURSE) expect(buoy.length()).toBeLessThan(ARENA_LIMIT);
    const points = DROP_COURSE.map((buoy) => buoy.clone());
    const normals = points.map((buoy, i) => buoy.clone().sub(i ? points[i - 1] : start).normalize());
    const line = new RacingLine(points, false, start);
    let fastest = 0;
    let farthest = -Infinity;
    let reached = false;
    const flight = flyRings(field, { points, normals, radius: 1600, core: 0, line, open: true }, start, normals[0], SKILL, RACE_SPEED, 240, 0, (ship) => {
      fastest = Math.max(fastest, ship.velocity.length());
      reached ||= ship.position.distanceTo(points[0]) < 1600;
      const at = ship.position;
      if (reached && at.y < 14000) farthest = Math.max(farthest, at.z - faceAt(at.x, at.y));
      return false;
    }, 2400);
    expect(flight.passed, `${flight.passed} of ${points.length} in ${flight.seconds.toFixed(1)} s`).toBe(points.length);
    expect(flight.crashed).toBe(false);
    expect(fastest).toBeLessThan(3000);
    expect(farthest).toBeLessThan(6000);
  });

  it('the Geyser Field on Triton is flown by a middling bot: past every geyser through its coil to the Memorial Station, the clock beaten, the columns pushing it as they push every ship, without a crash', () => {
    flyTrial('triton', GEYSER_COURSE, GEYSER_NORMALS, GEYSER_START.at, GEYSER_TIME);
  });

  it('every time trial’s gold time is a feat: a sharp bot (0.9) flies within it, a middling one within the limit but not the gold', () => {
    for (const [arena, course, normals, from, time, gold] of [
      ['callisto', SPRINT_COURSE, SPRINT_COURSE.map(() => new THREE.Vector3(-1, 0, 0)), SPRINT_START.at, SPRINT_TIME, SPRINT_GOLD],
      ['enceladus', TIGER_COURSE, TIGER_NORMALS, TIGER_START.at, TIGER_TIME, TIGER_GOLD],
      ['triton', GEYSER_COURSE, GEYSER_NORMALS, GEYSER_START.at, GEYSER_TIME, GEYSER_GOLD],
    ] as const) {
      const middling = flyTrial(arena, course, normals, from, time);
      expect(middling, arena).toBeLessThanOrEqual(time);
      expect(middling, arena).toBeGreaterThan(gold);
      expect(flyTrial(arena, course, normals, from, time, 0.9), arena).toBeLessThanOrEqual(gold);
    }
  });

  for (const [arena] of COURIER_PLACES) {
    it(`the courier run at ${arena}: laid clear of every piece inside the arena, a middling bot within the limit but not the gold, a sharp one within the gold`, () => {
      const field = testField(DETAIL);
      field.generate(arenaById(arena)!.layout);
      const { points, normals } = layCourier(field, arena);
      for (const beacon of points) {
        expect(field.overlap(beacon, RING_RADIUS * 2)).toBeNull();
        expect(beacon.length()).toBeLessThan(ARENA_LIMIT);
      }
      // the limit of the course as laid, lifted clear of the field, never shorter than the course drawn
      const { time: drawn, gold } = courierTimes(arena);
      const time = courierLimit(points);
      expect(time).toBeGreaterThanOrEqual(drawn);
      const from = arenaById(arena)!.start!.at;
      // from where the place prints its clones, inside the arena or not
      const middling = flyTrial(arena, points, normals, from, time, SKILL, false);
      expect(middling).toBeLessThanOrEqual(time);
      expect(middling).toBeGreaterThan(gold);
      expect(flyTrial(arena, points, normals, from, time, 0.9, false)).toBeLessThanOrEqual(gold);
    });
  }

  it('the mining runs lie where loose rock or ice drifts within 2 km of the place’s start, each one a courier run’s place', () => {
    for (const arena of MINING_PLACES) {
      expect(COURIER_PLACES.some(([place]) => place === arena), arena).toBe(true);
      const field = testField(DETAIL);
      field.generate(arenaById(arena)!.layout);
      const start = new THREE.Vector3(...arenaById(arena)!.start!.at);
      const near = [...field.asteroids.values()].filter((rock) => !rock.solid && rock.object.position.distanceTo(start) < 40000);
      expect(near.length, arena).toBeGreaterThanOrEqual(3);
    }
  });

  it('the race in Haumea’s ring is flown by a middling bot: both laps between the beacons among the ring’s ice, nothing missed, without a crash', () => {
    expectRaced('haumea', HAUMEA_COURSE, HAUMEA_LAPS, RING_RADIUS, HEART_SECONDS, HAUMEA_START.at);
  });

  it('the fuel barge of Rung Two sets out and docks inside the arena', () => {
    const depot = new THREE.Vector3(...arenaById('eris')!.references![0].position.toArray());
    expect(FUEL_FROM.length()).toBeLessThan(ARENA_LIMIT);
    expect(depot.length()).toBeLessThan(ARENA_LIMIT);
    expect(DEN_AT.length()).toBeLessThan(ARENA_LIMIT);
  });

  it('the way in to Patience at Last Light begins beyond the pickets’ sight, inside the arena, and it and their ring lie clear of Pluto’s ground', () => {
    const start = new THREE.Vector3(...LAST_START.at);
    const berth = new THREE.Vector3(...LAST_START.toward);
    expect(start.length()).toBeLessThan(ARENA_LIMIT);
    const pickets = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let s = 0; s < 120; s++) {
      picketsAt(s, pickets);
      for (const picket of pickets) {
        expect(picket.distanceTo(start)).toBeGreaterThan(PICKET_SIGHT);
        // from anywhere on their ring they see a hot ship at Patience's side
        expect(picket.distanceTo(berth)).toBeLessThan(PICKET_SIGHT);
        expect(picket.length()).toBeLessThan(ARENA_LIMIT);
        expect(picket.y - plutoHeight(picket.x, picket.z), `picket at ${s} s`).toBeGreaterThan(SHIP_RADIUS);
      }
    }
    const at = new THREE.Vector3();
    for (let k = 0; k <= 50; k++) {
      at.lerpVectors(start, berth, k / 50);
      expect(at.y - plutoHeight(at.x, at.z), `way ${k}`).toBeGreaterThan(SHIP_RADIUS);
    }
  });

  it('the Heart Run on Pluto is flown by a middling bot: both laps over the heart through every ring, nothing missed, without a crash', () => {
    expectRaced('pluto', HEART_COURSE, HEART_LAPS, RING_RADIUS, HEART_SECONDS, HEART_START.at);
  });

  it('the Terminator Run at Caloris is flown by a middling bot: both laps round the miners’ camp, over the ridges, through every ring, nothing missed, without a crash', () => {
    expectRaced('mercury', TERMINATOR_COURSE, TERMINATOR_LAPS, RING_RADIUS, TERMINATOR_SECONDS, TERMINATOR_START.at);
  });

  it('the Cloud Line round Highball is flown by a middling bot: both laps through every ring, half of them under the acid clouds, nothing missed, without a crash or the hull burnt through', () => {
    expectRaced('venus', CLOUD_COURSE, CLOUD_LAPS, RING_RADIUS, CLOUD_SECONDS, CLOUD_START.at);
    expect(CLOUD_COURSE.filter((ring) => ring.y < DECK).length).toBe(CLOUD_COURSE.length / 2);
  });

  it('the Flux Tube Race on Io is flown by a middling bot: both laps between every pair of buoys, past the flux tube, nothing missed, without a crash; one side of its loop runs where the link crackles', () => {
    expectRaced('io', FLUX_COURSE, FLUX_LAPS, RING_RADIUS, FLUX_SECONDS, FLUX_START.at, 'buoys');
    expect(Math.max(...FLUX_COURSE.map((ring) => fluxStatic(ring)))).toBeGreaterThan(0.3);
  });

  it('the Qualifying Heat over Kraken Mare is flown by a middling bot: three laps through every coil, over Titan’s haze and down into it, nothing missed, without a crash', () => {
    expectRaced('titan', HEAT_COURSE, HEAT_LAPS, RING_RADIUS, HEAT_SECONDS, HEAT_START.at);
    // one side over the deck, the other in the haze under it
    expect(Math.max(...HEAT_COURSE.map((ring) => ring.y))).toBeGreaterThan(0);
    expect(Math.min(...HEAT_COURSE.map((ring) => ring.y))).toBeLessThan(-4000);
  });

  it('the Stickney Grand on Phobos is flown by a middling bot: three laps through every ring, down into the crater and out, nothing missed, without a crash', () => {
    expectRaced('phobos', GRAND_COURSE, GRAND_LAPS, RING_RADIUS, GRAND_SECONDS, GRAND_START.at);
  });

  describe('a race’s marks as the game flies them', () => {
    /**
     * A mission's race drill flown by the flight school, a Host crossing each mark's plane in its
     * middle, `laps` laps of `count` marks; `visit` sees the school after each crossing, with the
     * lap it was in, the mark's index in the laps flown and the racers' course as spawnRacers got it.
     */
    function flyMarks(id: string, count: number, laps: number, visit: (school: FlightSchool, lap: number, k: number, racers: Racers) => void) {
      const mission = MISSIONS.find((m) => m.id === id)!;
      const drill = mission.drills.find((d) => d.music === 'fight')!;
      const position = new THREE.Vector3(0, 0, 0);
      const ctx = {
        me: { alive: true, flight: { position, velocity: new THREE.Vector3(), angularVelocity: new THREE.Vector3(), forward: (out = new THREE.Vector3()) => out.set(0, 0, -1) } },
        field: { overlap: () => null },
        now: 0,
        dt: 0.1,
        speaking: false,
        autopilot: true,
        racersFinished: 0,
        say: () => true,
        setAutopilot: () => {},
        linkStatic: () => {},
        spawnRacers: (rings: THREE.Vector3[], normals: THREE.Vector3[], radius: number) => {
          racers.rings = rings;
          racers.normals = normals;
          racers.radius = radius;
        },
        removeRacers: () => {},
        removeDrone: () => {},
        clearWreckage: () => {},
      } as unknown as SchoolContext;
      const racers: Racers = { rings: [], normals: [], radius: 0 };
      const school = new FlightSchool(null, 0, { name: id, drills: [drill] });
      // the instruction said, then the drill's marks laid
      for (let step = 0; step < 5; step++) school.update(ctx);
      const marks = new Set<string>();
      for (let k = 0; k < count * laps; k++) {
        const mark = school.nextRing!.clone();
        const facing = school.nextNormal!.clone();
        marks.add(mark.toArray().join());
        position.copy(mark).addScaledVector(facing, -50);
        school.update(ctx);
        position.copy(mark).addScaledVector(facing, 50);
        school.update(ctx);
        visit(school, Math.floor(k / count), k, racers);
      }
      // every mark of the course in turn, lap after lap
      expect(marks.size).toBe(count);
    }

    it('keeps every ring of a race solid and marked on the HUD lap after lap, the ones passed too', () => {
      const lapsSeen = new Set<number>();
      flyMarks('stickneyGrand', GRAND_COURSE.length, GRAND_LAPS, (school, lap) => {
        lapsSeen.add(lap);
        expect(school.nextRing, `lap ${lap}`).not.toBeNull();
        expect(school.nextNormal, `lap ${lap}`).not.toBeNull();
        expect(school.ringAfter, `lap ${lap}`).not.toBeNull();
        let rings = 0;
        school.eachRing(() => rings++);
        expect(rings, `lap ${lap}`).toBe(GRAND_COURSE.length);
        expect(school.rings.length, `lap ${lap}`).toBe(GRAND_COURSE.length);
        // a ship at the rim of a ring passed long ago strikes its housings
        const passed = school.rings[0];
        const normal = new THREE.Vector3();
        const across = new THREE.Vector3(-passed.facing.z, 0, passed.facing.x).normalize();
        expect(school.touchesRing(passed.center.clone().addScaledVector(across, RING_RADIUS + 60), SHIP_RADIUS, normal), `lap ${lap}`).toBe(true);
      });
      expect(lapsSeen.size).toBe(GRAND_LAPS);
    });

    it('lays the Flux Tube Race’s marks as pairs of buoys with nothing solid between or around them', () => {
      const normal = new THREE.Vector3();
      flyMarks('fluxTubeRace', FLUX_COURSE.length, FLUX_LAPS, (school) => {
        const mark = school.nextRing!;
        const facing = school.nextNormal!;
        // just outside the opening's rim, where a ring's housing would stand
        const across = new THREE.Vector3(-facing.z, 0, facing.x).normalize();
        expect(school.touchesRing(mark.clone().addScaledVector(across, RING_RADIUS + 60), SHIP_RADIUS, normal)).toBe(false);
        let rings = 0;
        school.eachRing(() => rings++);
        expect(rings).toBe(0);
        expect(school.rings.length).toBe(0);
      });
    });

    it('gives the Host the gate assist between the Flux Tube Race’s buoys as its rivals have it: the same opening, the same push into it', () => {
      const count = FLUX_COURSE.length;
      flyMarks('fluxTubeRace', count, FLUX_LAPS, (school, lap, k, racers) => {
        const next = (k + 1) % count;
        if (k + 1 >= count * FLUX_LAPS) return;
        const host = school.nextOpening;
        // a rival that passed as many marks flies for this one (see BotBrief.raceRival)
        const bot = markOpening(racers.rings[next], racers.normals[next], racers.radius);
        expect(host, `lap ${lap}, mark ${next}`).not.toBeNull();
        expect(host!.center.equals(bot.center)).toBe(true);
        expect(host!.facing.equals(bot.facing)).toBe(true);
        expect(host!.radius).toBe(bot.radius);
        expect(host!.radius).toBe(RING_RADIUS);
        expect(host!.tube).toBe(bot.tube);
        // a flight coming at the mark a second out, its crossing just inside where a buoy stands: pushed into the opening alike
        const across = new THREE.Vector3(-bot.facing.z, 0, bot.facing.x).normalize();
        const push = (through: Opening) => {
          const flight = new FlightModel();
          flight.reset(bot.center.clone().addScaledVector(bot.facing, -3000).addScaledVector(across, RING_RADIUS * 0.95), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), bot.facing));
          flight.velocity.copy(bot.facing).multiplyScalar(3000);
          const out = gateAssist(flight, [], through, SHIP_RADIUS, { ...IDLE });
          return new THREE.Vector3(out.strafeX, out.strafeY, -out.strafeZ).applyQuaternion(flight.orientation);
        };
        const pushed = push(host!);
        expect(pushed.dot(across), `lap ${lap}, mark ${next}`).toBeLessThan(-0.5);
        expect(pushed.distanceTo(push(bot))).toBe(0);
      });
    });
  });
});

describe('Live Target in the Boneyard', () => {
  it('starts on the pad inside its zone, with room to jink round it, the gunners inside too', () => {
    const pad = new THREE.Vector3(...ON_PAD.at);
    // 200 m and more inside the zone's edge
    expect(pad.distanceTo(YARD_MIDDLE)).toBeLessThan(TARGET_ZONE - 4000);
    expect(MISSIONS.find((mission) => mission.id === 'liveTarget')!.start).toBe(ON_PAD);
  });

  /**
   * The tourists' fire on a ship that moves at `velocity` (none: at rest) from the pad, judged
   * frame by frame as the school does: how the attempt ends (the line said, or true for done) and
   * when, and the hits taken.
   */
  function underFire(velocity: THREE.Vector3) {
    const flight = { position: new THREE.Vector3(...ON_PAD.at), velocity: new THREE.Vector3(), angularVelocity: new THREE.Vector3() };
    const said: string[] = [];
    const urged: string[] = [];
    const fines: number[] = [];
    const ctx = {
      me: { flight, radius: SHIP_RADIUS },
      dt: 1 / 60,
      fireAt: (from: THREE.Vector3, through: THREE.Vector3) => raySphere(from, through.clone().sub(from).normalize(), flight.position, SHIP_RADIUS) !== null,
      fine: (coins: number) => void fines.push(coins),
      alarm: () => undefined,
      say: (lines: string[]) => said.push(...lines) > 0,
      urge: (line: string) => urged.push(line) > 0,
    } as unknown as SchoolContext;
    const markers = { zone: () => undefined, zoneEdge: () => undefined } as unknown as Markers;
    const attempt = { seconds: 0, held: 0, next: 0, jinks: 0, lastShot: 0, count: -1, points: [], litAt: -Infinity } as unknown as Attempt;
    liveTarget.enter!(ctx, attempt, markers);
    flight.velocity.copy(velocity);
    let tenth = 0;
    let firstHit = Infinity;
    let big = false;
    for (;;) {
      attempt.seconds += ctx.dt;
      flight.position.addScaledVector(flight.velocity, ctx.dt);
      const verdict = judge(liveTarget, ctx, attempt, markers);
      if (attempt.seconds < 10) tenth = attempt.jinks;
      if (attempt.jinks && firstHit === Infinity) {
        firstHit = attempt.seconds;
        big = liveTarget.bigKeys!(ctx, attempt);
      }
      if (verdict !== null) return { verdict, seconds: attempt.seconds, hits: attempt.jinks, warmUp: tenth, said, urged, fine: fines[fines.length - 1] ?? 0, big };
    }
  }

  it('cannot be lost to hits: a ship that sits still is flown to its end for nothing, the tourists wanting their money back', () => {
    const { verdict, seconds, hits, said, urged, fine, big } = underFire(new THREE.Vector3());
    expect(verdict).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(90);
    expect(hits).toBeGreaterThan(TARGET_HITS);
    expect(fine).toBe(TARGET_PAY);
    expect(said).toEqual([RASK.liveTargetRefund]);
    // the first hit calls the slide, its keys large
    expect(urged).toEqual([CAMPAIGN.slideNow]);
    expect(big).toBe(true);
  });

  it('warms up with one gunner: a ship at rest takes no more than a shot each 1.2 s in the first 10 s', () => {
    const { warmUp } = underFire(new THREE.Vector3());
    expect(warmUp).toBeLessThanOrEqual(Math.ceil(TARGET_WARMUP / 1.2));
  });

  it('takes the pay a hit at a time from a ship that flies straight, never jinking: the sights lead it along its flight', () => {
    // 20 m/s from the pad towards the yard's middle, inside the zone all the while
    const { verdict, hits, fine } = underFire(new THREE.Vector3(-400, 0, 0));
    expect(verdict).toBe(true);
    expect(fine).toBe(targetFine(hits));
    expect(targetFine(TARGET_HITS)).toBe(TARGET_HITS * 5);
    expect(targetFine(TARGET_HITS + 1)).toBe(TARGET_PAY);
  });

  it('asks only for the slide and the turn, the autopilot cruising along the nose', () => {
    expect(liveTarget.keys).toEqual(['slide', 'turn']);
    expect(liveTarget.cruise).toBe(TARGET_CRUISE);
    expect(liveTarget.autopilot).toBe(true);
  });

  it('names its limit in the HUD’s mark, its brief only what it costs and how to fly it, and the line that ends an attempt the hit past it', () => {
    const forty: Record<number, string> = { 40: 'forty' };
    const attempt = { next: 1, held: 0, jinks: 3, seconds: 10 } as unknown as Attempt;
    expect(liveTarget.mark!(null as unknown as SchoolContext, attempt)).toContain(`hits 3/${TARGET_HITS}`);
    expect(RASK.liveTarget).toContain('Every hit costs you five');
    expect(CAMPAIGN.liveTarget).toContain('Slide');
    expect(RASK.liveTargetRefund).toContain(`${forty[TARGET_HITS]}-one hits`);
  });

  it('flies chapter 1’s jobs with the autopilot, which holds the ship against Psyche’s pull: no flying drill there drifts freely', () => {
    expect(PSYCHE_FALL).toBeGreaterThan(0);
    for (const id of ['lamplighter', 'liveTarget', 'canisterSweep', 'firstCut', 'dockingLane']) {
      const flown = MISSIONS.find((mission) => mission.id === id)!.drills.filter((drill) => drill.done !== undefined && drill.autopilot !== undefined);
      expect(flown.length, id).toBeGreaterThan(0);
      for (const drill of flown) expect(drill.autopilot, id).toBe(true);
    }
  });
});

describe('Lamplighter in the Boneyard', () => {
  it('lights the depot’s side first, nearest the pad, and leads the way across round the rows’ ends, never along a row', () => {
    const pad = new THREE.Vector3(...ON_PAD.at);
    // the depot's side (towards +x) first, each beacon of it no farther from the pad than the next
    for (let i = 0; i < LAMP_FAR; i++) expect(LAMPS[i].x).toBeGreaterThan(0);
    for (let i = LAMP_FAR; i < LAMPS.length; i++) expect(LAMPS[i].x).toBeLessThan(0);
    for (let i = 1; i < LAMP_FAR; i++) expect(LAMPS[i].distanceTo(pad)).toBeGreaterThan(LAMPS[i - 1].distanceTo(pad));
    // the way across beyond the last row (row -4, its racks 35 m deep), and on neither side of the yard's racks' ends
    for (const via of LAMP_VIA) expect(Math.abs(via.z)).toBeGreaterThan(4 * 5200 + 350 + 1000);
    expect(LAMP_VIA[0].x).toBeGreaterThan(0);
    expect(LAMP_VIA[1].x).toBeLessThan(0);
  });
});

describe('the Saw Brothers’ music', () => {
  it('stays the claim’s calm while the brothers saw undisturbed and turns to the fight once the pilot comes near or one is down', () => {
    const drill = MISSIONS.find((mission) => mission.id === 'sawBrothers')!.drills.find((d) => d.turn)!;
    const site = new THREE.Vector3(1000, 0, 0);
    const at = (x: number, jumpersDown = 0) => drill.turn!({ me: { flight: { position: new THREE.Vector3(x, 0, 0) } }, jumpersDown } as unknown as SchoolContext, { site, next: 0 } as Attempt);
    expect(at(1000 + 30000)).toBeUndefined();
    expect(at(1000 + 20000)).toBe('fight');
    expect(at(1000 + 30000, 1)).toBe('fight');
  });
});

describe('the Ore Barge out of Occator', () => {
  it('flies a lane clear of the capital: no piece of the place within 150 m of the barge’s middle anywhere on it, inside the arena', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('occator')!.layout);
    const point = new THREE.Vector3();
    for (let k = 0; k <= 100; k++) {
      point.lerpVectors(BARGE_FROM, BARGE_TO, k / 100);
      expect(field.overlap(point, 3000), `at ${k} %`).toBeNull();
      expect(point.length()).toBeLessThan(ARENA_LIMIT);
    }
  });
});

describe('the Ice Run over Valhalla', () => {
  it('flies its convoy on a lane clear of the ground and the listening post, inside the arena, from its start to its end', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('callisto')!.layout);
    const at = new THREE.Vector3();
    for (let seconds = 0; seconds <= 240; seconds += 1) {
      for (let tug = 0; tug < 3; tug++) {
        convoyAt(tug, seconds, at);
        // a tug is some 100 m long: nothing within 75 m of its middle, and room to be dragged off the lane
        expect(field.overlap(at, 1500), `${tug} at ${seconds} s`).toBeNull();
        expect(at.length()).toBeLessThan(ARENA_LIMIT);
      }
    }
  });
});

describe('Dose on Europa', () => {
  it('flies its tanker up the Crack, out of it and away into the belt, clear of the ice and the station, inside the arena', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('europa')!.layout);
    const at = new THREE.Vector3();
    for (let seconds = 0; seconds <= 220; seconds += 0.5) {
      tankerAt(seconds, at);
      // the tanker is some 140 m long: nothing within 60 m of its middle
      expect(field.overlap(at, 1200), `${seconds} s`).toBeNull();
      expect(at.length()).toBeLessThan(ARENA_LIMIT);
    }
  });

  it('doses the clone not at all in the Crack, the more the higher over the ice, the full rate from 300 m on', () => {
    const plain = new THREE.Vector3(30000, -2000, 0);
    expect(doseRate(plain.clone().setY(-10000))).toBe(0);
    expect(doseRate(plain.clone().setY(1000))).toBeGreaterThan(0);
    expect(doseRate(plain.clone().setY(1000))).toBeLessThan(doseRate(plain.clone().setY(4000)));
    expect(doseRate(plain.clone().setY(4000))).toBe(doseRate(plain.clone().setY(20000)));
    // a full dose in four minutes at the full rate
    expect(1 / doseRate(plain.clone().setY(20000))).toBe(240);
  });
});

describe('Blackout on Io', () => {
  it('flies its freighter through the flux tube clear of the plain, the patera and the mesa, inside the arena, the link cut where the lane comes nearest the tube', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('io')!.layout);
    const at = new THREE.Vector3();
    for (let seconds = 0; ; seconds += 0.5) {
      const share = freighterAt(seconds, at);
      // nothing within 70 m of the freighter's middle, its spine level along the lane
      expect(field.overlap(at, 1400), `${seconds} s`).toBeNull();
      expect(at.length()).toBeLessThan(ARENA_LIMIT);
      if (share >= 1) break;
    }
    expect(BLACKOUT_AT).toBeGreaterThan(0.3);
    expect(BLACKOUT_AT).toBeLessThan(0.8);
    // where the link cuts, the static is all but full
    let seconds = 0;
    while (freighterAt(seconds, at) < BLACKOUT_AT) seconds += 0.1;
    expect(fluxStatic(at)).toBeGreaterThan(0.9);
  });
});

describe('the echoes', () => {
  for (const [name, arena, at] of [['the sixth, out past the tug yards', 'ganymede', ECHO_SIX], ['the grey watcher of Jack’s bounty, at the radar’s edge', 'ganymede', JACK_WATCH], ['the second, before Occator’s second cliff', 'occator', ECHO_TWO], ['the third, over the listening post on Callisto', 'callisto', ECHO_THREE], ['the fourth, over the science station in Europa’s Crack', 'europa', ECHO_FOUR], ['the seventh, low over Kraken Mare under Titan’s haze', 'titan', ECHO_SEVEN], ['the eighth, over the crest of Iapetus’s ridge', 'iapetus', ECHO_EIGHT], ['the ninth, at the Derelict’s torn bow', 'derelict', ECHO_NINE], ['the tenth, over the mountains by Pluto’s heart', 'pluto', ECHO_TEN], ['the eleventh, among the parked comets at Granary', 'granary', ECHO_ELEVEN], ['Scout One, among the Feeders’ ice by the hole', 'hole', SCOUT_AT], ['Mercury’s, over the ridge by the sun miners’ camp', 'mercury', ECHO_MERCURY], ['Venus’s, over biodome four in Highball', 'venus', ECHO_VENUS]] as const) {
    it(`${name}: clear of every piece of the place, inside the arena`, () => {
      const field = testField(DETAIL);
      field.generate(arenaById(arena)!.layout);
      expect(field.overlap(at, 800)).toBeNull();
      expect(at.length()).toBeLessThan(ARENA_LIMIT);
    });
  }

  it('Scout One lies moored where the hole’s ice never comes by, all a job long', () => {
    // she is held still while the ice orbits the hole: a piece crossing her mooring would crush her before a Host could act
    const field = testField(DETAIL);
    field.generate(arenaById('hole')!.layout);
    for (let seconds = 0; seconds < 900; seconds += 0.1) {
      field.update(0.1);
      expect(field.overlap(SCOUT_AT, 2000), `${seconds.toFixed(1)} s`).toBeNull();
    }
  });

  it('the third hangs over the listening post, which stands solid on Callisto’s ground', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('callisto')!.layout);
    // a ship flying down onto the post meets its roof long before the ground
    const hit = field.raycast(ECHO_THREE, new THREE.Vector3(0, -1, 0), 10000);
    expect(hit).not.toBeNull();
    expect(ECHO_THREE.y - hit!.distance).toBeGreaterThan(POST_AT.y - POST_HALF.y + 300);
  });
});

describe('the Derelict’s bridge tower', () => {
  it('drifts clear of every piece of the Derelict, inside the arena, its hatches wide enough for a ship and the log on its bridge', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('derelict')!.layout);
    const { boxes } = bridgeTower();
    // every box of it, sampled every 20 m through it, clear of the field's pieces
    const STEP = 400;
    const point = new THREE.Vector3();
    for (const box of boxes) {
      const center = box.center.clone().add(TOWER_AT);
      const steps = box.half.clone().divideScalar(STEP).floor();
      for (let i = -steps.x; i <= steps.x; i++)
        for (let j = -steps.y; j <= steps.y; j++)
          for (let k = -steps.z; k <= steps.z; k++) {
            point.set(i * STEP, j * STEP, k * STEP).add(center);
            expect(field.overlap(point, STEP), `${point.toArray()}`).toBeNull();
          }
      expect(center.length() + box.half.length()).toBeLessThan(ARENA_LIMIT);
    }
    // a hatch passes an interceptor (30 to 37 m long) with room: 60 m a side
    expect(HATCH_HALF * 2 * 0.05).toBeGreaterThanOrEqual(60);
    expect(ECHO_NINE.distanceTo(TOWER_AT.clone().add(LOG))).toBe(0);
  });
});

/** A drill stepped for so many seconds, or until it is done: whether it is. */
const flown = (drill: Drill, ctx: SchoolContext, a: Attempt, markers: Markers) => (seconds: number) => {
  let done = false;
  for (let t = 0; t < seconds && !done; t += 0.1) {
    a.seconds += 0.1;
    done = drill.done(ctx, a, markers);
  }
  return done;
};

describe('A Perfect Match', () => {
  it('is offered once Spare is met, met once, and pays nothing', () => {
    const mission = MISSIONS.find((each) => each.id === 'perfectMatch')!;
    const campaign = freshCampaign();
    expect([sideTrips(campaign).includes(mission), sideJobAt(mission)]).toEqual([false, 'venus']);
    campaign.done.push('helloHost');
    expect(sideTrips(campaign)).toContain(mission);
    const { coins } = campaign;
    complete(campaign, mission);
    expect([campaign.coins, sideTrips(campaign).includes(mission)]).toEqual([coins, false]);
  });
});

describe('Good Night, Ma', () => {
  const mission = MISSIONS.find((each) => each.id === 'goodNightMa')!;
  const alongside = mission.drills.find((drill) => drill.flying)!;

  it('is offered after The Ridge for no coins, once, and leaves her door open for soup', () => {
    const campaign = freshCampaign();
    const offered = () => sideTrips(campaign).includes(mission);
    expect([offered(), sideJobAt(mission), bars(campaign).length]).toEqual([false, 'occator', 0]);
    campaign.done.push('theRidge');
    expect(offered()).toBe(true);
    const coins = campaign.coins;
    complete(campaign, mission);
    expect([campaign.coins, offered(), bars(campaign).map(({ id }) => id), doneJobs(campaign).map(({ id }) => id)]).toEqual([coins, false, ['yelkasTable'], ['theRidge']]);
  });

  it('is done alongside her hatch, held gently: never flown past, never from afar', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('belt')!.layout);
    const set: THREE.Vector3[] = [];
    const markers = { iceTugAt: (_n: number, at: THREE.Vector3) => set.push(at.clone()) } as unknown as Markers;
    const a = { seconds: 0, held: 0, points: [] as THREE.Vector3[] } as unknown as Attempt;
    const me = { alive: true, flight: { position: new THREE.Vector3(...WREN_START.at), velocity: new THREE.Vector3() } };
    const ctx = { dt: 0.1, me, field } as unknown as SchoolContext;
    alongside.enter!(ctx, a, markers);
    expect(field.overlap(set[0], 1500)).toBeNull();
    expect(field.overlap(me.flight.position, 400)).toBeNull();
    const step = flown(alongside, ctx, a, markers);
    expect(step(10)).toBe(false);
    me.flight.position.copy(alongside.waypoint!(ctx, a)!);
    me.flight.velocity.set(400, 0, 0);
    expect(step(10)).toBe(false);
    me.flight.velocity.set(20, 0, 0);
    expect(step(3)).toBe(false);
    expect(alongside.mark instanceof Function && alongside.mark(ctx, a)).toBe('Alongside: hold still');
    expect(step(2)).toBe(true);
  });
});

describe('Automatic Renewal', () => {
  const mission = MISSIONS.find((each) => each.id === 'automaticRenewal')!;
  const round = mission.drills.filter((drill) => drill.flying)[1];

  it('flies him round the station only if the Host took him, and names him written off only if he came along', () => {
    const passed = (...choices: string[]) => {
      const ctx = { chose: (choice: string) => choices.includes(choice) } as unknown as SchoolContext;
      return mission.drills.filter((drill) => !drill.skip?.(ctx)).length;
    };
    expect([passed(), passed('flewHim'), passed('flewHim', 'tookHim')]).toEqual([4, 8, 10]);
  });

  it('comes to the print point in the open, his ship beside the Host’s over every buoy of the round', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('miranda')!.layout);
    const me = { alive: true, flight: { position: new THREE.Vector3(...PRINT_START.at), velocity: new THREE.Vector3(), orientation: new THREE.Quaternion() } };
    const ctx = { dt: 0.1, me, field } as unknown as SchoolContext;
    expect(field.overlap(me.flight.position, 400)).toBeNull();
    const markers = new Markers();
    const a = { seconds: 0, held: 0, next: 0, points: [] as THREE.Vector3[] } as unknown as Attempt;
    round.enter!(ctx, a, markers);
    const step = flown(round, ctx, a, markers);
    expect(step(1)).toBe(false);
    for (let k = 0; k < a.points.length; k++) {
      const [buoy, his] = [round.waypoint!(ctx, a)!, markers.towed()!];
      expect(field.overlap(buoy, 1000)).toBeNull();
      // well outside the station and its wings
      expect(buoy.distanceTo(new THREE.Vector3(...PRINT_START.toward))).toBeGreaterThan(4000);
      me.flight.position.copy(buoy);
      const before = his.position.clone();
      expect(step(0.1)).toBe(k === a.points.length - 1);
      // the hull keeps its place over a buoy, though the props are set out anew
      if (k < a.points.length - 1) expect(markers.towed()!.position.distanceTo(before)).toBeLessThan(1);
    }
    markers.dispose();
  });
});

describe('Kesh’s Cave at Occator', () => {
  const mission = MISSIONS.find((each) => each.id === 'keshsCave')!;
  const bores = () => {
    const [drill] = mission.drills;
    const lit = new Set<number>();
    const thrown: THREE.Vector3[] = [];
    const markers = { clear() {}, borehole: () => 0, chargeBeacon() {}, lightBeacon: (n: number) => lit.add(n), debris: (_at: THREE.Vector3, velocity: THREE.Vector3) => thrown.push(velocity) } as unknown as Markers;
    const blasts: { at: THREE.Vector3; seconds: number }[] = [];
    const urged: string[] = [];
    const a = { seconds: 0, held: 0, kept: [] as number[] } as unknown as Attempt;
    const me = { alive: true, flight: { position: BORE_CLEAR.clone(), velocity: new THREE.Vector3() } };
    const ctx = { dt: 0.1, me, urge: (line: string) => (urged.push(line), true), blast: (at: THREE.Vector3) => blasts.push({ at, seconds: a.seconds }) } as unknown as SchoolContext;
    drill.enter!(ctx, a, markers);
    const step = flown(drill, ctx, a, markers);
    return { drill, a, ctx, me, markers, lit, thrown, blasts, urged, step };
  };

  it('has its holes in the cliff beside the market, each lamp free of the rock and within reach, and room to get clear', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('occator')!.layout);
    for (const lamp of BORES) {
      expect(field.overlap(lamp, 10), `${lamp.toArray()}`).toBeNull();
      // the rock right behind it, and open room for a hull in front
      expect(field.overlap(lamp, 60), `${lamp.toArray()}`).not.toBeNull();
      expect(field.overlap(lamp.clone().lerp(BORE_CLEAR, 700 / lamp.distanceTo(BORE_CLEAR)), 340), `${lamp.toArray()}`).toBeNull();
      expect(lamp.distanceTo(BORE_CLEAR)).toBeGreaterThan(CHARGE_BLAST * 1.5);
    }
    expect(field.overlap(BORE_CLEAR, 1000)).toBeNull();
    expect(BORE_CLEAR.length()).toBeLessThan(ARENA_LIMIT);
  });

  it('is offered for no coins once her need is found out, and meets it', () => {
    const campaign = freshCampaign();
    campaign.done.push('occator');
    const offered = () => sideTrips(campaign).some(({ id }) => id === 'keshsCave');
    expect([offered(), sideJobAt(mission)]).toEqual([false, 'occator']);
    campaign.needs.found.push('kesh');
    expect(offered()).toBe(true);
    const coins = campaign.coins;
    complete(campaign, mission);
    expect([campaign.coins, campaign.needs.met, offered()]).toEqual([coins, ['kesh'], false]);
  });

  it('fills hole after hole, then blows them one by one after the fuse, the rubble flying out of the cliff', () => {
    const { drill, a, ctx, me, lit, thrown, blasts, urged, step } = bores();
    step(5);
    expect(lit.size).toBe(0);
    BORES.forEach((lamp, i) => {
      me.flight.position.copy(lamp);
      expect(drill.waypoint!(ctx, a)).toEqual(lamp);
      step(3);
      expect(lit.has(i)).toBe(true);
    });
    expect(urged).toEqual([CAMPAIGN.boreClear]);
    expect(drill.warn!(ctx, a)).toBe(true);
    expect(drill.waypoint!(ctx, a)).toEqual(BORE_CLEAR);
    expect(blasts).toHaveLength(0);
    expect(step(40)).toBe(true);
    expect(blasts.map(({ at }) => at)).toEqual(BORES);
    for (let i = 1; i < blasts.length; i++) expect(blasts[i].seconds - blasts[i - 1].seconds).toBeCloseTo(0.5, 0);
    expect(thrown.length).toBeGreaterThan(BORES.length);
    const out = BORE_CLEAR.clone().sub(BORES[1]);
    for (const velocity of thrown) expect(velocity.dot(out)).toBeGreaterThan(0);
  });

  it('keeps the holes a lost clone filled, the last to be wired up again', () => {
    const { drill, a, ctx, markers, lit } = bores();
    a.next = 3;
    a.kept = drill.keep!(ctx, a);
    drill.enter!(ctx, a, markers);
    expect([a.next, lit.size]).toEqual([3, 3]);
    a.kept = [BORES.length];
    drill.enter!(ctx, a, markers);
    expect(a.next).toBe(BORES.length - 1);
  });
});

describe('Pest Control at Occator', () => {
  const sector = () => {
    const mission = MISSIONS.find((each) => each.id === 'pestControl')!;
    const drill = mission.drills[1];
    const markers = { strikes: 0, strike: new THREE.Vector3(), iceTugAt: () => undefined, frost: () => new THREE.Sprite() } as unknown as Markers & { strikes: number; strike: THREE.Vector3 };
    const urged: string[] = [];
    const ctx = { dt: 0.1, me: { heat: 0, overheated: false, flight: { position: new THREE.Vector3() } }, urge: (line: string) => (urged.push(line), true), field: null } as unknown as SchoolContext;
    const a = { seconds: 0 } as Attempt;
    drill.enter!(ctx, a, markers);
    const step = flown(drill, ctx, a, markers);
    const shoot = (k: number) => {
      markers.strike.copy(WARREN_AT).add(VALVE_LOCKS[k]);
      markers.strikes++;
    };
    return { mission, drill, markers, ctx, a, step, shoot, urged };
  };

  it('lies on Occator’s terrace clear of every piece of the place, its start clear and in the arena, a Rockborn side job of the place', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('occator')!.layout);
    const { boxes } = warren();
    const point = new THREE.Vector3();
    for (const box of boxes) {
      const center = box.center.clone().add(WARREN_AT);
      expect(field.overlap(center, Math.min(box.half.y, 60)), `${center.toArray()}`).toBeNull();
      for (const x of [-1, 1]) for (const z of [-1, 1]) expect(field.overlap(point.set(x * box.half.x, 0, z * box.half.z).add(center), 10)).toBeNull();
    }
    const { mission } = sector();
    expect(field.overlap(new THREE.Vector3(...mission.start!.at), 1000)).toBeNull();
    expect(WARREN_AT.length()).toBeLessThan(ARENA_LIMIT);
    expect(sideJobAt(mission)).toBe('occator');
  });

  it('holds its air until a lock is shot open, then loses it slowly, the mark showing the pressure; a valve sticks shut again and Nicole says so', () => {
    const { drill, ctx, a, step, shoot, urged, markers } = sector();
    expect(step(30)).toBe(false);
    expect(drill.mark!(ctx, a)).toBe(`Sector ${P0} kPa · valves open 0/${VALVES}`);
    // a beam on the roof beside the locks opens nothing; one on a lock opens its valve
    shoot(0);
    markers.strike.y += 2000;
    step(0.1);
    expect(drill.mark!(ctx, a)).toContain('valves open 0/');
    shoot(0);
    step(0.1);
    expect(drill.mark!(ctx, a)).toContain('valves open 1/');
    step(VALVE_STICK[1]);
    expect(drill.mark!(ctx, a)).toContain('valves open 0/');
    expect(urged).toContain(CAMPAIGN.ventShut);
    // the pressure went as one valve lets it, and holds while all are shut
    const held = drill.mark!(ctx, a);
    step(10);
    expect(drill.mark!(ctx, a)).toBe(held);
  });

  it('kills the rats a minute after the pressure falls under where they faint, all three valves kept open', () => {
    const { step, shoot, drill, ctx, a } = sector();
    let done = false;
    for (let t = 0; t < 600 && !done; t += 5) {
      // the Host keeps the valves open, shooting each lock as it sticks
      for (let k = 0; k < VALVES && !done; k++) {
        shoot(k);
        done = step(0.1);
      }
      done ||= step(5);
      if (!done && t > 80) expect(drill.mark!(ctx, a)).toMatch(/rats \d+ s/);
    }
    expect(done).toBe(true);
    // about 68 s to faint, a minute to die
    expect(a.seconds).toBeGreaterThan(110);
    expect(a.seconds).toBeLessThan(160);
  });
});

describe('Stunt Double for Crisp', () => {
  it('sets the billboard out clear of the tug yards’ ice, inside the arena, its face towards the job’s start', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('ganymede')!.layout);
    const mission = MISSIONS.find((each) => each.id === 'stuntDouble')!;
    const placed: { at: THREE.Vector3; turn: THREE.Quaternion }[] = [];
    const markers = { iceTugAt: (_: number, at: THREE.Vector3, turn: THREE.Quaternion) => void placed.push({ at: at.clone(), turn: turn.clone() }) } as unknown as Markers;
    mission.drills[0].enter!({ field } as unknown as SchoolContext, {} as Attempt, markers);
    const { at, turn } = placed[0];
    expect(field.overlap(at, BILLBOARD_HALF.x)).toBeNull();
    expect(at.length()).toBeLessThan(ARENA_LIMIT);
    const start = new THREE.Vector3(...arenaById('ganymede')!.start!.at);
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(turn).dot(start.sub(at).setY(0).normalize())).toBeGreaterThan(0.99);
    expect(mission.side).toBe('swingShift');
  });
});

/**
 * The words a Host hears (never his own, which he only reads) with nothing to fly (docs/campaign/STORY.md, "One brief, then fly"): drills
 * of words alone in a row (a scene's lines too, its climb out a card without words), and a drill's
 * own lead and line where they are said before it counts (see Drill.flying); the longest run of
 * them within a mission, and across two missions of the story, which runs on from one into the
 * next (the words after the one's last flight and before the next one's first).
 */
const wordsOf = (line?: string) => (line ? line.split(/\s+/).length : 0);
function talkRuns(mission: (typeof MISSIONS)[number]): { head: number; tail: number; worst: number } {
  let head = -1;
  let run = 0;
  let worst = 0;
  for (const drill of mission.drills) {
    const flies = drill.keys.length > 0 && !drill.talk && drill.sceneAfter === undefined;
    if (!flies) {
      if (drill.talk && !drill.own) run += wordsOf(drill.line);
      continue;
    }
    if (!drill.flying) run += wordsOf(drill.lead) + (drill.silent ? 0 : wordsOf(drill.line));
    if (head < 0) head = run;
    worst = Math.max(worst, run);
    run = 0;
  }
  return { head: Math.max(0, head), tail: run, worst: Math.max(worst, run) };
}
/**
 * The longest run of words allowed without flying (a ratchet: lowered as the talk is cut, never
 * raised), each at the worst measured when it was set: the Ridge's echo run into Office Hours'
 * scene in the galley (120); no run in the cockpit alone comes past 61 (Blackout's end).
 */
const TALK_WORDS = 120;
/** The prologue's and chapter 1's: Rask's office after the Docking Lane (52 words, some 25 s of the cast's voices with the climb out); the waking before the first flight 31. */
const PROLOGUE_TALK = 52;

describe('the parts tried at once and the flights in to a job', () => {
  /** A context with a real flight and an empty field, enough for what these drills read and do. */
  function bench() {
    const flight = new FlightModel();
    const me = { flight, torpedoes: 1, overdriveReadyAt: 0, alive: true };
    const ctx = {
      me,
      field: { overlap: () => null, raycast: () => null },
      dodges: 0,
      torpedoesHit: 0,
      drone: null as { alive: boolean; flight: { position: THREE.Vector3 } } | null,
      shaken: 0,
      spawnDrone(position: THREE.Vector3) {
        ctx.drone = { alive: true, flight: { position: position.clone() } };
      },
      readyOverdrive() {},
      shakedown() {
        ctx.shaken++;
      },
      dt: 0.1,
    };
    return { ctx, run: ctx as unknown as SchoolContext, attempt: () => ({ count: 0, litAt: 0, told: false, seconds: 0, points: [] as THREE.Vector3[] }) as unknown as Attempt };
  }
  const first = (id: string, k = 0) => MISSIONS.find((mission) => mission.id === id)!.drills[k];

  it('tries the dodge, the first torpedo and the overdrive once, their keys large: used, a few ratings and on; unused, on all the same after 20 s', () => {
    for (const [id, use] of [
      ['practiceLog', (c: ReturnType<typeof bench>['ctx']) => c.dodges++],
      ['blackout', (c: ReturnType<typeof bench>['ctx']) => c.me.torpedoes--],
      ['theSweep', (c: ReturnType<typeof bench>['ctx']) => (c.me.overdriveReadyAt = 5)],
    ] as const) {
      const drill = first(id);
      const { ctx, run, attempt } = bench();
      const a = attempt();
      drill.enter?.(run, a, null as unknown as Markers);
      expect(drill.bigKeys!(run, a), id).toBe(true);
      expect(drill.flying, id).toBe(true);
      expect(drill.mark!(run, a), id).toContain('20 s');
      if (id === 'blackout') expect(drill.waypoint!(run, a)).not.toBeNull();
      expect(drill.done(run, a, null as unknown as Markers), id).toBe(false);
      use(ctx);
      expect(drill.done(run, a, null as unknown as Markers), id).toBe(true);
      expect(ctx.shaken, id).toBe(1);
      // never tried: on after its time, no ratings
      const idle = bench();
      const b = attempt();
      drill.enter?.(idle.run, b, null as unknown as Markers);
      b.seconds = 21;
      expect(drill.done(idle.run, b, null as unknown as Markers), id).toBe(true);
      expect(idle.ctx.shaken, id).toBe(0);
    }
  });

  it('has the Quiet Man, let go over Europa, close up on the Host’s wing in the Sweep, keep there, burn away and be gone; shot down, he never comes', () => {
    const drill = first('theSweep', 1);
    const fly = (spared: boolean) => {
      const { ctx, run, attempt } = bench();
      const a = Object.assign(attempt(), { site: new THREE.Vector3(), jinks: 0, lastShot: 0 });
      const off: number[] = [];
      const lines: string[] = [];
      let flown: readonly THREE.Vector3[] = [];
      Object.assign(ctx, {
        jumpersDown: 0,
        jumperNear: () => false,
        chose: () => spared,
        say: (said: string[]) => lines.push(...said),
        flock: (at: readonly THREE.Vector3[]) => (flown = at),
      });
      ctx.me.flight.velocity.set(3000, 0, 0);
      for (a.seconds = 0; a.seconds < 40; a.seconds += 0.1) {
        ctx.me.flight.position.x += 300;
        drill.done(run, a, null as unknown as Markers);
        off.push(flown.length ? flown[0].distanceTo(ctx.me.flight.position) : NaN);
      }
      return { off, lines };
    };
    const { off, lines } = fly(true);
    // closed up from 600 m or more to some 130 m off, held there, then farther and farther until he is gone
    expect(off[0]).toBeGreaterThan(12000);
    for (let k = 55; k < 195; k++) expect(off[k]).toBeCloseTo(new THREE.Vector3(1200, 300, 2200).length(), 3);
    for (let k = 1; k < off.length; k++) if (off[k - 1] < 60000) expect(Math.abs(off[k] - off[k - 1])).toBeLessThan(1000);
    expect(off[340]).toBeGreaterThan(40000);
    expect(off[360]).toBeNaN();
    expect(lines).toEqual([CAMPAIGN.sweepQuietMan]);
    const never = fly(false);
    expect(never.off.every(Number.isNaN)).toBe(true);
    expect(never.lines).toEqual([]);
  });

  it('tells chapter 1’s lore at its beats in flight: the link at the second beacon lit, the missing name with the first canister in tow, the restarts with the third', () => {
    const beat = (id: string, line: string, next: number) => MISSIONS.find((mission) => mission.id === id)!.drills.flatMap((drill) => drill.asides ?? []).find((aside) => aside.line === line)!.when!(null as unknown as SchoolContext, { next } as Attempt);
    expect([beat('lamplighter', CAMPAIGN.bootLink, 1), beat('lamplighter', CAMPAIGN.bootLink, 2)]).toEqual([false, true]);
    expect([beat('canisterSweep', CAMPAIGN.bootName, 0), beat('canisterSweep', CAMPAIGN.bootName, 1)]).toEqual([false, true]);
    expect([beat('canisterSweep', CAMPAIGN.bootSorry, 4), beat('canisterSweep', CAMPAIGN.bootSorry, 5)]).toEqual([false, true]);
    // the Stickney Grand's racing line once the first ring is passed
    expect([beat('stickneyGrand', CAMPAIGN.racingLine, 0)]).toEqual([false]);
  });

  it('flies in to a job over its words: to its start buoy or ahead, and alongside Scout One at the Drain, each over only once it is said', () => {
    for (const drill of [first('stickneyGrand'), first('pilotEpisode'), first('theDrain', 3)]) {
      const { run, attempt } = bench();
      const markers = { buoy: () => undefined, clear: () => undefined } as unknown as Markers;
      const a = attempt();
      run.spawnDrone = () => undefined;
      Object.assign(run, { drone: { name: 'Scout One', alive: true, flight: { position: new THREE.Vector3(), velocity: new THREE.Vector3() } } });
      drill.enter?.(run, a, markers);
      expect(drill.talks).toBe(true);
      expect(drill.flying).toBe(true);
      const to = drill.waypoint!(run, a)!;
      expect(to).not.toBeNull();
      expect(drill.mark!(run, a)).toMatch(/\d+ m/);
      run.me.flight.position.copy(to);
      expect(drill.done(run, a, markers)).toBe(true);
    }
  });
});

describe('the story’s fights in turns', () => {
  /** A context that keeps every raider sent (names, skills) and how many of the last turn are down. */
  function arena() {
    const sent: { names: string[]; skills: number[] }[] = [];
    let armed = 0;
    const ctx = {
      jumpersDown: 0,
      rigWear: 0,
      leaderHull: 80,
      me: { heat: 50, overheated: true, flight: { position: new THREE.Vector3() } },
      spawnJumpers(_rock: string | null, _rig: THREE.Vector3, count: number, skill: number | readonly number[], names: readonly string[]) {
        sent.push({ names: names.slice(0, count), skills: Array.from({ length: count }, (_, i) => (Array.isArray(skill) ? (skill[i] ?? skill[skill.length - 1]) : (skill as number))) });
        ctx.jumpersDown = 0;
      },
      removeJumpers() {},
      flock() {},
      announce() {},
      armLeader: () => armed++,
      wingman() {},
      removeWingman() {},
      cutterGear() {},
      claims: () => [{ rock: 'rock', rig: new THREE.Vector3(1, 0, 0) }],
    };
    return { ctx, run: ctx as unknown as SchoolContext, sent, armed: () => armed };
  }
  const drillOf = (id: string, k = 0) => MISSIONS.find((mission) => mission.id === id)!.drills[k];
  /** Flies a fight drill turn by turn, every turn shot down at once; the turns sent and whether it was won. */
  function fight(id: string, k = 0) {
    const { ctx, run, sent, armed } = arena();
    const drill = drillOf(id, k);
    const a = { count: 0, next: 0, jinks: 0, site: new THREE.Vector3(), seconds: 0 } as unknown as Attempt;
    drill.enter!(run, a, null as unknown as Markers);
    const marks: string[] = [];
    let won = false;
    for (let turn = 0; turn < 10 && !won; turn++) {
      won = drill.done(run, a, null as unknown as Markers);
      marks.push(drill.mark!(run, a));
      ctx.jumpersDown = sent[sent.length - 1]?.names.length ?? 0;
    }
    won ||= drill.done(run, a, null as unknown as Markers);
    return { sent, won, marks, armed: armed(), drill };
  }

  it('sends a story bounty’s band a turn at a time, the named target alone and last (Red Ledger alone at once)', () => {
    const pilot = fight('pilotEpisode', 1);
    expect(pilot.sent.map((turn) => turn.names)).toEqual([['Red Ledger']]);
    expect(pilot.won).toBe(true);
    const jack = fight('hollowJack');
    expect(jack.sent.map((turn) => turn.names)).toEqual([['Driftwood'], ['Hollow Jack']]);
    expect(jack.sent[1].skills[0]).toBeGreaterThan(jack.sent[0].skills[0]);
    expect(jack.armed).toBe(1);
    expect(jack.won).toBe(true);
    const final = fight('firstDeath');
    expect(final.sent.map((turn) => turn.names)).toEqual([['Lt. Ames', 'Ens. Kolb'], ['Lt. Hale', 'Ens. Dorn'], ['Perihelion']]);
    expect(final.marks[0]).toBe('Navy fighters down 0/4');
    expect(final.won).toBe(true);
  });
});

describe('the campaign’s talk', () => {
  const story = MISSIONS.filter((mission) => !mission.side && !mission.pit && !mission.open);

  it('flies every job: no mission of words alone on the star map, but a trial’s words before its round', () => {
    const talkOnly = MISSIONS.filter((mission) => !mission.trial && !mission.bar && !mission.open && !mission.drills.some((drill) => drill.keys.length > 0 && !drill.talk && drill.sceneAfter === undefined));
    expect(talkOnly.map((mission) => mission.id)).toEqual([]);
  });

  it('gives every job one brief in flight: each drill flown counts while its words are said', () => {
    const held = MISSIONS.flatMap((mission) => mission.drills.filter((drill) => drill.keys.length > 0 && !drill.talk && drill.sceneAfter === undefined && !drill.flying).map(() => mission.id));
    expect(held).toEqual([]);
  });

  it(`never talks for more than ${TALK_WORDS} words without flying, in a mission or from one into the next of the story; the prologue and chapter 1 not for more than ${PROLOGUE_TALK}`, () => {
    const walls: string[] = [];
    const runs = story.map(talkRuns);
    story.forEach((mission, i) => {
      const chained = i > 0 ? runs[i - 1].tail + runs[i].head : 0;
      const worst = Math.max(runs[i].worst, chained);
      const limit = MISSIONS.indexOf(mission) <= MISSIONS.findIndex((m) => m.id === 'dockingLane') ? PROLOGUE_TALK : TALK_WORDS;
      if (worst > limit) walls.push(`${mission.id}: ${worst} words`);
    });
    expect(walls).toEqual([]);
  });
});

describe('the ending', () => {
  const byId = (id: string) => MISSIONS.find((mission) => mission.id === id)!;
  /** A context with a real flight, a log of what the drills call, enough for the Deal's and the Parade's drills. */
  function bench() {
    const flight = new FlightModel();
    const calls: unknown[][] = [];
    const ctx = {
      me: { flight },
      dt: 0.1,
      flock: (at: THREE.Vector3[], names: readonly string[]) => calls.push(['flock', at.length, ...names]),
      choose: (choice: string) => calls.push(['choose', choice]),
      say: (lines: string[]) => calls.push(['say', ...lines]),
      dim: (module: string | null) => calls.push(['dim', module]),
    };
    const markers = { clear() {}, bargeAt() {}, ring() {}, zone: () => new THREE.Mesh() } as unknown as Markers;
    const attempt = () => ({ seconds: 0, held: 0, site: new THREE.Vector3(), points: [], normals: [], next: 0 }) as unknown as Attempt;
    return { ctx, run: ctx as unknown as SchoolContext, flight, calls, markers, attempt };
  }

  it('signs the deal by flying into the Ministry cruiser’s clamps, or asks for Spare first; the cruiser and its start clear of the hole’s ice all a job long', () => {
    const deal = byId('theDeal');
    expect(deal.fit).toBeDefined();
    const drill = deal.drills[0];
    expect([drill.flying, drill.talks, drill.lead]).toEqual([true, true, QUILL.final]);
    const { run, flight, calls, markers, attempt } = bench();
    const a = attempt();
    flight.position.set(...DEAL_START.at);
    drill.enter!(run, a, markers);
    expect(drill.done(run, a, markers)).toBe(false);
    expect(drill.mark!(run, a)).toMatch(/^Clamps · \d+ m$/);
    // alongside Spare, held in the far clamps, for two seconds: asked for
    const clamp = drill.waypoint!(run, a)!.clone();
    flight.position.copy(clamp).setZ(-clamp.z);
    for (let k = 0; k < 25; k++) drill.done(run, a, markers);
    expect(calls).toContainEqual(['choose', 'askedForSpare']);
    expect(calls).toContainEqual(['say', QUILL.stray]);
    // into the clamps, slowly: they draw the hull in, and it is signed
    flight.position.copy(clamp).setZ(clamp.z + 1000);
    flight.velocity.set(0, 0, -200);
    a.seconds = 10;
    expect(drill.done(run, a, markers)).toBe(false);
    a.seconds = 13;
    expect(drill.done(run, a, markers)).toBe(true);
    expect(flight.position.distanceTo(clamp)).toBeLessThan(1);
    // lit, the clamps show how far they drew the hull in, and leaving lets Spare's hull go
    expect(drill.waypoint!(run, a)).toBeNull();
    expect(drill.mark!(run, a)).toMatch(/^Clamps · \d+ %$/);
    drill.leave!(run);
    expect(calls[calls.length - 1]).toEqual(['flock', 0, 'Spare']);
    expect(drill.fail).toBeUndefined();
    // the cruiser (570 m long, its bow included) where the hole's ice never comes, and the start inside the arena
    const field = testField(DETAIL);
    field.generate(arenaById('hole')!.layout);
    const start = new THREE.Vector3(...DEAL_START.at);
    for (let seconds = 0; seconds < 600; seconds += 0.5) {
      field.update(0.5);
      expect(field.overlap(clamp.clone().setZ(0), 7000), `${seconds} s`).toBeNull();
      expect(field.overlap(start, 2000), `${seconds} s`).toBeNull();
    }
    expect(start.length()).toBeLessThan(ARENA_LIMIT);
  });

  it('flies the parade while the firmware takes Nicole’s aids, ring by ring, her last words with them; every aid back for an attempt begun anew', () => {
    const parade = byId('parade');
    const drill = parade.drills.find((d) => d.line === CAMPAIGN.parade)!;
    expect(drill.flying).toBe(true);
    const { run, flight, calls, markers, attempt } = bench();
    const a = attempt();
    drill.enter!(run, a, markers);
    expect(calls[0]).toEqual(['dim', null]);
    expect(a.track).not.toBeNull();
    // past the fourth ring: the racing line and the radar dark, the threat warnings not yet
    flight.position.x = (a.points[3].x + a.points[4].x) / 2;
    drill.done(run, a, markers);
    expect(a.next).toBe(4);
    const dimmed = calls.filter(([call, module]) => call === 'dim' && module).map(([, module]) => module);
    expect(new Set(dimmed)).toEqual(new Set(['racingLine', 'radar']));
    const said = (line: string, next: number) => drill.asides!.find((aside) => aside.line === line)!.when!(run, { next } as Attempt);
    expect([said(CAMPAIGN.dimRadar, 3), said(CAMPAIGN.dimRadar, 4), said(CAMPAIGN.certification, 8), said(CAMPAIGN.certification, 9)]).toEqual([false, true, false, true]);
    // the certified Nicole after it, then the Host's own eyes on its couch, and back into a clone for the first round
    const after = parade.drills.slice(parade.drills.indexOf(drill) + 1);
    expect(after[0].line).toBe(CAMPAIGN.certified);
    expect(after.map((d) => d.sceneAfter)).toEqual([undefined, 'couch', undefined, 'couch', null]);
    expect(parade.drills[0].sceneAfter).toBe('ballroom');
  });

  it('puts the first round of the Games against the house pilots’ whole roster and Spare, on a podium a Host can miss', () => {
    const round = byId('firstRound');
    expect(round.trial).toEqual({ mode: 'deathmatch', arena: 'rings', podium: 4, house: true });
  });

  it('counts the clone whose link cut in the flux tube as Spare’s, once, and the clones after it one on', () => {
    const campaign = freshCampaign();
    campaign.stamps = 3;
    expect(cloneNumber(campaign)).toBe(FIRST_CLONE + 3);
    byId('blackout').fit!(campaign);
    expect(campaign.spare).toBe(FIRST_CLONE + 3);
    expect(cloneNumber(campaign)).toBe(FIRST_CLONE + 4);
    byId('blackout').fit!(campaign);
    expect(campaign.spare).toBe(FIRST_CLONE + 3);
  });
});

describe('the grey hull that watches, and the later fights’ ends', () => {
  /** A context that answers every call it is not given with nothing, and names each call. */
  function anything(given: Record<string, unknown> = {}) {
    const calls: string[] = [];
    const target: Record<string, unknown> = { jumpersDown: 0, rigWear: 0, leaderHull: 100, leaderDown: false, me: { flight: new FlightModel(), heat: 0, alive: true }, ...given };
    const ctx = new Proxy(target, {
      get: (own, key) =>
        typeof key === 'string' && !(key in own)
          ? () => {
              calls.push(key);
              return key === 'urge' ? true : undefined;
            }
          : own[key as string],
    });
    return { ctx: target, run: ctx as unknown as SchoolContext, calls };
  }
  const markers = new Proxy({}, { get: () => () => new THREE.Mesh() }) as unknown as Markers;
  const attempt = () => ({ count: 0, next: 0, jinks: 0, seconds: 0, held: 0, doneAt: NaN, site: new THREE.Vector3(), points: [], normals: [], kept: [] as number[] }) as unknown as Attempt;
  const firstOf = (id: string) => MISSIONS.find((mission) => mission.id === id)!.drills[0];

  it('brings the real raiders to the Plume Yacht with the grey hull keeping pace, and clears both on leaving', () => {
    const drill = firstOf('plumeYacht');
    const { ctx, run, calls } = anything();
    const a = attempt();
    drill.enter!(run, a, markers);
    a.seconds = 600;
    let done = false;
    for (let k = 0; k < 20 && !done; k++) {
      done = drill.done(run, a, markers);
      ctx.jumpersDown = 100;
    }
    expect(done).toBe(true);
    expect(a.lit).toBe(true);
    expect(calls).toContain('ambush');
    expect(calls).toContain('flock');
    drill.leave!(run);
    expect(calls.slice(-2)).toEqual(['removeJumpers', 'flock']);
  });

  it('lets the watcher go when Jack’s bounty and the Harpoon are left, and gone from the flock once it has left', () => {
    const jack = anything();
    firstOf('hollowJack').leave!(jack.run);
    expect(jack.calls).toContain('flock');
    const harpoon = firstOf('harpoon');
    const { run, calls } = anything();
    const a = attempt();
    harpoon.enter!(run, a, markers);
    a.seconds = 100;
    harpoon.done(run, a, markers);
    expect(calls).toContain('flock');
    harpoon.leave!(run);
    expect(calls[calls.length - 1]).toBe('flock');
  });

  it('lets Blackout’s fifth echo come through the static before the link cuts', () => {
    const drill = MISSIONS.find((mission) => mission.id === 'blackout')!.drills.find((d) => d.lead === HEDDA.blackout)!;
    const { run, calls } = anything();
    const a = attempt();
    drill.enter!(run, a, markers);
    for (let seconds = 0; seconds < 900 && !calls.includes('linkLost'); seconds += 1) {
      a.seconds = seconds;
      drill.done(run, a, markers);
    }
    expect(calls.indexOf('urge')).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf('urge')).toBeLessThan(calls.indexOf('linkLost'));
    // a clone that dies in the white has ended the job as well: the next one's attempt counts at once
    const next = { ...attempt(), kept: drill.keep!(run, a) } as Attempt;
    expect(next.kept).toEqual([1]);
    drill.enter!(run, next, markers);
    expect([drill.done(run, next, markers), drill.done(run, next, markers)]).toEqual([false, true]);
  });

  it('has Spare break off once his hull is worn down, and names the number his clone was printed with', () => {
    const drill = firstOf('helloHost');
    const { ctx, run, calls } = anything({ spareNumber: 0, spare: 0.6 });
    const a = attempt();
    drill.enter!(run, a, markers);
    expect(drill.mark!(run, a)).toBe('Spare · hull 100 %');
    ctx.spareNumber = 35;
    expect(drill.mark!(run, a)).toBe('Spare · clone 0035 · hull 100 %');
    a.doneAt = NaN;
    expect(drill.done(run, a, markers)).toBe(false);
    ctx.leaderHull = 0;
    expect(drill.done(run, a, markers)).toBe(false);
    expect(calls).toContain('standDown');
    a.seconds += 5;
    expect(drill.done(run, a, markers)).toBe(true);
  });
});

describe('a chapter’s opening film', () => {
  it.each([['no voice says them', false], ['a voice says them in a moment', true]])('shows its words long enough to be read where %s, and counts no steps', (_, voiced) => {
    const { name, drills } = OPENINGS.lamplighter!;
    const school = new FlightSchool(null, 0, { name, drills });
    const flight = new FlightModel();
    const shown = new Set<string>();
    const ctx = { now: 100, speaking: false, say: () => voiced, stage: () => {}, setAutopilot: () => {}, linkStatic: () => {}, removeDrone: () => {}, clearWreckage: () => {}, me: { flight, alive: true }, filmOver: false, arena: { id: drills[0].arena } } as unknown as SchoolContext & { now: number };
    let together = 0;
    for (let k = 0; k < 20 * 20.5; k++) {
      ctx.now += 0.05;
      (ctx as { dt?: number }).dt = 0.05;
      school.update(ctx);
      const { step, text } = school.status('keyboard');
      expect(step).toBe(name);
      if (text !== drills[0].line) shown.add(text), together++;
    }
    expect([...shown]).toEqual(drills[0].asides!.map(({ line }) => `The welder: ${line}`));
    // each for as long as it takes to read
    expect(together / 20).toBeGreaterThan(3.5);
  });
});

describe('the late chapters’ fights with a twist', () => {
  type Raid = { rig: THREE.Vector3; name: string; skill: number; hooks: boolean };
  /** A mission's drill (its first, or `step`) flown by hand: the raiders sent, the flock's size, what is said, the markers' cable and barge. */
  function bench(id: string, kept: number[] = [], step = 0) {
    const drill = MISSIONS.find((mission) => mission.id === id)!.drills[step];
    const raids: Raid[] = [];
    const said: string[] = [];
    const state = { silent: true, flock: -1, moved: new THREE.Vector3(), tether: null as THREE.Vector3 | null, removed: 0 };
    const flight = new FlightModel();
    const ctx = {
      now: 0,
      jumpersDown: 0,
      rigWear: 0,
      me: { flight, heat: 0, overheated: false, silent: () => state.silent },
      flock: (positions: readonly THREE.Vector3[]) => void (state.flock = positions.length),
      say: (lines: string[]) => (said.push(...lines), true),
      spawnJumpers: (_rock: null, rig: THREE.Vector3, _count: number, skill: number, names: readonly string[], _hold: number, _guard = false, hooks = false) => {
        raids.push({ rig: rig.clone(), name: names[0], skill, hooks });
        ctx.jumpersDown = 0;
        ctx.rigWear = 0;
      },
      moveJumpers: (to: THREE.Vector3) => void state.moved.copy(to),
      removeJumpers: () => {
        state.removed++;
        ctx.jumpersDown = 0;
        ctx.rigWear = 0;
      },
    };
    const hookedBy: unknown[] = [null];
    const markers = new Proxy({ hookedBy, tether: (_: number, from: THREE.Vector3 | null) => void (state.tether = from) } as Record<string, unknown>, { get: (own, key) => own[key as string] ?? (() => undefined) }) as unknown as Markers;
    const run = ctx as unknown as SchoolContext;
    const a = { count: -1, next: 0, jinks: 0, seconds: 0, lastShot: 0, lit: false, told: false, site: new THREE.Vector3(), points: [], kept } as unknown as Attempt;
    drill.enter!(run, a, markers);
    /** Flies on for `seconds` in steps of a tenth, or until done. */
    const fly = (seconds: number) => {
      for (let k = 0; k < seconds * 10; k++) {
        a.seconds += 0.1;
        if (drill.done(run, a, markers)) return true;
      }
      return false;
    };
    return { drill, raids, said, state, ctx, run, a, hookedBy, flight, fly };
  }
  const berth = new THREE.Vector3(...LAST_START.toward);
  /** The first picket's place `seconds` into the attempt, `off` units outside it. */
  const besidePicket = (seconds: number, off: number) => {
    const at = [new THREE.Vector3()];
    picketsAt(seconds, at);
    return at[0].clone().sub(berth).setLength(at[0].distanceTo(berth) + off).add(berth);
  };

  it('Last Light: silent to Patience’s side the papers are over without a shot, wherever the attempt began', () => {
    const { drill, raids, said, state, run, a, flight, fly } = bench('lastLight');
    expect(flight.position.toArray()).toEqual([...LAST_START.at]);
    expect(state.flock).toBe(3);
    expect(drill.waypoint!(run, a)!.toArray()).toEqual([...LAST_START.toward]);
    expect(fly(5)).toBe(false);
    expect([drill.mark!(run, a), drill.warn!(run, a), drill.turn!(run, a)]).toEqual(['Patience · running silent', false, undefined]);
    expect(drill.keep!(run, a)).toEqual([]);
    flight.position.copy(berth);
    expect(fly(1)).toBe(true);
    expect([raids, said]).toEqual([[], []]);
  });

  it('Last Light: hot, it is warned short of a picket’s sight and seen inside it, silent only within a kilometer', () => {
    const hot = bench('lastLight');
    hot.state.silent = false;
    expect(hot.fly(1)).toBe(false);
    expect(hot.drill.warn!(hot.run, hot.a)).toBe(false);
    hot.flight.position.copy(besidePicket(hot.a.seconds, PICKET_SIGHT + 4000));
    hot.fly(0.1);
    expect(hot.a.lit).toBe(false);
    expect(hot.drill.warn!(hot.run, hot.a)).toBe(true);
    expect(hot.drill.mark!(hot.run, hot.a)).toMatch(/^Patience · running hot · seen in (19|20)\d m$/);
    hot.flight.position.copy(besidePicket(hot.a.seconds, PICKET_SIGHT - 2000));
    hot.fly(0.1);
    expect(hot.a.lit).toBe(true);
    const silent = bench('lastLight');
    silent.flight.position.copy(besidePicket(0, 25000));
    silent.fly(0.1);
    expect(silent.a.lit).toBe(false);
    silent.flight.position.copy(besidePicket(silent.a.seconds, 15000));
    silent.fly(0.1);
    expect(silent.a.lit).toBe(true);
  });

  it('Last Light: seen, the pickets go for Patience in turns, the nearest first from where it flew; all three down wins, too many hits lose', () => {
    const { drill, raids, said, state, ctx, run, a, flight, fly } = bench('lastLight');
    state.silent = false;
    fly(1);
    flight.position.copy(besidePicket(a.seconds, 10000));
    fly(0.1);
    expect(said).toEqual([CAMPAIGN.lastLightSeen]);
    expect(state.flock).toBe(0);
    expect(raids).toHaveLength(1);
    // spawnJumpers sets a lone raider beside and over its target: this one so where the picket flew
    expect(raids[0].rig.clone().add(new THREE.Vector3(12000, 6000, 0)).distanceTo(besidePicket(a.seconds, 0))).toBeLessThan(1);
    expect(raids[0].skill).toBeCloseTo(0.5, 6);
    expect(state.moved.toArray()).toEqual([...LAST_START.toward]);
    expect(drill.turn!(run, a)).toBe('fight');
    ctx.rigWear = 250;
    expect(drill.mark!(run, a)).toBe('Pickets 3/3 · Patience 50 %');
    ctx.jumpersDown = 1;
    expect(fly(1)).toBe(false);
    ctx.jumpersDown = 1;
    expect(drill.keep!(run, a)).toEqual([1, 2]);
    fly(1);
    expect(raids.map((raid) => raid.name)).toEqual(['Warden 1', 'Warden 2', 'Warden 3']);
    ctx.jumpersDown = 1;
    expect(drill.fail!(run, a)).toBeNull();
    ctx.rigWear = 250;
    expect(drill.fail!(run, a)).toBe(CAMPAIGN.lastLightLost);
    expect(fly(1)).toBe(true);
    drill.leave!(run);
    expect(state.flock).toBe(0);
  });

  it('Last Light: a clone lost in the fight is printed near it with the pickets shot down still down; lost with the last of them, the job is won', () => {
    const fought = bench('lastLight', [1, 2]);
    expect(fought.state.flock).toBe(0);
    expect(fought.flight.position.toArray()).not.toEqual([...LAST_START.at]);
    fought.fly(1);
    expect(fought.raids.map((raid) => raid.name)).toEqual(['Warden 3']);
    // the attempt after a death counts only once it was not done (see Attempt.armed): not in its first moment
    const won = bench('lastLight', [1, 3]);
    expect(won.fly(0.1)).toBe(false);
    expect(won.fly(2)).toBe(true);
    expect(won.raids).toEqual([]);
  });

  it('Rung Two: the barge flies for the depot, a cable on it hauls it to the den until its raider is down, and docked it is won', () => {
    const { drill, raids, said, state, ctx, run, a, hookedBy, fly } = bench('rungTwo');
    expect(a.site.toArray()).toEqual(FUEL_FROM.toArray());
    expect(drill.mark!(run, a)).toMatch(/^Barge · depot in \d+ m · scavengers 0\/3$/);
    fly(12);
    expect(raids.map(({ name, skill, hooks }) => ({ name, skill, hooks }))).toEqual([{ name: 'Drift', skill: 0.45, hooks: true }]);
    const free = a.site.distanceTo(DEN_AT);
    const raider = { alive: true, flight: { position: new THREE.Vector3(1, 2, 3) } };
    hookedBy[0] = raider;
    fly(5);
    // 25 m/s towards the den: 2,500 units in five seconds
    expect(free - a.site.distanceTo(DEN_AT)).toBeCloseTo(2500, 0);
    expect(said).toEqual([CAMPAIGN.rungTwoHooked]);
    expect(state.tether).toBe(raider.flight.position);
    expect(state.moved.distanceTo(a.site)).toBe(0);
    expect(drill.warn!(run, a)).toBe(true);
    expect(drill.mark!(run, a)).toMatch(/^Barge towed · their den in \d+ m$/);
    expect(drill.fail!(run, a)).toBeNull();
    // shot down: the barge goes on from where it is, and the next comes further along
    raider.alive = false;
    ctx.jumpersDown = 1;
    const held = a.site.clone();
    fly(0.1);
    expect([hookedBy[0], state.tether, drill.warn!(run, a)]).toEqual([null, null, false]);
    expect(a.site.distanceTo(held)).toBeCloseTo(90, 0);
    expect(drill.keep!(run, a)).toEqual([1, ...a.site.toArray()]);
    expect(drill.waypoint!(run, a)).toBe(a.site);
    expect(fly(300)).toBe(true);
    expect(raids.length).toBeGreaterThan(1);
    drill.leave!(run);
    expect(ctx.jumpersDown).toBe(0);
  });

  it('Rung Two: hauled into the den it is lost; a clone lost leaves the barge where it was, and at the depot already the job is won', () => {
    const lost = bench('rungTwo');
    lost.hookedBy[0] = { alive: true, flight: { position: new THREE.Vector3() } };
    expect(lost.fly(200)).toBe(false);
    expect(lost.drill.fail!(lost.run, lost.a)).toBe(CAMPAIGN.rungTwoLost);
    const on = bench('rungTwo', [2, 0, 100, 200]);
    expect(on.a.site.toArray()).toEqual([0, 100, 200]);
    on.fly(9);
    expect(on.raids).toEqual([]);
    on.fly(40);
    expect(on.raids.map((raid) => raid.name)).toEqual(['Talus']);
    expect(on.raids[0].skill).toBeCloseTo(0.55, 6);
    const depot = arenaById('eris')!.references![0].position;
    const docked = bench('rungTwo', [3, ...depot.toArray()]);
    expect(docked.fly(0.1)).toBe(false);
    expect(docked.fly(2)).toBe(true);
  });

  it.each([
    ['iceRun', 0, 1, 150, 'Salvo'],
    ['dose', 1, 0, 200, 'Driftwood'],
  ] as const)('%s: a clone lost leaves the ships where they had flown to and the raiders down, the next raider after 15 s, and the lane goes on to its end', (id, step, down, flown, next) => {
    // a run from its start: what it keeps is how long its ships have flown
    const start = bench(id, [], step);
    start.fly(12);
    expect(start.drill.keep!(start.run, start.a)[1]).toBeCloseTo(12, 6);
    const there = start.drill.waypoint!(start.run, start.a)!.clone();
    const on = bench(id, [down, flown], step);
    expect(on.drill.waypoint!(on.run, on.a)!.distanceTo(there)).toBeGreaterThan(50000);
    on.fly(14);
    expect(on.raids).toEqual([]);
    on.fly(2);
    expect(on.raids.map((raid) => raid.name)).toEqual([next]);
    // a second clone lost keeps the whole way, both attempts' together
    expect(on.drill.keep!(on.run, on.a)[1]).toBeCloseTo(flown + 16, 6);
    expect(on.fly(120)).toBe(true);
    // lost right at the lane's end: won, but not in the attempt's first moment (see Attempt.armed)
    const home = bench(id, [down, 400], step);
    expect(home.fly(0.5)).toBe(false);
    expect(home.fly(1)).toBe(true);
  });
});
