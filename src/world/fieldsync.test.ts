import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { boxLayout, testField } from '../test/field';
import { arenaById } from './arenas';
import { CRUMBLE_AFTER, EASE_SECONDS, KNOCKED, type AsteroidField } from './asteroids';
import { FieldContacts } from './contacts';
import { FieldLink } from '../game/fieldlink';
import { NO_SPARKS } from '../game/ports';
import { EASE_REACH, fieldSlice, sliceRoots, SYNC_EVERY, SYNC_SLICES, syncField } from './fieldsync';
import { Randomizer } from '../random';
import { fieldSync } from '../net/validate';
import type { FractureSet } from './fracture';

/** Every piece's place, turn and hits at the field's clock, to compare two fields (to 5 cm and a thousandth of a radian). */
function stateOf(field: AsteroidField) {
  return [...field.asteroids.values()].map((a) => [a.id, a.hitPoints, ...a.object.position.toArray().map((x) => Math.round(x)), ...a.object.quaternion.toArray().map((x) => x.toFixed(3))].join(' ')).sort();
}

/** A follower's link to the lead's field (see game/fieldlink), made once a field: no other browser, no battleship, no comets, nothing shown. */
const links = new WeakMap<AsteroidField, FieldLink>();
function linkOf(follower: AsteroidField): FieldLink {
  let link = links.get(follower);
  if (!link) {
    link = new FieldLink({ time: 0, field: follower, fleet: null, online: null, roundId: -1, comets: [], shower: null, fieldContacts: new FieldContacts() }, NO_SPARKS, { hearDebris() {}, headBroke() {}, enterArena() {} });
    links.set(follower, link);
  }
  return link;
}

/** The lead meets its pieces, and the follower takes each knock as the game takes it (see FieldLink.remoteKnock): of its field, no older than the piece's own motion, within the bounds of knockShare. */
function knock(lead: AsteroidField, follower: AsteroidField, contacts: FieldContacts) {
  const link = linkOf(follower);
  for (const state of contacts.run(lead)) link.remoteKnock(state, -1);
}

/** A whole cycle of the lead's slices, each a second of field time apart, taken by the follower (both fields running on). */
function cycle(lead: AsteroidField, follower: AsteroidField, contacts: FieldContacts) {
  for (let i = 0; i < SYNC_SLICES; i++) {
    for (let frame = 0; frame < 60 * SYNC_EVERY; frame++) {
      lead.update(1 / 60);
      follower.update(1 / 60);
      knock(lead, follower, contacts);
    }
    // through the wire
    syncField(follower, JSON.parse(JSON.stringify(fieldSlice(lead, i))));
  }
  // the last corrections glide in
  for (let frame = 0; frame <= 60 * EASE_SECONDS; frame++) {
    lead.update(1 / 60);
    follower.update(1 / 60);
    knock(lead, follower, contacts);
  }
}

describe("the lead's sync of the field", () => {
  it('brings a follower whose field drifted (a knock it missed, a break out of order, one it never heard) back to the lead within a cycle', () => {
    const arena = arenaById('rings')!;
    const lead = testField();
    const follower = testField();
    for (const field of [lead, follower]) field.generate(arena.layout);
    const contacts = new FieldContacts();
    // both run 20 s alike
    for (let t = 0; t < 20 * 60; t++) {
      lead.update(1 / 60);
      follower.update(1 / 60);
      knock(lead, follower, contacts);
    }
    const ids = [...lead.asteroids.values()].filter((a) => !a.solid).map((a) => a.id).sort();
    const r = new Randomizer(4);
    const pick = () => ids.splice(r.nextInt() % ids.length, 1)[0];
    // a knock only the lead took, 30 m off
    const knocked = pick();
    const piece = lead.asteroids.get(knocked)!;
    lead.move({ id: knocked, b: lead.clock, p: piece.object.position.clone().add(new THREE.Vector3(600, 0, 0)).toArray(), v: [300, 0, 0], q: piece.object.quaternion.toArray(), s: [0, 1, 0, 0.1], c: KNOCKED });
    // a break only the lead heard of, and one each browser dated differently
    lead.shatter(pick(), lead.clock - 5);
    const late = pick();
    lead.shatter(late, lead.clock - 4);
    follower.shatter(late, follower.clock - 3);
    // a break only the follower made, the lead never heard of
    follower.shatter(pick(), follower.clock - 6);
    expect(stateOf(follower)).not.toEqual(stateOf(lead));
    cycle(lead, follower, contacts);
    expect(stateOf(follower)).toEqual(stateOf(lead));
    // and they play on alike
    cycle(lead, follower, contacts);
    expect(stateOf(follower)).toEqual(stateOf(lead));
  });

  it("leaves a newcomer's families whole whose pieces are not cut yet, never cutting them in the restore, and builds them from the lead's sync once they are", () => {
    const layout = arenaById('rings')!.layout;
    const lead = testField();
    lead.generate(layout);
    lead.setClock(30);
    const broken = [...lead.asteroids.values()].filter((a) => !a.solid).slice(0, 6).map((a) => a.id);
    for (const id of broken) lead.shatter(id, 10);
    for (const id of broken) lead.shatter(`${id}.1`, 20);
    const newcomer = testField();
    // the worker has cut nothing yet
    const fractures = (newcomer as unknown as { fractures: Record<string, FractureSet> }).fractures;
    let cut = false;
    const ready = vi.fn(() => cut);
    fractures.ice = { ...fractures.ice!, ready };
    const later = newcomer.restore(JSON.parse(JSON.stringify(lead.snapshot())), layout);
    expect([...later].sort()).toEqual([...broken].sort());
    for (const id of broken) expect(newcomer.familyOf(id).alive.map((a) => a.id)).toEqual([id]);
    // a sync while they are still being cut leaves them
    syncField(newcomer, fieldSlice(lead, lead.roots.indexOf(broken[0]) % SYNC_SLICES));
    expect(newcomer.familyOf(broken[0]).alive.map((a) => a.id)).toEqual([broken[0]]);
    // cut: a cycle of the lead's sync builds them as the lead has them
    cut = true;
    cycle(lead, newcomer, new FieldContacts());
    expect(stateOf(newcomer)).toEqual(stateOf(lead));
  });

  it('never holds a piece gone to dust: one crumbled, or ground by a comet, is gone from a family built again from the lead', () => {
    const layout = arenaById('belt')!.layout;
    const [lead, follower] = [testField(), testField()];
    for (const field of [lead, follower]) field.generate(layout);
    const [rock, other] = [...lead.asteroids.values()].filter((a) => !a.solid).map((a) => a.id);
    for (const field of [lead, follower]) {
      field.setClock(10);
      field.shatter(rock, 10);
      field.shatter(other, 10);
    }
    // only the lead heard of the second break, whose pieces crumble; and only the lead's comet ground a fragment of the other rock
    lead.setClock(12);
    follower.setClock(12);
    lead.shatter(`${rock}.1`, 12);
    lead.pulverize(`${other}.0`, 12);
    const step = (to: number) => {
      while (lead.clock < to) {
        lead.update(1 / 60);
        follower.update(1 / 60);
        lead.crumble();
        follower.crumble();
      }
    };
    step(12 + CRUMBLE_AFTER + 5);
    expect(lead.familyOf(rock).alive.some((a) => a.generation === 2)).toBe(false);
    expect(lead.familyOf(rock).dust.length).toBeGreaterThanOrEqual(2);
    const index = (id: string) => lead.roots.indexOf(id) % SYNC_SLICES;
    for (const id of [rock, other]) {
      expect(syncField(follower, JSON.parse(JSON.stringify(fieldSlice(lead, index(id))))).rebuilt).toBe(1);
      expect(follower.familyOf(id).alive.map((a) => a.id).sort()).toEqual(lead.familyOf(id).alive.map((a) => a.id).sort());
      // a second sync finds nothing to set right
      expect(syncField(follower, JSON.parse(JSON.stringify(fieldSlice(lead, index(id))))).rebuilt).toBe(0);
    }
    expect(follower.asteroids.has(`${other}.0`)).toBe(false);
    expect([...follower.asteroids.keys()].some((id) => id.startsWith(`${other}.0.`))).toBe(false);
    step(lead.clock + 1);
    expect(stateOf(follower)).toEqual(stateOf(lead));
    // and the check takes the dust a slice names, never a piece of another family
    const slice = JSON.parse(JSON.stringify(fieldSlice(lead, index(rock))));
    expect(fieldSync(slice)).not.toBeNull();
    slice.f.find((f: { r: string }) => f.r === rock).d.push(`${other}.0`);
    expect(fieldSync(slice)).toBeNull();
  });

  it('eases a small correction in, and sets a large one at once', () => {
    const layout = arenaById('belt')!.layout;
    const [lead, follower] = [testField(), testField()];
    for (const field of [lead, follower]) field.generate(layout);
    const [near, far] = [...lead.asteroids.values()].filter((a) => !a.solid).map((a) => a.id);
    for (const [id, offset] of [
      [near, EASE_REACH / 2],
      [far, EASE_REACH * 3],
    ] as const) {
      const a = lead.asteroids.get(id)!;
      lead.move({ id, b: 0, p: a.basePosition.clone().add(new THREE.Vector3(0, offset, 0)).toArray(), v: [0, 0, 0], q: a.baseOrientation.toArray(), s: [...a.spinAxis.toArray(), a.spinRate], c: KNOCKED });
    }
    const index = (id: string) => lead.roots.indexOf(id) % SYNC_SLICES;
    const seen = follower.asteroids.get(near)!.object.position.clone();
    const result = syncField(follower, fieldSlice(lead, index(near)));
    const there = follower.asteroids.get(near)!;
    expect(result.eased).toBeGreaterThan(0);
    // still where it was seen, gliding over a second to where the lead has it
    expect(there.object.position.distanceTo(seen)).toBeLessThan(1);
    follower.update(0.5);
    lead.update(0.5);
    expect(there.object.position.distanceTo(lead.asteroids.get(near)!.object.position)).toBeCloseTo(EASE_REACH / 4, -1);
    follower.update(0.6);
    lead.update(0.6);
    expect(there.object.position.distanceTo(lead.asteroids.get(near)!.object.position)).toBeLessThan(1);
    const before = follower.revision;
    expect(syncField(follower, fieldSlice(lead, index(far))).set).toBeGreaterThan(0);
    expect(follower.asteroids.get(far)!.appeared).toBeGreaterThan(before);
  });

  it('sends a slice of a heavily broken Rings round well under the 64 KB a message may hold', () => {
    const field = testField();
    field.generate(arenaById('rings')!.layout);
    // every piece broken twice over and every piece left knocked
    for (let pass = 0; pass < 2; pass++) for (const a of [...field.asteroids.values()]) if (!a.solid) field.shatter(a.id, 10 + pass);
    for (const a of field.asteroids.values()) a.shovedBy = KNOCKED;
    let largest = 0;
    for (let i = 0; i < SYNC_SLICES; i++) largest = Math.max(largest, JSON.stringify({ s: fieldSlice(field, i), n: 3, h: [null, 120.5] }).length);
    console.log('largest slice', largest);
    expect(largest).toBeLessThan(32 * 1024);
    // and the check takes it
    expect(fieldSync(JSON.parse(JSON.stringify(fieldSlice(field, 0))))).not.toBeNull();
  });

  it('is refused by the check when forged or out of bounds', () => {
    const field = testField();
    field.generate(arenaById('belt')!.layout);
    const good = fieldSlice(field, 1);
    expect(fieldSync(good)).not.toBeNull();
    const forged = (change: (slice: ReturnType<typeof fieldSlice>) => void) => {
      const slice = JSON.parse(JSON.stringify(good));
      change(slice);
      return fieldSync(slice);
    };
    expect(forged((s) => (s.i = SYNC_SLICES))).toBeNull();
    expect(forged((s) => (s.f[0].r = 'x y'))).toBeNull();
    // a piece of another family, a hit count past any rock's
    expect(forged((s) => (s.f[0].a = [[`${s.f[1].r}.0`, 3]]))).toBeNull();
    expect(forged((s) => (s.f[0].a[0][1] = 5000))).toBeNull();
    expect(forged((s) => (s.f[0].m = [{ id: s.f[0].r, b: 1, p: [0, 0, 0], v: [1e9, 0, 0], q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: KNOCKED }]))).toBeNull();
    expect(forged((s) => (s.f = Array.from({ length: 500 }, () => s.f[0])))).toBeNull();
  });

  it("takes no break nor motion of a solid piece from anyone: a world's ground stays under the ships", () => {
    const layout = boxLayout('ground', true);
    const field = testField();
    field.generate(layout);
    const grounds = () => [...field.asteroids.values()].filter((a) => a.ground).map((a) => [a.id, ...a.object.position.toArray()]);
    const before = grounds();
    expect(before.length).toBeGreaterThan(0);
    const root = before[0][0] as string;
    field.rebuildFamily(root, [[root, 0]]);
    field.move({ id: root, b: 0, p: [0, -90000, 0], v: [0, -900, 0], q: [0, 0, 0, 1], s: [0, 1, 0, 0], c: KNOCKED });
    field.update(1);
    expect(grounds()).toEqual(before);
    const state = field.snapshot();
    field.restore({ ...state, a: state.a.filter((a) => a.id !== root), x: [...state.x, { id: root, b: 0 }] }, layout);
    expect(grounds()).toEqual(before);
  });

  it('leaves a hit on its way to the other browser to the message carrying it, and sets an older count right', () => {
    const arena = arenaById('rings')!;
    const lead = testField();
    const follower = testField();
    for (const field of [lead, follower]) field.generate(arena.layout);
    const [first, second] = [...lead.asteroids.values()].filter((a) => !a.solid && a.hitPoints > 3 && lead.roots.indexOf(a.id) % SYNC_SLICES === 0);
    for (const field of [lead, follower]) field.clock = 30;
    // the follower hit the first a moment ago, its message not at the lead yet; the lead hit the second
    // a moment ago, its message not here yet; the lead hit the first long before, a hit this one missed
    follower.hit(first.id, 29.5);
    lead.hit(second.id, 29.6);
    lead.hit(first.id, 10);
    const before = { first: follower.asteroids.get(first.id)!.hitPoints, second: follower.asteroids.get(second.id)!.hitPoints };
    syncField(follower, fieldSync(JSON.parse(JSON.stringify(fieldSlice(lead, 0))))!);
    expect(follower.asteroids.get(first.id)!.hitPoints).toBe(before.first);
    expect(follower.asteroids.get(second.id)!.hitPoints).toBe(before.second);
    // the messages come; a cycle later both counts agree, and the slice sets nothing
    follower.hit(second.id, 29.6);
    lead.hit(first.id, 29.5);
    for (const field of [lead, follower]) field.clock = 40;
    syncField(follower, fieldSync(JSON.parse(JSON.stringify(fieldSlice(lead, 0))))!);
    expect(follower.asteroids.get(first.id)!.hitPoints).toBe(lead.asteroids.get(first.id)!.hitPoints);
    expect(follower.asteroids.get(second.id)!.hitPoints).toBe(lead.asteroids.get(second.id)!.hitPoints);
  });

  it('leaves a piece struck here a moment ago to the message on its way to the lead', () => {
    const arena = arenaById('rings')!;
    const lead = testField();
    const follower = testField();
    for (const field of [lead, follower]) field.generate(arena.layout);
    const piece = [...lead.asteroids.values()].find((a) => !a.solid && lead.roots.indexOf(a.id) % SYNC_SLICES === 0)!;
    for (const field of [lead, follower]) field.clock = 30;
    const mine = follower.asteroids.get(piece.id)!;
    follower.move({ id: piece.id, b: 29.9, p: mine.object.position.toArray(), v: [300, 0, 0], q: mine.object.quaternion.toArray(), s: [0, 1, 0, 0.1], c: KNOCKED });
    const slice = () => fieldSync(JSON.parse(JSON.stringify(fieldSlice(lead, 0))))!;
    syncField(follower, slice());
    expect(follower.asteroids.get(piece.id)!.shovedBy).toBe(KNOCKED);
    // a strike the lead never heard of goes with the next cycle
    for (const field of [lead, follower]) field.clock = 40;
    syncField(follower, slice());
    expect(follower.asteroids.get(piece.id)!.shovedBy).toBeNull();
  });

  it('leaves a correction easing in out of what every browser decides alike', () => {
    const field = testField();
    field.generate(arenaById('rings')!.layout);
    const piece = [...field.asteroids.values()].find((a) => !a.solid)!;
    field.setClock(10);
    // a point just off its surface where every browser has it
    const at = piece.object.position.clone().add(new THREE.Vector3(piece.radius + 300, 0, 0));
    expect(field.overlapAt(at, 200, 10.2)).toBe(false);
    // this browser draws it gliding in from 45 m nearer the point, into it
    piece.ease = { offset: new THREE.Vector3(900, 0, 0), turn: new THREE.Quaternion(), from: 10 };
    field.posed(piece);
    const drawn = piece.object.position.clone();
    expect(field.overlap(at, 200)).not.toBeNull();
    expect(field.overlapAt(at, 200, 10.2)).toBe(false);
    // posed at a later time and back, the glide goes on as it was
    field.pose(piece, 30);
    field.posed(piece);
    expect(piece.ease).not.toBeNull();
    expect(piece.object.position.distanceTo(drawn)).toBeLessThan(1);
  });

  it('keeps a welded structure in one slice, and every family in exactly one', () => {
    for (const id of ['derelict', 'junkyard']) {
      const field = testField();
      field.generate(arenaById(id)!.layout);
      const slices = Array.from({ length: SYNC_SLICES }, (_, k) => sliceRoots(field, k));
      expect(slices.flat().sort(), id).toEqual([...field.roots].sort());
      const welds = slices.map((roots) => new Set(roots.map((root) => field.asteroids.get(root)!.weld).filter((weld) => weld !== null)));
      const all = welds.flatMap((set) => [...set]);
      expect(all.length, id).toBeGreaterThan(0);
      expect(new Set(all).size, id).toBe(all.length);
    }
  });
});
