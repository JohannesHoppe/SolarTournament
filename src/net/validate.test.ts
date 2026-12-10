import { describe, expect, it } from 'vitest';
import { cleanName, fieldState, fieldSync, MAX_FAMILY, MAX_ROOTS, MAX_ROUND_FIELD, flagsState, fleetState, headTimes, ids, probeStates, shipState, shovedState, wreckStates } from './validate';
import { SYNC_SLICES } from '../world/fieldsync';
import { KINDS } from '../game/items';
import { KNOCKED, RAMMED } from '../world/asteroids';
import { TINTS } from '../ship/tints';
import { MAX_LOOKS } from '../game/hangar';
import { ARENAS, FIGHT_WORLDS, RACE_WORLDS } from '../world/arenas';
import { PIECES } from '../world/fracture';
import { testField } from '../test/field';

const ship = {
  id: 'p:abc',
  p: [1, 2, 3],
  v: [0, 0, 0],
  q: [0, 0, 0, 1],
  w: [0, 0, 0],
  th: 0.5,
  a: true,
  h: 80,
  dr: 1,
  tr: 1,
  pr: 0,
};
const slow = { n: 'Nova', k: 'alien', s: 500, ki: 1, de: 2, g: 3, fi: -1, it: 3, lo: 6, co: 2, to: 4 };

describe('messages from other browsers', () => {
  it('take a valid ship state, with or without its slow part', () => {
    expect(shipState(ship)).not.toBeNull();
    expect(shipState({ ...ship, ...slow })?.n).toBe('Nova');
  });

  it('take every ship of the Games a Host flies, the Magpie too, and no other', () => {
    for (const k of ['human', 'alien', 'sovereign', 'magpie']) expect(shipState({ ...ship, ...slow, k })?.k).toBe(k);
    expect(shipState({ ...ship, ...slow, k: 'battleship' })).toBeNull();
  });

  it('take kills and score below zero, which novas can bring about', () => {
    expect(shipState({ ...ship, ...slow, ki: -3, s: -1500 })?.ki).toBe(-3);
  });

  it('drop a ship state with only part of its slow part, a number that is not finite, or a broken quaternion', () => {
    expect(shipState({ ...ship, n: 'Nova' })).toBeNull();
    expect(shipState({ ...ship, h: Number.NaN })).toBeNull();
    expect(shipState({ ...ship, p: [1, 2, Infinity] })).toBeNull();
    expect(shipState({ ...ship, q: [0, 0, 0, 0] })).toBeNull();
    expect(shipState({ ...ship, ...slow, it: 64 })).toBeNull();
    // the looks and the radiators within what the hangar sells online
    expect(shipState({ ...ship, ...slow, lo: MAX_LOOKS })?.lo).toBe(MAX_LOOKS);
    expect(shipState({ ...ship, ...slow, lo: MAX_LOOKS + 1 })).toBeNull();
  });

  it('take the torpedoes a clone has left with the slow part, a whole number within a load, and drop a slow part without them', () => {
    expect(shipState({ ...ship, ...slow })?.to).toBe(4);
    for (const to of [-1, 100, 2.5, '3', null]) expect(shipState({ ...ship, ...slow, to })).toBeNull();
    const without: Record<string, unknown> = { ...slow };
    delete without.to;
    expect(shipState({ ...ship, ...without })).toBeNull();
  });

  it("take a Host's tint only as an entry of the palette, never as a color of its own", () => {
    expect(shipState({ ...ship, ...slow, co: TINTS.length - 1 })?.co).toBe(TINTS.length - 1);
    for (const co of [-1, TINTS.length, 1.5, '#000000', null]) expect(shipState({ ...ship, ...slow, co })).toBeNull();
  });

  it('drop a field snapshot without its arena', () => {
    const field = { k: 'belt', t: 3, a: [{ id: '0', hp: 5, b: 0 }], x: [] };
    expect(fieldState(field)).not.toBeNull();
    expect(fieldState({ ...field, k: undefined })).toBeNull();
  });

  it("drop a field snapshot whose clock runs beyond a round's field", () => {
    const field = { k: 'derelict', t: MAX_ROUND_FIELD, a: [{ id: '0', hp: 5, b: 0 }], x: [] };
    expect(fieldState(field)).not.toBeNull();
    expect(fieldState({ ...field, t: MAX_ROUND_FIELD + 1 })).toBeNull();
  });

  it("take the snapshot of a tournament's largest field broken down to dust in full", () => {
    const field = testField();
    let largest: string[] = [];
    for (const arena of [...ARENAS, ...RACE_WORLDS, ...FIGHT_WORLDS]) {
      field.generate(arena.layout);
      if (field.roots.length > largest.length) largest = [...field.roots];
    }
    expect(largest.length).toBeLessThanOrEqual(MAX_ROOTS);
    // a family's pieces: the root, its PIECES and up to 3 of each of these (see world/fracture)
    expect(1 + PIECES + PIECES * 3).toBe(MAX_FAMILY);
    const family = (root: string) => [root, ...Array.from({ length: PIECES }, (_, i) => [`${root}.${i}`, ...[0, 1, 2].map((j) => `${root}.${i}.${j}`)]).flat()];
    const roots = Array.from({ length: MAX_ROOTS }, (_, k) => largest[k] ?? `${k + 1000}`);
    const pieces = roots.flatMap(family);
    expect(pieces.length).toBe(MAX_ROOTS * MAX_FAMILY);
    const snapshot = { k: 'rings', t: 300, a: [], x: pieces.map((id) => ({ id, b: 120 })), d: pieces };
    expect(fieldState(snapshot)?.x.length).toBe(pieces.length);
    expect(fieldState({ ...snapshot, x: [...snapshot.x, { id: 'extra', b: 1 }] })).toBeNull();
  });

  it('drop oversized lists', () => {
    expect(ids(Array.from({ length: 201 }, (_, i) => `r0.${i}`))).toBeNull();
    expect(ids(['r0.1', 'p:abc.2.0'])).toEqual(['r0.1', 'p:abc.2.0']);
    expect(wreckStates(Array.from({ length: 101 }, () => ({ id: 'a.1.0', p: [0, 0, 0], v: [0, 0, 0], g: 0 })))).toBeNull();
  });

  it('take the sides and cores of Capture the Flag, and drop them broken', () => {
    const flags = { t: [['p:abc', 'b:abc:0'], ['b:abc:1']], c: [1, 0], f: ['b:abc:1', [1, 2, 3, 0, 0, 0]], w: [[4, 5, 6, -100, 0, 0], null], e: [[4, 2, 'p:abc', 1], [5, 1, null, 0]] };
    expect(flagsState(flags)).toEqual(flags);
    expect(flagsState({ ...flags, f: ['b:abc:1', 'p:x y'] })).toBeNull();
    expect(flagsState({ ...flags, w: [[4, 5, 6], null] })).toBeNull();
    expect(flagsState({ ...flags, c: [0.5, 0] })).toBeNull();
    expect(flagsState({ ...flags, e: [[4, 7, 'p:abc', 1]] })).toBeNull();
    expect(flagsState({ ...flags, t: [['p:abc']] })).toBeNull();
  });

  it("take the President's battleship, and drop it broken", () => {
    const fleet = { d: 0, h: [3, 0, 30, 0, 0, 0, 0, 0, 0], p: [1, 2, 3], v: [600, 0, 0], q: [0, 0, 0, 1], t: 'p:abc', u: 1, k: [100, 0, 42, 0, 0, 0, 0, 0, 0], o: [1, 0, 0, 0, 0, 0, 0, 0, 0], x: [null, null, 'b:abc:2', null, null, null, null, null, null] };
    expect(fleetState(fleet)).toEqual(fleet);
    // the ship that broke each part, or nobody; never anything else
    expect(fleetState({ ...fleet, x: undefined })).toBeNull();
    expect(fleetState({ ...fleet, x: [''] })).toBeNull();
    expect(fleetState({ ...fleet, x: [3] })).toBeNull();
    // each part's heat within the laser's limit, overheated or not
    expect(fleetState({ ...fleet, k: [101] })).toBeNull();
    expect(fleetState({ ...fleet, o: [2] })).toBeNull();
    expect(fleetState({ ...fleet, k: undefined })).toBeNull();
    expect(fleetState({ ...fleet, t: null })?.t).toBeNull();
    expect(fleetState({ ...fleet, d: 2 })).toBeNull();
    expect(fleetState({ ...fleet, h: [1.5] })).toBeNull();
    expect(fleetState({ ...fleet, q: [0, 0, 0, 0] })).toBeNull();
    // the field time a comet broke up on its hull, once one did
    expect(fleetState({ ...fleet, c: 98.4 })?.c).toBe(98.4);
    for (const c of [-1, 'soon', null, Infinity]) expect(fleetState({ ...fleet, c })).toBeNull();
    // the field time and the place it went down, both, and only once it did
    const sunk = { ...fleet, d: 1, s: 212.345, w: [100, -2000, 30000] };
    expect(fleetState(sunk)).toEqual(sunk);
    expect(fleetState({ ...sunk, d: 0 })).toBeNull();
    expect(fleetState({ ...sunk, w: undefined })).toBeNull();
    expect(fleetState({ ...sunk, s: undefined })).toBeNull();
    for (const s of [-1, 'soon', null, Infinity]) expect(fleetState({ ...sunk, s })).toBeNull();
    for (const w of [[1, 2], [0, 0, 1e12], 'here']) expect(fleetState({ ...sunk, w })).toBeNull();
  });

  it('take a piece of the field shoved by a comet, rammed by the battleship or knocked by another piece, and drop it broken', () => {
    const shoved = { id: '12.0', b: 40.5, p: [1, 2, 3], v: [100, 0, -50], q: [0, 0, 0, 1], s: [0, 1, 0, 0.1], c: RAMMED };
    expect(shovedState(shoved)).toEqual(shoved);
    expect(shovedState({ ...shoved, c: 4049 })?.c).toBe(4049);
    expect(shovedState({ ...shoved, c: KNOCKED })?.c).toBe(KNOCKED);
    expect(fieldState({ k: 'rings', t: 41, a: [{ id: '12.0', hp: 5, b: 0 }], x: [], m: [shoved] })?.m).toEqual([shoved]);
    for (const broken of [{ c: -3 }, { c: 0.5 }, { id: 'a b' }, { q: [0, 0, 0, 0] }, { v: [1, 2] }, { s: [0, 1, 0, 1e9] }, { b: -1 }]) expect(shovedState({ ...shoved, ...broken })).toBeNull();
  });

  it('drop anything that is no record where a record belongs', () => {
    for (const x of [null, 'ship', 7, [ship], undefined]) {
      expect(shipState(x)).toBeNull();
      expect(shovedState(x)).toBeNull();
      expect(fieldState(x)).toBeNull();
      expect(fieldSync(x)).toBeNull();
      expect(fleetState(x)).toBeNull();
      expect(flagsState(x)).toBeNull();
    }
    expect(fieldState({ k: 'belt', t: 3, a: ['0'], x: [] })).toBeNull();
    expect(fieldState({ k: 'belt', t: 3, a: [], x: [7] })).toBeNull();
    expect(wreckStates(['a.1.0'])).toBeNull();
  });

  it('drop a ship whose name is nothing visible, whose life is no yes or no, or that vents in any way but one', () => {
    expect(shipState({ ...ship, ...slow, n: '​\u0007' })).toBeNull();
    expect(shipState({ ...ship, a: 1 })).toBeNull();
    expect(shipState({ ...ship, ve: 1 })?.ve).toBe(1);
    for (const ve of [0, 2, true, null]) expect(shipState({ ...ship, ve })).toBeNull();
  });

  it("take the probes in flight, a sealed probe's luck as a 32-bit hash, and drop the rest", () => {
    const probe = { i: 'probe.1', k: KINDS[0], p: [1, 2, 3], v: [0, 0, 0], u: 12 };
    expect(probeStates([probe])).toEqual([probe]);
    expect(probeStates([{ ...probe, x: 0xffffffff }])).toEqual([{ ...probe, x: 0xffffffff }]);
    for (const x of [-1, 0x100000000, 1.5, 'lucky']) expect(probeStates([{ ...probe, x }])).toBeNull();
    for (const broken of [{ k: 'cake' }, { u: 201 }, { i: '' }]) expect(probeStates([{ ...probe, ...broken }])).toBeNull();
    expect(probeStates(['probe.1'])).toBeNull();
    expect(probeStates(Array.from({ length: 65 }, () => probe))).toBeNull();
  });

  it('drop a snapshot whose moved pieces are broken, or whose dust names a piece that never broke', () => {
    const field = { k: 'rings', t: 41, a: [], x: [{ id: '12.0', b: 30 }] };
    expect(fieldState({ ...field, d: ['12.0'] })?.d).toEqual(['12.0']);
    expect(fieldState({ ...field, d: ['12.1'] })).toBeNull();
    expect(fieldState({ ...field, d: 'all' })).toBeNull();
    expect(fieldState({ ...field, m: [{ id: '12.0' }] })).toBeNull();
  });

  it("take a slice of the lead's field, each family of its own pieces only, and drop anything else", () => {
    const motion = { id: '12.0', b: 40.5, p: [1, 2, 3], v: [100, 0, -50], q: [0, 0, 0, 1], s: [0, 1, 0, 0.1], c: KNOCKED };
    const family = { r: '12', x: [['12.0', 30]], d: ['12.0'], a: [['12.1', 3], ['12.2', 4, 35.5]], m: [motion] };
    const slice = { t: 50, i: SYNC_SLICES - 1, f: [family] };
    expect(fieldSync(slice)).toEqual(slice);
    expect(fieldSync({ ...slice, f: [] })).toEqual({ ...slice, f: [] });
    for (const broken of [
      { i: SYNC_SLICES },
      { i: 0.5 },
      { t: -1 },
      { f: 'families' },
      { f: Array.from({ length: 65 }, () => family) },
      { f: ['12'] },
      // a family named by a piece, not by its root
      { f: [{ ...family, r: '12.0' }] },
      // a piece of another family among its breaks, hits or motions
      { f: [{ ...family, x: [['13.0', 30]] }] },
      { f: [{ ...family, a: [['13.1', 3]] }] },
      { f: [{ ...family, m: [{ ...motion, id: '13.0' }] }] },
      // a break carries no time of a last hit, an entry no more than its parts
      { f: [{ ...family, x: [['12.0', 30, 31]] }] },
      { f: [{ ...family, a: [['12.1', 3, 35, 36]] }] },
      { f: [{ ...family, a: [['12.1']] }] },
      { f: [{ ...family, a: ['12.1'] }] },
      { f: [{ ...family, a: [['12.1', 1001]] }] },
      { f: [{ ...family, a: [['12.1', 3, -1]] }] },
      // dust of a piece that did not break, or no list of it
      { f: [{ ...family, d: ['12.1'] }] },
      { f: [{ ...family, d: undefined }] },
      { f: [{ ...family, m: undefined }] },
    ])
      expect(fieldSync({ ...slice, ...broken })).toBeNull();
  });

  it("take the field times the round's comets broke up, null for one still whole, and drop anything else", () => {
    expect(headTimes([])).toEqual([]);
    expect(headTimes([null, 12.5, 0])).toEqual([null, 12.5, 0]);
    for (const broken of [[-1], ['soon'], [undefined], [Infinity], Array.from({ length: 9 }, () => null), 'none', null, { 0: 1 }]) expect(headTimes(broken)).toBeNull();
  });

  it('drop the sides of Capture the Flag without both cores in tow told, or with an event of another shape', () => {
    const flags = { t: [['p:abc'], ['b:abc:1']], c: [0, 0], f: [null, null], w: [null, null], e: [] };
    expect(flagsState(flags)).toEqual(flags);
    for (const broken of [{ w: undefined }, { w: [null] }, { e: [[4, 2, 'p:abc']] }, { e: ['capture'] }, { e: [[4, 2, 'p:x y', 1]] }, { f: [null] }, { f: [7, null] }])
      expect(flagsState({ ...flags, ...broken })).toBeNull();
  });

  it('clean callsigns of control and invisible format characters', () => {
    expect(cleanName('  No​va\u0007  ')).toBe('Nova');
    expect(cleanName('​​')).toBe('');
  });
});
