import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARENA_LIMIT } from '../world/arena';
import { arenaById } from '../world/arenas';
import { DETAIL } from '../world/rocks';
import { testField } from '../test/field';
import { TITLE_FIRST, TITLE_SECOND } from '../music/lines';
import { MISSIONS } from './campaign';
import { firstJobAt, freeFlight } from './missions';
import { chipsFound, CHIPS, HUNT_PLACES, TAG_IDS, tagOf, TAGS, TAGS_PER_PLACE } from './finds';
import { chipId, FIND_CLEAR, FIND_REACH, Hunt, layFinds, PING_RANGE, startsAt, TAKE_RANGE } from './hunt';
import { inGrip, WELL_CAUTION } from '../game/alarms';

const up = new THREE.Vector3(0, 1, 0);

describe('what the campaign’s places hide', () => {
  it('hides it at every arena the story’s jobs fly in, in the order the story reaches them, side trips last; nothing where an errand leads', () => {
    const story = MISSIONS.filter((mission) => !mission.courier && !mission.ambush && !mission.mining && !mission.errand);
    const flown = (missions: typeof story) => [...new Set(missions.flatMap((mission) => mission.drills.map((drill) => drill.arena).filter((arena) => arena !== undefined)))];
    expect(HUNT_PLACES).toEqual([...flown(story.filter((mission) => !mission.side)), ...flown(story.filter((mission) => mission.side)).filter((arena) => !flown(story.filter((mission) => !mission.side)).includes(arena))]);
    for (const place of HUNT_PLACES) expect(firstJobAt(place), place).not.toBeNull();
  });

  it('gives every place three black boxes of different people and a chip of its own, its title the station’s words', () => {
    for (const place of HUNT_PLACES) expect(TAGS[place]).toHaveLength(TAGS_PER_PLACE);
    const names = HUNT_PLACES.flatMap((place) => TAGS[place].map((tag) => tag.name));
    expect(new Set(names).size).toBe(names.length);
    expect(TAG_IDS).toHaveLength(HUNT_PLACES.length * TAGS_PER_PLACE);
    for (const id of TAG_IDS) expect(tagOf(id)).not.toBeNull();
    expect(tagOf('boneyard:3')).toBeNull();
    const titles = HUNT_PLACES.map((place) => CHIPS[place]);
    expect(new Set(titles).size).toBe(titles.length);
    for (const title of titles) {
      const [first, second, ...rest] = title.toLowerCase().split(' ');
      expect(rest, title).toEqual([]);
      expect(TITLE_FIRST, title).toContain(first);
      expect(TITLE_SECOND, title).toContain(second);
    }
    // the radio page reads the chips found from the campaign's entry, in the story's order
    expect(chipsFound(JSON.stringify({ chips: ['io', 'boneyard', 'belt'] }))).toEqual([CHIPS.boneyard, CHIPS.io]);
    expect(chipsFound('{oops')).toEqual([]);
    expect(chipsFound(null)).toEqual([]);
  });

  it('lays every find inside its arena, clear of rock and ground, never under it, out of a well’s grip, apart from the others and from where every job there starts and the same on every visit', () => {
    // the Boneyard's jobs start on bay 3's pad, away from where Cold Boot does
    expect(startsAt('boneyard').length).toBeGreaterThan(1);
    for (const place of HUNT_PLACES) {
      const field = testField(DETAIL);
      field.generate(arenaById(place)!.layout);
      const finds = layFinds(field, place);
      expect(finds.map((find) => find.kind)).toEqual(['tag', 'tag', 'tag', 'chip']);
      const starts = startsAt(place);
      for (const find of finds) {
        const at = `${place} ${find.id} at ${find.position.toArray().map(Math.round).join(', ')}`;
        expect(find.position.length(), at).toBeLessThan(Math.min(FIND_REACH, ARENA_LIMIT));
        expect(field.overlap(find.position, FIND_CLEAR), at).toBeNull();
        expect(field.raycast(find.position, up, ARENA_LIMIT * 4)?.asteroid?.ground ?? false, at).toBe(false);
        expect(inGrip(field.well, find.position, WELL_CAUTION), at).toBe(false);
        for (const start of starts) expect(find.position.distanceTo(start), at).toBeGreaterThan(10000);
        for (const other of finds) if (other !== find) expect(other.position.distanceTo(find.position), at).toBeGreaterThan(10000);
      }
      const again = testField(DETAIL);
      again.generate(arenaById(place)!.layout);
      expect(layFinds(again, place).map((find) => find.position.toArray())).toEqual(finds.map((find) => find.position.toArray()));
    }
  });

  describe('the hunt in flight', () => {
    // the beacons' glints are drawn on a canvas: a canvas that draws nothing stands in for the page's
    const context = new Proxy({}, { get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined) });
    beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) }));
    afterEach(() => vi.unstubAllGlobals());

    const boneyard = () => {
      const field = testField(DETAIL);
      field.generate(arenaById('boneyard')!.layout);
      return field;
    };
    const none = () => false;

    it('marks the finds within ping range, names the nearest, gives the one within reach, and hides those found', () => {
      const hunt = new Hunt();
      const field = boneyard();
      const finds = layFinds(field, 'boneyard');
      const box = finds[0];
      const close = box.position.clone().add(new THREE.Vector3(TAKE_RANGE / 2, 0, 0));
      let seen = hunt.update('boneyard', field, none, close, 0);
      expect(hunt.here.map((find) => find.position.toArray())).toEqual(finds.map((find) => find.position.toArray()));
      expect(seen.near?.id).toBe(box.id);
      expect(seen.take?.id).toBe(box.id);
      expect(hunt.references.length).toBeGreaterThan(0);
      for (const mark of hunt.references) expect(mark.position.distanceTo(close)).toBeLessThanOrEqual(PING_RANGE);
      expect(hunt.references.find((mark) => mark.position === hunt.here[0].position)?.label).toBe('Black box');
      expect(hunt.group.children).toHaveLength(finds.length);
      // a little farther out: still marked and named, no longer within reach
      const nearby = box.position.clone().add(new THREE.Vector3(TAKE_RANGE * 2, 0, 0));
      seen = hunt.update('boneyard', field, none, nearby, 1);
      expect(seen.near?.id).toBe(box.id);
      expect(seen.take).toBeNull();
      // found: hidden, never marked nor given again
      seen = hunt.update('boneyard', field, (id) => id === box.id, close, 2);
      expect(hunt.group.children[0].visible).toBe(false);
      expect(seen.take).toBeNull();
      expect(seen.near?.id).not.toBe(box.id);
      expect(hunt.references.some((mark) => mark.position === hunt.here[0].position)).toBe(false);
      // the chip is named as a chip
      const chip = hunt.here.find((find) => find.kind === 'chip')!;
      expect(chip.id).toBe(chipId('boneyard'));
      hunt.update('boneyard', field, none, chip.position, 3);
      expect(hunt.references.find((mark) => mark.position === chip.position)?.label).toBe('Data chip');
    });

    it('marks nothing out of range or without a clone, lays each place once, and leaves nothing behind in the menu', () => {
      const hunt = new Hunt();
      const field = boneyard();
      expect(hunt.update('boneyard', field, none, new THREE.Vector3(ARENA_LIMIT * 4, 0, 0), 0)).toEqual({ near: null, take: null });
      expect(hunt.references).toEqual([]);
      const laid = hunt.here;
      expect(hunt.update('boneyard', field, none, null, 1)).toEqual({ near: null, take: null });
      expect(hunt.references).toEqual([]);
      hunt.leave();
      expect(hunt.here).toEqual([]);
      expect(hunt.group.children).toEqual([]);
      // no place hides anything in a scene in person
      expect(hunt.update(null, field, none, laid[0].position, 2)).toEqual({ near: null, take: null });
      // back at the place: the same finds as laid the first time, whatever the field did since
      hunt.update('boneyard', boneyard(), none, null, 3);
      expect(hunt.here).toBe(laid);
    });
  });

  it('flies a place freely: a drill that never ends nor fails, paying nothing', () => {
    const flight = freeFlight('boneyard');
    expect(flight.open).toBe(true);
    expect(flight.pay).toBe(0);
    expect(flight.drills).toHaveLength(1);
    expect(flight.drills[0].arena).toBe('boneyard');
    expect(flight.drills[0].fail).toBeUndefined();
    expect(flight.drills[0].done(null as never, null as never, null as never)).toBe(false);
  });
});
