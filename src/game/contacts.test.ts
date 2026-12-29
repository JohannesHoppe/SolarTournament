import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { arenaById } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import { boxLayout, junkField } from '../test/field';
import { destroyedLog, recordingCabin, recordingSparks, shipFor, testField, type Call } from '../test/round';
import { impactDamage, RAM_SAFE, SAFE_IMPACT } from '../ship/impact';
import { MAX_HULL, type Ship } from '../ship/ship';
import type { Wreck } from '../world/wrecks';
import { WRECK_CRUMPLE } from '../world/wrecks';
import { ShipContacts, type ContactWorld } from './contacts';
import { SHOVE_SPEED } from './deaths';
import type { Fleet } from './fleet';
import type { Course } from './race';
import type { FlightSchool } from './school';

const v = (x: number, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The box's top face (units over the middle, see boxLayout). */
const TOP = 200;

const boxField = testField();
boxField.generate(boxLayout());
const groundField = testField();
groundField.generate(boxLayout('contacts', true));

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** A round's contacts over `field`, the own ship `me` among `ships`, every port recording. */
function round(field: AsteroidField, ships: Ship[], over: Partial<Mutable<ContactWorld>> = {}) {
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const { destroyed, deaths } = destroyedLog();
  const scraped: Call[] = [];
  const sent: Call[] = [];
  const removed: Wreck[] = [];
  const world: Mutable<ContactWorld> = {
    field,
    school: null,
    wrecks: { overlap: () => null, remove: (w: Wreck) => void removed.push(w) } as unknown as ContactWorld['wrecks'],
    rings: [],
    course: null,
    fleet: null,
    me: ships.find((s) => s.isLocal) ?? null,
    ships,
    scrapes: { add: (ship, at) => void scraped.push(['add', (ship as Ship).id, at.y]) },
    solids: { gateStruck: -1, touchesRing: () => false },
    online: { sendStrike: (state, round, ship) => void sent.push(['strike', state.id, round, ship.id]), sendWreck: (id) => void sent.push(['wreck', id]) },
    roundId: 7,
    destroyed,
    ...over,
  };
  return { contacts: new ShipContacts(world, sparks, cabin), world, sparks, cabin, deaths, scraped, sent, removed };
}

/** A ship of this browser (`local`: the Host's) at `at`, flying at `velocity`, where it stood a frame ago too. */
function flying(id: string, at: THREE.Vector3, velocity: THREE.Vector3, local = true): Ship {
  const ship = shipFor(id, 'human', local);
  ship.flight.position.copy(at);
  ship.previous.copy(at);
  ship.flight.velocity.copy(velocity);
  return ship;
}

const names = (calls: readonly Call[]) => calls.map((c) => c[0]);

describe('a ship against the field', () => {
  let ship: Ship;
  beforeEach(() => {
    ship = flying('host', v(0, 0, TOP + 300), v(0, 0, -50));
    ship.flight.position.z = TOP + ship.radius - 50;
  });

  it('bounces off a surface along its outward normal, a gentle touch with nothing more than a scrape felt', () => {
    const { contacts, sparks, cabin } = round(boxField, [ship]);
    contacts.collide(ship, 1 / 60, 5);
    expect(ship.flight.position.z).toBeGreaterThanOrEqual(TOP + ship.radius - 1);
    expect(ship.flight.velocity.z).toBeGreaterThanOrEqual(0);
    expect(contacts.lastScrape).toBe(5);
    expect(sparks.calls).toEqual([]);
    expect(cabin.calls).toEqual([]);
    expect(ship.hull).toBe(MAX_HULL);
  });

  it('throws sparks between 0.4 of SAFE_IMPACT and SAFE_IMPACT, and hurts only above it', () => {
    ship.flight.velocity.set(0, 0, -SAFE_IMPACT * 0.7);
    const soft = round(boxField, [ship]);
    soft.contacts.collide(ship, 1 / 60, 5);
    expect(names(soft.sparks.calls)).toEqual(['sparks']);
    expect(names(soft.cabin.calls)).toEqual(['play']);
    expect(ship.hull).toBe(MAX_HULL);

    const hard = flying('host', v(0, 0, TOP + ship.radius - 50), v(0, 0, -SAFE_IMPACT * 3));
    const hit = round(boxField, [hard]);
    hit.contacts.collide(hard, 1 / 60, 5);
    expect(hard.hull).toBeLessThan(MAX_HULL);
    expect(MAX_HULL - hard.hull).toBeLessThanOrEqual(impactDamage(SAFE_IMPACT * 3) + 1e-9);
    expect(names(hit.cabin.calls)).toEqual(['play', 'damaged', 'flash', 'say', 'linkHit']);
    expect(hit.deaths).toEqual([]);
  });

  it('breaks up on a hard enough impact, told as a death on rock with its speed', () => {
    const hard = flying('bot', v(0, 0, TOP + 300), v(0, 0, -SAFE_IMPACT * 4), false);
    hard.flight.position.z = TOP + hard.radius - 50;
    hard.hull = 1;
    const { contacts, deaths, cabin } = round(boxField, [hard]);
    contacts.collide(hard, 1 / 60, 5);
    expect(cabin.calls).toEqual([]);
    expect(deaths).toHaveLength(1);
    expect(deaths[0]).toMatchObject({ victim: hard, killer: null, cause: 'rock', what: 'rock' });
    expect(deaths[0].impact).toBeGreaterThan(SAFE_IMPACT);
  });

  it('stops where its path first met a piece when it moved farther than its radius in a frame', () => {
    const fast = flying('host', v(0, 0, 3000), v(0, 0, -6000 * 60));
    fast.flight.position.set(0, 0, -3000);
    const { contacts } = round(boxField, [fast]);
    contacts.collide(fast, 1 / 60, 5);
    expect(fast.flight.position.z).toBeGreaterThan(TOP);
  });

  it('is swallowed by a well, its protection no help', () => {
    const field = testField();
    field.generate(boxLayout());
    field.well = { position: v(50000), radius: 1000, surfaceGravity: 1 } as AsteroidField['well'] & object;
    const lost = flying('host', v(50000), v(0));
    lost.protectedUntil = 100;
    const { contacts, deaths } = round(field, [lost]);
    contacts.collide(lost, 1 / 60, 5);
    expect(lost.alive).toBe(false);
    expect(deaths.map((d) => d.cause)).toEqual(['well']);
  });

  it('bounces off the battleship moving at its velocity, off a ring and off a moored hull', () => {
    const at = v(20000);
    const press = (normal: THREE.Vector3) => normal.set(1, 0, 0);
    const fleet = { velocity: v(0), resolve: (_p: THREE.Vector3, _r: number, _c: number, n: THREE.Vector3) => !!press(n) } as unknown as Fleet;
    const a = flying('host', at, v(-SAFE_IMPACT * 2));
    const fleetRound = round(boxField, [a], { fleet });
    fleetRound.contacts.collide(a, 1 / 60, 5);
    expect(a.flight.velocity.x).toBeGreaterThan(0);
    expect(a.hull).toBeLessThan(MAX_HULL);

    const b = flying('host', at, v(-SAFE_IMPACT * 2));
    const ringRound = round(boxField, [b], { solids: { gateStruck: -1, touchesRing: (_p, _r, n) => !!press(n) } });
    ringRound.contacts.collide(b, 1 / 60, 5);
    expect(b.flight.velocity.x).toBeGreaterThan(0);

    const c = flying('host', at, v(-SAFE_IMPACT * 2));
    const school = { touchesHull: (_p: THREE.Vector3, _r: number, n: THREE.Vector3) => !!press(n) } as unknown as FlightSchool;
    const hullRound = round(boxField, [c], { school });
    hullRound.contacts.collide(c, 1 / 60, 5);
    expect(c.flight.velocity.x).toBeGreaterThan(0);
  });

  it('notes in the log where a ship crashed into a race gate it struck', () => {
    const crash = flying('bot', v(20000), v(-SAFE_IMPACT * 5), false);
    crash.hull = 1;
    const ring = { center: v(20000, 0, 400), facing: v(0, 0, 1), radius: 2000 };
    const { contacts, deaths } = round(boxField, [crash], {
      rings: [ring],
      course: { points: [v(0), v(1)] } as unknown as Course,
      solids: { gateStruck: 0, touchesRing: (_p, _r, n) => !!n.set(1, 0, 0) },
    });
    contacts.collide(crash, 1 / 60, 5);
    expect(deaths[0]).toMatchObject({ cause: 'rock', what: 'gate' });
    expect(deaths[0].note).toMatch(/^gate 0 out 0 m along -20 m at 90° next 0$/);
  });
});

describe('a ship over a world\'s ground', () => {
  /** A ship 30 units into the ground's top (up along y), flying at `velocity`, stepped a frame of `dt`. */
  function onGround(velocity: THREE.Vector3, local = true, dt = 1 / 60) {
    const ship = flying(local ? 'host' : 'bot', v(0), velocity, local);
    ship.flight.position.y = ship.previous.y = TOP + ship.radius - 30;
    const r = round(groundField, [ship]);
    r.contacts.collide(ship, dt, 3);
    return { ship, ...r };
  }

  it('glides along it, leaving its scrape marks, and a dive at speed hurts as on rock', () => {
    const glide = onGround(v(0, -50, 0));
    expect(glide.contacts.lastGlide).toBe(3);
    expect(glide.contacts.lastScrape).toBe(3);
    expect(names(glide.scraped)).toEqual(['add']);
    expect(glide.cabin.calls).toEqual([]);
    expect(glide.ship.flight.velocity.y).toBeGreaterThanOrEqual(0);

    expect(onGround(v(0, -SAFE_IMPACT * 3, 0)).ship.hull).toBeLessThan(MAX_HULL);
    expect(onGround(v(0, -SAFE_IMPACT * 20, 0), false).deaths.map((d) => d.what)).toEqual(['ground']);
  });

  it('throws sparks under a hull gliding fast along it', () => {
    // a second's frame: the sparks' chance comes to certainty
    const { sparks, cabin } = onGround(v(4000, 0, 0), true, 1);
    expect(names(sparks.calls)).toEqual(['sparks']);
    expect(names(cabin.calls)).toEqual(['play']);
  });

  it('marks the ground under another browser\'s ship only where its hull touches it', () => {
    const near = flying('peer', v(0, TOP + 100, 0), v(0), false);
    const far = flying('peer2', v(0, TOP + 5000, 0), v(0), false);
    const { contacts, scraped } = round(groundField, [near, far]);
    contacts.scrapeRemote(near, 1);
    contacts.scrapeRemote(far, 1);
    expect(scraped.map((c) => c[1])).toEqual(['peer']);
  });
});

describe('ships against each other', () => {
  /** Two ships of this browser just touching along x, closing at `closing`, `b` another browser's when `remote`. */
  function pair(closing: number, remote = false) {
    const a = flying('host', v(0), v(closing / 2));
    const b = flying('b', v(a.radius * 2 - 20), v(-closing / 2), false);
    if (remote) b.owner = 'peer';
    return { a, b };
  }

  it('only bump below SHOVE_SPEED: pushed apart, nobody shoved', () => {
    const { a, b } = pair(SHOVE_SPEED / 2);
    const { contacts, cabin } = round(boxField, [a, b]);
    contacts.collideShips(1);
    expect(b.flight.position.x - a.flight.position.x).toBeCloseTo(a.radius + b.radius);
    expect(a.flight.velocity.x).toBeLessThan(SHOVE_SPEED / 4);
    expect(a.shovedBy).toBeNull();
    expect(names(cabin.calls)).toEqual(['play']);
  });

  it('shove each other at SHOVE_SPEED: each remembers who, its hull spun, the Host\'s camera jolted', () => {
    const { a, b } = pair(SHOVE_SPEED * 2);
    // struck off the middle of the hull, so the blow turns it
    b.flight.position.z = 100;
    const { contacts, cabin } = round(boxField, [a, b]);
    contacts.collideShips(4);
    expect(a.shovedBy).toBe(b);
    expect(b.shovedBy).toBe(a);
    expect(a.shovedAt).toBe(4);
    expect(a.flight.angularVelocity.length()).toBeGreaterThan(0);
    expect(names(cabin.calls)).toEqual(['play', 'jolt']);
    expect(a.hull).toBe(MAX_HULL);
  });

  it('ram at RAM_SAFE: hurt where struck, a ship the ram destroys killed by the other', () => {
    const { a, b } = pair(RAM_SAFE * 6);
    b.hull = 1;
    const { contacts, cabin, deaths, sparks } = round(boxField, [a, b]);
    contacts.collideShips(4);
    expect(a.hull).toBeLessThan(MAX_HULL);
    expect(names(sparks.calls)).toEqual(['sparks']);
    expect(names(cabin.calls)).toEqual(['play', 'jolt', 'damaged', 'flash', 'say', 'linkHit']);
    expect(deaths).toEqual([expect.objectContaining({ victim: b, killer: a, cause: 'ram' })]);
  });

  it('push only the ships this browser runs: another browser\'s keeps where it is seen', () => {
    const { a, b } = pair(SHOVE_SPEED * 2, true);
    const at = b.flight.position.clone();
    const { contacts } = round(boxField, [a, b]);
    contacts.collideShips(4);
    expect(b.flight.position).toEqual(at);
    expect(b.shovedBy).toBeNull();
    expect(a.shovedBy).toBe(b);
  });

  it('deal one blow for one meeting with another browser\'s ship, however long its picture flies on', () => {
    const { a, b } = pair(RAM_SAFE * 1.5, true);
    const { contacts, cabin } = round(boxField, [a, b]);
    contacts.collideShips(4);
    const hull = a.hull;
    expect(hull).toBeLessThan(MAX_HULL);
    for (let frame = 1; frame <= 6; frame++) {
      b.flight.position.x = a.flight.position.x + a.radius * 2 - 30;
      contacts.collideShips(4 + frame / 60);
    }
    expect(a.hull).toBe(hull);
    expect(names(cabin.calls).filter((name) => name === 'jolt')).toHaveLength(1);
    // parted and met again: a blow of its own
    b.flight.position.x = a.flight.position.x + a.radius * 2 + 100;
    contacts.collideShips(4.2);
    b.flight.position.x = a.flight.position.x + a.radius * 2 - 30;
    a.flight.velocity.x = b.flight.velocity.x + RAM_SAFE * 1.5;
    contacts.collideShips(4.3);
    expect(names(cabin.calls).filter((name) => name === 'jolt')).toHaveLength(2);
  });

  it('keep apart even when they lie on one another', () => {
    const a = flying('host', v(0), v(0));
    const b = flying('b', v(0), v(0), false);
    const { contacts } = round(boxField, [a, b]);
    contacts.collideShips(4);
    expect(b.flight.position.y - a.flight.position.y).toBeCloseTo(a.radius + b.radius);
  });
});

describe('a ship against wreckage', () => {
  function wreckAt(at: THREE.Vector3, mass: number, hulk = false): Wreck {
    return { id: 'w1', mesh: { position: at.clone() }, velocity: v(0), mass, radius: 100, hulk } as unknown as Wreck;
  }

  it('bumps a plate by the masses, crumpling it at WRECK_CRUMPLE and telling the others', () => {
    const ship = flying('host', v(0), v(WRECK_CRUMPLE * 2));
    const plate = wreckAt(v(ship.radius * 0.8 + 50), 2000);
    const r = round(boxField, [ship], { wrecks: { overlap: () => plate, remove: (w: Wreck) => void r.removed.push(w) } as unknown as ContactWorld['wrecks'] });
    r.contacts.hitWreckage(ship, 2);
    expect(plate.velocity.x).toBeGreaterThan(0);
    expect(r.sent).toEqual([['wreck', 'w1']]);
    expect(r.removed).toEqual([plate]);
    expect(ship.hull).toBe(MAX_HULL);
    expect(names(r.cabin.calls)).toEqual(['play']);
  });

  it('is wrecked by the hulk at speed, and never crumples it', () => {
    const ship = flying('host', v(0), v(SAFE_IMPACT * 8));
    ship.hull = 1;
    const hulk = wreckAt(v(ship.radius * 0.8 + 50), 24_000_000, true);
    const r = round(boxField, [ship], { wrecks: { overlap: () => hulk, remove: () => {} } as unknown as ContactWorld['wrecks'] });
    r.contacts.hitWreckage(ship, 2);
    expect(r.sent).toEqual([]);
    expect(r.deaths).toEqual([expect.objectContaining({ cause: 'wreck', what: 'wreck' })]);
    expect(names(r.cabin.calls)).toEqual(['play', 'damaged', 'flash', 'say', 'linkHit']);
  });

  it('passes a dead ship, a ship clear of it and a piece drifting away', () => {
    const ship = flying('host', v(0), v(-100));
    const plate = wreckAt(v(0), 2000);
    const r = round(boxField, [ship], { wrecks: { overlap: () => plate, remove: () => {} } as unknown as ContactWorld['wrecks'] });
    r.contacts.hitWreckage(ship, 2);
    expect(plate.velocity.x).toBe(0);
    ship.alive = false;
    r.contacts.hitWreckage(ship, 2);
    const clear = round(boxField, [ship]);
    ship.alive = true;
    clear.contacts.hitWreckage(ship, 2);
    expect(clear.sparks.calls).toEqual([]);
  });
});

describe('a ship against the Satellite Junkyard\'s junk', () => {
  const field = junkField();
  field.generate(arenaById('junkyard')!.layout);
  const satellite = [...field.asteroids.values()].find((a) => a.junk?.build.kind === 'satellite')!;

  /** A point of the satellite in the world from its own frame (x along its long axis). */
  const world = (x: number) => v(x).applyMatrix4(satellite.object.matrixWorld);

  it('strikes a core as bodies of their masses, the piece knocked away and its motion sent', () => {
    const build = satellite.junk!.build;
    const core = build.hard === 'all' ? 0 : ((build.hard as { min: number; max: number }).min + (build.hard as { max: number }).max) / 2;
    const at = world(core);
    const ship = flying('host', at, v(0));
    const before = field.surfaceVelocity(satellite, at, v(0)).clone();
    ship.flight.velocity.copy(before).add(v(0, -2000, 0));
    ship.flight.position.y += 1;
    const r = round(field, [ship]);
    r.contacts.collide(ship, 1 / 60, field.clock);
    expect(r.sent.map((c) => c[0])).toEqual(['strike']);
    expect(r.sent[0].slice(1)).toEqual([satellite.id, 7, 'host']);
  });

  it('punches through a sheet once as it enters, not again inside, and forgets the piece when the ship goes', () => {
    const build = satellite.junk!.build;
    const sheet = build.hard === null ? 0 : (build.hard as { max: number }).max + 200;
    const at = world(sheet);
    /** A ship whose path this frame crossed the wing from above at 500 m/s. */
    const through = (local: boolean) => {
      const ship = flying(local ? 'host' : 'bot', at.clone().add(v(0, 1500, 0)), v(0), local);
      ship.flight.position.copy(at).add(v(0, -1500, 0));
      ship.flight.velocity.copy(field.surfaceVelocity(satellite, at, v(0))).add(v(0, -10_000, 0));
      return ship;
    };
    const ship = through(true);
    const r = round(field, [ship]);
    r.contacts.collide(ship, 1 / 60, field.clock);
    expect(r.sent).toEqual([['strike', satellite.id, 7, 'host']]);
    expect(names(r.sparks.calls)).toEqual(['sparks']);
    expect(names(r.cabin.calls)).toEqual(['play', 'damaged', 'flash', 'linkHit']);
    // it flies on through
    expect(ship.flight.position.y).toBeLessThan(at.y - 1000);
    r.contacts.forget(ship);

    const bot = through(false);
    bot.hull = 0.01;
    const lost = round(field, [bot]);
    lost.contacts.collide(bot, 1 / 60, field.clock);
    expect(lost.deaths).toEqual([expect.objectContaining({ cause: 'rock', what: 'junk' })]);
  });
});
