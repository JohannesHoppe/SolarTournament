import * as THREE from 'three';
import { rayHull } from '../world/boxes';
import { describe, expect, it, vi } from 'vitest';
import { allyInLine, Bot, BOT_NAMES, easesOff, evenSkills, flyGently, flyRound, meanSkill, missOf, NOVA_PATIENCE, NOVA_SHED, NOVA_SIEGE, novaWorth, pressOn, PRESSING, reactionOf, skillsOf, startTiming, strainHold, TORPEDO_CLEARANCE, TURN_GAP, Turns } from './bots';
import { IDLE } from '../input/input';
import { gateAssist } from './computer';
import { GATE_RADIUS } from '../game/race';
import { debrisSet } from '../world/shapes';
import type { JunkBuild } from '../world/junk';
import { hypot, pow } from '../detmath';
import { FlightModel, MAIN_THRUST, MAX_SPEED, RCS_THRUST, type Ground } from './flight';
import { firstHull, G, LASER_RANGE, LOCK_RANGE, MAX_HEAT, noseOn, Ship, SILENT_AFTER, SILENT_RANGE, SINK_FILL, strainAfter } from './ship';
import { junkField, testField } from '../test/field';
import type { Asteroid, AsteroidField } from '../world/asteroids';
import { arenaById } from '../world/arenas';
import { Randomizer } from '../random';
import { airBurn, altitudeIn, clogging, heatInto, safeSpeed } from '../world/air';
import { glide, outside } from '../world/hover';
import { outside as pullOutside } from '../game/environment';

/** A ship's hit radius (units, 17 m), as the game's hulls have it. */
const RADIUS = 340;
const STEP = 1 / 30;
/** What pulls and brakes a ship from outside each step, as the game reckons it (see game/environment, outside): the field's gravity, an air's drag and lift, the hover field over a world's ground. */
const under: Ground = { normal: new THREE.Vector3(), gap: 0 };
const pulled = (f: AsteroidField, ship: Ship, target: THREE.Vector3) => pullOutside(f, ship, STEP, target, under);

/** A ship with the game's rules for sides and its tail, but no model: the bots only read its flight and state. */
function ship(name: string, position: THREE.Vector3, facing: THREE.Vector3): Ship {
  const s = Object.create(Ship.prototype) as Ship;
  Object.assign(s, { id: name, name, radius: RADIUS, alive: true, drive: 1, protectedUntil: 0, team: -1, strain: 0, extreme: 0, heat: 0, sink: 0, venting: false, clog: 0, overheated: false, inShadow: false, sunlight: 0, perks: { cooling: 1 }, flight: new FlightModel() });
  s.flight.reset(position, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position, facing.clone().add(position), new THREE.Vector3(0, 1, 0))));
  return s;
}

/** An empty field, or one with a single big rock at the origin. */
function field(rock: boolean): AsteroidField {
  const f = testField();
  f.generate({ key: rock ? 'wall' : 'none', seed: 1, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: 1, inner: 0, spin: 0, toughness: 800, placements: rock ? [{ kind: 'rock', type: 0, scale: 20, position: new THREE.Vector3(), orientation: new THREE.Quaternion(), solid: false }] : [] });
  return f;
}

const at = (x: number, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Drive plus thrusters (as shares) a bot easing off its strain stays under. */
const EASY_LIMIT = 0.3;

describe('bots fly by the Hosts\' rules', () => {
  it('only command what a Host\'s stick, drive and thrusters can, and never touch their flight themselves', () => {
    const f = field(false);
    const ships = [ship('Kessler', at(-6000), at(1)), ship('Halley', at(6000), at(-1)), ship('Laika', at(0, 6000), at(0, -1)), ship('Vega', at(0, -6000), at(0, 1))];
    const bots = ships.map((s) => new Bot(s, skillsOf(s.name)));
    const gravity = new THREE.Vector3();
    const before = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), orientation: new THREE.Quaternion() };
    let fired = 0;
    for (let t = 0; t < 60; t += STEP) {
      bots.forEach((bot, i) => {
        const flight = ships[i].flight;
        before.position.copy(flight.position);
        before.velocity.copy(flight.velocity);
        before.orientation.copy(flight.orientation);
        const c = bot.think(t, ships, f);
        expect(flight.position.equals(before.position) && flight.velocity.equals(before.velocity) && flight.orientation.equals(before.orientation)).toBe(true);
        for (const axis of [c.yaw, c.pitch, c.roll, c.strafeX, c.strafeY, c.strafeZ]) expect(Math.abs(axis)).toBeLessThanOrEqual(1);
        expect(c.thrust).toBeGreaterThanOrEqual(0);
        expect(c.thrust).toBeLessThanOrEqual(1);
        if (c.fire) fired++;
        flight.update(STEP, c, gravity);
        ships[i].strain = strainAfter(ships[i].strain, flight.properAcceleration, STEP);
      });
    }
    // they did fight: the trigger is theirs to pull, the laser's cadence the ship's (see Ship.update)
    expect(fired).toBeGreaterThan(0);
  });

  it('fly through the same gate assist as a Host\'s flight computer: its hand\'s commands kept off a ring\'s housings and into the ring it flies through', () => {
    const f = field(false);
    // racing for a ring 2 s ahead at 150 m/s, its way crossing the ring's plane at the rim
    const me = ship('Kessler', at(2300, 0, 6000), at(0, 0, -1));
    me.flight.velocity.set(0, 0, -3000);
    const ring = { center: at(0), facing: at(0, 0, 1), radius: GATE_RADIUS };
    const bot = new Bot(me, evenSkills(0.5));
    bot.waypoint = at(2300, 0, -20000);
    bot.through = ring;
    bot.rings = [ring];
    bot.ownComputer = false;
    bot.think(0, [me], f);
    const hand = { ...bot.think(0.2, [me], f, false) };
    // the same moment again (its hand does not move in no time), through its own flight computer
    bot.ownComputer = true;
    const flown = bot.think(0.2, [me], f, false);
    const assisted = gateAssist(me.flight, [ring], ring, RADIUS, { ...hand });
    expect([flown.strafeX, flown.strafeY, flown.strafeZ, flown.thrust]).toEqual([assisted.strafeX, assisted.strafeY, assisted.strafeZ, assisted.thrust]);
    expect(flown.strafeX).not.toBe(hand.strafeX);
  });

  it('never targets a ship behind rock, beyond its sight, or beyond a storm\'s', () => {
    const me = ship('Kessler', at(-8000), at(1));
    const rival = ship('Halley', at(8000), at(-1));
    const bot = new Bot(me, evenSkills(0.5));
    bot.think(0, [me, rival], field(true));
    expect(bot.target).toBeNull();
    bot.think(0.1, [me, rival], field(false));
    expect(bot.target).toBe(rival);
    const far = new Bot(me, evenSkills(0.5));
    rival.flight.position.set(80000, 0, 0);
    far.think(0, [me, rival], field(false));
    expect(far.target).toBeNull();
    const blind = new Bot(me, evenSkills(0.5));
    blind.blind = true;
    rival.flight.position.set(20000, 0, 0);
    blind.think(0, [me, rival], field(false));
    expect(blind.target).toBeNull();
  });

  it('finds a ship running silent only up close, as a Host\'s sensors do, and a loud one as far as ever', () => {
    const me = ship('Kessler', at(0), at(1));
    const rival = ship('Halley', at(SILENT_RANGE * 1.6), at(-1));
    // drive cold and no shot for long enough: silent
    rival.loudAt = 0;
    const silent = new Bot(me, evenSkills(0.5));
    silent.think(10, [me, rival], field(false));
    expect(silent.target).toBeNull();
    rival.flight.position.set(SILENT_RANGE * 0.8, 0, 0);
    const close = new Bot(me, evenSkills(0.5));
    close.think(10, [me, rival], field(false));
    expect(close.target).toBe(rival);
    // its drive lit a moment ago: loud, found from afar
    rival.flight.position.set(SILENT_RANGE * 1.6, 0, 0);
    rival.loudAt = 9.5;
    const loud = new Bot(me, evenSkills(0.5));
    loud.think(10, [me, rival], field(false));
    expect(loud.target).toBe(rival);
  });

  it('runs silent on its heat sink, its laser keeping its heat meanwhile, then vents (a glowing laser shows at once) and is found from afar again, a bot\'s ship as a Host\'s', () => {
    const me = ship('Kessler', at(0), at(1));
    const rival = ship('Halley', at(SILENT_RANGE * 1.6), at(-1));
    const step = 1 / 30;
    rival.loudAt = 0;
    let t = 0;
    for (; t < SILENT_AFTER + 0.5; t += step) rival.cool(step, t);
    // silent: a shot's heat below the glow stays in the laser module, the radiators closed; the sink takes the reactor's heat alone
    rival.heat = 20;
    const full = SILENT_AFTER + 0.5 + MAX_HEAT / SINK_FILL;
    for (; t < full - 1; t += step) rival.cool(step, t);
    // still silent, its sink near full, the laser as hot as it was
    expect(rival.silent(t)).toBe(true);
    expect(rival.sink).toBeGreaterThan(MAX_HEAT * 0.9);
    expect(rival.heat).toBe(20);
    expect(rival.venting).toBe(false);
    for (; t < full + 1; t += step) rival.cool(step, t);
    // full: it vents and shows on every sensor; its laser is free
    expect(rival.venting).toBe(true);
    expect(rival.silent(t)).toBe(false);
    expect(rival.overheated).toBe(false);
    const sees = new Bot(me, evenSkills(0.5));
    sees.think(t, [me, rival], field(false));
    expect(sees.target).toBe(rival);
    // its radiators draw the sink down, and it can run silent again
    for (const end = t + 6; t < end; t += step) rival.cool(step, t);
    expect(rival.venting).toBe(false);
    expect(rival.overheated).toBe(false);
    expect(rival.heat).toBe(0);
    for (const end = t + SILENT_AFTER + 0.1; t < end; t += step) rival.cool(step, t);
    expect(rival.silent(t)).toBe(true);
  });

  it('shows while its laser glows: the radiators stay open, cooling it, and it runs silent only once it is below the glow', () => {
    const rival = ship('Halley', at(SILENT_RANGE * 1.6), at(-1));
    const step = 1 / 30;
    rival.loudAt = 0;
    rival.heat = 60;
    let t = 0;
    for (; t < SILENT_AFTER + 0.5; t += step) rival.cool(step, t);
    // still glowing past the quiet seconds: loud, its heat shed into space
    expect(rival.silent(t)).toBe(false);
    expect(rival.heat).toBeLessThan(60);
    for (const end = t + 6; t < end; t += step) rival.cool(step, t);
    expect(rival.silent(t)).toBe(true);
    expect(rival.heat).toBeLessThanOrEqual(MAX_HEAT * 0.25);
  });

  it('chases a thief behind rock, as a Host\'s HUD marks it, but holds its fire until it sees it', () => {
    const f = field(true);
    const me = ship('Kessler', at(-8000), at(1));
    const thief = ship('Halley', at(8000), at(-1));
    const bot = new Bot(me, evenSkills(1));
    bot.prey = thief;
    let fired = false;
    for (let t = 0; t < 3; t += STEP) fired ||= bot.think(t, [me, thief], f).fire;
    expect(bot.target).toBe(thief);
    expect(fired).toBe(false);
  });

  it('fires at a part of the battleship only in sight of it, and flies round to the side where it shows', () => {
    const f = field(false);
    const me = ship('Kessler', at(0, -12000), at(0, 1));
    const bot = new Bot(me, evenSkills(0.5));
    bot.siege = at(0);
    bot.siegeHold.set(0, 12000, 0);
    const gravity = new THREE.Vector3();
    const fly = (seconds: number, clear: boolean) => {
      let fired = false;
      for (let t = 0; t < seconds; t += STEP) {
        bot.siegeClear = clear;
        const c = bot.think(t, [me], f);
        fired ||= c.fire;
        me.flight.update(STEP, c, gravity);
      }
      return fired;
    };
    // behind the hull, its nose on the part: no shot, and on its way round
    expect(fly(3, false)).toBe(false);
    expect(me.flight.position.distanceTo(bot.siegeHold)).toBeLessThan(24000);
    // in sight, within range, its nose on it: it fires
    me.flight.reset(at(0, 12000), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(at(0, 12000), at(0), at(0, 0, 1))));
    expect(fly(3, true)).toBe(true);
  });

  it('keeps its hull clear of a rock its line of flight only just misses', () => {
    const f = field(true);
    // the rock's highest point along the line z = 0: the line of flight passes half a ship radius
    // above it, clear of the rock, while the hull around the line would strike it
    const down = at(0, -1);
    let top = -Infinity;
    for (let x = -12000; x <= 12000; x += 100) {
      const hit = f.raycast(at(x, 50000), down, 100000);
      if (hit) top = Math.max(top, 50000 - hit.distance);
    }
    expect(top).toBeGreaterThan(0);
    const height = top + RADIUS / 2;
    const me = ship('Kessler', at(-40000, height), at(1));
    me.flight.velocity.set(3000, 0, 0);
    expect(f.raycast(me.flight.position, at(1), 80000)).toBeNull();
    const bot = new Bot(me, evenSkills(0.5));
    // a probe beyond the rock, straight along the line: the bot wants to fly on along it
    bot.lure = at(60000, height);
    const gravity = new THREE.Vector3();
    for (let t = 0; t < 60 && me.flight.position.x < 15000; t += STEP) {
      me.flight.update(STEP, bot.think(t, [me], f), gravity);
      expect(f.overlap(me.flight.position, RADIUS)).toBeNull();
    }
    expect(me.flight.position.x).toBeGreaterThan(15000);
  });

  it('over a world fought over dives for what lies low over its ground, taking the ground for no rock in its way', () => {
    const lineae = testField();
    lineae.generate(arenaById('lineae')!.layout);
    const up = new THREE.Vector3();
    const groundAt = (x: number, z: number) => {
      const point = at(x, 0, z);
      return -lineae.groundBelow(point, up)!;
    };
    // a probe 30 m over the ice west of the Crack, 1.5 km ahead of the bot flying level 300 m up
    const probe = at(-30000, groundAt(-30000, 20000) + 600, 20000);
    const fly = (glides: boolean) => {
      const me = ship('Kessler', at(-60000, groundAt(-60000, 20000) + 6000, 20000), at(1));
      me.flight.velocity.set(3000, 0, 0);
      const bot = new Bot(me, evenSkills(0.5));
      bot.glide = glides;
      bot.lure = probe;
      const pull = new THREE.Vector3();
      let closest = Infinity;
      for (let t = 0; t < 20; t += STEP) {
        pull.set(0, 0, 0);
        const controls = bot.think(t, [me], lineae);
        outside(lineae, me.flight.position, me.flight.velocity, RADIUS, STEP, pull, me.flight);
        me.flight.update(STEP, controls, pull);
        const height = lineae.groundBelow(me.flight.position, up);
        if (height !== null && height < RADIUS) {
          me.flight.position.addScaledVector(up, RADIUS - height);
          glide(me.flight.velocity, up, STEP);
        }
        closest = Math.min(closest, me.flight.position.distanceTo(probe));
      }
      return closest;
    };
    // the hover field carries it down to the probe; taking the ground for rock, it turns away from it again and again
    const gliding = fly(true);
    expect(gliding).toBeLessThan(RADIUS * 4);
    expect(fly(false)).toBeGreaterThan(gliding * 2);
  });

  it('takes junk a hull punches through for no danger, flies round a tank whose walls would dent it hard while that costs little, and steers off the junk that stops it', () => {
    // a probe 2 km beyond a piece of junk on the bot's way (`type`: a fairing's shell, a stack of satellites; none for an empty field)
    const fly = (type: number | null, across = false) => {
      const junk = junkField();
      // `across`: the piece's long axis turned across the bot's way, so the bot meets its middle
      const orientation = across ? new THREE.Quaternion(0, Math.SQRT1_2, 0, Math.SQRT1_2) : new THREE.Quaternion();
      junk.generate({ key: `junk-${type}-${across}`, seed: 1, kind: 'debris', count: 0, minScale: 1, maxScale: 1, radius: 1, inner: 0, spin: 0, toughness: 800, placements: type === null ? [] : [{ kind: 'debris', type, scale: 1, position: new THREE.Vector3(), orientation, solid: false }] });
      const me = ship('Kessler', at(-40000), at(1));
      me.flight.velocity.set(4000, 0, 0);
      const bot = new Bot(me, evenSkills(0.5));
      bot.lure = at(40000);
      let inside = 0;
      for (let t = 0; t < 30 && me.flight.position.x < 20000; t += STEP) {
        me.flight.update(STEP, bot.think(t, [me], junk), new THREE.Vector3());
        if (junk.overlap(me.flight.position, RADIUS)) inside++;
      }
      return { inside, path: me.flight.position.toArray().map((x) => Math.round(x)) };
    };
    const open = fly(null);
    // the fairing (template 2) is sheet through and through: the bot flies on as if it were not there, straight through it
    const fairing = fly(2);
    expect(fairing.path).toEqual(open.path);
    expect(fairing.inside).toBeGreaterThan(0);
    // the stack (template 3) is core through and through: the bot steers off its way
    expect(fly(3).path).not.toEqual(open.path);
    // a stage's tank (template 1) met across its middle is sheet: flown through slowly, as here, and flown round at speed while it lies far enough ahead (see flyRound)
    expect(fly(1, true).inside).toBeGreaterThan(0);
    const [wing, fairingShell, tankWalls] = [0, 2, 1].map((i) => debrisSet().near[i].userData.junk as JunkBuild);
    // at 200 m/s, a stage's tank seen 2 s ahead is flown round; a wing's panels and a fairing's shell are flown through, and a tank too close or met slowly too
    expect(flyRound(tankWalls, 4000, 8000)).toBe(true);
    expect(flyRound(tankWalls, 4000, 4000)).toBe(false);
    expect(flyRound(tankWalls, 1500, 8000)).toBe(false);
    expect(flyRound(wing, 5000, 20000)).toBe(false);
    expect(flyRound(fairingShell, 5000, 20000)).toBe(false);
  });

  it('flies round a hull a mission set out in its way, whichever side of it lies open', () => {
    const box = [{ center: new THREE.Vector3(), half: new THREE.Vector3(1500, 700, 700), turn: new THREE.Quaternion() }];
    const empty = field(false);
    for (const aside of [0, 400, -400]) {
      const hull = new THREE.Object3D();
      hull.position.set(0, 0, aside);
      hull.updateMatrixWorld();
      const fly = (seen: boolean) => {
        const me = ship('Kessler', at(-40000), at(1));
        me.flight.velocity.set(4000, 0, 0);
        const bot = new Bot(me, evenSkills(0.5));
        bot.lure = at(40000);
        if (seen) bot.hulls = { hullRay: (origin, direction, max) => rayHull(box, hull, origin, direction, max) };
        let inside = 0;
        for (let t = 0; t < 30 && me.flight.position.x < 20000; t += STEP) {
          me.flight.update(STEP, bot.think(t, [me], empty), new THREE.Vector3());
          const p = me.flight.position;
          if (Math.abs(p.x) < 1500 + RADIUS && Math.abs(p.y) < 700 + RADIUS && Math.abs(p.z - aside) < 700 + RADIUS) inside++;
        }
        return { inside, past: me.flight.position.x > 1500 };
      };
      expect(fly(false).inside, 'unseen').toBeGreaterThan(0);
      expect(fly(true), String(aside)).toEqual({ inside: 0, past: true });
    }
  });

  it('reads who hunts whom from the noses it sees, not from the other bots\' minds', () => {
    const f = field(false);
    const me = ship('Kessler', at(0), at(1));
    const near = ship('Laika', at(10000), at(1));
    const far = ship('Halley', at(-15000), at(-1));
    // two ships of the bot's side close behind the near one, their noses on it
    const hunters = [ship('Vega', at(5000, 1000), at(1, -0.2)), ship('Orion', at(5000, -1000), at(1, 0.2))];
    const ships = [me, near, far, ...hunters];
    for (const s of [me, ...hunters]) s.team = 0;
    near.team = far.team = 1;
    const bot = new Bot(me, evenSkills(0.5));
    bot.think(0, ships, f);
    expect(bot.target).toBe(far);
    // the same ships, their noses turned away: the near one is free again
    for (const h of hunters) h.flight.orientation.setFromRotationMatrix(new THREE.Matrix4().lookAt(h.flight.position, at(5000, 0, 20000), new THREE.Vector3(0, 1, 0)));
    const fresh = new Bot(me, evenSkills(0.5));
    fresh.think(0, ships, f);
    expect(fresh.target).toBe(near);
  });

  it('counts only the hunters within its own sight, a storm\'s shorter reach included', () => {
    const f = field(false);
    const me = ship('Kessler', at(0), at(1));
    const near = ship('Laika', at(10000), at(1));
    // two hunters beyond the near one, their noses on it: within a storm-blind bot's sight of the prey, not of the bot
    const hunters = [ship('Vega', at(18000, 1000), at(-1, -0.1)), ship('Orion', at(18000, -1000), at(-1, 0.1))];
    const ships = [me, near, ...hunters];
    for (const s of [me, ...hunters]) s.team = 0;
    near.team = 1;
    const clear = new Bot(me, evenSkills(0.5));
    clear.think(0, ships, f);
    expect(clear.target).toBeNull();
    const blind = new Bot(me, evenSkills(0.5));
    blind.blind = true;
    blind.think(0, ships, f);
    expect(blind.target).toBe(near);
  });

  it('fight better the better their skills, but none fires sooner than a quick Host or aims like a machine', () => {
    // Kessler is the middling one, even in every skill
    expect(skillsOf('Kessler')).toEqual(evenSkills(0.5));
    for (const name of BOT_NAMES) {
      const { aim, reflexes } = skillsOf(name);
      expect(reactionOf(reflexes)).toBeGreaterThanOrEqual(0.15);
      expect(missOf(aim)).toBeGreaterThanOrEqual(0.2 - 1e-9);
    }
    for (let skill = 0; skill < 0.8; skill += 0.1) {
      expect(reactionOf(skill + 0.1)).toBeLessThanOrEqual(reactionOf(skill));
      expect(missOf(skill + 0.1)).toBeLessThan(missOf(skill));
    }
    // the middling bot's reaction and aim sit halfway between the worst and the best
    expect(reactionOf(0.5)).toBeCloseTo(0.3);
    expect(missOf(0.5)).toBeCloseTo(0.5);
    expect(meanSkill(skillsOf('Kessler'))).toBe(0.5);
  });

  it('give a bot whose name another browser made up the even skills, also a name every object inherits', () => {
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'Nobody']) expect(skillsOf(name)).toEqual(evenSkills(0.4));
  });

  it('time their start as a Host would, closer to BURN! the better their reflexes', () => {
    for (const r of [0, 0.5, 1]) for (const x of [0, 0.25, 0.5, 0.75, 1]) expect(Math.abs(startTiming(r, x))).toBeLessThanOrEqual(0.9);
    expect(Math.abs(startTiming(1, 0))).toBeLessThan(Math.abs(startTiming(0, 0)));
    expect(startTiming(0.5, 0.5)).toBe(0);
  });
});

describe("bots in Jupiter's air, by what a Host's HUD shows", () => {
  const jupiter = arenaById('giant')!.layout;
  /** Jupiter's field without its rocks: only the air, the deck and the pull. */
  const air = () => {
    const f = testField();
    f.generate(jupiter);
    f.asteroids.clear();
    return f;
  };
  /** A point `depth` (m) under the deck, `x` (m) off the field's center. */
  const deep = (depth: number, x = 0) => {
    const radius = jupiter.air!.radius;
    return at(x * 20, Math.sqrt(pow(radius - depth * 20, 2) - pow(x * 20, 2)) - radius);
  };
  /** The bot flies its ship `seconds` under the field's gravity and its air's drag (see game/environment, outside), `each` called after every step. */
  const fly = (f: AsteroidField, me: Ship, bot: Bot, seconds: number, each = () => {}) => {
    const outside = new THREE.Vector3();
    for (let t = 0; t < seconds; t += STEP) {
      pulled(f, me, outside);
      me.flight.update(STEP, bot.think(t, [me], f), outside);
      each();
    }
  };

  it('keep under the safe speed deep down and never let the air burn the hull', () => {
    const f = air();
    const me = ship('Kessler', deep(1500), at(1));
    const bot = new Bot(me, evenSkills(0.5));
    // a probe far off, deeper still: the bot wants to fly there as fast as it may
    bot.lure = deep(2200, 2500);
    const outside = new THREE.Vector3();
    let hottest = 0;
    let fastest = 0;
    let burnt = 0;
    for (let t = 0; t < 60; t += STEP) {
      // the game's rules (see game/environment, outside and Environment.friction): what pulls from outside, the clouds' shade, the air's heat
      pulled(f, me, outside);
      me.inShadow = altitudeIn(f.air!, me.flight.position) < 0;
      me.flight.update(STEP, bot.think(t, [me], f), outside);
      // the air's heat alone, with clean radiators: their clogging has a test of its own
      me.heat = Math.max(0, me.heat - me.cooling * STEP);
      const heat = heatInto(f.air!, altitudeIn(f.air!, me.flight.position), me.flight.velocity.length(), 0) * STEP;
      if (heat < 0) me.heat = Math.max(0, me.heat + heat);
      else burnt += airBurn(me, heat, STEP, MAX_HEAT);
      hottest = Math.max(hottest, me.heat);
      fastest = Math.max(fastest, me.flight.velocity.length() / safeSpeed(f.air!, altitudeIn(f.air!, me.flight.position), me.cooling));
    }
    expect(hottest).toBeLessThan(MAX_HEAT);
    expect(burnt).toBe(0);
    expect(fastest).toBeLessThan(1);
    // it did get on its way
    expect(me.flight.position.distanceTo(deep(1500))).toBeGreaterThan(20000);
  });

  it('climb out of the air once its heat alarm sounds', () => {
    const f = air();
    const me = ship('Kessler', deep(1800), at(1));
    me.inShadow = true;
    me.heat = 90;
    me.flight.velocity.set(4500, 0, 0);
    const bot = new Bot(me, evenSkills(0.5));
    bot.lure = deep(2000, 3000);
    const start = altitudeIn(f.air!, me.flight.position);
    fly(f, me, bot, 4);
    expect(altitudeIn(f.air!, me.flight.position)).toBeGreaterThan(start);
  });

  it('find a ship in the haze by radar farther than they see it, and fire only at what they see', () => {
    const f = air();
    const me = ship('Kessler', deep(1000), at(1));
    const bot = new Bot(me, evenSkills(1));
    // 2.2 km off a kilometer down: beyond the eye's 1,580 m, within the radar's 2.5 km
    const rival = ship('Halley', deep(1000, 2200), at(-1));
    let fired = false;
    for (let t = 0; t < 3; t += STEP) fired ||= bot.think(t, [me, rival], f).fire;
    expect(bot.target).toBe(rival);
    expect(fired).toBe(false);
    // 3.4 km off: beyond the radar too
    rival.flight.position.copy(deep(1000, 3400));
    bot.think(3, [me, rival], f);
    expect(bot.target).toBeNull();
  });

  it('turn to a ship that hit the drive from as far as its beam shows, beyond the lock warning', () => {
    const f = air();
    // a kilometer down: the eye sees 1,580 m, the lock warning reaches 1,050 m
    const me = ship('Kessler', deep(1000), at(1));
    const bot = new Bot(me, evenSkills(0.5));
    const ahead = ship('Laika', deep(1000, 300), at(1));
    const shooter = ship('Halley', deep(1000, -1300), at(1));
    bot.struck(shooter, 0);
    bot.think(0, [me, ahead, shooter], f);
    expect(bot.target).toBe(shooter);
  });

  it('keep the speed of a coil above the deck, where the air never heats a hull at the limit', () => {
    const f = air();
    const me = ship('Halley', deep(-400), at(1));
    me.flight.velocity.set(4960, 0, 0);
    const bot = new Bot(me, skillsOf('Halley'));
    bot.raceSpeed = MAX_SPEED;
    bot.waypoint = deep(-400, 6000);
    fly(f, me, bot, 1);
    expect(me.flight.velocity.length()).toBeGreaterThan(4800);
  });

  it('keep under the safe speed deep down while they dodge a rock', () => {
    const f = testField();
    const depth = 1800;
    // a rock just ahead, off the line of flight by about a ship's avoidance tube
    f.generate({ ...jupiter, count: 0, placements: [{ kind: 'rock', type: 0, scale: 8, position: deep(depth, 300).add(at(0, 0, 1500)), orientation: new THREE.Quaternion(), solid: false }] });
    const me = ship('Kessler', deep(depth), at(1));
    me.inShadow = true;
    const bot = new Bot(me, evenSkills(0.5));
    bot.raceSpeed = MAX_SPEED;
    bot.waypoint = deep(depth, 3000);
    me.flight.velocity.set(0.85 * safeSpeed(f.air!, altitudeIn(f.air!, me.flight.position), me.cooling), 0, 0);
    let fastest = 0;
    fly(f, me, bot, 5, () => (fastest = Math.max(fastest, me.flight.velocity.length() / safeSpeed(f.air!, altitudeIn(f.air!, me.flight.position), me.cooling))));
    expect(fastest).toBeLessThan(1);
  });

  it('fight over the clouds: rise out of them, and follow no probe, nor as a cautious bot a rival, down into them', () => {
    // under the deck with nothing to do but a probe deeper still: it rises over the deck instead
    const f = air();
    const me = ship('Kessler', deep(600), at(1));
    const bot = new Bot(me, evenSkills(0.5));
    bot.lure = deep(1200, 1500);
    fly(f, me, bot, 30);
    expect(altitudeIn(f.air!, me.flight.position)).toBeGreaterThan(0);
    // a cautious bot over the deck with a rival under it: it never sinks under 200 m over the deck after it
    const high = ship('Ceres', deep(-400), at(1));
    const hunter = new Bot(high, evenSkills(0.4));
    const rival = ship('Halley', deep(300, 600), at(-1));
    let lowest = Infinity;
    let hunted = false;
    const outside = new THREE.Vector3();
    for (let t = 0; t < 20; t += STEP) {
      pulled(f, high, outside);
      high.flight.update(STEP, hunter.think(t, [high, rival], f), outside);
      hunted ||= hunter.target === rival;
      lowest = Math.min(lowest, altitudeIn(f.air!, high.flight.position));
    }
    expect(hunted).toBe(true);
    expect(lowest).toBeGreaterThan(0);
  });

  it('follow a rival into the clouds when they are daring, and hide in them a while when hit', () => {
    // the bots' decisions draw on Math.random: seeded, so the test asks the same of them every run
    let seed = 7;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const f = air();
    const outside = new THREE.Vector3();
    const flyWith = (me: Ship, bot: Bot, others: Ship[], seconds: number, each: (t: number) => void = () => {}) => {
      for (let t = 0; t < seconds; t += STEP) {
        pulled(f, me, outside);
        me.flight.update(STEP, bot.think(t, [me, ...others], f), outside);
        each(t);
      }
    };
    // a daring hunter goes down after the rival under the deck
    const high = ship('Vega', deep(-400), at(1));
    const hunter = new Bot(high, evenSkills(0.9));
    const rival = ship('Halley', deep(300, 600), at(-1));
    let lowest = Infinity;
    flyWith(high, hunter, [rival], 20, () => (lowest = Math.min(lowest, altitudeIn(f.air!, high.flight.position))));
    expect(lowest).toBeLessThan(0);
    // hit over the deck, a cautious bot slips into the clouds, and is out of them again a while later
    const prey = ship('Kessler', deep(-150), at(1));
    const hidden = new Bot(prey, evenSkills(0.4));
    const shooter = ship('Halley', deep(-150, -1500), at(1));
    hidden.struck(shooter, 0);
    let dived = false;
    flyWith(prey, hidden, [], 40, () => (dived ||= altitudeIn(f.air!, prey.flight.position) < 0));
    expect(dived).toBe(true);
    expect(altitudeIn(f.air!, prey.flight.position)).toBeGreaterThan(0);
    random.mockRestore();
  });

  it('leave the clouds once they clog its radiators, however hard it is hit, a daring bot later than a cautious one', () => {
    const f = air();
    const outside = new THREE.Vector3();
    // under fire 200 m under the deck all the time from a ship 100 m off in the clouds, its
    // radiators half clogged already and clogging on as in the game
    const stay = (daring: number) => {
      const me = ship('Kessler', deep(200), at(1));
      me.clog = 0.5;
      const bot = new Bot(me, { ...evenSkills(0.5), daring });
      const shooter = ship('Halley', deep(200, -2000), at(1));
      let left = Infinity;
      for (let t = 0; t < 60; t += STEP) {
        bot.struck(shooter, t);
        const altitude = altitudeIn(f.air!, me.flight.position);
        me.clog = clogging(me.clog, altitude, STEP);
        pulled(f, me, outside);
        me.flight.update(STEP, bot.think(t, [me], f), outside);
        if (altitude > 0 && left === Infinity) left = t;
      }
      return left;
    };
    // the bots' own chance (their jinks, their wandering) from a fixed seed, so the run is the same every time
    let seed = 2584;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    try {
      expect(stay(0.1)).toBeLessThan(40);
      expect(stay(0.9)).toBeLessThan(60);
    } finally {
      random.mockRestore();
    }
  });

  it('dare a clog: half clogged and under fire, a daring bot still hides in the clouds, a cautious one climbs out', () => {
    const f = air();
    const outside = new THREE.Vector3();
    // the bots' own chance (their jinks, their wandering) held still, so only the clog decides
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const climb = (daring: number) => {
      const me = ship('Kessler', deep(150), at(1));
      me.clog = 0.5;
      const bot = new Bot(me, { ...evenSkills(0.5), daring });
      const shooter = ship('Halley', deep(150, -2000), at(1));
      for (let t = 0; t < 4; t += STEP) {
        bot.struck(shooter, t);
        pulled(f, me, outside);
        me.flight.update(STEP, bot.think(t, [me], f), outside);
      }
      return altitudeIn(f.air!, me.flight.position) - altitudeIn(f.air!, deep(150));
    };
    try {
      expect(climb(0.1)).toBeGreaterThan(0);
      expect(climb(0.9)).toBeLessThan(0);
    } finally {
      random.mockRestore();
    }
  });

  it('lose a ship that dived under the deck, seen at a slant from above it', () => {
    const f = air();
    const me = ship('Kessler', deep(-150), at(1));
    const bot = new Bot(me, evenSkills(0.5));
    const rival = ship('Halley', deep(-50, 1500), at(-1));
    bot.think(0, [me, rival], f);
    expect(bot.target).toBe(rival);
    rival.flight.position.copy(deep(100, 1500));
    bot.think(0.1, [me, rival], f);
    expect(bot.target).toBeNull();
  });
});

describe('bots near the black hole, by their escape gauge', () => {
  /** Event Horizon's field without its rocks: only the hole and its pull. */
  const hole = () => {
    const f = testField();
    f.generate(arenaById('hole')!.layout);
    f.asteroids.clear();
    return f;
  };
  /** Flies the bot under the hole's pull for `seconds`; returns its nearest distance to the horizon (units). */
  const fly = (f: AsteroidField, bot: Bot, me: Ship, seconds: number) => {
    const well = f.well!;
    const outside = new THREE.Vector3();
    let nearest = Infinity;
    for (let t = 0; t < seconds; t += STEP) {
      pulled(f, me, outside);
      me.flight.update(STEP, bot.think(t, [me], f), outside);
      nearest = Math.min(nearest, me.flight.position.distanceTo(well.position) - well.radius);
    }
    return nearest;
  };

  it('never fly into the hole for a probe on its far side', () => {
    for (const skill of [0, 0.5, 1]) {
      const f = hole();
      const me = ship('Kessler', at(30000), at(-1));
      const bot = new Bot(me, evenSkills(skill));
      bot.lure = at(-30000);
      expect(fly(f, bot, me, 60)).toBeGreaterThan(RADIUS * 2);
    }
  });

  it('burn out of a dive at the speed limit, straight at it from 1.5 km', () => {
    for (const skill of [0, 0.5, 1]) {
      const f = hole();
      const me = ship('Kessler', at(30000), at(-1));
      me.flight.velocity.set(-MAX_SPEED, 0, 0);
      const bot = new Bot(me, evenSkills(skill));
      bot.lure = at(-30000);
      expect(fly(f, bot, me, 20)).toBeGreaterThan(RADIUS * 2);
    }
  });
});

describe('the clone\'s body and sensors, the same for every ship', () => {
  it('strains under a full burn and recovers in the drift', () => {
    let strain = 0;
    for (let t = 0; t < 5; t += STEP) strain = strainAfter(strain, MAIN_THRUST, STEP);
    expect(strain).toBeGreaterThan(0.99);
    for (let t = 0; t < 3.1; t += STEP) strain = strainAfter(strain, 0, STEP);
    expect(strain).toBe(0);
    // the thrusters alone (4 g) barely strain it
    for (let t = 0; t < 5; t += STEP) strain = strainAfter(strain, 800, STEP);
    expect(strain).toBeLessThan(0.15);
  });

  it('flies its strain as a pilot does: eases off at its hold until it has recovered, the daring holding on longer', () => {
    // the hold rises with daring; past it a bot eases off, and stays easy until well under it
    expect(strainHold(0.9)).toBeGreaterThan(strainHold(0.1));
    const hold = strainHold(0.5);
    expect(easesOff(false, hold - 0.05, 0.5)).toBe(false);
    expect(easesOff(false, hold, 0.5)).toBe(true);
    expect(easesOff(true, hold - 0.2, 0.5)).toBe(true);
    expect(easesOff(true, hold - 0.4, 0.5)).toBe(false);
    // gently: the drive rests and the thrusters push under the 3 g a clone recovers below
    const c = { ...IDLE, thrust: 1, strafeX: 1, strafeY: -1, strafeZ: 0.5 };
    flyGently(c);
    expect(c.thrust).toBe(0);
    expect(hypot(c.strafeX, c.strafeY, c.strafeZ) * RCS_THRUST).toBeLessThan(3 * G);
    // in the round: a bot burning for a far goal lets its drive rest once its clone is strained,
    // until it has recovered, while one in danger (a nova close by) spends the strain to get away
    const f = field(false);
    const roamer = ship('Kessler', at(0), at(1));
    const bot = new Bot(roamer, skillsOf('Kessler'));
    roamer.flight.velocity.set(0, 0, 6000);
    let clock = 0;
    const thrustAt = (strain: number) => {
      let c = IDLE;
      for (const end = clock + 2; clock < end; clock += STEP) {
        roamer.strain = strain;
        c = bot.think(clock, [roamer], f);
      }
      return c.thrust + hypot(c.strafeX, c.strafeY, c.strafeZ);
    };
    const fresh = thrustAt(0);
    const strained = thrustAt(0.95);
    expect(strained).toBeLessThan(fresh);
    expect(strained).toBeLessThan(EASY_LIMIT);
    bot.flee = at(0, 0, 3000);
    expect(thrustAt(0.95)).toBeGreaterThan(EASY_LIMIT);
  });

  it('sees a nose locked, tracking or off, within the sensors\' reach', () => {
    const shooter = new FlightModel();
    shooter.reset(at(0), new THREE.Quaternion());
    // the nose is -Z
    expect(noseOn(shooter, at(0, 0, -20000), RADIUS)).toBe(2);
    expect(noseOn(shooter, at(RADIUS * 2, 0, -20000), RADIUS)).toBe(1);
    expect(noseOn(shooter, at(6000, 0, -20000), RADIUS)).toBe(0);
    expect(noseOn(shooter, at(0, 0, -LOCK_RANGE - 1), RADIUS)).toBe(0);
  });
});

describe('friendly fire: the own side is hit as any other, and bots hold their fire for it', () => {
  /** Ships of one side (Capture the Flag's, or every ship against the President's battleship). */
  const side = (...ships: Ship[]) => {
    for (const s of ships) s.team = 0;
  };

  it('ends a beam at the first hull on its line, a ship of the own side as any other', () => {
    const shooter = ship('Kessler', at(-8000), at(1));
    const ally = ship('Halley', at(0), at(1));
    const rival = ship('Laika', at(8000), at(1));
    side(shooter, ally);
    const hull = firstHull([shooter, ally, rival], shooter, at(-8000), at(1), LASER_RANGE);
    expect(hull?.ship).toBe(ally);
    expect(hull?.distance).toBeCloseTo(8000 - RADIUS, 0);
    // a dead ship takes no beam: it ends on the rival behind
    ally.alive = false;
    expect(firstHull([shooter, ally, rival], shooter, at(-8000), at(1), LASER_RANGE)?.ship).toBe(rival);
  });

  it('holds its laser while a ship of its own side is in its line of fire, and fires once the line is clear', () => {
    const f = field(false);
    // the rival flies away from the bot: its drive is open, the bot's nose on it
    const me = ship('Kessler', at(-8000), at(1));
    const ally = ship('Halley', at(0, RADIUS), at(0, 0, 1));
    const rival = ship('Laika', at(8000), at(1));
    side(me, ally);
    const fires = (ships: Ship[]) => {
      const bot = new Bot(me, evenSkills(1));
      let fired = false;
      for (let t = 0; t < 3; t += STEP) fired ||= bot.think(t, ships, f).fire;
      return fired;
    };
    expect(fires([me, ally, rival])).toBe(false);
    // well clear of the line, it is no reason to hold fire
    ally.flight.position.set(0, RADIUS * 4, 0);
    expect(fires([me, ally, rival])).toBe(true);
    // a ship of the other side in the way is fair game: the beam ends on it, and nothing holds the
    // trigger (whether the bot then fires at it, the nearer rival now, is its own choice)
    ally.flight.position.set(0, RADIUS, 0);
    ally.team = 1;
    expect(allyInLine(me, [me, ally, rival], f, me.flight.position, at(1), 24000, RADIUS)).toBe(false);
  });

  it('never holds fire or a torpedo for one of its own side close behind it', () => {
    const f = field(false);
    const me = ship('Kessler', at(-8000), at(1));
    const ally = ship('Halley', at(-8600), at(1));
    const rival = ship('Laika', at(8000), at(1));
    side(me, ally);
    expect(allyInLine(me, [me, ally, rival], f, me.flight.position, at(1), 24000, RADIUS)).toBe(false);
    ally.flight.position.set(-9000, 0, 0);
    expect(allyInLine(me, [me, ally, rival], f, me.flight.position, at(1), 16000, TORPEDO_CLEARANCE)).toBe(false);
    // close beside the line ahead it still counts
    ally.flight.position.set(-7800, RADIUS, 0);
    expect(allyInLine(me, [me, ally, rival], f, me.flight.position, at(1), 16000, TORPEDO_CLEARANCE)).toBe(true);
  });

  it('fires back at a ship that keeps hitting its drive though the prey it chases is out of sight', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.1);
    try {
      const f = field(false);
      const me = ship('Kessler', at(-8000), at(1));
      const thief = ship('Halley', at(100000), at(1));
      const attacker = ship('Laika', at(-12000), at(1));
      side(me);
      thief.team = attacker.team = 1;
      const bot = new Bot(me, evenSkills(1));
      bot.prey = thief;
      let fired = false;
      for (let t = 0; t < 6; t += STEP) {
        // the attacker's beam hits the drive once a second
        if (t % 1 < STEP) bot.struck(attacker, t);
        const controls = bot.think(t, [me, thief, attacker], f);
        fired ||= controls.fire && bot.target === attacker;
        me.flight.update(STEP, controls, new THREE.Vector3());
      }
      expect(fired).toBe(true);
    } finally {
      random.mockRestore();
    }
  });

  it('holds its laser at the battleship while one of its own side flies between', () => {
    const f = field(false);
    const me = ship('Kessler', at(0, -12000), at(0, 1));
    const ally = ship('Halley', at(0, -6000), at(1));
    side(me, ally);
    const bot = new Bot(me, evenSkills(0.5));
    bot.siege = at(0);
    bot.siegeHold.set(0, -12000, 0);
    bot.siegeClear = true;
    let fired = false;
    for (let t = 0; t < 3; t += STEP) fired ||= bot.think(t, [me, ally], f).fire;
    expect(fired).toBe(false);
    ally.alive = false;
    for (let t = 3; t < 6; t += STEP) fired ||= bot.think(t, [me, ally], f).fire;
    expect(fired).toBe(true);
  });

  it('sends no torpedo while one of its own side lies near the line to the lock, unless rock covers it', () => {
    const me = ship('Kessler', at(-12000), at(1));
    const lock = ship('Laika', at(12000), at(1));
    const ally = ship('Halley', at(-2000, RADIUS + TORPEDO_CLEARANCE / 2), at(1));
    side(me, ally);
    const clear = (f: AsteroidField) => !allyInLine(me, [me, ally, lock], f, me.flight.position, at(1), 24000, TORPEDO_CLEARANCE);
    expect(clear(field(false))).toBe(false);
    ally.flight.position.set(-2000, RADIUS + TORPEDO_CLEARANCE * 2, 0);
    expect(clear(field(false))).toBe(true);
    // beyond the lock, the torpedo goes off before it gets there
    ally.flight.position.set(16000, 0, 0);
    expect(clear(field(false))).toBe(true);
    // behind the rock at the origin, out of sight and out of reach of the blast
    ally.flight.position.set(1000, 0, 0);
    lock.flight.position.set(20000, 0, 0);
    expect(clear(field(true))).toBe(true);
  });

  it('sets off a nova core only among rivals, never with one of its own side inside the blast', () => {
    const radius = 16000;
    const me = ship('Kessler', at(0), at(1));
    const rivals = [ship('Laika', at(4000), at(1)), ship('Juno', at(-4000), at(1))];
    const ally = ship('Halley', at(0, radius * 0.9), at(1));
    side(me, ally);
    expect(novaWorth(me, [me, ...rivals], radius)).toBe(true);
    expect(novaWorth(me, [me, rivals[0]], radius)).toBe(false);
    expect(novaWorth(me, [me, ...rivals, ally], radius)).toBe(false);
    ally.flight.position.set(0, radius * 1.1, 0);
    expect(novaWorth(me, [me, ...rivals, ally], radius)).toBe(true);
  });

  it("sets off a nova core at the battleship's parts, on less the longer it holds it, and never stays silent for good, but never with one of its own side inside", () => {
    const radius = 16000;
    const me = ship('Kessler', at(0), at(1));
    const ally = ship('Halley', at(0, radius * 0.9), at(1));
    side(me, ally);
    const rival = ship('Laika', at(radius * 0.9), at(1));
    // the battleship's parts within the blast, three torpedoes' worth and more: worth it, with nobody else around
    expect(novaWorth(me, [me], radius, 0, NOVA_SIEGE)).toBe(true);
    expect(novaWorth(me, [me], radius, 0, NOVA_SIEGE - 1)).toBe(false);
    // a single rival at the blast's edge: only once it has waited for a crowd
    expect(novaWorth(me, [me, rival], radius, NOVA_PATIENCE - 1)).toBe(false);
    expect(novaWorth(me, [me, rival], radius, NOVA_PATIENCE)).toBe(true);
    // nobody at all: only once it has held the core long enough to want its laser back
    expect(novaWorth(me, [me], radius, NOVA_SHED - 1)).toBe(false);
    expect(novaWorth(me, [me], radius, NOVA_SHED)).toBe(true);
    // one of its own side inside the blast: never, whatever it would take
    for (const held of [0, NOVA_PATIENCE, NOVA_SHED * 10]) expect(novaWorth(me, [me, rival, ally], radius, held, NOVA_SIEGE * 10)).toBe(false);
  });
});

describe('several against one', () => {
  it('only the two nearest raiders press the Host with their own skills, the rest held back, and one shot down lets the next press', () => {
    const host = ship('Host', new THREE.Vector3(), new THREE.Vector3(0, 0, 1));
    const raiders = [3000, 1000, 2000, 4000].map((z, i) => new Bot(ship(`r${i}`, new THREE.Vector3(0, 0, z), new THREE.Vector3(0, 0, -1)), evenSkills(0.5)));
    pressOn(raiders, host);
    expect(raiders.map((b) => b.pressing)).toEqual([false, true, true, false]);
    expect(raiders.filter((b) => b.skills === b.own)).toHaveLength(PRESSING);
    expect(raiders[0].skills.aim).toBeLessThan(raiders[0].own.aim);
    // the pressers are kept while they live, though another comes nearer
    raiders[3].ship.flight.position.set(0, 0, 10);
    pressOn(raiders, host);
    expect(raiders.map((b) => b.pressing)).toEqual([false, true, true, false]);
    // one down: the nearest of the rest takes its place
    raiders[1].ship.alive = false;
    pressOn(raiders, host);
    expect(raiders.map((b) => b.pressing)).toEqual([false, false, true, true]);
    expect(raiders[3].skills).toBe(raiders[3].own);
    // two left: both press in full
    raiders[2].ship.alive = false;
    pressOn(raiders, host);
    expect(raiders.filter((b) => b.ship.alive).every((b) => b.skills === b.own)).toBe(true);
  });
});

describe('bots perceive and decide as a pilot does', () => {
  it('think in turns, one a step in a fixed rotation, more only where a bot would wait longer than TURN_GAP, never a turn left out', () => {
    const me = ship('Kessler', at(0), at(1));
    const deal = (count: number, dt: number, steps: number) => {
      const bots = Array.from({ length: count }, () => new Bot(me, evenSkills(0.5)));
      const turns = new Turns();
      const last = bots.map(() => 0);
      let longest = 0;
      let most = 0;
      for (let step = 1; step <= steps; step++) {
        turns.deal(bots, dt);
        most = Math.max(most, bots.filter((bot) => turns.has(bot)).length);
        bots.forEach((bot, i) => {
          if (!turns.has(bot)) return;
          longest = Math.max(longest, step - last[i]);
          last[i] = step;
        });
      }
      return { most, longest: longest * dt };
    };
    // seven bots at 60 frames a second: one turn a step, each bot's every seven steps (about 8.6 a second)
    expect(deal(7, 1 / 60, 600)).toEqual({ most: 1, longest: 7 / 60 });
    // at 30 (and in a time-lapse's steps of a thirtieth): still one a step, about 4.3 a second each
    expect(deal(7, 1 / 30, 300)).toEqual({ most: 1, longest: 7 / 30 });
    // one bot alone thinks every step
    expect(deal(1, 1 / 30, 30)).toEqual({ most: 1, longest: 1 / 30 });
    // many bots, or long steps: as many turns a step as keep every bot within TURN_GAP
    for (const [count, dt] of [
      [20, 1 / 30],
      [12, 1 / 20],
      [40, 1 / 30],
    ]) {
      const { most, longest } = deal(count, dt, 600);
      expect(most).toBeGreaterThan(1);
      expect(longest).toBeLessThanOrEqual(TURN_GAP + dt + 1e-9);
    }
  });

  it('between its turns flies by hand what the last one decided: the nose stays on the target and the trigger is pulled by the reaction time', () => {
    const f = field(false);
    const me = ship('Kessler', at(0), at(1));
    const rival = ship('Laika', at(8000), at(1));
    const bot = new Bot(me, evenSkills(1));
    const gravity = new THREE.Vector3();
    let fired = false;
    // one turn at the start, then only the hand for two seconds
    for (let t = 0; t < 2; t += STEP) {
      const c = bot.think(t, [me, rival], f, t === 0);
      fired ||= c.fire;
      me.flight.update(STEP, c, gravity);
      rival.flight.update(STEP, IDLE, gravity);
    }
    expect(bot.target).toBe(rival);
    expect(fired).toBe(true);
  });

  it('answers a hit in the drive only in its next turn: the hand flies on meanwhile', () => {
    const f = field(false);
    const me = ship('Kessler', at(0), at(1));
    const ahead = ship('Laika', at(10000), at(1));
    const shooter = ship('Halley', at(-6000), at(1));
    const bot = new Bot(me, evenSkills(0.5));
    bot.think(0, [me, ahead], f);
    expect(bot.target).toBe(ahead);
    // struck in the drive from behind: no turn yet, nothing changes
    bot.struck(shooter, 0.05);
    bot.think(0.05, [me, ahead, shooter], f, false);
    expect(bot.target).toBe(ahead);
    // its next turn turns it to the shooter
    bot.think(0.1, [me, ahead, shooter], f, true);
    expect(bot.target).toBe(shooter);
  });

  it('sees fully only what lies in the chase camera\'s view, widened a little; beside the hull at a shove\'s reach is in it', () => {
    const me = ship('Kessler', at(0), at(1));
    const bot = new Bot(me, evenSkills(0.5));
    // ahead, off the nose, at the edges of the picture: in view
    expect(bot.inView(at(10000))).toBe(true);
    expect(bot.inView(at(10000, 0, 18000))).toBe(true);
    expect(bot.inView(at(10000, 9000))).toBe(true);
    // far out to the side or above, and behind: not
    expect(bot.inView(at(10000, 0, 30000))).toBe(false);
    expect(bot.inView(at(10000, 16000))).toBe(false);
    expect(bot.inView(at(-10000))).toBe(false);
    expect(bot.inView(at(0, 0, 20000))).toBe(false);
    // a rival right beside the hull, 50 m off, as the camera behind the ship shows it
    expect(bot.inView(at(0, 0, RADIUS * 3))).toBe(true);
  });

  it('knows of a ship behind it only what its last glance at the radar and the screen\'s edge showed: where it was then, and never one behind rock', () => {
    const me = ship('Kessler', at(0), at(1));
    const rival = ship('Laika', at(-10000), at(-1));
    // the bot's first turn is a glance: the ship behind shows, and the bot turns to where it was
    const bot = new Bot(me, evenSkills(0));
    bot.think(0, [me, rival], field(false));
    expect(bot.target).toBe(rival);
    // it moves on; the bot's next turns still know it where the glance showed it, until it looks again
    rival.flight.position.set(-10000, 0, 20000);
    for (let t = STEP; t < 0.9; t += STEP) bot.think(t, [me, rival], field(false));
    expect(bot.target).toBe(rival);
    // behind rock, no glance shows it: the bot knows nothing of it however long it flies
    const me2 = ship('Kessler', at(8000), at(1));
    const hidden = ship('Laika', at(-8000), at(1));
    const other = new Bot(me2, evenSkills(1));
    const rock = field(true);
    for (let t = 0; t < 5; t += STEP) other.think(t, [me2, hidden], rock);
    expect(other.target).toBeNull();
  });

  it('casts the five lines of its way ahead among the pieces the tube may meet, finding to the bit what every line cast against the whole field finds', () => {
    const random = new Randomizer(7);
    const wall = RADIUS * 3;
    const pieces: Asteroid[] = [];
    const direction = new THREE.Vector3();
    const across = new THREE.Vector3();
    const across2 = new THREE.Vector3();
    const origin = new THREE.Vector3();
    let hits = 0;
    for (const id of ['belt', 'rings', 'junkyard', 'valhalla', 'crack']) {
      const f = testField();
      f.generate(arenaById(id)!.layout);
      for (let i = 0; i < 300; i++) {
        const position = at(random.range(-40000, 40000), random.range(-8000, 8000), random.range(-40000, 40000));
        direction.set(random.range(-1, 1), random.range(-0.4, 0.4), random.range(-1, 1)).normalize();
        const length = random.range(2000, 22000);
        across.crossVectors(direction, Math.abs(direction.y) < 0.9 ? at(0, 1) : at(1)).normalize();
        across2.crossVectors(direction, across);
        f.piecesAlong(position, direction, length, wall, pieces);
        for (let k = 0; k < 5; k++) {
          origin.copy(position);
          if (k > 0) origin.addScaledVector(k < 3 ? across : across2, k % 2 ? wall : -wall);
          for (const max of [length, length * random.nextFloat()]) {
            const whole = f.raycast(origin, direction, max, true);
            const wholeHit = whole && { distance: whole.distance, asteroid: whole.asteroid, part: whole.part, center: whole.center.clone() };
            const among = f.raycastAmong(pieces, origin, direction, max, true);
            expect(among === null).toBe(wholeHit === null);
            if (!wholeHit || !among) continue;
            hits++;
            expect(among.distance).toBe(wholeHit.distance);
            expect(among.asteroid).toBe(wholeHit.asteroid);
            expect(among.part).toBe(wholeHit.part);
            expect(among.center.equals(wholeHit.center)).toBe(true);
          }
        }
      }
    }
    expect(hits).toBeGreaterThan(500);
  });
});
