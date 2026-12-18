import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { IDLE } from '../input/input';
import { COMPUTER } from '../music/lines';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { callLog, emptyField, recordingCabin, shipFor, type Writable } from '../test/round';
import { ARENA_GRACE } from '../world/arena';
import { DEFAULT_ARENA } from '../world/arenas';
import type { Raiders } from './botbrief';
import type { Course } from './race';
import { NO_CLONE_SECONDS, ShipStep, type StepWorld } from './shipstep';
import { FLARE_BURN, FLARE_HEAT, FLARE_SHADE, FLARE_START, flareCenter } from './survival';

const field = emptyField(DEFAULT_ARENA);
/** The field with some of its members set otherwise (a world's pull, the field time, the shade). */
const fieldWith = (over: object): StepWorld['field'] => Object.assign(Object.create(field), over);

/** A round with the own clone `me` (a Host's, local); every part's and cue's call kept in order, a ship by its id. */
function round() {
  const me = shipFor('me', 'human', true);
  const ships: Ship[] = [me];
  const { calls, log } = callLog(true);
  const world: Writable<StepWorld> = {
    ships,
    bots: [],
    field,
    scrapes: { enabled: false },
    school: null,
    course: null,
    roundOver: false,
    survival: false,
    venue: { sunlight: 0.5 },
    sunDirection: new THREE.Vector3(1, 0, 0),
    jumpers: null,
    spectating: false,
    brakePhase: 'off',
  };
  const out = new Set<Ship>();
  const down = new Set<Ship>();
  const watching = { now: false };
  const director = { handPickedUntil: -Infinity };
  const helm = { flipping: false, flipAligned: false, brake: { rested: false } };
  const thought = { ...IDLE, fire: true };
  const cabin = recordingCabin();
  const step = new ShipStep(
    world,
    {
      actors: { staysDown: (ship) => down.has(ship), turnDrone: log('turnDrone') },
      lastStanding: { out: (ship) => out.has(ship), watching: () => watching.now },
      turns: { has: () => true },
      botBrief: {
        think: (bot, turn, now) => (log('think')(bot.ship, turn, now), thought),
        act: (bot, clamped) => log('act')(bot.ship, clamped),
      },
      environment: { friction: log('friction'), keepInArena: log('keepInArena'), burn: (ship, strength, heat, hull) => log('burn')(ship, strength, heat, hull), scorch: log('scorch') },
      race: { passGates: log('passGates') },
      shipContacts: { scrapeRemote: log('scrapeRemote'), collide: log('collide'), hitWreckage: log('hitWreckage') },
      cometPlay: { strike: log('strike') },
      director,
      helm: helm as never,
    },
    cabin,
    { exhaust: log('exhaust'), fire: log('fire'), respawn: log('respawn'), sponsorBreak: log('sponsorBreak'), noClone: log('noClone') },
  );
  /** A ship of the round, run by this browser (a bot, if `bot`) or by another (`owner`). */
  const add = (id: string, bot = false, owner: string | null = null) => {
    const ship = shipFor(id);
    ship.owner = owner;
    ship.flight.position.set(ships.length * 4000, 0, 0);
    ships.push(ship);
    if (bot) world.bots = [...world.bots, { ship } as Bot];
    return ship;
  };
  return { me, ships, world, out, down, watching, director, helm, thought, cabin, step, calls, add };
}

describe('every ship of a round stepped', () => {
  it('flies a ship this browser runs in the game’s order: the drone turned, friction, the gates, the edge, its contacts, the comet, wreckage, the sun, its trail', () => {
    const r = round();
    r.world.course = { track: null } as unknown as Course;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls).toEqual([
      ['turnDrone', 'me', 'me'],
      ['friction', 'me', 0.05, 10],
      ['passGates', 'me', expect.anything()],
      ['keepInArena', 'me', 10],
      ['collide', 'me', 0.05, 10],
      ['strike', 'me', 10],
      ['hitWreckage', 'me', 10],
      ['scorch', 'me', 0.05, 10],
      ['exhaust', 'me', 0.05],
    ]);
    expect(r.me.sunlight).toBe(0.5);
    // no gate counts once the round is over
    r.calls.length = 0;
    r.world.roundOver = true;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls.map((call) => call[0])).not.toContain('passGates');
  });

  it('tells a bot on its turn what to fly before it flies, and fires its laser when the flight model says so', () => {
    const r = round();
    r.add('bot1', true);
    r.step.fly(0.05, 10, r.me, IDLE, false);
    const calls = r.calls.filter((call) => call[1] === 'bot1');
    expect(calls.slice(0, 3)).toEqual([
      ['think', 'bot1', true, 10],
      ['act', 'bot1', false],
      ['turnDrone', 'bot1', 'me'],
    ]);
    expect(calls.map((call) => call[0])).toContain('fire');
  });

  it('holds every ship in the opening’s clamps: no push, no pull, no shot', () => {
    const r = round();
    r.add('bot1', true);
    r.me.flight.velocity.set(100, 0, 0);
    r.step.fly(0.05, 10, r.me, { ...IDLE, fire: true }, true);
    expect(r.me.flight.velocity.length()).toBe(0);
    expect(r.calls.filter((call) => call[0] === 'fire')).toEqual([]);
    expect(r.calls.filter((call) => call[0] === 'act')).toEqual([['act', 'bot1', true]]);
  });

  it('a raider who spares clones holds its fire off a drive; one of the Loose fires off one', () => {
    const r = round();
    const raider = r.add('bot1', true);
    r.world.jumpers = { bots: [{ ship: raider }], spares: true, hooks: false, blanks: false } as unknown as Raiders;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls.filter((call) => call[0] === 'fire' && call[1] === 'bot1')).toEqual([]);
    expect(r.thought.fire).toBe(true);
    const loose = round();
    const tug = loose.add('bot1', true);
    loose.world.jumpers = { bots: [{ ship: tug }], spares: false, hooks: true, blanks: false } as unknown as Raiders;
    loose.step.fly(0.05, 10, loose.me, IDLE, false);
    expect(loose.calls.filter((call) => call[0] === 'fire' && call[1] === 'bot1')).toHaveLength(1);
  });

  it('follows a ship another browser runs: its synced flight, its scrape marks on a world’s ground, its trail', () => {
    const r = round();
    const theirs = r.add('p:a', false, 'a');
    r.world.scrapes = { enabled: true };
    r.world.field = fieldWith({ fall: 1 });
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls.filter((call) => call[1] === 'p:a')).toEqual([
      ['scrapeRemote', 'p:a', 10],
      ['exhaust', 'p:a', 0.05],
    ]);
    // a dead one only waits for its owner
    theirs.alive = false;
    r.calls.length = 0;
    r.world.field = field;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls.filter((call) => call[1] === 'p:a')).toEqual([]);
  });

  it('prints a dead ship’s next clone once its wait is over; the drill’s people and Last Clone Standing’s out stay down', () => {
    const r = round();
    const bot = r.add('bot1', true);
    bot.alive = false;
    bot.respawnAt = 20;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    r.down.add(bot);
    r.step.fly(0.05, 30, r.me, IDLE, false);
    r.down.clear();
    r.out.add(bot);
    r.step.fly(0.05, 30, r.me, IDLE, false);
    expect(r.calls.filter((call) => call[0] === 'respawn')).toEqual([]);
    r.out.clear();
    r.step.fly(0.05, 30, r.me, IDLE, false);
    expect(r.calls.filter((call) => call[0] === 'respawn')).toEqual([['respawn', 'bot1']]);
  });

  it('boots the own clone after a sponsor break, at once in the flight school and on a track', () => {
    const r = round();
    r.me.alive = false;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls).toEqual([['sponsorBreak']]);
    r.calls.length = 0;
    r.world.course = { track: {} } as unknown as Course;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    r.world.course = null;
    r.world.school = { lastClone: false };
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls).toEqual([
      ['respawn', 'me'],
      ['respawn', 'me'],
    ]);
  });

  it('goes black for NO_CLONE_SECONDS when the last clone dies, then tries again', () => {
    const r = round();
    r.world.school = { lastClone: true };
    r.me.alive = false;
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls).toEqual([['noClone', true]]);
    expect(r.me.respawnAt).toBe(10 + NO_CLONE_SECONDS);
    r.step.fly(0.05, 10 + NO_CLONE_SECONDS, r.me, IDLE, false);
    expect(r.calls.slice(1)).toEqual([
      ['noClone', false],
      ['respawn', 'me'],
    ]);
    // a new round starts with the screen clear
    r.calls.length = 0;
    r.step.reset();
    expect(r.calls).toEqual([['noClone', false]]);
  });

  it('burns a ship in the solar flare, less in a rock’s shade', () => {
    const r = round();
    r.world.survival = true;
    const clock = FLARE_START + 120;
    r.world.field = fieldWith({ clock, blocked: () => false });
    flareCenter(clock, r.me.flight.position);
    r.step.fly(0.05, 10, r.me, IDLE, false);
    r.world.field = fieldWith({ clock, blocked: () => true });
    r.step.fly(0.05, 10, r.me, IDLE, false);
    expect(r.calls.filter((call) => call[0] === 'burn')).toEqual([
      ['burn', 'me', 1, FLARE_HEAT, FLARE_BURN],
      ['burn', 'me', FLARE_SHADE, FLARE_HEAT, FLARE_BURN],
    ]);
  });
});

describe('the own clone’s status line', () => {
  it('names the pilot a watching Host follows: the field, its own pick, the director’s', () => {
    const r = round();
    const pilot = r.add('bot1');
    r.world.spectating = true;
    r.step.status(10, r.me, r.me);
    r.step.status(10, r.me, pilot);
    r.director.handPickedUntil = 20;
    r.step.status(10, r.me, pilot);
    r.world.spectating = false;
    r.watching.now = true;
    r.step.status(10, r.me, r.me);
    r.step.status(10, r.me, pilot);
    expect(r.cabin.calls.map((call) => call[2])).toEqual([
      'Tournament full · watching the field · Tab: next pilot · you fly as soon as a place is free',
      'Tournament full · watching bot1 (live, the director cuts) · Tab: next pilot · you fly as soon as a place is free',
      'Tournament full · watching bot1 (your pick) · Tab: next pilot · you fly as soon as a place is free',
      'Out · watching the field · Tab: next pilot',
      'Out · watching bot1 · Tab: next pilot',
    ]);
  });

  it('calls the clone back from the arena’s edge, Nicole once an excursion', () => {
    const r = round();
    r.me.outsideSince = 8;
    r.step.status(10, r.me, r.me);
    r.step.status(10.5, r.me, r.me);
    expect(r.cabin.calls).toEqual([
      ['flash', 10, `Return to the field — charge in ${(ARENA_GRACE - 2).toFixed(1)}s`, 0.2],
      ['say', COMPUTER.charge, 'urgent'],
      ['flash', 10.5, `Return to the field — charge in ${(ARENA_GRACE - 2.5).toFixed(1)}s`, 0.2],
    ]);
    r.me.outsideSince = null;
    r.step.status(11, r.me, r.me);
    r.world.school = { lastClone: false };
    r.me.outsideSince = 11;
    r.step.status(12, r.me, r.me);
    expect(r.cabin.calls.slice(3)).toEqual([
      ['flash', 12, 'Return to the field', 0.2],
      ['say', COMPUTER.arena, 'urgent'],
    ]);
    // the charge's count stops at zero
    r.world.school = null;
    r.step.status(11 + ARENA_GRACE * 2, r.me, r.me);
    expect(r.cabin.calls.at(-1)?.[2]).toBe('Return to the field — charge in 0.0s');
  });

  it('shows the flip, the brake and the nanobots at work, the brake and the nanobots only for a clone alive', () => {
    const r = round();
    const shown = () => {
      r.step.status(10, r.me, r.me);
      return r.cabin.calls.length ? r.cabin.calls.splice(0)[0][2] : null;
    };
    r.helm.flipping = true;
    expect(shown()).toBe('Flip');
    r.helm.flipAligned = true;
    expect(shown()).toBe('Flipped · drive brakes');
    r.helm.flipping = false;
    r.world.brakePhase = 'brake';
    expect(shown()).toBe('Braking');
    r.helm.brake.rested = true;
    expect(shown()).toBe('At rest');
    r.world.brakePhase = 'return';
    expect(shown()).toBe('Back on target');
    r.me.alive = false;
    expect(shown()).toBe(null);
    r.world.brakePhase = 'off';
    r.me.mending = true;
    expect(shown()).toBe(null);
    r.me.alive = true;
    expect(shown()).toBe('Nanobots repairing');
    r.me.mending = false;
    expect(shown()).toBe(null);
  });
});
