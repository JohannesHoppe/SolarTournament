import * as THREE from 'three';
import { cos, hypot, log, pow, sin } from '../detmath';
import { quaternionAngleTo } from '../detthree';
import { describe, expect, it } from 'vitest';
import { ARRIVAL, BATTERY_PERIOD, batteryChance, batteryEyes, BATTERY_SLEW, DODGE_MASS, ELEVATION_GUTTER, Fleet, FLEET_SPEED, HANGAR_CEILING, HANGAR_FLOOR, HANGAR_WIDTH, HANGARS, NOVA_EDGE, NOVA_SHATTER, novaShare, PLUME_REACH, ramHits, SINK_SECONDS, TORPEDO_HITS, type Target } from './fleet';
import { Randomizer } from '../random';
import { MASS, massOf } from '../world/bodies';
import { Wrecks } from '../world/wrecks';
import { NOVA_RADIUS, PROBE_RADIUS, Probes } from './items';
import { Bot, evenSkills, NOVA_SIEGE, SIEGE_DISTANCE } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { driftProbes, testField } from '../test/field';
import { battleship } from '../test/round';
import { ARENA_LIMIT } from '../world/arena';
import { arenaById, ARENAS, RING_SHEET, type ArenaProfile } from '../world/arenas';
import { DISTANT_DETAIL } from '../world/rocks';
import { HULL_BOXES } from '../world/shapes';
import { ROUND_SECONDS } from '../music/songs';
import { COMET_SPEED, cometAt, cometEnd, cometStart, headAt, headEnd, HEAD_RADIUS, makeComet, meetObstacle, PIECE_RADIUS, roundComets, runDown, Shower, SHOWER_PIECES } from './comet';
import { RAMMED, type Asteroid, type AsteroidField, type ShovedState } from '../world/asteroids';
import { Human, SEEDS, SPREAD } from '../test/human';
import { SHIP_RADIUS, startFlight, STEP } from '../test/pilot';
import { ramReach, ramShare } from '../net/plausible';
import { altitudeIn } from '../world/air';

const zonesOf = (fleet: Fleet, kind: string) => fleet.zones.flatMap((zone, i) => (zone.kind === kind ? [i] : []));
const breakAll = (fleet: Fleet, zones: number[]) => zones.flatMap((zone) => Array.from({ length: fleet.hitsOf(zone) }, () => fleet.hit(zone)).flat());
const down = new THREE.Vector3(0, -1, 0);

describe("the President's fleet", () => {
  it('aims its batteries as light-speed beams: jinking scatters them, a ship crossing faster than the mount slews gets away, speed itself not', () => {
    const near = 4000;
    // steady flight, however fast: the same chance (speed is not an argument at all)
    const steady = batteryChance(0, 0.1, near);
    expect(steady).toBeGreaterThan(0.3);
    // a ship jinking at half the thrusters (5 g) is a radius off, at all of them two: a quarter the chance
    expect(batteryChance(1000, 0.1, near)).toBeCloseTo(steady, 6);
    expect(batteryChance(2000, 0.1, near)).toBeCloseTo(steady / 4, 6);
    // crossing at 250 m/s within 500 m: the mount cannot follow
    expect(250 / 500).toBeLessThanOrEqual(BATTERY_SLEW);
    expect(batteryChance(0, 250 / 400, near)).toBe(0);
    // farther off, the pointing jitter halves it at the edge of its range
    expect(batteryChance(0, 0.1, 30000)).toBeCloseTo(steady * 0.5 / (1 - 0.5 * near / 30000), 6);
  });

  it('takes hits on a part its hull rams a piece into, by the energy the armor takes; a light touch costs nothing', () => {
    // a chunk of ice of 20 m (3.8 million kg) met at its cruising 30 m/s: some 1.6 GJ, 38 hits
    const ice = (4 / 3) * Math.PI * 1000 * 900;
    expect(ramHits(ice, 30 / 0.05)).toBe(38);
    // a 2 m piece at the same speed, or the chunk barely moving: nothing
    expect(ramHits((4 / 3) * Math.PI * 900, 30 / 0.05)).toBe(0);
    expect(ramHits(ice, 1 / 0.05)).toBe(0);
  });

  it('heats its parts in a burning sun as a fighter: a sunlit battery falls silent and burns, one in the hull\'s shade cools and fires again', () => {
    const fleet = new Fleet(7, testField());
    fleet.arrivesAt = 0;
    const batteries = zonesOf(fleet, 'battery');
    // the Corona's sun straight above the deck: the batteries on it in its light
    const sun = new THREE.Vector3(0, 1, 0);
    fleet.setSun(4.2e6, sun);
    let clock = 0;
    let shots = 0;
    const run = (seconds: number) => {
      for (const end = clock + seconds; clock < end; clock += 0.05) {
        fleet.lead(0.05, clock, []);
        for (const { zone } of fleet.firing(clock)) {
          fleet.shotHeat(zone);
          shots++;
        }
      }
    };
    run(30);
    const lit = batteries.filter((zone) => fleet.sunlit[zone]);
    expect(lit.length).toBeGreaterThan(0);
    for (const zone of lit) expect(fleet.overheated[zone]).toBe(true);
    // full in the sun, the parts burn into hits
    expect(fleet.burns.length).toBeGreaterThan(0);
    fleet.burns.length = 0;
    // silent: a sunlit battery lets its turns go by
    shots = 0;
    const held = fleet.held;
    run(10);
    expect(fleet.held - held).toBeGreaterThan(0);
    // the sun beneath the hull: the deck in its shade, the batteries cool and fire again
    sun.set(0, -1, 0);
    run(20);
    for (const zone of lit) {
      expect(fleet.sunlit[zone]).toBe(false);
      expect(fleet.overheated[zone]).toBe(false);
    }
    shots = 0;
    run(10);
    expect(shots).toBeGreaterThan(0);
    // the other browsers take the heat from the lead's state
    const other = new Fleet(7);
    fleet.overheated[lit[0]] = true;
    other.follow(JSON.parse(JSON.stringify(fleet.toState())));
    expect(other.overheated[lit[0]]).toBe(true);
    expect(other.heat).toEqual(fleet.heat.map(Math.round));
  });

  it('stays cool where the sun is weak: its batteries fire on in the Rings of Saturn', () => {
    const fleet = new Fleet(7, testField());
    fleet.arrivesAt = 0;
    fleet.setSun(15, new THREE.Vector3(0, 1, 0));
    for (let clock = 0; clock < 60; clock += 0.05) {
      fleet.lead(0.05, clock, []);
      for (const { zone } of fleet.firing(clock)) fleet.shotHeat(zone);
    }
    expect(fleet.overheated.some(Boolean)).toBe(false);
    expect(fleet.held).toBe(0);
  });

  it('takes a beam on its armor, its batteries, and its reactor only once the dome is open', () => {
    const fleet = battleship();
    const reactor = zonesOf(fleet, 'reactor')[0];
    const above = fleet.zones[reactor].at.clone().setY(20000);
    expect(fleet.raycast(above, down, 40000, 1)?.zone).toBe(-1);
    const battery = zonesOf(fleet, 'battery')[0];
    expect(fleet.raycast(fleet.zones[battery].at.clone().setY(20000), down, 40000, 1)?.zone).toBe(battery);
    // a battery that is broken lets the beam through to the armor below it
    breakAll(fleet, [battery]);
    expect(fleet.raycast(fleet.zones[battery].at.clone().setY(20000), down, 40000, 1)?.zone).toBe(-1);
    breakAll(fleet, zonesOf(fleet, 'battery'));
    expect(fleet.phase).toBe(3);
    expect(fleet.raycast(above, down, 40000, 1)?.zone).toBe(reactor);
    // far beside it, nothing
    expect(fleet.raycast(new THREE.Vector3(30000, 20000, 0), down, 40000, 1)).toBeNull();
  });

  it('turns to its plume at half its batteries, and goes down with its reactor, once a round', () => {
    const fleet = battleship();
    const batteries = zonesOf(fleet, 'battery');
    breakAll(fleet, batteries.slice(0, batteries.length / 2));
    expect(fleet.phase).toBe(2);
    breakAll(fleet, batteries);
    // hits on the sealed reactor count nothing until the dome is open
    const reactor = zonesOf(fleet, 'reactor')[0];
    const sunk = breakAll(fleet, [reactor]).filter((e) => e.kind === 'sunk');
    expect(sunk).toHaveLength(1);
    // it burns with its reactor critical, then it is over: no next one, and no more hits count
    expect(fleet.present(1)).toBe(false);
    expect(fleet.sunk(SINK_SECONDS / 2)).toBe(false);
    expect(fleet.sunk(SINK_SECONDS + 0.1)).toBe(true);
    expect(fleet.present(1000)).toBe(false);
    expect(fleet.hit(batteries[0])).toEqual([]);
    expect(fleet.counted(zonesOf(fleet, 'drive')[0], TORPEDO_HITS)).toBe(0);
  });

  it('fires each battery once a period, at the same moments everywhere', () => {
    const fleet = battleship();
    let shots = 0;
    for (let clock = 0; clock <= BATTERY_PERIOD * 10; clock += 1 / 60) shots += fleet.firing(clock).length;
    expect(shots).toBeGreaterThanOrEqual(zonesOf(fleet, 'battery').length * 9);
    expect(shots).toBeLessThanOrEqual(zonesOf(fleet, 'battery').length * 11);
  });

  it('lets every battery find a ship in the open on the side it faces, its own turret and barrels in the way of nothing, and none behind the hull', () => {
    const fleet = battleship();
    const field = testField();
    field.obstacle = fleet;
    const batteries = zonesOf(fleet, 'battery');
    expect(batteries.length).toBeGreaterThan(0);
    for (const zone of batteries) {
      const at = fleet.zoneAt(zone);
      const face = fleet.zones[zone].face;
      // 250 m out where it faces, and 250 m before its barrels, low over its mount
      expect(fleet.sees(zone, at.clone().addScaledVector(face, 5000), field)).toBe(true);
      expect(fleet.sees(zone, at.clone().add(new THREE.Vector3(0, Math.sign(at.y) * 600, -5000)), field)).toBe(true);
      // across the hull from where it stands, the armor hides the ship
      expect(fleet.sees(zone, new THREE.Vector3(0, -Math.sign(at.y) * 30000, at.z), field)).toBe(false);
    }
    field.obstacle = null;
  });

  it('hides what is behind its hull and sets off a torpedo that touches it', () => {
    const fleet = battleship();
    const across = new THREE.Vector3(1, 0, 0);
    expect(fleet.ray(new THREE.Vector3(-20000, 0, 0), across, 40000)).not.toBeNull();
    // a ray that stops short of it, or passes above it, sees past
    expect(fleet.ray(new THREE.Vector3(-20000, 0, 0), across, 10000)).toBeNull();
    expect(fleet.ray(new THREE.Vector3(-20000, 5000, 0), across, 40000)).toBeNull();
    expect(fleet.touches(new THREE.Vector3(0, 900, 0), 120)).toBe(true);
    expect(fleet.touches(new THREE.Vector3(0, 3000, 0), 120)).toBe(false);
    // gone up, it is gone from the field
    breakAll(fleet, zonesOf(fleet, 'battery'));
    breakAll(fleet, zonesOf(fleet, 'reactor'));
    fleet.update(SINK_SECONDS + 100, 0);
    expect(fleet.ray(new THREE.Vector3(-20000, 0, 0), across, 40000)).toBeNull();
  });

  it('counts a torpedo as TORPEDO_HITS hits on every open part it goes off near, and lets one lock on them', () => {
    const fleet = battleship();
    const battery = zonesOf(fleet, 'battery')[0];
    const reactor = zonesOf(fleet, 'reactor')[0];
    expect(fleet.beacons[battery].alive).toBe(true);
    expect(fleet.beacons[battery].flight.position.distanceTo(fleet.zoneAt(battery))).toBeLessThan(1);
    // the sealed reactor is no target
    expect(fleet.beacons[reactor].alive).toBe(false);
    const at = fleet.zoneAt(battery).add(new THREE.Vector3(0, 400, 0));
    for (const zone of fleet.blast(at)) fleet.hit(zone, TORPEDO_HITS);
    expect(fleet.blast(at)).toEqual([battery]);
    expect(fleet.hits[battery]).toBe(TORPEDO_HITS);
    // more hits than a part has left break it and count no further: only those left are counted (and scored)
    expect(fleet.counted(battery, fleet.hitsOf(battery))).toBe(fleet.hitsOf(battery) - TORPEDO_HITS);
    fleet.hit(battery, fleet.hitsOf(battery));
    expect(fleet.counted(battery, TORPEDO_HITS)).toBe(0);
    expect(fleet.hits[battery]).toBe(fleet.hitsOf(battery));
    expect(fleet.beacons[battery].alive).toBe(false);
  });

  it('takes a nova core on every open part it reaches: those close by broken outright, the farther the fewer hits, more than a torpedo within its reach', () => {
    const fleet = battleship();
    const batteries = zonesOf(fleet, 'battery');
    const reactor = zonesOf(fleet, 'reactor')[0];
    const battery = batteries[0];
    // the share by the distance from a part's surface: whole within 200 m, a third at 800 m, none beyond
    expect(novaShare(0)).toBe(1);
    expect(novaShare(NOVA_SHATTER)).toBe(1);
    expect(novaShare(NOVA_RADIUS)).toBeCloseTo(NOVA_EDGE);
    expect(novaShare(NOVA_RADIUS + 1)).toBe(0);
    expect(novaShare((NOVA_SHATTER + NOVA_RADIUS) / 2)).toBeGreaterThan(NOVA_EDGE);
    // anywhere within its reach a nova takes more of a part than a torpedo, and of a battery at
    // its edge two torpedoes' worth
    for (const zone of [battery, zonesOf(fleet, 'drive')[0], reactor]) expect(fleet.novaHit(zone, fleet.zones[zone].radius + NOVA_RADIUS)).toBeGreaterThan(TORPEDO_HITS);
    expect(fleet.novaHit(battery, fleet.zones[battery].radius + NOVA_RADIUS)).toBeGreaterThanOrEqual(2 * TORPEDO_HITS);
    // set off 100 m above a battery: that battery breaks outright, the sealed reactor takes nothing
    const above = fleet.zoneAt(battery).add(new THREE.Vector3(0, 2000, 0));
    const hits = fleet.novaHits(above);
    expect(hits.find((h) => h.zone === battery)?.count).toBe(fleet.hitsOf(battery));
    expect(hits.some((h) => h.zone === reactor)).toBe(false);
    // the parts farther away take fewer hits, and none beyond its reach
    for (const { zone, count } of hits) {
      const distance = fleet.zoneAt(zone).distanceTo(above);
      expect(distance).toBeLessThan(NOVA_RADIUS + fleet.zones[zone].radius);
      expect(count).toBe(Math.min(fleet.novaHit(zone, distance), fleet.hitsOf(zone)));
    }
    expect(fleet.novaHits(fleet.zoneAt(battery).add(new THREE.Vector3(0, NOVA_RADIUS * 2, 0)))).toEqual([]);
    expect(fleet.novaDamage(above)).toBe(hits.reduce((sum, h) => sum + h.count, 0));
    // where a bot attacking a battery holds, from wherever it came, a core is worth setting off
    for (const zone of batteries) {
      for (const from of [new THREE.Vector3(60000, 0, 0), new THREE.Vector3(-60000, 20000, 0), new THREE.Vector3(0, -60000, 30000), new THREE.Vector3(0, 0, -60000)]) {
        expect(fleet.novaDamage(fleet.siegeFrom(zone, from, SIEGE_DISTANCE, new THREE.Vector3()))).toBeGreaterThanOrEqual(NOVA_SIEGE);
      }
    }
    for (const { zone, count } of hits) fleet.hit(zone, count);
    expect(fleet.broken(battery)).toBe(true);
    // a part half broken takes only what it has left, and the same core again counts nothing on it
    expect(fleet.novaHits(above).some((h) => h.zone === battery)).toBe(false);
    for (const { zone, count } of fleet.novaHits(above)) expect(count).toBeLessThanOrEqual(fleet.hitsOf(zone) - fleet.hits[zone]);
    // once the dome is open, a core over the reactor breaks it and sends the battleship down
    breakAll(fleet, batteries);
    const overReactor = fleet.zoneAt(reactor).add(new THREE.Vector3(0, 3000, 0));
    const onReactor = fleet.novaHits(overReactor).find((h) => h.zone === reactor);
    expect(onReactor?.count).toBe(fleet.hitsOf(reactor));
    expect(fleet.hit(reactor, onReactor!.count).some((e) => e.kind === 'sunk')).toBe(true);
  });

  it('shows each part on the side it faces, where a ship attacking it holds, from wherever it comes', () => {
    const fleet = battleship();
    const field = testField();
    const reactor = zonesOf(fleet, 'reactor')[0];
    const keel = new THREE.Vector3(0, -30000, 0);
    // under the keel the reactor on deck is hidden by the hull, and so is a battery on deck
    breakAll(fleet, zonesOf(fleet, 'battery').filter((zone) => fleet.zones[zone].at.y < 0));
    const deck = zonesOf(fleet, 'battery').find((zone) => fleet.zones[zone].at.y > 0)!;
    expect(fleet.inSight(deck, keel, field)).toBe(false);
    const hold = new THREE.Vector3();
    for (const from of [keel, new THREE.Vector3(30000, 0, 0), new THREE.Vector3(0, 30000, 0), new THREE.Vector3(0, 0, 30000), new THREE.Vector3(0, 0, -30000)]) {
      fleet.siegeFrom(deck, from, SIEGE_DISTANCE, hold);
      expect(hold.distanceTo(fleet.zoneAt(deck))).toBeCloseTo(SIEGE_DISTANCE, 0);
      expect(fleet.inSight(deck, hold, field)).toBe(true);
    }
    breakAll(fleet, zonesOf(fleet, 'battery'));
    expect(fleet.inSight(reactor, keel, field)).toBe(false);
    for (const zone of [reactor, ...zonesOf(fleet, 'drive')]) {
      for (const from of [keel, new THREE.Vector3(-30000, 0, 0), new THREE.Vector3(0, 0, -30000)]) {
        fleet.siegeFrom(zone, from, SIEGE_DISTANCE, hold);
        expect(fleet.inSight(zone, hold, field)).toBe(true);
      }
    }
    // the keel's batteries show themselves below it
    const fresh = battleship();
    for (const zone of zonesOf(fresh, 'battery').filter((zone) => fresh.zones[zone].at.y < 0)) {
      fresh.siegeFrom(zone, new THREE.Vector3(0, 30000, 0), SIEGE_DISTANCE, hold);
      expect(hold.y).toBeLessThan(fresh.zones[zone].at.y);
      expect(fresh.inSight(zone, hold, field)).toBe(true);
    }
  });

  it('pushes a ship out of its hull', () => {
    const fleet = battleship();
    const center = new THREE.Vector3(0, 700, -1000);
    const normal = fleet.resolve(center, 300, 1)!;
    expect(normal.y).toBeCloseTo(1);
    expect(center.y).toBeGreaterThan(800 + 300);
  });

  it("collides at its batteries' turrets and barrels, its drives' bells and its bared reactor, and takes a beam or a torpedo there as on the part", () => {
    const fleet = battleship();
    const battery = zonesOf(fleet, 'battery')[0];
    // the muzzles, 85 m before the battery's mount, beyond its sphere
    const muzzle = fleet.zones[battery].at.clone().add(new THREE.Vector3(0, 0, -1750));
    expect(muzzle.distanceTo(fleet.zones[battery].at)).toBeGreaterThan(fleet.zones[battery].radius);
    expect(fleet.touches(muzzle, 50)).toBe(true);
    const ship = muzzle.clone().add(new THREE.Vector3(0, 200, 0));
    expect(fleet.resolve(ship, SHIP_RADIUS, 1)!.y).toBeCloseTo(1);
    expect(fleet.raycast(muzzle.clone().setY(20000), down, 40000, 1)?.zone).toBe(battery);
    expect(fleet.blast(muzzle.clone().add(new THREE.Vector3(0, 300, 0)))).toContain(battery);
    // broken, it is gone, and a beam goes through to whatever lies below
    breakAll(fleet, [battery]);
    expect(fleet.touches(muzzle, 50)).toBe(false);
    expect(fleet.raycast(muzzle.clone().setY(20000), down, 40000, 1)?.zone ?? -1).not.toBe(battery);
    // the drive's bell astern of the hull, burnt out or not
    const drive = zonesOf(fleet, 'drive')[0];
    const bell = fleet.zones[drive].at.clone().setZ(11600);
    expect(fleet.touches(bell, 10)).toBe(true);
    const behind = bell.clone().setZ(12000);
    expect(fleet.resolve(behind, SHIP_RADIUS, 1)!.z).toBeCloseTo(1);
    const astern = new THREE.Vector3(0, 0, -1);
    expect(fleet.raycast(bell.clone().setZ(30000), astern, 40000, 1)?.zone).toBe(drive);
    breakAll(fleet, [drive]);
    expect(fleet.touches(bell, 10)).toBe(true);
    expect(fleet.raycast(bell.clone().setZ(30000), astern, 40000, 1)?.zone).toBe(-1);
    // the reactor's core where it bulges out of the deck, once the dome is open
    const reactor = zonesOf(fleet, 'reactor')[0];
    const core = fleet.zones[reactor].at.clone().add(new THREE.Vector3(0, 500, 0));
    breakAll(fleet, zonesOf(fleet, 'battery'));
    expect(fleet.phase).toBe(3);
    expect(fleet.touches(core, 10)).toBe(true);
    expect(fleet.touches(core.clone().setY(core.y + 300), 10)).toBe(false);
  });

  it("breaks a comet's head that runs into it, and stops each piece of its shower where it meets the hull", () => {
    const fleet = battleship();
    // a comet along x through the center at field time 100: into the battleship's flank
    const comet = makeComet(100, new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 5);
    const shower = new Shower(comet);
    const head = new THREE.Vector3();
    const piece = new THREE.Vector3();
    const step = 1 / 60;
    let stopped = 0;
    for (let time = cometStart(comet); time < cometEnd(comet); time += step) {
      fleet.update(time, 0);
      meetObstacle(comet, shower, fleet, time, step, () => stopped++);
      if (time < headEnd(comet)) expect(fleet.touches(headAt(comet, time, head), HEAD_RADIUS), `${time}`).toBe(false);
      for (let i = 0; i < SHOWER_PIECES; i++) if (!shower.gone(i, time)) expect(fleet.touches(shower.pieceAt(i, time, piece), PIECE_RADIUS), `piece ${i} at ${time}`).toBe(false);
    }
    // it broke on the flank, coming from -x
    expect(comet.broken).toBeLessThan(100);
    expect(headAt(comet, comet.broken, head).x).toBeLessThan(0);
    expect(headAt(comet, comet.broken, head).x).toBeGreaterThan(-6000 - HEAD_RADIUS - COMET_SPEED * step * 2);
    // the swarm behind the hull is stopped where the hull stands in its way, and flies on around it
    expect(stopped).toBeGreaterThan(SHOWER_PIECES / 10);
    expect(stopped).toBeLessThan(SHOWER_PIECES);
    // a whole comet's flight past the hull: a few seconds on a busy machine
  });

  it("leaves the head whole on a browser that follows the lead's battleship, its shower bursting all the same", () => {
    const fleet = battleship();
    const comet = makeComet(100, new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 5);
    const shower = new Shower(comet);
    const step = 1 / 60;
    let stopped = 0;
    for (let time = cometStart(comet); time < cometEnd(comet); time += step) {
      fleet.update(time, 0);
      expect(meetObstacle(comet, shower, fleet, time, step, () => stopped++, false)).toBe(false);
    }
    expect(comet.broken).toBe(Infinity);
    expect(stopped).toBeGreaterThan(0);
  });

  it('stays solid while it sinks, for ships as for rays and torpedoes, and is gone once it went up', () => {
    const fleet = battleship();
    breakAll(fleet, zonesOf(fleet, 'battery'));
    breakAll(fleet, zonesOf(fleet, 'reactor'));
    const sinking = SINK_SECONDS / 2;
    fleet.update(sinking, 0);
    expect(fleet.present(sinking)).toBe(false);
    expect(fleet.touches(new THREE.Vector3(0, 900, 0), 120)).toBe(true);
    expect(fleet.resolve(new THREE.Vector3(0, 700, 0), 300, sinking)).not.toBeNull();
    // a beam stops on its armor, and no part takes it any more
    const across = new THREE.Vector3(1, 0, 0);
    expect(fleet.raycast(new THREE.Vector3(-20000, 0, 0), across, 40000, sinking)?.zone).toBe(-1);
    const battery = fleet.zones[zonesOf(fleet, 'battery')[0]].at;
    expect(fleet.raycast(battery.clone().setY(20000), down, 40000, sinking)?.zone).toBe(-1);
    const gone = SINK_SECONDS + 100;
    fleet.update(gone, 0);
    expect(fleet.touches(new THREE.Vector3(0, 900, 0), 120)).toBe(false);
    expect(fleet.resolve(new THREE.Vector3(0, 700, 0), 300, gone)).toBeNull();
    expect(fleet.raycast(new THREE.Vector3(-20000, 0, 0), across, 40000, gone)).toBeNull();
  });

  it('turns its stern on the nearest pilot in its second phase and burns it', () => {
    const fleet = battleship();
    const batteries = zonesOf(fleet, 'battery');
    breakAll(fleet, batteries.slice(0, batteries.length / 2));
    const pilot: Target = { id: 'p:a', alive: true, flight: { position: new THREE.Vector3(15000, 0, 0) } };
    for (let t = 0; t < 30; t += 0.1) fleet.lead(0.1, 1 + t, [pilot]);
    expect(fleet.target).toBe('p:a');
    expect(fleet.burning).toBe(true);
    expect(fleet.plumeAt(pilot.flight.position, 300)).toBeGreaterThan(0);
    // beyond the plume's reach it burns nothing
    expect(fleet.plumeAt(pilot.flight.position.clone().setLength(PLUME_REACH * 2), 300)).toBe(0);
    // a bot in it flies away from its axis, out to the side
    const axis = fleet.plumeNear(pilot.flight.position, 2300, new THREE.Vector3())!;
    expect(axis.distanceTo(pilot.flight.position)).toBeLessThan(2300 + 1400 + PLUME_REACH * 0.12);
    expect(fleet.plumeNear(new THREE.Vector3(15000, 0, 20000), 2300, new THREE.Vector3())).toBeNull();
  });

  it('is followed by the other browsers as the lead flies it', () => {
    const lead = battleship();
    const other = new Fleet(7);
    expect(other.present(ARRIVAL - 1)).toBe(false);
    const battery = zonesOf(lead, 'battery')[0];
    other.follow(JSON.parse(JSON.stringify(lead.toState())));
    breakAll(lead, [battery]);
    let events = other.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(other.broken(battery)).toBe(true);
    expect(events.map((e) => e.kind)).toEqual(['broken']);
    expect(other.position.distanceTo(lead.position)).toBeLessThan(1);
    breakAll(lead, zonesOf(lead, 'battery'));
    breakAll(lead, zonesOf(lead, 'reactor'));
    events = other.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(events.map((e) => e.kind)).toContain('sunk');
    expect(other.down).toBe(true);
    // the hits that sank it, heard first in the lead's state, break the parts there too
    for (const zone of [...zonesOf(lead, 'battery'), ...zonesOf(lead, 'reactor')]) expect(other.broken(zone)).toBe(true);
    expect(events.filter((e) => e.kind === 'broken')).toHaveLength(zonesOf(lead, 'battery').length - 1 + zonesOf(lead, 'reactor').length);
    // a browser that comes after it went down sees it gone, with no blast to set off
    const late = new Fleet(7);
    expect(late.follow(JSON.parse(JSON.stringify(lead.toState())))).toEqual([]);
    expect(late.down).toBe(true);
  });

  it("gives a part's break to one ship: the lead's by the order its hits came in, the others' by the lead's word", () => {
    const lead = battleship();
    const other = battleship();
    const battery = zonesOf(lead, 'battery')[0];
    const last = lead.hitsOf(battery) - 2;
    lead.hit(battery, last, 'p:a');
    other.hit(battery, last, 'p:a');
    // two Hosts' hits at its last, in the other order on each browser
    lead.hit(battery, 1, 'p:a');
    lead.hit(battery, 1, 'p:b');
    other.hit(battery, 1, 'p:b');
    other.hit(battery, 1, 'p:a');
    expect(lead.settle(true)).toEqual([{ zone: battery, by: 'p:b' }]);
    expect(lead.settle(true)).toEqual([]);
    // the other browser's own count decides nothing: it waits for the lead's word
    expect(other.settle(false)).toEqual([]);
    other.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(other.settle(false)).toEqual([{ zone: battery, by: 'p:b' }]);
    expect(other.settle(false)).toEqual([]);
    // a part the sun broke goes to nobody
    const drive = zonesOf(lead, 'drive')[0];
    lead.hit(drive, lead.hitsOf(drive));
    expect(lead.settle(true)).toEqual([]);
  });

  it('never pays a part again to a browser that starts over in the round, only those broken after', () => {
    const lead = battleship();
    const [first, second] = zonesOf(lead, 'battery');
    lead.hit(first, lead.hitsOf(first), 'p:a');
    const again = battleship();
    again.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(again.broken(first)).toBe(true);
    expect(again.settle(false)).toEqual([]);
    lead.hit(second, lead.hitsOf(second), 'p:a');
    again.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(again.settle(false)).toEqual([{ zone: second, by: 'p:a' }]);
  });

  it('shows a browser that comes into the fight no blast of the parts broken before', () => {
    const lead = battleship();
    breakAll(lead, zonesOf(lead, 'battery').slice(0, 2));
    const late = battleship();
    expect(late.follow(JSON.parse(JSON.stringify(lead.toState())))).toEqual([]);
    expect(zonesOf(late, 'battery').filter((zone) => late.broken(zone))).toHaveLength(2);
  });

  it("takes the lead's lower count of a part's hits once none was counted here for two seconds", () => {
    const lead = battleship();
    const other = battleship();
    const [battery] = zonesOf(lead, 'battery');
    const follow = () => other.follow(JSON.parse(JSON.stringify(lead.toState())));
    lead.firing(40);
    other.firing(40);
    follow();
    // a hit the lead never took breaks the part here alone
    other.hit(battery, other.hitsOf(battery), 'p:a');
    other.firing(41);
    follow();
    expect(other.broken(battery)).toBe(true);
    other.firing(42.5);
    follow();
    expect(other.broken(battery)).toBe(false);
  });

  it("goes up where and when the lead's went down on every browser, one that sank it first as well", () => {
    const lead = battleship();
    const other = battleship();
    // the other browser counts the last hit first, a little earlier and elsewhere
    other.firing(40.25);
    other.position.set(300, -20, 7);
    breakAll(other, zonesOf(other, 'battery'));
    breakAll(other, zonesOf(other, 'reactor'));
    lead.firing(40.4567);
    lead.position.set(12.4, 0.6, -3.6);
    breakAll(lead, zonesOf(lead, 'battery'));
    breakAll(lead, zonesOf(lead, 'reactor'));
    expect(lead.goesUp().at).toBeCloseTo(40.457 + SINK_SECONDS, 9);
    expect(lead.goesUp().position.toArray()).toEqual([12, 1, -4]);
    // until the lead's state comes, its own; then the lead's to the bit
    expect(other.goesUp().at).toBe(40.25 + SINK_SECONDS);
    other.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(other.goesUp()).toEqual(lead.goesUp());
  });

  it('points a bot at the nearest battery while one stands, then at the opened reactor, and at none once all are broken', () => {
    const fleet = battleship();
    const batteries = zonesOf(fleet, 'battery');
    const drives = zonesOf(fleet, 'drive');
    const reactor = zonesOf(fleet, 'reactor')[0];
    const nearest = (from: THREE.Vector3, zones: number[]) => zones.reduce((best, zone) => (fleet.zoneAt(zone).distanceTo(from) < fleet.zoneAt(best).distanceTo(from) ? zone : best));
    // from right over a drive: still a battery while one stands
    const overDrive = fleet.zoneAt(drives[0]).add(new THREE.Vector3(0, 2000, 0));
    expect(batteries).toContain(fleet.nearestZone(overDrive));
    expect(fleet.nearestZone(overDrive)).toBe(nearest(overDrive, batteries));
    // only the parts a bot accepts (one keeping to the shade)
    const far = batteries.reduce((best, zone) => (fleet.zoneAt(zone).distanceTo(overDrive) > fleet.zoneAt(best).distanceTo(overDrive) ? zone : best));
    expect(fleet.nearestZone(overDrive, (zone) => zone === far)).toBe(far);
    expect(fleet.nearestZone(overDrive, () => false)).toBe(-1);
    // the batteries gone: the reactor, the shortest way to its end, even from right over a drive
    breakAll(fleet, batteries);
    expect(fleet.nearestZone(overDrive)).toBe(reactor);
    breakAll(fleet, [reactor]);
    expect(fleet.nearestZone(overDrive)).toBe(-1);
  });

  it("lets another browser's battleship take the lead's at once the first time, then glide to it, moving on meanwhile", () => {
    const lead = battleship();
    const other = battleship();
    // nothing heard yet: it stays where it is
    other.glide(1);
    expect(other.position.toArray()).toEqual([0, 0, 0]);
    lead.position.set(1000, 0, 0);
    other.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(other.position.toArray()).toEqual([1000, 0, 0]);
    // the lead moved on: the other eases over, never overshooting, and arrives
    lead.position.set(3000, 0, 0);
    other.follow(JSON.parse(JSON.stringify(lead.toState())));
    expect(other.position.x).toBe(1000);
    other.glide(0.1);
    expect(other.position.x).toBeGreaterThan(1000);
    expect(other.position.x).toBeLessThan(3000);
    for (let k = 0; k < 60; k++) other.glide(0.1);
    expect(other.position.x).toBeCloseTo(3000, 3);
  });

  it('pushes a ship out of the bared reactor once its dome is open', () => {
    const fleet = battleship();
    const reactor = zonesOf(fleet, 'reactor')[0];
    const core = fleet.zoneAt(reactor);
    const normal = new THREE.Vector3();
    breakAll(fleet, zonesOf(fleet, 'battery'));
    const at = core.clone();
    expect(fleet.push(at, SHIP_RADIUS, normal)).not.toBeNull();
    expect(at.distanceTo(core)).toBeGreaterThan(SHIP_RADIUS);
    expect(normal.length()).toBeCloseTo(1, 6);
  });
});

describe("the battleship and the field's rock", () => {
  const field = testField(DISTANT_DETAIL, HULL_BOXES);
  const STEP_SECONDS = 0.1;
  /** How deep anything may lie in the hull once a step is resolved (units, 10 cm). */
  const DEPTH = 2;
  const normal = new THREE.Vector3();
  const point = new THREE.Vector3();
  /**
   * Flies the battleship of `arena` through a whole round, the field moving on its orbits, the
   * round's comets running down rock as they come and meeting the hull; every two seconds a
   * piece of wreckage and a dropped probe come at it from 1.5 km, 100 m/s faster than it;
   * `hunted`, half its batteries are broken from the start and a pilot circles it above and
   * below, so its stern swings after him, and its drives are shot out half way. Returns the
   * pieces it dodges (see DODGE_MASS; without drives it dodges none) its hull (hangars and dome included) ever reached into,
   * whatever of the field, the shower, the wreckage and the probes lay in its hull (turrets and
   * bells included) once a step was resolved, each with the field time, the pieces it rammed
   * aside, and how many of the wreckage and probes met it.
   */
  const sail = (arena: ArenaProfile, hunted: boolean) => {
    field.generate(arena.layout);
    const fleet = new Fleet(arena.layout.seed, field, arena.sheet, arena.lane);
    field.obstacle = fleet;
    const wrecks = new Wrecks();
    const probes = new Probes();
    // the first round of the arena's seed that has comets
    const comets = hunted ? [] : (Array.from({ length: 20 }, (_, round) => roundComets(arena.layout.seed, round, field.well, false)).find((list) => list.length) ?? []);
    let shower = null as Shower | null;
    const pilot = { id: 'p:a', alive: true, flight: { position: new THREE.Vector3() } };
    if (hunted) breakAll(fleet, zonesOf(fleet, 'battery').slice(0, 3));
    const touched: string[] = [];
    const inside: string[] = [];
    const rammed = new Set<string>();
    let met = 0;
    let sent = 0;
    const random = new Randomizer(arena.layout.seed);
    let hunts = false;
    for (let time = 0; time < ARRIVAL + ROUND_SECONDS && !fleet.down; time += STEP_SECONDS) {
      field.setClock(time);
      const comet = cometAt(comets, time);
      const flying = comet && time >= cometStart(comet) && time <= cometEnd(comet) ? comet : null;
      if (shower?.comet !== flying) shower = flying ? new Shower(flying) : null;
      if (flying) runDown(flying, field, time, () => {});
      if (hunted && time > ARRIVAL + ROUND_SECONDS / 2 && fleet.drives > 0) breakAll(fleet, zonesOf(fleet, 'drive'));
      pilot.flight.position.set(cos(time * 0.2) * 15000, sin(time * 0.13) * 12000, sin(time * 0.2) * 15000).add(fleet.position);
      fleet.lead(STEP_SECONDS, time, hunted ? [pilot] : [], comets);
      fleet.update(time, time);
      for (const state of fleet.rams) rammed.add(state.id);
      fleet.rams.length = 0;
      if (flying) meetObstacle(flying, shower, fleet, time, STEP_SECONDS);
      if (!fleet.present(time)) continue;
      // wreckage and a probe thrown at it
      if (Math.round(time / STEP_SECONDS) % 20 === 0) {
        const from = new THREE.Vector3(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1)).normalize();
        const at = from.clone().multiplyScalar(30000).add(fleet.position);
        const velocity = from.clone().multiplyScalar(-2000).add(fleet.velocity);
        wrecks.spawn(`b:x:${sent}`, 0, at, velocity, 350, time);
        probes.drop(`b:x:${sent}`, 0, ['repair'], at, velocity, time);
        sent++;
      }
      const before = wrecks.list.length;
      wrecks.update(STEP_SECONDS, time, field);
      met += before - wrecks.list.length;
      driftProbes(probes, STEP_SECONDS, time, field);
      hunts ||= fleet.target === pilot.id;
      const when = `at ${time.toFixed(1)} s`;
      for (const piece of field.asteroids.values()) {
        if (fleet.drives > 0 && massOf(piece) >= DODGE_MASS && fleet.reaches(piece.object.position, piece.radius)) touched.push(`${piece.id} ${when}`);
        if (fleet.depthOf(piece, time, normal, point) > DEPTH) inside.push(`${piece.id} ${when}`);
      }
      for (const wreck of wrecks.list) if (fleet.touches(wreck.mesh.position, wreck.radius)) inside.push(`wreck ${wreck.id} ${when}`);
      for (const probe of probes.list) {
        if (fleet.touches(probe.position, PROBE_RADIUS)) inside.push(`probe ${probe.id} ${when}`);
        if (fleet.touches(probe.position, PROBE_RADIUS + 200)) met++;
      }
      if (shower && time < headEnd(shower.comet) && fleet.touches(headAt(shower.comet, time, point), HEAD_RADIUS)) inside.push(`comet ${when}`);
      for (let i = 0; shower && i < SHOWER_PIECES; i++) if (!shower.gone(i, time) && fleet.touches(shower.pieceAt(i, time, point), PIECE_RADIUS)) inside.push(`shower piece ${i} ${when}`);
    }
    field.obstacle = null;
    return { touched, inside, rammed: rammed.size, met, hunts, comets: comets.length };
  };

  for (const arena of ARENAS) {
    it(`keeps clear of the heavy pieces of ${arena.id}'s field over a whole round past the round's comets, rams the light ones aside, and nothing ever lies in its hull, wreckage and probes neither`, () => {
      const passing = sail(arena, false);
      expect(passing.comets).toBeGreaterThan(0);
      expect(passing.touched).toEqual([]);
      expect(passing.inside).toEqual([]);
      expect(passing.met).toBeGreaterThan(0);
    });
    it(`does so in ${arena.id} with its stern hunting a pilot, and adrift`, () => {
      const hunting = sail(arena, true);
      expect(hunting.hunts).toBe(true);
      expect(hunting.touched).toEqual([]);
      expect(hunting.inside).toEqual([]);
    });
  }

  it.each(ARENAS.map(({ id }) => id))('without drives only drifts in %s: nothing steers or turns it, and once out of the arena or in its massive body it has lost, drifting on', (id) => {
    field.generate(arenaById(id)!.layout);
    const fleet = new Fleet(23, field);
    let time = 0;
    const steps = (seconds: number, until = () => false) => {
      for (const end = time + seconds; time < end && !until(); time += STEP_SECONDS) {
        fleet.lead(STEP_SECONDS, time, []);
        fleet.update(time, time);
      }
    };
    steps(ARRIVAL + 60);
    expect(fleet.lost).toBe(false);
    breakAll(fleet, zonesOf(fleet, 'drive'));
    // not beaten yet, its guns still in the fight, but it cannot get away any more
    expect([fleet.lost, fleet.down, fleet.present(time)]).toEqual([true, false, true]);
    const flew = fleet.velocity.clone();
    const heading = fleet.quaternion.clone();
    // a second in which it meets nothing: only gravity changes how it flies
    const pull = field.gravity(fleet.position).length();
    steps(1);
    expect(fleet.velocity.clone().sub(flew).length()).toBeLessThan(pull * 1.2 + 1);
    steps(ROUND_SECONDS - time, () => fleet.strayed);
    console.info(`${id}: strayed after ${(time - ARRIVAL - 60).toFixed(0)} s`);
    expect(quaternionAngleTo(fleet.quaternion, heading)).toBeLessThan(1e-6);
    expect(fleet.strayed).toBe(true);
    expect([fleet.down, fleet.present(time), fleet.sunk(time)]).toEqual([true, false, true]);
    expect(fleet.position.length() > ARENA_LIMIT || field.insideWell(fleet.position, 0)).toBe(true);
    // no blast, no more hits, its hull drifting on
    expect(fleet.hit(zonesOf(fleet, 'battery')[0])).toEqual([]);
    const at = fleet.position.clone();
    steps(1);
    expect(fleet.position.distanceTo(at)).toBeGreaterThan(0);
    // the others take it from the lead's word, one that came later too, and glide after it
    const other = new Fleet(23, field);
    expect(other.follow(JSON.parse(JSON.stringify(fleet.toState())))).toEqual([]);
    expect([other.down, other.strayed]).toEqual([true, true]);
    expect(other.position.distanceTo(fleet.position)).toBeLessThan(2);
  });

  it("flies its orbit over the Rings of Saturn's sheet of ice, clear of it, and in the plane where nothing is in its way", () => {
    const rings = arenaById('rings')!;
    field.generate(rings.layout);
    // its keel over the drawn sheet, and over the layer's chunks without it
    const fleet = new Fleet(23, field, rings.sheet);
    expect(fleet.lane).toBeGreaterThan(RING_SHEET);
    expect(fleet.reaches(fleet.position.clone().setY(RING_SHEET), 1)).toBe(false);
    expect(fleet.reaches(fleet.position.clone().setY(fleet.lane - 1000), 1)).toBe(true);
    expect(Math.abs(new Fleet(23, field).lane)).toBeGreaterThan(1600);
  });

  it("flies over Jupiter's cloud deck high enough that a ship attacking any part, a battery under the keel too, holds in the clear air over it", () => {
    const giant = arenaById('giant')!;
    field.generate(giant.layout);
    const air = field.air!;
    const fleet = new Fleet(47, field);
    // where a ship holds off each part (see siegeFrom), seen from straight along the side the part faces, round the orbit
    const holdAltitude = (lane: number) => {
      let lowest = Infinity;
      for (let k = 0; k < 16; k++) {
        const angle = (k / 16) * Math.PI * 2;
        fleet.position.set(cos(angle) * 55000, lane, sin(angle) * 55000);
        fleet.root.position.copy(fleet.position);
        fleet.root.updateMatrixWorld(true);
        for (let zone = 0; zone < fleet.zones.length; zone++) {
          const hold = fleet.zoneAt(zone).addScaledVector(fleet.zones[zone].face, SIEGE_DISTANCE);
          lowest = Math.min(lowest, altitudeIn(air, hold));
        }
      }
      return lowest;
    };
    expect(holdAltitude(fleet.lane)).toBeGreaterThan(0);
    // and no higher than it has to: a lane lower sends a hold under the deck
    expect(holdAltitude(fleet.lane - 1000)).toBeLessThan(1000);
  });

  const rings = arenaById('rings')!;
  /** The Rings' ice weighs at most some 1.7 times the battleship; the Corona's rock holds a piece of about three times. */
  const corona = arenaById('corona')!;
  /** The world velocity of a piece's center. */
  const drift = (piece: Asteroid) => field.surfaceVelocity(piece, piece.object.position, new THREE.Vector3());
  const momentum = (piece: Asteroid, fleet: Fleet) => drift(piece).multiplyScalar(massOf(piece)).addScaledVector(fleet.velocity, MASS.battleship);

  it('rams a chunk of ice a tenth of its mass aside, barely slowed, the two trading momentum, nothing left in its hull', () => {
    const { fleet, piece } = bowOn(field, rings, 0.1);
    const before = momentum(piece, fleet);
    fleet.ram(1);
    expect(fleet.rams.map((state) => state.id)).toEqual([piece.id]);
    expect(momentum(piece, fleet).distanceTo(before)).toBeLessThan(before.length() * 1e-4);
    // it keeps nine tenths of its speed, the chunk flies off ahead of it
    expect(-fleet.velocity.z).toBeGreaterThan(FLEET_SPEED * 0.88);
    expect(-drift(piece).z).toBeGreaterThan(-fleet.velocity.z);
    expect(fleet.depthOf(piece, 1, normal, point)).toBe(0);
  });

  it('is slowed hard by a rock three times its mass, and shoves it a little', () => {
    const { fleet, piece } = bowOn(field, corona, 3);
    expect(massOf(piece) / MASS.battleship).toBeGreaterThan(2.5);
    fleet.ram(1);
    expect(-fleet.velocity.z).toBeLessThan(FLEET_SPEED * 0.3);
    expect(-drift(piece).z).toBeGreaterThan(FLEET_SPEED * 0.2);
    expect(fleet.depthOf(piece, 1, normal, point)).toBe(0);
  });

  it('drifting slowly into a light piece, sends it off at a meter a second; into a heavy one, bounces off it alone, telling no other browser', () => {
    const light = bowOn(field, rings, 0.1);
    light.fleet.velocity.set(0, 0, -10);
    const before = momentum(light.piece, light.fleet);
    light.fleet.ram(1);
    expect(light.fleet.rams).toHaveLength(1);
    expect(-drift(light.piece).z + light.fleet.velocity.z).toBeGreaterThan(19.9);
    expect(momentum(light.piece, light.fleet).distanceTo(before)).toBeLessThan(before.length() * 1e-4);
    expect(light.fleet.depthOf(light.piece, 1, normal, point)).toBe(0);
    const heavy = bowOn(field, corona, 3);
    heavy.fleet.velocity.set(0, 0, -10);
    heavy.fleet.ram(1);
    expect(heavy.fleet.rams).toEqual([]);
    expect(drift(heavy.piece).length()).toBeLessThan(1e-6);
    expect(heavy.fleet.velocity.z).toBeGreaterThan(0);
    expect(heavy.fleet.depthOf(heavy.piece, 1, normal, point)).toBe(0);
  });

  it("rams a piece welded into a structure as the whole structure: every piece of it takes the same push, the two trading momentum by the structure's mass", () => {
    const derelict = arenaById('derelict')!;
    field.generate(derelict.layout);
    field.setClock(1);
    const fleet = new Fleet(derelict.layout.seed, field, derelict.sheet);
    const piece = [...field.asteroids.values()].find((a) => a.weld !== null)!;
    const members = field.welded(piece);
    expect(members.length).toBeGreaterThan(1);
    expect(field.bodyMass(piece)).toBeGreaterThan(MASS.battleship);
    // alone in the field with its structure, the bow driven into it
    for (const id of [...field.asteroids.keys()]) if (!members.some((member) => member.id === id)) field.asteroids.delete(id);
    fleet.arrivesAt = 0;
    fleet.quaternion.identity();
    fleet.velocity.set(0, 0, -FLEET_SPEED);
    const center = piece.object.position;
    for (let z = fleet.reach + piece.radius; ; z -= 10) {
      fleet.position.set(center.x, center.y - BOW_DOOR, center.z + z);
      fleet.root.updateMatrixWorld();
      fleet.update(1, 0);
      if (fleet.depthOf(piece, 1, normal, point) >= 50) break;
    }
    const before = members.map((member) => drift(member));
    const spins = members.map((member) => member.spinRate);
    const hull = fleet.velocity.clone();
    fleet.ram(1);
    expect(new Set(fleet.rams.map((state) => state.id))).toEqual(new Set(members.map((member) => member.id)));
    // the same change for every piece of it, no tumble, and its momentum the hull's loss
    const change = drift(piece).sub(before[members.indexOf(piece)]);
    expect(change.length()).toBeGreaterThan(1);
    members.forEach((member, i) => {
      expect(drift(member).sub(before[i]).distanceTo(change)).toBeLessThan(0.01);
      expect(member.spinRate).toBeCloseTo(spins[i], 5);
    });
    const lost = hull.sub(fleet.velocity).multiplyScalar(MASS.battleship);
    expect(change.clone().multiplyScalar(field.bodyMass(piece)).distanceTo(lost)).toBeLessThan(lost.length() * 1e-3);
    // another browser takes the push of every piece of it, those farthest from the hull too
    const seen = testField(DISTANT_DETAIL, HULL_BOXES);
    seen.generate(derelict.layout);
    seen.setClock(1);
    for (const ram of fleet.rams) {
      const rammed = seen.asteroids.get(ram.id)!;
      const at = seen.positionOf(rammed, ram.b, new THREE.Vector3());
      expect(ramShare(at, new THREE.Vector3().fromArray(ram.p), hypot(ram.v[0], ram.v[1], ram.v[2]), fleet.position, ramReach(seen, rammed, ram.b, at, fleet.position, fleet.reach), ram.b - seen.clock), ram.id).toBeLessThan(1);
    }
    // a piece alone is checked against its own reach
    const lone = { ...seen.asteroids.get(piece.id)!, weld: null };
    expect(ramReach(seen, lone, 1, seen.positionOf(lone, 1, new THREE.Vector3()), fleet.position, fleet.reach)).toBeCloseTo(fleet.reach + lone.radius, 6);
  });

  it('tells every browser where it shoved a piece, and one that joins later has it there too, and the pieces it breaks into', () => {
    const { fleet, piece, placed } = bowOn(field, rings, 0.1);
    fleet.ram(1);
    const told = JSON.parse(JSON.stringify(fleet.rams[0]));
    const other = testField(DISTANT_DETAIL, HULL_BOXES);
    other.generate(rings.layout);
    other.move(placed);
    other.move(told);
    const same = (a: AsteroidField, b: AsteroidField) => {
      for (const [id, rock] of a.asteroids) {
        expect(b.asteroids.get(id)!.object.position.distanceTo(rock.object.position), id).toBeLessThan(1e-6);
        expect(quaternionAngleTo(b.asteroids.get(id)!.object.quaternion, rock.object.quaternion), id).toBeLessThan(1e-6);
      }
    };
    for (const f of [field, other]) f.setClock(30);
    same(field, other);
    // it breaks: its pieces fly off alike, and a browser that joins after has them where they are
    for (const f of [field, other]) {
      f.shatter(piece.id, 31);
      f.setClock(40);
    }
    same(field, other);
    const late = testField(DISTANT_DETAIL, HULL_BOXES);
    late.restore(JSON.parse(JSON.stringify(field.snapshot())), rings.layout);
    expect([...late.asteroids.keys()].filter((id) => id.startsWith(`${piece.id}.`)).length).toBeGreaterThan(1);
    same(field, late);
  });
});

/** The height of the armored casemate at the tip of the bow (units): the bow's keel rises well above the hull's middle. */
const BOW_DOOR = 1650;

/**
 * The battleship in `arena`'s field, its bow along -z at the center, flying bow first at
 * FLEET_SPEED, and the piece of its field nearest `share` of its mass at rest before its bow at
 * the casemate's height, moved in until its outline reaches `into` units into the casemate's
 * armor (field time 1), the only piece left in the field. Returns the piece's motion so placed,
 * for another field to take.
 */
function bowOn(field: AsteroidField, arena: ArenaProfile, share: number, into = 50) {
  field.generate(arena.layout);
  field.setClock(1);
  const fleet = new Fleet(arena.layout.seed, field, arena.sheet, arena.lane);
  fleet.arrivesAt = 0;
  fleet.position.set(0, 0, 0);
  fleet.quaternion.identity();
  fleet.velocity.set(0, 0, -FLEET_SPEED);
  fleet.root.updateMatrixWorld();
  fleet.update(1, 0);
  const off = (rock: Asteroid) => Math.abs(log(massOf(rock) / MASS.battleship / share));
  const piece = [...field.asteroids.values()].sort((a, b) => off(a) - off(b))[0];
  // alone in the field: nothing else meets the hull
  for (const id of [...field.asteroids.keys()]) if (id !== piece.id) field.asteroids.delete(id);
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed: ShovedState | null = null;
  for (let z = -fleet.reach - piece.radius; ; z += 10) {
    // at rest: its drift takes out what its orbit would carry it
    const at = new THREE.Vector3(0, BOW_DOOR, z);
    const still = piece.orbitAxis.clone().multiplyScalar(-piece.orbitRate).cross(at);
    placed = { id: piece.id, b: 1, p: at.toArray(), v: still.toArray(), q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: RAMMED };
    field.move(placed);
    if (fleet.depthOf(piece, 1, n, p) >= into) break;
  }
  return { fleet, piece, placed };
}

describe("the battleship's hangars", () => {
  const middle = (HANGAR_FLOOR + HANGAR_CEILING) / 2;
  /** How far a ship's center may stray from a hangar's middle without touching (units): along the hull, and up and down. */
  const room = { z: HANGAR_WIDTH / 2 - SHIP_RADIUS - 5, y: (HANGAR_CEILING - HANGAR_FLOOR) / 2 - SHIP_RADIUS - 5 };

  it("show each wall's picture from afar without a neighbour's or the white block bleeding into its edges, down to the mipmap 16 times coarser", () => {
    const fleet = battleship();
    // the texture of the walls' pictures, and where the plates showing them sample it
    let map: THREE.DataTexture | null = null;
    const heights = new Set<number>();
    fleet.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      const texture = (mesh.material as THREE.MeshBasicMaterial | undefined)?.map;
      if (!mesh.isMesh || !(texture instanceof THREE.DataTexture)) return;
      map = texture;
      const uv = mesh.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) heights.add(uv.getY(i));
    });
    const texture = map! as THREE.DataTexture;
    const { data, width, height } = texture.image as { data: Uint8Array; width: number; height: number };
    // every other piece samples the white block at one height, the highest
    const plates = [...heights].sort((a, b) => a - b).slice(0, -1);
    expect(plates).toHaveLength(HANGARS.length * 4);
    const line = width * 4;
    const rowOf = (row: number) => data.subarray(row * line, (row + 1) * line);
    for (let wall = 0; wall < plates.length; wall += 2) {
      const [first, last] = [plates[wall] * height, plates[wall + 1] * height - 1];
      // the picture's own rows and its gutters, copies of its edge rows
      const own = [first - ELEVATION_GUTTER, last + ELEVATION_GUTTER];
      for (let k = 1; k <= ELEVATION_GUTTER; k++) {
        expect(rowOf(first - k)).toEqual(rowOf(first));
        expect(rowOf(last + k)).toEqual(rowOf(last));
      }
      // a mipmap's texel averages the rows under it (the GPU's box filter on a texture of powers
      // of two); bilinear filtering at the plate's edges weighs the two nearest
      for (let level = 0; level <= 4; level++) {
        const size = pow(2, level);
        for (const v of [plates[wall], plates[wall + 1]]) {
          const at = (v * height) / size - 0.5;
          const below = Math.floor(at);
          for (const texel of at > below ? [below, below + 1] : [below]) {
            expect(texel * size, `wall ${wall / 2} at mipmap ${level}`).toBeGreaterThanOrEqual(own[0]);
            expect((texel + 1) * size - 1, `wall ${wall / 2} at mipmap ${level}`).toBeLessThanOrEqual(own[1]);
          }
        }
      }
    }
  });

  it('leave nothing solid in a tunnel from flank to flank, and the hull around it solid', () => {
    const fleet = battleship();
    for (const z of HANGARS) {
      for (let x = -6000; x <= 6000; x += 100) {
        for (const [dy, dz] of [
          [0, 0],
          [room.y, room.z],
          [-room.y, -room.z],
          [room.y, -room.z],
          [-room.y, room.z],
        ]) {
          expect(fleet.touches(new THREE.Vector3(x, middle + dy, z + dz), SHIP_RADIUS), `x ${x} y ${dy} z ${dz}`).toBe(false);
        }
      }
      // within the hull a ship that strays farther touches a wall, the deck above or the floor
      for (const at of [new THREE.Vector3(0, HANGAR_CEILING - SHIP_RADIUS + 20, z), new THREE.Vector3(0, HANGAR_FLOOR + SHIP_RADIUS - 20, z), new THREE.Vector3(0, middle, z + HANGAR_WIDTH / 2 - SHIP_RADIUS + 20)]) {
        expect(fleet.touches(at, SHIP_RADIUS)).toBe(true);
      }
      // a ship scraping the ceiling is pushed down into the tunnel, one at a wall back into it
      const scraping = new THREE.Vector3(0, HANGAR_CEILING - SHIP_RADIUS + 20, z);
      expect(fleet.resolve(scraping, SHIP_RADIUS, 1)!.y).toBeCloseTo(-1);
      const walled = new THREE.Vector3(0, middle, z - HANGAR_WIDTH / 2 + SHIP_RADIUS - 20);
      expect(fleet.resolve(walled, SHIP_RADIUS, 1)!.z).toBeCloseTo(1);
      // and its middle counts as inside, the hull around it not
      expect(fleet.within(new THREE.Vector3(0, middle, z))).toBe(true);
      expect(fleet.within(new THREE.Vector3(0, middle, z + HANGAR_WIDTH / 2 + 150))).toBe(false);
      expect(fleet.within(new THREE.Vector3(0, HANGAR_CEILING + 100, z))).toBe(false);
    }
  });

  it('let beams, sight and torpedoes through along a tunnel, and hide a ship in it from everywhere else', () => {
    const fleet = battleship();
    const across = new THREE.Vector3(1, 0, 0);
    const down = new THREE.Vector3(0, -1, 0);
    for (const z of HANGARS) {
      expect(fleet.ray(new THREE.Vector3(-20000, middle, z), across, 40000)).toBeNull();
      expect(fleet.ray(new THREE.Vector3(-20000, middle + room.y, z - room.z), across, 40000)).toBeNull();
      // beside the tunnel, above it and below it, the hull stops a beam
      expect(fleet.ray(new THREE.Vector3(-20000, middle, z + HANGAR_WIDTH / 2 + 150), across, 40000)).not.toBeNull();
      expect(fleet.ray(new THREE.Vector3(-20000, HANGAR_CEILING + 150, z), across, 40000)).not.toBeNull();
      expect(fleet.ray(new THREE.Vector3(-20000, HANGAR_FLOOR - 50, z), across, 40000)).not.toBeNull();
      // a ship inside, seen from above or from ahead, is behind the hull
      const inside = new THREE.Vector3(0, middle, z);
      expect(fleet.ray(new THREE.Vector3(0, 20000, z), down, 20000 - middle)).not.toBeNull();
      expect(fleet.ray(new THREE.Vector3(0, middle, -20000), new THREE.Vector3(0, 0, 1), 20000 + z)).not.toBeNull();
      // and seen along the tunnel from far out, it is in sight; a torpedo flies in without touching
      expect(fleet.ray(new THREE.Vector3(20000, middle, z), across.clone().negate(), 20000)).toBeNull();
      expect(fleet.touches(inside, 60)).toBe(false);
    }
  });

  // a Host dives through a hangar of the battleship as it flies its orbit: it comes in from
  // abeam, the crosshair (and the flight with it) on the tunnel, leading it by the battleship's
  // motion as it leads a crossing ship: the near mouth from afar, the far mouth from 400 m out
  for (const speed of [3000, 5000]) {
    it(`let a Host fly through at ${speed * 0.05} m/s without touching, every hand`, () => {
      const fleet = battleship();
      for (const z of HANGARS) {
        for (const hands of SPREAD) {
          for (const seed of SEEDS) {
            // the same battleship for every flight, back at the center
            fleet.position.set(0, 0, 0);
            fleet.root.updateMatrixWorld();
            fleet.velocity.set(0, 0, -FLEET_SPEED);
            const flight = startFlight(new THREE.Vector3(20000, middle, z), new THREE.Vector3(-1, 0, 0), speed);
            const human = new Human(flight, STEP, seed, hands);
            const gravity = new THREE.Vector3();
            const mark = new THREE.Vector3();
            const local = new THREE.Vector3();
            let through = false;
            for (let t = 0; t < 20 && !through; t += STEP) {
              local.subVectors(flight.position, fleet.position);
              mark.set(local.x > 8000 ? 2300 : -6000, middle, z).add(fleet.position);
              mark.addScaledVector(fleet.velocity, mark.distanceTo(flight.position) / Math.max(1000, flight.velocity.length()));
              flight.update(STEP, human.fly(flight, mark, 'coast', gravity), gravity);
              fleet.position.addScaledVector(fleet.velocity, STEP);
              fleet.root.updateMatrixWorld();
              expect(fleet.touches(flight.position, SHIP_RADIUS), `${hands.reaction} s, seed ${seed}, tunnel at ${z}, t ${t.toFixed(2)}`).toBe(false);
              through = flight.position.x - fleet.position.x < -5000;
            }
            expect(through).toBe(true);
          }
        }
      }
    });
  }

  it('let a bot of middling skill caught in a tunnel fly out of it without touching', () => {
    const field = testField();
    for (const z of HANGARS) {
      for (const [dy, dz] of [
        [0, 0],
        [100, 200],
        [-100, -300],
      ]) {
        const fleet = battleship();
        field.obstacle = fleet;
        const flight = startFlight(new THREE.Vector3(1500, middle + dy, z + dz), new THREE.Vector3(-1, 0, 0), 3000);
        const ship = { id: 'bot', flight, radius: SHIP_RADIUS, alive: true, protectedUntil: 0, strain: 0, extreme: 0, heat: 0, allyOf: () => false, cooling: 1 } as unknown as Ship;
        const bot = new Bot(ship, evenSkills(0.5));
        bot.waypoint = new THREE.Vector3(-20000, middle, z);
        const gravity = new THREE.Vector3();
        for (let t = 0; t < 4; t += STEP) {
          flight.update(STEP, bot.think(t, [ship], field), gravity);
          expect(fleet.touches(flight.position, SHIP_RADIUS), `tunnel at ${z}, ${dy}/${dz}, t ${t.toFixed(2)}`).toBe(false);
        }
        expect(flight.position.x).toBeLessThan(-5000);
      }
    }
  });
});

describe('the eyes of a battery', () => {
  /** The first field time from `from` on at which the battery's turn to fire comes, as Fleet.firing takes it. */
  const turnOf = (zone: number) => {
    for (let k = 1; k < 4000; k++) if (Math.floor((k / 1000 + zone * 0.27) / BATTERY_PERIOD) > Math.floor(((k - 1) / 1000 + zone * 0.27) / BATTERY_PERIOD)) return k / 1000;
    throw new Error('never fires');
  };

  it('burn brightest as it fires, and only smolder half a turn before', () => {
    for (const zone of [0, 3, 7]) {
      const fires = turnOf(zone);
      expect(batteryEyes(zone, fires, false)).toBeGreaterThan(0.95);
      expect(batteryEyes(zone, fires - 0.05, false)).toBeGreaterThan(0.8);
      expect(batteryEyes(zone, fires - BATTERY_PERIOD / 2, false)).toBeLessThan(0.2);
      expect(batteryEyes(zone, fires - 0.4, false)).toBeLessThan(batteryEyes(zone, fires - 0.2, false));
    }
  });

  it('are dark while it is too hot to fire', () => {
    for (let clock = 0; clock < 4; clock += 0.1) expect(batteryEyes(2, clock, true)).toBe(0);
  });
});
