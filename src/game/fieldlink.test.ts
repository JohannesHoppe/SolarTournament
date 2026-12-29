import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arenaById } from '../world/arenas';
import { motionOf, type Asteroid, type AsteroidField, type FieldLayout, type ShovedState } from '../world/asteroids';
import { FieldContacts } from '../world/contacts';
import { fieldSlice, sliceRoots, SYNC_EVERY, SYNC_GRACE, SYNC_SLICES, type FieldSlice } from '../world/fieldsync';
import { junkField } from '../test/field';
import { recordingSparks, shipFor, testField, type Call } from '../test/round';
import type { Comet } from './comet';
import { SCRAPE_COLOR } from './contacts';
import { FIELD_SNAP, FieldLink, STALE_MOTION, takeMotion, type FieldLinkWorld } from './fieldlink';

const ROUND = 4;

/** Two pieces of `kind` lying against each other at the field's middle (`apart` units between their centers). */
function pairLayout(kind: 'rock' | 'debris', apart = 400): FieldLayout {
  const place = (x: number) => ({ kind, type: 0, scale: 1, position: new THREE.Vector3(x, 0, 0), orientation: new THREE.Quaternion(), solid: false });
  return { key: `pair-${kind}`, seed: 1, kind, count: 0, minScale: 1, maxScale: 1, radius: 1, inner: 0, spin: 0, toughness: 800, placements: [place(0), place(apart)] };
}

/** A field of two rocks against each other. */
function pairField(): AsteroidField {
  const field = testField();
  field.generate(pairLayout('rock'));
  return field;
}

/** The first piece of a field, as it lies. */
const first = (field: AsteroidField) => [...field.asteroids.values()][0];

/** The piece's own motion, sent off with velocity `v` (units/s) and moved `by` units along x. */
function motion(piece: Asteroid, v: [number, number, number], by = 0): ShovedState {
  const state = motionOf(piece);
  state.v = v;
  state.p = [state.p[0] + by, state.p[1], state.p[2]];
  return state;
}

/** The battleship as the link reads it: where it is, how far it reaches into what it rams, its hull at `hull` units from a piece's center, and the rams of a step. */
function fleetAt(position: THREE.Vector3, hull: number | null = null) {
  return { position, reach: 1000, ray: () => hull, rams: [] as ShovedState[] };
}

interface Options {
  field?: AsteroidField;
  lead?: boolean | null;
  roundId?: number;
  comets?: Comet[];
  shower?: Comet | null;
  fleet?: ReturnType<typeof fleetAt> | null;
  contacts?: FieldContacts;
}

/** A link of a round: every send and cue kept. `lead` null plays alone. */
function linked(options: Options = {}) {
  const sent: Call[] = [];
  const cued: Call[] = [];
  const sparks = recordingSparks();
  const online =
    options.lead === null
      ? null
      : {
          isLead: options.lead ?? false,
          sendKnock: (state: ShovedState, round: number) => void sent.push(['knock', state.id, round]),
          sendFieldSync: (slice: FieldSlice, round: number, heads: (number | null)[]) => void sent.push(['sync', slice.i, round, heads]),
          sendRam: (state: ShovedState, round: number) => void sent.push(['ram', state.id, round]),
        };
  const world: FieldLinkWorld = {
    time: 12,
    field: options.field ?? pairField(),
    fleet: options.fleet ?? null,
    online,
    roundId: options.roundId ?? ROUND,
    comets: options.comets ?? [],
    shower: options.shower ? { comet: options.shower } : null,
    fieldContacts: options.contacts ?? new FieldContacts(),
  };
  const link = new FieldLink(world, sparks, {
    hearDebris: (position, size) => void cued.push(['hear', position.toArray(), size]),
    headBroke: (comet) => void cued.push(['head', comet.broken]),
    enterArena: (arena, state) => void cued.push(['enter', arena.id, state.k]),
  });
  return { link, world, sent, cued, sparks };
}

/** Field contacts that report `moved` on every run and keep whether they were reset. */
function contactsOf(moved: ShovedState[], calls: Call[]): FieldContacts {
  return { run: () => (calls.push(['run']), moved), reset: () => void calls.push(['reset']), gap: () => 0 } as unknown as FieldContacts;
}

describe("the field's link: the lead's knocks and slices", () => {
  it('runs the contacts on the lead and sends each motion, then a slice of its field every SYNC_EVERY with its comets\' heads', () => {
    const field = pairField();
    const calls: Call[] = [];
    const state = motionOf(first(field));
    const comets = [{ broken: Infinity }, { broken: 7 }] as Comet[];
    const { link, sent } = linked({ field, lead: true, contacts: contactsOf([state], calls), comets });
    link.knock();
    expect(sent).toEqual([
      ['knock', state.id, ROUND],
      ['sync', 0, ROUND, [null, 7]],
    ]);
    // not due again until SYNC_EVERY later, then the next slice
    link.knock();
    expect(sent.filter((c) => c[0] === 'sync')).toHaveLength(1);
    field.setClock(SYNC_EVERY);
    link.knock();
    expect(sent.filter((c) => c[0] === 'sync').map((c) => c[1])).toEqual([0, 1]);
    // a new round's field starts its clock over
    field.setClock(0);
    link.knock();
    expect(sent.filter((c) => c[0] === 'sync').map((c) => c[1])).toEqual([0, 1, 2]);
    expect(calls.every((c) => c[0] === 'run')).toBe(true);
  });

  it('turns its slices round after SYNC_SLICES', () => {
    const field = pairField();
    const { link, sent } = linked({ field, lead: true, contacts: contactsOf([], []) });
    for (let i = 0; i <= SYNC_SLICES; i++) {
      field.setClock(i * SYNC_EVERY);
      link.knock();
    }
    expect(sent.map((c) => c[1])).toEqual([...Array.from({ length: SYNC_SLICES }, (_, i) => i), 0]);
  });

  it('on a follower only starts its contacts afresh, and alone or before the round is known sends nothing', () => {
    const calls: Call[] = [];
    const follower = linked({ lead: false, contacts: contactsOf([], calls) });
    follower.link.knock();
    expect(calls).toEqual([['reset']]);
    expect(follower.sent).toEqual([]);
    const alone = linked({ lead: null, contacts: contactsOf([motionOf(first(pairField()))], calls) });
    alone.link.knock();
    expect(calls.at(-1)).toEqual(['run']);
    const newcomer = linked({ lead: true, roundId: -1, contacts: contactsOf([], calls) });
    newcomer.link.knock();
    expect(newcomer.sent).toEqual([]);
  });
});

describe("the field's link: a slice of the lead's field", () => {
  /** A lead's field with its first piece sent off at `v`, the slice holding it, and a follower's field as the lead's was before. */
  function sliced(v: [number, number, number]) {
    const lead = pairField();
    const follower = pairField();
    const piece = first(lead);
    lead.move(motion(piece, v));
    const index = [...Array(SYNC_SLICES).keys()].find((i) => sliceRoots(lead, i).includes(piece.id))!;
    return { slice: JSON.parse(JSON.stringify(fieldSlice(lead, index))) as FieldSlice, follower, id: piece.id };
  }

  it('is applied through syncField: the piece takes the lead\'s motion', () => {
    const { slice, follower, id } = sliced([300, 0, 0]);
    const { link } = linked({ field: follower });
    link.syncField(slice, ROUND, []);
    expect(follower.asteroids.get(id)!.velocity.toArray()).toEqual([300, 0, 0]);
  });

  it('refuses a motion outside syncShare, a wrong round, and takes nothing on the lead', () => {
    const fast = sliced([30_000, 0, 0]);
    expect(takeMotion(fast.slice.f.flatMap((f) => f.m)[0])).toBe(false);
    linked({ field: fast.follower }).link.syncField(fast.slice, ROUND, []);
    expect(fast.follower.asteroids.get(fast.id)!.velocity.toArray()).toEqual([0, 0, 0]);
    const other = sliced([300, 0, 0]);
    linked({ field: other.follower }).link.syncField(other.slice, ROUND + 1, []);
    linked({ field: other.follower, lead: true }).link.syncField(other.slice, ROUND, []);
    expect(other.follower.asteroids.get(other.id)!.velocity.toArray()).toEqual([0, 0, 0]);
    // a newcomer that does not know the round yet takes it
    linked({ field: other.follower, roundId: -1 }).link.syncField(other.slice, ROUND + 1, []);
    expect(other.follower.asteroids.get(other.id)!.velocity.toArray()).toEqual([300, 0, 0]);
  });

  it("sets its comets' heads to where the lead's broke up: a whole head of the shower breaks, one the lead has whole flies on after SYNC_GRACE", () => {
    const shown = { broken: Infinity } as Comet;
    const other = { broken: Infinity } as Comet;
    const stale = { broken: 1 } as Comet;
    const recent = { broken: 10 - SYNC_GRACE / 2 } as Comet;
    const same = { broken: 3 } as Comet;
    const { link, cued, world } = linked({ comets: [shown, other, stale, recent, same], shower: shown });
    // the clock here is not past the strike yet: this browser strikes the piece itself
    world.field.clock = 5;
    link.syncField({ t: 5, i: 0, f: [] }, ROUND, [5]);
    expect(shown.broken).toBe(Infinity);
    world.field.clock = 10;
    const slice: FieldSlice = { t: 10, i: 0, f: [] };
    link.syncField(slice, ROUND, [5, 6, null, null, 3.0005, 8]);
    expect([shown, other, stale, recent, same].map((c) => c.broken)).toEqual([5, 6, Infinity, 10 - SYNC_GRACE / 2, 3]);
    expect(cued).toEqual([['head', 5]]);
  });
});

describe("the field's link: a motion another browser gave a piece", () => {
  it('takes a knock close to where this browser has the piece, and refuses a stale one, a wrong round and one far off', () => {
    const field = pairField();
    const piece = first(field);
    const { link, world } = linked({ field });
    link.remoteKnock(motion(piece, [100, 0, 0], 3000), ROUND);
    expect(piece.velocity.x).toBe(0);
    link.remoteKnock(motion(piece, [100_000, 0, 0]), ROUND);
    expect(piece.velocity.x).toBe(0);
    link.remoteKnock(motion(piece, [100, 0, 0]), ROUND + 1);
    expect(piece.velocity.x).toBe(0);
    // older than the piece's own motion by more than STALE_MOTION
    piece.born = 1;
    const stale = motion(piece, [100, 0, 0]);
    stale.b = 1 - STALE_MOTION * 2;
    link.remoteKnock(stale, ROUND);
    expect(piece.velocity.x).toBe(0);
    const late = motion(piece, [100, 0, 0]);
    late.b = 1 - STALE_MOTION / 2;
    link.remoteKnock(late, ROUND);
    expect(piece.velocity.x).toBe(100);
    link.remoteKnock({ ...late, id: 'none' }, ROUND);
    // a newcomer takes it for the field it has
    (world as { roundId: number }).roundId = -1;
    link.remoteKnock(motion(piece, [50, 0, 0]), ROUND + 3);
    expect(piece.velocity.x).toBe(50);
  });

  it('refuses a knock of a piece far from anything it could have struck', () => {
    const field = testField();
    field.generate(pairLayout('rock', 40_000));
    const piece = first(field);
    linked({ field }).link.remoteKnock(motion(piece, [100, 0, 0]), ROUND);
    expect(piece.velocity.x).toBe(0);
  });

  it("takes a ship's strike of junk it could have given, never of rock or from afar", () => {
    const field = junkField();
    field.generate(pairLayout('debris', 40_000));
    const piece = first(field);
    const ship = shipFor('striker');
    ship.flight.position.copy(piece.object.position).add(new THREE.Vector3(0, piece.radius, 0));
    const { link } = linked({ field });
    const far = shipFor('far');
    far.flight.position.set(0, 1e6, 0);
    link.remoteStrike(motion(piece, [200, 0, 0]), ROUND, far);
    expect(piece.velocity.x).toBe(0);
    link.remoteStrike(motion(piece, [200, 0, 0]), ROUND + 1, ship);
    expect(piece.velocity.x).toBe(0);
    link.remoteStrike(motion(piece, [200, 0, 0]), ROUND, ship);
    expect(piece.velocity.x).toBe(200);
    const rocks = pairField();
    const rock = first(rocks);
    linked({ field: rocks }).link.remoteStrike(motion(rock, [200, 0, 0]), ROUND, ship);
    expect(rock.velocity.x).toBe(0);
  });
});

describe("the field's link: the battleship's rams", () => {
  it("moves a piece the lead's battleship rammed to the lead's motion, its armor grinding on it", () => {
    const field = pairField();
    const piece = first(field);
    const fleet = fleetAt(piece.object.position.clone().add(new THREE.Vector3(0, 5000, 0)), 2000);
    const { link, sparks, cued } = linked({ field, fleet });
    const state = motion(piece, [0, -2000, 0], 500);
    link.remoteRam(state, ROUND);
    expect(piece.velocity.toArray()).toEqual([0, -2000, 0]);
    expect(piece.basePosition.toArray()).toEqual(state.p);
    expect(sparks.calls.map((c) => c[0])).toEqual(['sparks', 'debris']);
    const size = Math.min(piece.meanRadius, 2000);
    expect(sparks.calls[0][2]).toBe(SCRAPE_COLOR.getHex());
    expect(sparks.calls[0][3]).toBe(size * 0.5);
    expect(cued).toEqual([['hear', sparks.calls[0][1], size]]);
  });

  it('refuses a ram far from the hull, of a wrong round, a stale one, and any without a battleship', () => {
    const field = pairField();
    const piece = first(field);
    const far = linked({ field, fleet: fleetAt(new THREE.Vector3(0, 1e6, 0)) });
    far.link.remoteRam(motion(piece, [0, -2000, 0]), ROUND);
    far.link.remoteRam(motion(piece, [0, -2000, 0]), ROUND + 1);
    linked({ field }).link.remoteRam(motion(piece, [0, -2000, 0]), ROUND);
    const near = linked({ field, fleet: fleetAt(piece.object.position.clone().add(new THREE.Vector3(0, 5000, 0))) });
    piece.born = 2;
    near.link.remoteRam(motion(piece, [0, -2000, 0]), ROUND);
    expect(piece.velocity.y).toBe(-2000);
    const stale = motion(piece, [0, -100, 0]);
    stale.b = 0;
    near.link.remoteRam(stale, ROUND);
    expect(piece.velocity.y).toBe(-2000);
    expect(far.sparks.calls).toEqual([]);
  });

  it("sends what the lead's hull rammed aside and grinds on it, the hull's ray or the piece's own radius where it meets", () => {
    const field = pairField();
    const piece = first(field);
    const fleet = fleetAt(piece.object.position.clone().add(new THREE.Vector3(0, 5000, 0)));
    const { link, sent, sparks } = linked({ field, fleet, lead: true });
    fleet.rams.push(motionOf(piece), { ...motionOf(piece), id: 'gone' });
    link.rams(fleet);
    expect(sent).toEqual([
      ['ram', piece.id, ROUND],
      ['ram', 'gone', ROUND],
    ]);
    expect(fleet.rams).toEqual([]);
    expect(sparks.calls[0][1]).toEqual(piece.object.position.clone().add(new THREE.Vector3(0, piece.meanRadius, 0)).toArray());
    // a battleship at the piece's very center grinds nowhere
    const inside = fleetAt(piece.object.position.clone());
    inside.rams.push(motionOf(piece));
    const alone = linked({ field, fleet: inside, lead: null });
    alone.link.rams(inside);
    expect(alone.sparks.calls).toEqual([]);
  });
});

describe("the field's link: the lead's field and its clock", () => {
  it('builds the arena a snapshot names and ignores one it does not know', () => {
    const { link, cued } = linked();
    const key = arenaById('rings')!.layout.key;
    link.restoreField({ k: key } as Parameters<FieldLink['restoreField']>[0]);
    link.restoreField({ k: 'nowhere' } as Parameters<FieldLink['restoreField']>[0]);
    expect(cued).toEqual([['enter', 'rings', key]]);
  });

  it('jumps to the lead\'s field time beyond FIELD_SNAP and glides towards it within', () => {
    const field = pairField();
    const { link } = linked({ field });
    field.setClock(10);
    link.followClock(10 + FIELD_SNAP * 2);
    expect(field.clock).toBe(10 + FIELD_SNAP * 2);
    link.followClock(field.clock + 0.2);
    expect(field.clock).toBeCloseTo(11.02, 9);
  });
});
