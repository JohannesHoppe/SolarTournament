import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { t } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import { MAX_HULL, PLATE_POINTS, PLATES, type Ship } from '../ship/ship';
import { ARENAS, DEFAULT_ARENA } from '../world/arenas';
import type { Wreck } from '../world/wrecks';
import { destroyedLog, recordingCabin, recordingSparks, shipFor, testField, type Call } from '../test/round';
import { PROBE_LAG, REACTOR_BLAST, REACTOR_HURT, REACTOR_SHOVE, Arsenal, Charging, type ArsenalCues, type ArsenalWorld, type ChargeWorld } from './arsenal';
import { blastEnergy } from './blasts';
import { SCRAPE_COLOR } from './contacts';
import { CHARGE_BLAST, CHARGE_FUSE, type Blast, type Charge, type Charges } from './charges';
import { HEAD_RADIUS, type Comet } from './comet';
import { DECOYS_HELD } from './decoys';
import type { Fleet } from './fleet';
import { SELF_DESTRUCT_HOLD, SELF_DESTRUCT_RADIUS } from './hangar';
import { HOOK_RANGE } from './hook';
import { contents, ITEM_HINTS, ITEM_NAMES, NOVA_RADIUS, PROBE_RADIUS, type ItemKind, type Probe, type Probes } from './items';
import type { Course } from './race';
import { DRILL_TORPEDOES, TORPEDOES_PER_PROBE, type Torpedo } from './torpedoes';

const NOW = 50;
const field = testField();

/** A probe of `kind` (or sealed with `luck`) at a point. */
function probeOf(id: string, kind: ItemKind, luck: number | null = null, position = new THREE.Vector3()): Probe {
  return { id, kind, luck, position, velocity: new THREE.Vector3() } as Probe;
}

/** The round's probes as the arsenal asks them: every call kept, `touching` the probe a ship is in, `known` the probes this browser has. */
function probesOf(calls: Call[], known: Probe[] = [], plausible: 'now' | 'soon' | null = 'now') {
  return {
    schedule: (seed: number, round: number, elapsed: number) => void calls.push(['schedule', seed, round, elapsed]),
    dock: () => void calls.push(['dock']),
    update: () => void calls.push(['update']),
    touching: (position: THREE.Vector3) => known.find((probe) => probe.position.distanceTo(position) < PROBE_RADIUS) ?? null,
    take: (probe: Probe) => void calls.push(['take', probe.id]),
    plausible: () => plausible,
    takeId: (id: string, now = 0, soon = false) => (calls.push(['takeId', id, now, soon]), known.find((probe) => probe.id === id) ?? null),
    find: (id: string) => known.find((probe) => probe.id === id) ?? null,
    takenIds: () => ['r0.1'],
    restore: (states: unknown[], now: number) => void calls.push(['restore', states.length, now]),
    snapshot: (now: number) => (calls.push(['snapshot', now]), []),
  } as unknown as Probes;
}

interface Options {
  school?: boolean;
  course?: Course | null;
  fleet?: Fleet | null;
  comet?: Comet | null;
  known?: Probe[];
  plausible?: 'now' | 'soon' | null;
  roundId?: number;
  eye?: THREE.Vector3;
  torpedoes?: Torpedo[];
  wrecks?: Wreck[];
}

/** A round with the own ship `me` (a Host's) at the origin; every send, cue and port call kept, `standings` the ships in their order. */
function round(options: Options = {}) {
  const me = shipFor('me', 'human', true);
  const ships: Ship[] = [me];
  const calls: Call[] = [];
  const sent: Call[] = [];
  const cued: Call[] = [];
  const { destroyed, deaths } = destroyedLog();
  const world: ArsenalWorld = {
    time: NOW,
    me,
    ships,
    field,
    fleet: options.fleet ?? null,
    shower: options.comet ? { comet: options.comet } : null,
    torpedoes: { list: options.torpedoes ?? [] },
    wrecks: { list: options.wrecks ?? [] },
    probes: probesOf(calls, options.known, options.plausible === undefined ? 'now' : options.plausible),
    solids: { probeSolids: () => [], slotSolids: () => [] },
    online: {
      sendProbe: (id, ship, bucket) => void sent.push(['probe', id, ship.id, bucket]),
      sendSelfDestruct: (ship, _position, at) => void sent.push(['selfDestruct', ship.id, at]),
    },
    school: options.school ? {} : null,
    course: options.course ?? null,
    roundId: options.roundId ?? 3,
    venue: DEFAULT_ARENA,
    drone: null,
    spectating: false,
    seed: 77,
    roundSeconds: 12,
    eye: options.eye ?? new THREE.Vector3(0, 0, 1e9),
    destroyed,
  };
  const cues: ArsenalCues = {
    hitFleet: (_fleet, zone, shooter, _point, count, weapon) => void cued.push(['hitFleet', zone, shooter.id, count, weapon]),
    hearDebris: (_position, size) => void cued.push(['hearDebris', size]),
    moment: (moment) => void cued.push(['moment', moment]),
    shockwave: () => void cued.push(['shockwave']),
    novaFlash: () => void cued.push(['novaFlash']),
    respawn: (ship) => void cued.push(['respawn', ship.id]),
    dropCables: (ship) => void cued.push(['dropCables', ship.id]),
    shatterWreck: (wreck) => void cued.push(['shatterWreck', wreck.id]),
    blowUp: (torpedo) => void cued.push(['blowUp', torpedo.id]),
    standings: () => ships,
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const arsenal = new Arsenal(world, sparks, cabin, cues);
  /** Another ship of the round `distance` (units) from the origin along x, run here unless `owner` names another browser. */
  const at = (id: string, distance: number, owner: string | null = null) => {
    const ship = shipFor(id);
    ship.owner = owner;
    ship.flight.position.set(distance, 0, 0);
    ships.push(ship);
    return ship;
  };
  return { me, ships, calls, sent, cued, deaths, sparks, cabin, arsenal, world, at };
}

describe('an item taken', () => {
  it('does what it says to the ship that took it', () => {
    const { me, arsenal } = round();
    me.plating = 0;
    me.plateLeft = 0;
    me.torpedoes = 1;
    me.overdriveReadyAt = 99;
    me.decoys = DECOYS_HELD - 1;
    const kinds: ItemKind[] = ['twin', 'plating', 'torpedoes', 'overdrive', 'decoys', 'repair', 'nova'];
    expect([...kinds].sort()).toEqual(Object.keys(ITEM_NAMES).sort());
    for (const kind of kinds) arsenal.useItem(me, kind);
    expect(me.twin).toBe(true);
    expect([me.plating, me.plateLeft]).toEqual([PLATES, PLATE_POINTS]);
    expect(me.torpedoes).toBe(1 + TORPEDOES_PER_PROBE);
    expect(me.overdriveReadyAt).toBe(0);
    expect(me.decoys).toBe(DECOYS_HELD);
    expect(me.nova).toBe(true);
  });

  it('tells a Host’s own pilot what it took, Nicole the nova core, and nobody of another ship', () => {
    const { me, cabin, arsenal, at } = round();
    arsenal.useItem(me, 'nova');
    expect(cabin.calls[0]).toEqual(['flash', NOW, `${arsenal.itemName('nova')} · ${t(ITEM_HINTS.nova)}`, 4]);
    expect(cabin.calls[1]).toEqual(['say', COMPUTER.nova, 'urgent']);
    expect(cabin.calls.slice(2).map((call) => call[0])).toEqual(['play', 'beep', 'beep', 'beep']);
    cabin.calls.length = 0;
    arsenal.useItem(me, 'twin');
    expect(cabin.calls[0][3]).toBe(2.5);
    cabin.calls.length = 0;
    arsenal.useItem(at('other', 0), 'nova');
    expect(cabin.calls).toEqual([]);
  });

  it('carries the tournament’s load of torpedoes, a drill’s lean one in the flight school, named so', () => {
    const drill = round({ school: true });
    drill.me.torpedoes = 0;
    drill.arsenal.useItem(drill.me, 'torpedoes');
    expect(drill.me.torpedoes).toBe(DRILL_TORPEDOES);
    expect(drill.arsenal.itemName('torpedoes')).toContain(String(DRILL_TORPEDOES));
    expect(round().arsenal.itemName('torpedoes')).toContain(String(TORPEDOES_PER_PROBE));
  });
});

describe('the round’s probes', () => {
  it('show up on the round clock outside the flight school, drift, and go to a ship this browser runs that flies through one', () => {
    const probe = probeOf('r3.0', 'twin', null, new THREE.Vector3(1e6, 0, 0));
    const { calls, sent, arsenal, at } = round({ known: [probe] });
    const taker = at('taker', 1e6);
    at('remote', 1e6, 'peer');
    at('dead', 1e6).alive = false;
    arsenal.updateProbes(0.1, NOW);
    expect(calls).toEqual([['schedule', 77, 3, 12], ['dock'], ['update'], ['take', 'r3.0']]);
    expect(sent).toEqual([['probe', 'r3.0', 'taker', 1]]);
    expect(taker.twin).toBe(true);
  });

  it('are left to the flight school’s drills, and to a round under way', () => {
    for (const options of [{ school: true }, { roundId: -1 }]) {
      const { calls, arsenal } = round(options);
      arsenal.updateProbes(0.1, NOW);
      expect(calls).toEqual([['dock'], ['update']]);
    }
  });

  it('pass by the own ship while its Host only watches, and the flight school’s drone', () => {
    const probe = probeOf('r3.0', 'twin');
    const { me, world, calls, arsenal } = round({ known: [probe] });
    Object.assign(world, { spectating: true });
    arsenal.updateProbes(0.1, NOW);
    Object.assign(world, { spectating: false, drone: me });
    arsenal.updateProbes(0.1, NOW);
    expect(calls.filter((call) => call[0] === 'take')).toEqual([]);
  });

  it('hold what the taker’s third of the race makes of a sealed one', () => {
    const sealed = probeOf('r3.0', 'twin', 0.5);
    const course = {} as Course;
    const { sent, arsenal, at } = round({ known: [sealed], course });
    at('second', 1e6);
    at('third', 1e6);
    // the own ship leads: the first third
    arsenal.updateProbes(0.1, NOW);
    expect(sent).toEqual([['probe', 'r3.0', 'me', 0]]);
  });
});

describe('a probe another browser’s ship took', () => {
  it('is no probe at all for an id none could have, nothing here for one this browser lacks', () => {
    expect(round({ plausible: null }).arsenal.remoteProbe('x', null, 1)).toBeUndefined();
    expect(round().arsenal.remoteProbe('r3.9', null, 1)).toBeNull();
  });

  it('holds what it carries, taken here (soon after it showed up, as late as it may be) or only looked at', () => {
    const probe = probeOf('r3.0', 'repair');
    const now = round({ known: [probe] });
    expect(now.arsenal.remoteProbe('r3.0', null, 1)).toBe('repair');
    expect(now.calls).toEqual([['takeId', 'r3.0', NOW, false]]);
    const soon = round({ known: [probe], plausible: 'soon' });
    expect(soon.arsenal.remoteProbe('r3.0', null, 1)).toBe('repair');
    expect(soon.calls).toEqual([['takeId', 'r3.0', NOW, true]]);
    const look = round({ known: [probe] });
    expect(look.arsenal.remoteProbe('r3.0', null, 1, false)).toBe('repair');
    expect(look.calls).toEqual([]);
  });

  it('holds the taker’s third its browser names, unless that lies two thirds from where the taker is seen here', () => {
    const sealed = probeOf('r3.0', 'twin', 0.97);
    const { me, arsenal, at } = round({ known: [sealed], course: {} as Course });
    at('second', 0);
    at('third', 0);
    // the own ship leads here (third 0): a claim of the middle stands, one of the last third does not
    expect(arsenal.remoteProbe('r3.0', me, 1)).toBe(contents(sealed, 1));
    expect(arsenal.remoteProbe('r3.0', me, 2)).toBe(contents(sealed, 0));
  });

  it('lay within the taker’s reach: a hook’s, the probe’s and the hull’s, a lag and half a second of its flight', () => {
    const reach = HOOK_RANGE + PROBE_RADIUS + PROBE_LAG;
    const probe = probeOf('r3.0', 'twin', null, new THREE.Vector3(reach, 0, 0));
    const { me, arsenal } = round({ known: [probe] });
    me.flight.position.set(-me.radius + 1, 0, 0);
    expect(arsenal.probeWithin('r3.0', me)).toBe(true);
    me.flight.position.set(-me.radius - 1, 0, 0);
    expect(arsenal.probeWithin('r3.0', me)).toBe(false);
    me.flight.velocity.set(4, 0, 0);
    expect(arsenal.probeWithin('r3.0', me)).toBe(true);
    expect(arsenal.probeWithin('unknown', me)).toBe(true);
  });

  it('are handed to a browser that joins, and taken from the lead', () => {
    const { calls, arsenal } = round();
    expect(arsenal.probesTaken()).toEqual(['r0.1']);
    expect(arsenal.probeSnapshot()).toEqual([]);
    arsenal.restoreProbes(['r3.1', 'r3.2'], []);
    expect(calls).toEqual([['snapshot', NOW], ['takeId', 'r3.1', 0, false], ['takeId', 'r3.2', 0, false], ['restore', 0, NOW]]);
  });
});

describe('a nova core going off', () => {
  it('destroys every ship this browser runs within NOVA_RADIUS in sight, either side and protected, as the holder’s kill', () => {
    const { me, deaths, arsenal, at } = round();
    const holder = at('holder', 0, 'peer');
    const near = at('near', NOVA_RADIUS * 0.9);
    near.team = holder.team = 1;
    near.protectedUntil = NOW + 10;
    at('far', NOVA_RADIUS * 1.1);
    at('remote', 100, 'peer');
    arsenal.novaBlast(holder, new THREE.Vector3(), NOW);
    expect(deaths.map((death) => [death.victim.id, death.killer?.id, death.cause])).toEqual([
      ['me', 'holder', 'nova'],
      ['near', 'holder', 'nova'],
    ]);
    expect(me.alive).toBe(false);
  });

  it('spares a hull behind rock', () => {
    const { deaths, arsenal, at } = round();
    const holder = at('holder', 0, 'peer');
    const sight = field.lineOfSight;
    field.lineOfSight = () => false;
    arsenal.novaBlast(holder, new THREE.Vector3(), NOW);
    field.lineOfSight = sight;
    expect(deaths).toEqual([]);
  });

  it('burns up the holder run here, printed again at once without an ad, its cables let go; the torpedoes and wreckage in it go up', () => {
    const torpedoes = [{ id: 't.near', own: true, position: new THREE.Vector3(NOVA_RADIUS * 0.5, 0, 0) }, { id: 't.far', own: true, position: new THREE.Vector3(NOVA_RADIUS * 2, 0, 0) }, { id: 't.theirs', own: false, position: new THREE.Vector3() }] as Torpedo[];
    const wrecks = [{ id: 'w.near', mesh: { position: new THREE.Vector3() } }, { id: 'w.far', mesh: { position: new THREE.Vector3(0, NOVA_RADIUS * 2, 0) } }] as Wreck[];
    const { me, cued, cabin, deaths, arsenal } = round({ torpedoes, wrecks });
    for (const torpedo of torpedoes) torpedo.target = me;
    arsenal.novaBlast(me, new THREE.Vector3(), NOW);
    // another browser's torpedo is that browser's to tell of; none homes on the next clone
    expect(torpedoes.map((torpedo) => torpedo.target)).toEqual([null, null, null]);
    expect(deaths).toEqual([]);
    expect(cued).toEqual([['shockwave'], ['dropCables', 'me'], ['respawn', 'me'], ['blowUp', 't.near'], ['shatterWreck', 'w.near']]);
    expect(cabin.calls).toEqual([
      ['say', COMPUTER.novaReprint, 'urgent'],
      ['flash', NOW, 'Sponsors thrilled · no ad · next clone ready', 3],
    ]);
  });

  it('blinds and shakes whoever sees it close, and names another holder', () => {
    const { cued, cabin, arsenal, at } = round({ eye: new THREE.Vector3(NOVA_RADIUS, 0, 0) });
    arsenal.novaBlast(at('holder', 0, 'peer'), new THREE.Vector3(), NOW);
    expect(cued.at(-1)).toEqual(['novaFlash']);
    expect(cabin.calls).toEqual([
      ['linkHit', 1 - 1 / 3, 1],
      ['jolt', 2],
      ['play', 'nova', { volume: 2, rate: 1 }],
      ['flash', NOW, 'NOVA · holder', 2.5],
    ]);
  });

  it('burns every part of the battleship it reaches, the hits counted by the holder’s browser', () => {
    const fleet = { present: () => true, novaHits: () => [{ zone: 2, count: 3 }], zoneAt: (_zone: number, out: THREE.Vector3) => out.set(0, 0, 1000), hitsOf: () => 6, velocity: new THREE.Vector3() } as unknown as Fleet;
    const own = round({ fleet });
    own.arsenal.novaBlast(own.me, new THREE.Vector3(), NOW);
    expect(own.sparks.calls.filter((call) => call[0] === 'sparks')).toEqual([['sparks', [0, 0, 1000], SCRAPE_COLOR.getHex(), 120]]);
    expect(own.sparks.calls).toContainEqual(['explosion', [0, 0, 1000], 800, [0, 0, 0]]);
    expect(own.cued).toContainEqual(['hitFleet', 2, 'me', 3, 'nova']);
    const told = round({ fleet });
    told.arsenal.novaBlast(told.at('holder', 0, 'peer'), new THREE.Vector3(), NOW);
    expect(told.cued.filter((call) => call[0] === 'hitFleet')).toEqual([]);
  });

  it('breaks a comet’s head within its reach into its blocks, the own pilot’s moment', () => {
    const comet = { start: 0, from: 0, path: [0, 0, 0, 0, 0, 0, 0, 0, 0], swallowed: Infinity, broken: Infinity } as unknown as Comet;
    const { me, cued, arsenal } = round({ comet });
    arsenal.novaBlast(me, new THREE.Vector3(), 1);
    expect(comet.broken).toBe(1);
    expect(cued.slice(1, 3)).toEqual([['hearDebris', HEAD_RADIUS * 3], ['moment', 'shattered']]);
  });

  it('breaks the rock in its reach at the nova’s field time, each piece bursting and heard', () => {
    const belt = testField();
    belt.generate(ARENAS.find((arena) => arena.id === 'belt')!.layout);
    const rock = [...belt.asteroids.values()].filter((piece) => !piece.solid && !piece.ground).sort((p, q) => p.meanRadius - q.meanRadius)[0];
    const { world, cued, sparks, arsenal } = round();
    Object.assign(world, { field: belt });
    arsenal.blastRock(rock.object.position.clone(), blastEnergy(NOVA_RADIUS), 0, 'nova');
    expect(belt.brokeAt(rock.id)).toBe(0);
    expect(cued.length).toBeGreaterThan(0);
    expect(cued.every((call) => call[0] === 'hearDebris')).toBe(true);
    expect(sparks.calls).toHaveLength(cued.length);
  });

  it('sounds where another ship holds one: the nearest within reach', () => {
    const { me, arsenal, at } = round();
    at('plain', 100);
    const far = at('far', 900);
    far.nova = true;
    const dead = at('dead', 50);
    dead.nova = true;
    dead.alive = false;
    me.nova = true;
    expect(arsenal.novaNear(me, 1000)).toBe(far);
    const near = at('near', 500);
    near.nova = true;
    expect(arsenal.novaNear(me, 1000)).toBe(near);
    expect(arsenal.novaNear(me, 400)).toBeNull();
  });
});

describe('a self-destruct', () => {
  it('goes off once its button is held SELF_DESTRUCT_HOLD seconds, counting down, every browser told', () => {
    const { me, sent, cabin, deaths, arsenal } = round();
    arsenal.holdSelfDestruct(me, NOW, true);
    arsenal.holdSelfDestruct(me, NOW + SELF_DESTRUCT_HOLD / 2, true);
    expect(cabin.calls).toEqual([
      ['flash', NOW, `Self-destruct in ${SELF_DESTRUCT_HOLD.toFixed(1)} s`, 0.2],
      ['flash', NOW + SELF_DESTRUCT_HOLD / 2, `Self-destruct in ${(SELF_DESTRUCT_HOLD / 2).toFixed(1)} s`, 0.2],
    ]);
    // let go: the count starts over
    arsenal.holdSelfDestruct(me, NOW + SELF_DESTRUCT_HOLD, false);
    arsenal.holdSelfDestruct(me, NOW + SELF_DESTRUCT_HOLD * 1.5, true);
    expect(sent).toEqual([]);
    arsenal.holdSelfDestruct(me, NOW + SELF_DESTRUCT_HOLD * 2.5, true);
    expect(sent).toEqual([['selfDestruct', 'me', 0]]);
    expect(deaths.map((death) => [death.victim.id, death.killer, death.cause])).toEqual([['me', null, 'self']]);
  });

  it('takes every ship this browser runs within SELF_DESTRUCT_RADIUS along as the holder’s kill, and the torpedoes and wreckage in it', () => {
    const torpedoes = [{ id: 't', own: true, position: new THREE.Vector3(SELF_DESTRUCT_RADIUS * 0.5, 0, 0) }] as Torpedo[];
    const wrecks = [{ id: 'w', mesh: { position: new THREE.Vector3(0, SELF_DESTRUCT_RADIUS * 2, 0) } }] as Wreck[];
    const { cued, cabin, deaths, arsenal, at } = round({ torpedoes, wrecks });
    const holder = at('holder', SELF_DESTRUCT_RADIUS * 0.5, 'peer');
    at('far', SELF_DESTRUCT_RADIUS * 3);
    arsenal.selfDestruct(holder, holder.flight.position, NOW);
    expect(deaths.map((death) => [death.victim.id, death.killer?.id, death.cause])).toEqual([['me', 'holder', 'self']]);
    expect(holder.alive).toBe(true);
    expect(cued).toEqual([['shockwave'], ['dropCables', 'holder'], ['blowUp', 't']]);
    expect(cabin.calls).toEqual([['flash', NOW, 'SELF-DESTRUCT · holder', 2.5]]);
  });

  it('spares a hull behind rock', () => {
    const { deaths, arsenal, at } = round();
    const holder = at('holder', 100, 'peer');
    const sight = field.lineOfSight;
    field.lineOfSight = () => false;
    arsenal.selfDestruct(holder, holder.flight.position, NOW);
    field.lineOfSight = sight;
    expect(deaths).toEqual([]);
  });
});

describe('a reactor gone critical', () => {
  it('shoves away and hurts every ship this browser runs within REACTOR_BLAST, less the farther, a kill of the ship it blew up', () => {
    const { me, cabin, deaths, arsenal, at } = round();
    const victim = at('victim', -1, 'peer');
    const half = at('half', REACTOR_BLAST / 2 + me.radius - 1);
    const weak = at('weak', 0);
    weak.hull = 1;
    at('remote', 0, 'peer');
    const far = at('far', REACTOR_BLAST * 2);
    arsenal.reactorBlast(victim);
    expect(me.flight.velocity.x).toBeCloseTo(REACTOR_SHOVE, 6);
    expect(me.hull).toBeCloseTo(MAX_HULL - REACTOR_HURT, 6);
    expect(cabin.calls).toEqual([['jolt', 1]]);
    expect(half.flight.velocity.x).toBeCloseTo(REACTOR_SHOVE / 2, 6);
    expect(half.hull).toBeCloseTo(MAX_HULL - REACTOR_HURT / 2, 6);
    expect(far.flight.velocity.length()).toBe(0);
    expect(deaths.map((death) => [death.victim.id, death.killer?.id, death.cause])).toEqual([['weak', 'victim', 'reactor']]);
  });
});

describe('the campaign’s mining charges', () => {
  /** A step's outcome of the charges, and those set. */
  function charging(step: { placed: Charge | null; blasts: Blast[] }, set: Charge[] = []) {
    const raised: unknown[] = [];
    const heard: string[] = [];
    const { me, ships, deaths, sparks, cabin, world, at } = round();
    const charges = { set, update: () => step, positionOf: (charge: Charge, _field: unknown, into: THREE.Vector3) => into.copy(charge.local) } as unknown as Charges;
    const place: ChargeWorld = { ships, field, charges, alarms: { raise: (report) => void raised.push(report) }, destroyed: world.destroyed };
    const work = new Charging(place, sparks, cabin, {
      hearDebris: (_position, size) => void heard.push(`heard ${size}`),
      broke: (rock) => void heard.push(rock.id),
    });
    return { me, deaths, sparks, cabin, raised, heard, work, at };
  }

  it('say so when one is set', () => {
    const { me, cabin, work } = charging({ placed: { rock: 'a', local: new THREE.Vector3(), at: NOW + CHARGE_FUSE }, blasts: [] });
    work.update(me, NOW, 0.1, true);
    expect(cabin.calls).toEqual([
      ['play', 'clonk', { volume: 0.9, rate: 0.7 }],
      ['flash', NOW, `Charge set · ${CHARGE_FUSE} s · get clear`, 2.5],
    ]);
  });

  it('go off breaking their rock, heard, and shove and hurt every hull close, the own clone’s link shaken', () => {
    const rock = { id: 'rock' };
    const blast = { position: new THREE.Vector3(-1000, 0, 0), broken: rock } as unknown as Blast;
    const { me, deaths, sparks, cabin, heard, work, at } = charging({ placed: null, blasts: [blast, { position: new THREE.Vector3(1e6, 0, 0), broken: null }] });
    const weak = at('weak', -1000 + CHARGE_BLAST / 2);
    weak.hull = 1;
    at('remote', -1000, 'peer');
    work.update(me, NOW, 0.1, false);
    expect(heard).toEqual([`heard ${CHARGE_BLAST * 0.2}`, 'rock', `heard ${CHARGE_BLAST * 0.2}`]);
    expect(sparks.calls.map((call) => call[0])).toEqual(['explosion', 'explosion']);
    expect(me.flight.velocity.x).toBeGreaterThan(0);
    expect(cabin.calls.map((call) => call[0])).toEqual(['say', 'damaged', 'linkHit']);
    expect(cabin.calls[0][1]).toBe(COMPUTER.asteroid);
    expect(deaths.map((death) => [death.victim.id, death.cause])).toEqual([['weak', 'charge']]);
  });

  it('go off in a borehole as on a rock, with no rock broken', () => {
    const { me, sparks, cabin, heard, work } = charging({ placed: null, blasts: [] });
    work.blast(new THREE.Vector3(-1000, 0, 0), me, NOW);
    expect(heard).toEqual([`heard ${CHARGE_BLAST * 0.2}`]);
    expect(sparks.calls.map((call) => call[0])).toEqual(['explosion']);
    expect(me.flight.velocity.x).toBeGreaterThan(0);
    expect(cabin.calls.map((call) => call[0])).toEqual(['damaged', 'linkHit']);
  });

  it('warn the own clone inside the blast of the one going off first', () => {
    const later = { rock: 'a', local: new THREE.Vector3(100, 0, 0), at: NOW + 5 };
    const sooner = { rock: 'b', local: new THREE.Vector3(-100, 0, 0), at: NOW + 2 };
    const beyond = { rock: 'c', local: new THREE.Vector3(CHARGE_BLAST * 2, 0, 0), at: NOW + 1 };
    for (const order of [[beyond, later, sooner], [sooner, beyond, later], [later, sooner, beyond]]) {
      const { me, raised, work } = charging({ placed: null, blasts: [] }, order);
      work.update(me, NOW, 0.1, false);
      expect(raised).toEqual([{ id: 'charge', level: 'warning', text: 'CHARGE · GET CLEAR', direction: new THREE.Vector3(100, 0, 0), seconds: 2 }]);
      me.alive = false;
      work.update(me, NOW, 0.1, false);
      expect(raised).toHaveLength(1);
    }
  });
});
