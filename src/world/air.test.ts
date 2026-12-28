import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AIR_BURN, airAround, airBurn, airKelvin, airStep, FIN_HOLD_SHARE, finHold, FINS, finSpin, airHeat, altitudeIn, stagnation, CLOG_LOSS, clearOf, clogging, density, densityIn, dragAt, dragOn, heatInto, IN_AIR_TOP, LOCK_DEPTH, opticalDepth, RADAR_DEPTH, REACTOR_WASTE, reachIn, safeSpeed, SIGHT_DEPTH, upIn, windIn } from './air';
import { SEA, TITAN_AIR } from './titan';
import { THROAT_AIR } from './throat';
import { footOf, skyPointer } from './reference';
import { arenaById } from './arenas';
import { ARENA_LIMIT } from './arena';
import { FlightModel, MAIN_THRUST, MAX_SPEED, MAX_TURN_RATE, METERS_PER_UNIT, TURN_ACCELERATION } from '../ship/flight';
import { IDLE } from '../input/input';
import { testField } from '../test/field';
import { cos, pow, sin } from '../detmath';
import { angleTo } from '../detthree';

const air = arenaById('giant')!.layout.air!;
const G = 196.2;
/** Meters to units (1 unit = 5 cm). */
const m = (meters: number) => meters * 20;
/** A point at an altitude (units) over the deck, `x` (units) off the field's center. */
const at = (altitude: number, x = 0) => new THREE.Vector3(x, Math.sqrt(pow(air.radius + altitude, 2) - x * x) - air.radius, 0);
const SIDEWAYS = new THREE.Vector3(1, 0, 0);
/** What the radiators shed (heat units/s; see ship/ship, RADIATE). */
const COOLING = 20;

describe("Jupiter's air", () => {
  it('lies with its cloud deck in the reference plane, at the field\'s center', () => {
    expect(altitudeIn(air, new THREE.Vector3())).toBeCloseTo(0);
    expect(altitudeIn(air, at(m(-1000)))).toBeCloseTo(m(-1000));
  });

  it('grows denser downwards, tenfold over 2 km, and thins to a faint haze over the deck', () => {
    expect(density(-1)).toBeCloseTo(1, 3);
    expect(density(m(-2000))).toBeCloseTo(10, 0);
    expect(density(1)).toBeLessThan(0.11);
    expect(density(m(500))).toBeLessThan(0.001);
  });

  it('lets the eye see 1,580 m a kilometer down, 500 m two kilometers down', () => {
    // a level look rises into thinner haze as the planet curves away below it
    expect(reachIn(air, at(m(-200)), SIDEWAYS, SIGHT_DEPTH, Infinity) / 20).toBeGreaterThan(3900);
    expect(reachIn(air, at(m(-200)), SIDEWAYS, SIGHT_DEPTH, Infinity) / 20).toBeLessThan(4100);
    // just under it a level look meets the curved deck within a few hundred meters
    expect(reachIn(air, at(m(-10)), SIDEWAYS, SIGHT_DEPTH, Infinity) / 20).toBeLessThan(1000);
    expect(reachIn(air, at(m(-1000)), SIDEWAYS, SIGHT_DEPTH, Infinity) / 20).toBeCloseTo(1615, -1);
    expect(reachIn(air, at(m(-2000)), SIDEWAYS, SIGHT_DEPTH, Infinity) / 20).toBeCloseTo(502, -1);
    // the radar twice as far, a little more where so long a look rises into thinner haze; a lock two thirds
    const radar = reachIn(air, at(m(-1000)), SIDEWAYS, RADAR_DEPTH, Infinity) / reachIn(air, at(m(-1000)), SIDEWAYS, SIGHT_DEPTH, Infinity);
    expect(radar).toBeGreaterThan(2);
    expect(radar).toBeLessThan(2.2);
    expect(reachIn(air, at(m(-1000)), SIDEWAYS, LOCK_DEPTH, Infinity) / reachIn(air, at(m(-1000)), SIDEWAYS, SIGHT_DEPTH, Infinity)).toBeCloseTo(2 / 3, 1);
  });

  it('sums the haze along a line as far as a ray reaches, through the deck too', () => {
    const origin = new THREE.Vector3();
    const end = new THREE.Vector3();
    for (const altitude of [m(300), m(20), m(-30), m(-700), m(-1800)]) {
      for (const climb of [-0.9, -0.3, -0.05, 0, 0.05, 0.3, 0.9]) {
        const direction = new THREE.Vector3(Math.sqrt(1 - climb * climb), climb, 0);
        origin.copy(at(altitude));
        const reach = reachIn(air, origin, direction, SIGHT_DEPTH, m(20000));
        if (reach >= m(20000)) continue;
        // just short of the reach the line is still seen, just past it no more (the deck may
        // use up what is left at once, where the ray crosses it)
        end.copy(origin).addScaledVector(direction, reach - 20);
        expect(opticalDepth(air, origin, end), `from ${altitude / 20} m at ${climb}`).toBeLessThan(SIGHT_DEPTH + 0.05);
        end.copy(origin).addScaledVector(direction, reach + 20);
        expect(opticalDepth(air, origin, end), `from ${altitude / 20} m at ${climb}`).toBeGreaterThan(SIGHT_DEPTH - 0.05);
      }
    }
  });

  it('hides a ship under the deck from one above it, unless it looks almost straight down', () => {
    const above = at(m(100));
    // 100 m under the deck, 2 km off: the line crosses the deck at a slant
    expect(opticalDepth(air, above, at(m(-100), m(2000)))).toBeGreaterThan(SIGHT_DEPTH);
    // straight below
    expect(opticalDepth(air, above, at(m(-100)))).toBeLessThan(SIGHT_DEPTH);
    const field = testField();
    field.generate(arenaById('giant')!.layout);
    field.asteroids.clear();
    expect(field.lineOfSight(above, at(m(-100), m(2000)))).toBe(false);
    // the radar does not see through it either at that slant; cover alone ignores the haze
    expect(field.lineOfSight(above, at(m(-100), m(2000)), RADAR_DEPTH)).toBe(false);
    expect(field.lineOfSight(above, at(m(-100), m(2000)), Infinity)).toBe(true);
  });

  it('counts the deck on a line that dips under it between two points over it', () => {
    // two ships skimming 5 m over the deck 2 km apart: the curved deck rises 12.5 m between them
    expect(opticalDepth(air, at(m(5)), at(m(5), m(2000)))).toBeGreaterThan(SIGHT_DEPTH);
    // 20 m over it they see each other
    expect(opticalDepth(air, at(m(20)), at(m(20), m(2000)))).toBeLessThan(SIGHT_DEPTH);
    // a look a few degrees down from just over the deck ends where it goes in, though it comes out again within 10 km
    for (const degrees of [3, 5, 7]) {
      const angle = THREE.MathUtils.degToRad(degrees);
      const direction = new THREE.Vector3(cos(angle), -sin(angle), 0);
      const origin = at(m(5));
      const reach = reachIn(air, origin, direction, SIGHT_DEPTH, m(10000));
      expect(reach / 20, `${degrees}°`).toBeLessThan(200);
      expect(altitudeIn(air, origin.clone().addScaledVector(direction, m(10000))), `${degrees}°`).toBeGreaterThan(0);
    }
  });

  it('brakes a ship by 1.5 g at the deck at the speed limit, by its speed squared, ten times as hard 2 km down', () => {
    expect(dragAt(-1, MAX_SPEED) / G).toBeCloseTo(1.5, 1);
    expect(dragAt(-1, MAX_SPEED / 2) / G).toBeCloseTo(1.5 / 4, 1);
    expect(dragAt(m(-2000), MAX_SPEED) / G).toBeCloseTo(15, 0);
  });

  it('never brakes a ship past standstill, however long the step', () => {
    const velocity = new THREE.Vector3(MAX_SPEED, 0, 0);
    const brake = dragOn(air, at(ARENA_LIMIT * -1), velocity, 10, new THREE.Vector3());
    const after = velocity.clone().addScaledVector(brake, 10);
    expect(after.x).toBeGreaterThan(0);
    expect(after.x).toBeLessThan(velocity.x);
  });

  it("lets the main drive hold the speed limit down to 1.9 km, and no more than 200 m/s at the field's bottom", () => {
    const terminal = (altitude: number) => {
      const flight = new FlightModel();
      // flying along the deck, nose ahead, full drive; gravity left out
      flight.reset(at(altitude), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), SIDEWAYS));
      const outside = new THREE.Vector3();
      for (let t = 0; t < 20; t += 1 / 60) {
        outside.set(0, 0, 0);
        dragOn(air, flight.position, flight.velocity, 1 / 60, outside);
        flight.update(1 / 60, { ...IDLE, thrust: 1 }, outside);
        flight.position.copy(at(altitude));
      }
      return flight.velocity.length();
    };
    expect(terminal(m(-1800))).toBeGreaterThan(MAX_SPEED * 0.99);
    expect(terminal(m(-2250)) / 20).toBeGreaterThan(190);
    expect(terminal(m(-2250)) / 20).toBeLessThan(210);
    expect(MAIN_THRUST / G).toBeCloseTo(13, 0);
  });

  it('is cold at the deck and hot deep down: it cools a hull above 1.3 km and heats it below, the limit safe down to 1.7 km, nothing safe from 2.8 km', () => {
    expect(airKelvin(air, 0)).toBe(165);
    expect(airKelvin(air, m(-2700))).toBeCloseTo(424, -1);
    // near the deck the cold air carries heat off, the more the faster
    expect(airHeat(air, m(-300), MAX_SPEED)).toBeLessThan(-10);
    expect(airHeat(air, m(-300), MAX_SPEED)).toBeLessThan(airHeat(air, m(-300), 0));
    expect(airHeat(air, m(-1200), MAX_SPEED)).toBeLessThan(0);
    expect(airHeat(air, m(-1400), MAX_SPEED)).toBeGreaterThan(0);
    expect(safeSpeed(air, m(-1700), COOLING)).toBe(MAX_SPEED);
    expect(safeSpeed(air, m(-2000), COOLING) / 20).toBeCloseTo(104, -1);
    expect(safeSpeed(air, m(-2500), COOLING) / 20).toBeCloseTo(30, -1);
    // deep down even a crawl heats the hull: only climbing helps
    expect(safeSpeed(air, m(-2800), COOLING)).toBe(0);
    expect(safeSpeed(air, -ARENA_LIMIT, COOLING)).toBe(0);
    // at the safe speed the air puts in what the radiators shed
    expect(airHeat(air, m(-2000), safeSpeed(air, m(-2000), COOLING))).toBeCloseTo(COOLING);
  });

  it('warms by ramming only a few kelvin, at the overdrive too: no shock, no glow', () => {
    expect(stagnation(air, MAX_SPEED)).toBeCloseTo(2.6, 1);
    expect(stagnation(air, m(450))).toBeCloseTo(8.4, 1);
    expect(stagnation(TITAN_AIR, MAX_SPEED)).toBeCloseTo(30, 0);
    expect(stagnation(TITAN_AIR, m(450))).toBeCloseTo(97, 0);
  });

  it('burns the hull only with what full radiators cannot shed, about 3 points a second at the limit 2.5 km down', () => {
    const step = 1 / 30;
    const radiators = { heat: 0, overheated: false, cooling: COOLING };
    let burnt = 0;
    for (let t = 0; t < 10; t += step) {
      radiators.heat = Math.max(0, radiators.heat - COOLING * step);
      burnt += airBurn(radiators, airHeat(air, m(-2500), MAX_SPEED) * step, step, 100);
    }
    expect(radiators.overheated).toBe(true);
    // a burning hull has full radiators after the air's step: the alarm's CRITICAL, Nicole's line and the burning on screen read them
    expect(radiators.heat).toBe(100);
    // full after a second, then burning by what the air adds beyond what they shed
    expect(burnt / 9).toBeCloseTo((airHeat(air, m(-2500), MAX_SPEED) - COOLING) * AIR_BURN, 0);
    // radiators full of the laser's heat while the air heats less than they shed: nothing burns, they cool
    const laser = { heat: 110, overheated: true, cooling: COOLING };
    laser.heat -= COOLING * step;
    expect(airBurn(laser, airHeat(air, m(-1500), MAX_SPEED) * step, step, 100)).toBe(0);
    expect(laser.heat).toBeLessThan(110);
  });

  it('clogs the radiators in 40 s just under the deck and in 20 s 300 m down, and clears them in 4 s over it', () => {
    const through = (altitude: number) => {
      let clog = 0;
      let t = 0;
      for (; clog < 1; t += 0.1) clog = clogging(clog, altitude, 0.1);
      return t;
    };
    expect(through(-1)).toBeCloseTo(40, 0);
    expect(through(m(-300))).toBeCloseTo(20, 0);
    let clog = 1;
    let t = 0;
    for (; clog > 0; t += 0.1) clog = clogging(clog, m(50), 0.1);
    expect(t).toBeCloseTo(4, 0);
  });

  it('burns a ship camping under the deck at rest: the laser locks within half a minute, the hull burns after', () => {
    const step = 1 / 30;
    const ship = { heat: 0, overheated: false, clog: 0, get cooling() {
      return COOLING * (1 - CLOG_LOSS * this.clog);
    } };
    let locked = Infinity;
    let burnt = 0;
    for (let t = 0; t < 90; t += step) {
      ship.clog = clogging(ship.clog, m(-200), step);
      ship.heat = Math.max(0, ship.heat - ship.cooling * step);
      const heat = heatInto(air, m(-200), 0, ship.clog) * step;
      if (heat < 0) ship.heat = Math.max(0, ship.heat + heat);
      else burnt += airBurn(ship, heat, step, 100);
      if (ship.overheated) locked = Math.min(locked, t);
    }
    expect(locked).toBeLessThan(40);
    expect(burnt).toBeGreaterThan(30);
    // clean radiators: the cold air near the deck carries heat off, no waste heat held in
    expect(heatInto(air, m(-200), 0, 0)).toBeLessThan(0);
    expect(REACTOR_WASTE).toBeLessThanOrEqual(COOLING);
  });

  it('blows east under the deck at 30 m/s, still over it, and drags what flies in it by its flight through it', () => {
    const wind = air.wind!;
    expect(wind.length() / 20).toBeCloseTo(30, 6);
    expect(windIn(air, at(m(100)), new THREE.Vector3()).length()).toBe(0);
    expect(windIn(air, at(m(-25)), new THREE.Vector3()).length()).toBeCloseTo(wind.length() / 2, 6);
    expect(windIn(air, at(m(-1000)), new THREE.Vector3()).distanceTo(wind)).toBeLessThan(1e-9);
    // a body riding the wind feels no drag; one at rest is pushed along with it, never past it
    const deep = at(m(-1000));
    expect(dragOn(air, deep, wind.clone(), 1 / 60, new THREE.Vector3()).length()).toBe(0);
    const still = new THREE.Vector3();
    // dv/dt = k (wind - v)²: a kilometer down, a fifth of the wind's speed within 10 s, three quarters within two minutes
    for (let k = 0; k < 600; k++) still.addScaledVector(dragOn(air, deep, still, 1 / 60, new THREE.Vector3()), 1 / 60);
    expect(still.dot(wind) / wind.lengthSq()).toBeGreaterThan(0.15);
    for (let k = 600; k < 7200; k++) still.addScaledVector(dragOn(air, deep, still, 1 / 60, new THREE.Vector3()), 1 / 60);
    expect(still.dot(wind) / wind.lengthSq()).toBeGreaterThan(0.7);
    expect(still.dot(wind) / wind.lengthSq()).toBeLessThanOrEqual(1);
    // the heat of a step answers to the flight through the air: with the wind, against it, in the hot air 2.2 km down
    const hull = (velocity: THREE.Vector3) => ({ flight: { position: at(m(-2200)), velocity }, perks: { fins: FINS }, finSpin: new THREE.Vector3(), clog: 0, heat: 50, overheated: false, cooling: COOLING });
    const downwind = hull(wind.clone().setLength(MAX_SPEED));
    const upwind = hull(wind.clone().setLength(-MAX_SPEED));
    airStep(downwind, air, 0.05, 100);
    airStep(upwind, air, 0.05, 100);
    expect(upwind.heat).toBeGreaterThan(downwind.heat);
  });
});

describe("Titan's air", () => {
  const hull = (heat = 0) => ({ flight: { position: new THREE.Vector3(0, -6000, 0), velocity: new THREE.Vector3(MAX_SPEED, 0, 0) }, perks: { fins: FINS }, finSpin: new THREE.Vector3(), clog: 0, heat, overheated: false, cooling: COOLING });

  it('clogs no radiators, however long a ship stays under its deck, where Jupiter’s clog them through', () => {
    const titan = hull();
    const jupiter = hull();
    for (let t = 0; t < 60; t += 0.1) {
      airStep(titan, TITAN_AIR, 0.1, 100);
      airStep(jupiter, { ...air, center: TITAN_AIR.center, radius: TITAN_AIR.radius }, 0.1, 100);
    }
    expect(titan.clog).toBe(0);
    expect(jupiter.clog).toBe(1);
  });

  it('carries heat off a hull at any speed, its 94 K nitrogen colder than any radiator, at the overdrive too', () => {
    expect(airHeat(TITAN_AIR, -6000, 0)).toBeLessThan(0);
    for (const speed of [MAX_SPEED, m(450)]) expect(airHeat(TITAN_AIR, -6000, speed)).toBeLessThan(-10);
    // a hot laser cools faster in it than in space
    const titan = hull(80);
    for (let t = 0; t < 1; t += 0.1) airStep(titan, TITAN_AIR, 0.1, 100);
    expect(titan.heat).toBeLessThan(80 - 10);
  });

  it('drawn clearer, lets the eye reach as much farther as its haze is thinner, its density, drag and heat the same', () => {
    const eye = new THREE.Vector3(0, -6000, 0);
    const along = new THREE.Vector3(1, 0, 0);
    const plain = reachIn(TITAN_AIR, eye, along, SIGHT_DEPTH, 400000);
    const clear = reachIn(THROAT_AIR, eye, along, SIGHT_DEPTH, 400000);
    expect(clear / plain).toBeCloseTo(clearOf(TITAN_AIR) / clearOf(THROAT_AIR), 1);
    expect(clear / 20).toBeGreaterThan(4500);
    expect(densityIn(THROAT_AIR, eye)).toBe(densityIn(TITAN_AIR, eye));
  });
});

describe('up in a planet’s air', () => {
  // a planet lying off to the side of the arena's axes, its air's deck 40 km from its center
  const tilted = { ...air, center: new THREE.Vector3(-30000, -20000, 50000).setLength(800000), radius: 800000 - 1 };
  const at = (altitude: number, along: THREE.Vector3) => tilted.center.clone().addScaledVector(along.clone().normalize(), tilted.radius + altitude);

  it('points away from the planet’s center, wherever the arena’s axes point', () => {
    const along = new THREE.Vector3(0.3, -0.5, 0.8);
    const up = upIn(tilted, at(-4000, along), new THREE.Vector3());
    expect(up.distanceTo(along.normalize())).toBeLessThan(1e-9);
    // the horizon square to it: a direction along the deck lies on it, its foot is itself
    const across = new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0)).normalize();
    expect(footOf(across, new THREE.Vector3(), up).distanceTo(across)).toBeLessThan(1e-9);
    // a view along the deck, its wings level to the planet: the sky pointer stands straight up
    const level = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), across, up));
    expect(skyPointer(level, up)).toBeCloseTo(0);
    // the arena's own up is far off there: against it the same view is banked
    expect(Math.abs(skyPointer(level))).toBeGreaterThan(0.3);
  });

  it('counts a ship as in the air under the deck and a little over it, and not beyond', () => {
    const along = new THREE.Vector3(1, 2, 3);
    expect(airAround(tilted, at(-20000, along))).toBe(tilted);
    expect(airAround(tilted, at(IN_AIR_TOP - 1, along))).toBe(tilted);
    expect(airAround(tilted, at(IN_AIR_TOP + 1, along))).toBeNull();
    expect(airAround(null, at(-20000, along))).toBeNull();
    // in the Jupiter arena: under its deck, in the field's middle
    expect(airAround(air, new THREE.Vector3(0, -2000, 0))).toBe(air);
    expect(altitudeIn(air, new THREE.Vector3(0, -2000, 0))).toBeLessThan(0);
  });
});

describe('the fins in air', () => {
  /** How far (rad) a ship's nose has turned after `seconds` flying level just under the deck at `speed` (units/s) with the stick centered, its thrusters at `thrusters` (the share the game gives them). */
  const turned = (fins: number, speed: number, thrusters: number, seconds = 2) => {
    const flight = new FlightModel();
    flight.reset(new THREE.Vector3(), new THREE.Quaternion());
    flight.thrusterFactor = thrusters;
    const spin = new THREE.Vector3();
    const nose = flight.forward(new THREE.Vector3());
    for (let t = 0; t < seconds; t += 1 / 60) {
      finSpin(-200, speed, fins, spin);
      flight.velocity.copy(flight.forward()).multiplyScalar(speed);
      flight.update(1 / 60, IDLE, new THREE.Vector3(), undefined, spin);
    }
    return angleTo(flight.forward(), nose);
  };
  // the scrap's thrusters: a stock ship's share at whole thrusters (0.25 + 0.75), halved
  const scrap = 0.5;

  it('keep a ship with both on its course', () => {
    expect(finSpin(-200, MAX_SPEED, FINS, new THREE.Vector3()).length()).toBe(0);
    expect(turned(FINS, 2000, 1)).toBeLessThan(1e-6);
  });

  it('leave a hull short of one unsteerable under the deck at speed, and steerable slow', () => {
    expect(turned(1, 2000, scrap)).toBeGreaterThan(0.5);
    // slow it drifts off a few degrees, which a hand on the stick takes back
    expect(turned(1, 800, scrap)).toBeLessThan(0.15);
  });

  it('hardly matter over the deck, in its thin top', () => {
    expect(finSpin(3000, 2000, 1, new THREE.Vector3()).length()).toBeLessThan(finSpin(-200, 2000, 1, new THREE.Vector3()).length() * 0.2);
  });

  /** The yaw rate (rad/s, towards the kept fin positive) after `seconds` at `speed` and `altitude`, the stick held full against the air's pull (`against`) or centered. */
  const yawRate = (altitude: number, speed: number, thrusters: number, against: boolean, seconds = 3) => {
    const flight = new FlightModel();
    flight.reset(new THREE.Vector3(), new THREE.Quaternion());
    flight.thrusterFactor = thrusters;
    const spin = new THREE.Vector3();
    const controls = { ...IDLE, yaw: against ? -1 : 0 };
    for (let t = 0; t < seconds; t += 1 / 60) {
      finSpin(altitude, speed, 1, spin);
      flight.velocity.copy(flight.forward()).multiplyScalar(speed);
      flight.update(1 / 60, controls, new THREE.Vector3(), undefined, spin);
    }
    return flight.angularVelocity.y;
  };

  it('are held by the thrusters up to the fin alarm\'s speed with room to steer, and not past it', () => {
    for (const altitude of [-200, SEA + 900]) {
      for (const thrusters of [0.5, 0.7]) {
        const hold = finHold(altitude, 1, thrusters);
        const lost = hold / Math.sqrt(FIN_HOLD_SHARE);
        // centered stick: the turn the air forces stays a step's worth just under where the nose is lost, and runs away just over it
        expect(Math.abs(yawRate(altitude, lost * 0.97, thrusters, false))).toBeLessThan(TURN_ACCELERATION * thrusters / 60 + 1e-9);
        expect(yawRate(altitude, lost * 1.05, thrusters, false)).toBeLessThan(-1);
        // at the alarm's speed a full stick turns the nose against the pull at most of its rate; just past where it is lost, not at all
        expect(yawRate(altitude, hold, thrusters, true)).toBeGreaterThan(MAX_TURN_RATE * (0.3 + 0.7 * thrusters) * 0.9);
        expect(yawRate(altitude, lost * 1.05, thrusters, true)).toBeLessThan(0);
      }
    }
  });

  it('set the fin alarm at about 60 m/s under the deck and 20 m/s by Titan\'s sea, and none with both fins or out of the air', () => {
    // the campaign's scrap (thrusters 0.5): about 60 m/s under Jupiter's deck, about 20 m/s by Titan's sea
    expect(finHold(-200, 1, 0.5) * METERS_PER_UNIT).toBeCloseTo(61, 0);
    expect(finHold(SEA, 1, 0.5) * METERS_PER_UNIT).toBeCloseTo(19, 0);
    expect(finHold(-200, FINS, 0.5)).toBe(Infinity);
    expect(finHold(100_000, 1, 0.5)).toBeGreaterThan(MAX_SPEED * 10);
  });
});
