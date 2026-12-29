import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COMPUTER } from '../music/lines';
import type { Ship } from '../ship/ship';
import type { AlarmRaise } from './alarms';
import { recordingCabin, shipFor, type Call } from '../test/round';
import { ARENA_LIMIT } from '../world/arena';
import { SUN_DIRECTION } from '../world/space';
import { CLONES, FLARE_APPROACH, FLARE_END, FLARE_RADIUS, FLARE_START, flareCenter, flareClearance, flarePocket } from './survival';
import { clonesLeftText, FLARE_FLEE, FLARE_GLOW, FLARE_WARNING, SurvivalPlay, type SurvivalCues, type SurvivalWorld } from './survivalplay';

/** Last Clone Standing over a round the test sets, the round decided while `world.decided`, the cues it gave in order. */
function survivalPlay() {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  const raised: AlarmRaise[] = [];
  const world = {
    survival: true as boolean,
    me: me as Ship | null,
    spectating: false as boolean,
    field: { clock: 0 },
    alarms: { raise: (report: AlarmRaise) => void raised.push({ ...report, direction: report.direction?.clone() }) },
    ships: [me, rival] as Ship[],
    standings: (): readonly Ship[] => world.ships,
    decided: false as boolean,
  } satisfies SurvivalWorld & { ships: Ship[]; decided: boolean };
  const calls: Call[] = [];
  const cues: SurvivalCues = {
    flareCalled: () => void calls.push(['flareCalled']),
    survivor: (ship) => void calls.push(['survivor', ship.id]),
    plate: (step, text, pocket) => void calls.push(['plate', step, text, pocket?.toArray() ?? null]),
    distance: (units) => `${units} u`,
  };
  const cabin = recordingCabin();
  const play = new SurvivalPlay(world, { decided: () => world.decided }, cabin, cues);
  return { world, play, calls, cabin, raised, me, rival };
}

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

/** Puts `ship` on the axis to the sun, `clearance` (units) outside the flare's plasma at field time `clock` (negative: inside it). */
function place(ship: Ship, clearance: number, clock: number) {
  const center = flareCenter(clock, new THREE.Vector3());
  ship.flight.position.copy(center).addScaledVector(SUN_DIRECTION, -(FLARE_RADIUS + clearance));
  expect(flareClearance(ship.flight.position, clock)).toBeCloseTo(clearance, 3);
}

describe('who is out and who watches', () => {
  it('a ship is out only in Last Clone Standing, once its last clone died', () => {
    const { world, play, rival } = survivalPlay();
    rival.deaths = CLONES - 1;
    expect(play.out(rival)).toBe(false);
    rival.deaths = CLONES;
    expect(play.out(rival)).toBe(true);
    world.survival = false;
    expect(play.out(rival)).toBe(false);
  });

  it('the own Host watches when the tournament is full, or once its own last clone died', () => {
    const { world, play, me } = survivalPlay();
    expect(play.watching()).toBe(false);
    world.spectating = true;
    expect(play.watching()).toBe(true);
    world.spectating = false;
    me.deaths = CLONES;
    expect(play.watching()).toBe(true);
    world.me = null;
    expect(play.watching()).toBe(false);
  });
});

describe('the calls of the round', () => {
  it('the flare is called once as it comes, and not to a Host who joins long after', () => {
    const { world, play, calls, cabin, me } = survivalPlay();
    world.field.clock = FLARE_START - 1;
    play.call(me);
    expect(calls).toEqual([]);
    world.field.clock = FLARE_START;
    play.call(me);
    play.call(me);
    expect(of(calls, 'flareCalled')).toHaveLength(1);
    expect(cabin.calls).toEqual([['say', COMPUTER.flare, 'urgent']]);
    play.reset();
    world.field.clock = FLARE_START + 5;
    play.call(me);
    expect(of(calls, 'flareCalled')).toHaveLength(1);
  });

  it('the last one standing is called once the round is decided, Nicole cheering when it is the own clone', () => {
    const { world, play, calls, cabin, me, rival } = survivalPlay();
    world.field.clock = FLARE_START + 10;
    play.call(me);
    world.decided = true;
    rival.deaths = CLONES;
    play.call(me);
    play.call(me);
    expect(of(calls, 'survivor')).toEqual([['survivor', 'me']]);
    expect(cabin.calls).toEqual([['say', COMPUTER.survivor, 'urgent']]);
    play.reset();
    world.ships = [rival, me];
    me.deaths = CLONES;
    rival.deaths = 0;
    play.call(me);
    expect(of(calls, 'survivor').at(-1)).toEqual(['survivor', 'rival']);
    expect(cabin.calls).toHaveLength(1);
    play.reset();
    rival.deaths = CLONES;
    play.call(me);
    expect(of(calls, 'survivor')).toHaveLength(2);
  });
});

describe('the plate', () => {
  it('before the flare: the clones left and the seconds to it, no safe zone marked', () => {
    const { world, play, calls, me } = survivalPlay();
    world.field.clock = FLARE_START - 9.5;
    expect(play.show(me, me)).toBeNull();
    expect(calls).toEqual([['plate', `Last Clone Standing · ${clonesLeftText(CLONES)}`, '2 of 2 standing · solar flare in 10 s', null]]);
    expect(clonesLeftText(1)).toBe('1 clone left');
  });

  it('once it came: how far the front is, or how deep the pilot on screen is in it, and the pocket marked', () => {
    const { world, play, calls, me, rival } = survivalPlay();
    world.field.clock = FLARE_START + 30;
    play.flare(me);
    place(rival, 2000, world.field.clock);
    expect(play.show(me, rival)).toBe(play.pocket);
    expect(calls.at(-1)).toEqual(['plate', `Last Clone Standing · ${clonesLeftText(CLONES)}`, '2 of 2 standing · flare front 100 m away', play.pocket.toArray()]);
    place(rival, -4000, world.field.clock);
    me.deaths = CLONES;
    play.show(me, rival);
    world.spectating = true;
    play.show(me, rival);
    expect(calls.at(-1)![1]).toBe(`Last Clone Standing · ${clonesLeftText(CLONES)}`);
    world.spectating = false;
    play.show(me, rival);
    expect(calls.at(-1)).toEqual(['plate', 'Out · 1st', '1 of 2 standing · in the flare, 200 m deep · away from the sun', play.pocket.toArray()]);
  });
});

describe('the flare by the field time', () => {
  it('shows nothing outside Last Clone Standing or before its approach, the pocket the whole arena', () => {
    const { world, play, me } = survivalPlay();
    world.field.clock = FLARE_START + 60;
    expect(play.flare(me)).toBe(1);
    expect(play.pocketRadius).toBeLessThan(ARENA_LIMIT);
    world.survival = false;
    expect(play.flare(me)).toBeNull();
    expect(play.pocketRadius).toBe(ARENA_LIMIT);
    expect(play.pocket.length()).toBe(0);
    expect(play.glow).toBe(0);
    world.survival = true;
    world.field.clock = FLARE_START - FLARE_APPROACH - 1;
    expect(play.flare(me)).toBeNull();
  });

  it('flares up over its approach and keeps the pocket the flare leaves', () => {
    const { world, play, me } = survivalPlay();
    world.field.clock = FLARE_START - FLARE_APPROACH;
    expect(play.flare(me)).toBe(0);
    world.field.clock = FLARE_START - FLARE_APPROACH / 2;
    expect(play.flare(me)).toBeCloseTo(0.5, 6);
    world.field.clock = FLARE_END;
    expect(play.flare(me)).toBe(1);
    const pocket = new THREE.Vector3();
    expect(play.pocketRadius).toBe(flarePocket(FLARE_END, pocket));
    expect(play.pocket.toArray()).toEqual(pocket.toArray());
    play.reset();
    expect(play.pocketRadius).toBe(ARENA_LIMIT);
    expect(play.pocket.length()).toBe(0);
  });

  it('the screen glows from FLARE_GLOW outside the front to full inside it, not for a dead clone', () => {
    const { world, play, me } = survivalPlay();
    world.field.clock = FLARE_START + 30;
    place(me, FLARE_GLOW, world.field.clock);
    play.flare(me);
    expect(play.glow).toBe(0);
    place(me, 0, world.field.clock);
    play.flare(me);
    expect(play.glow).toBeCloseTo(0.5, 3);
    place(me, -FLARE_GLOW, world.field.clock);
    play.flare(me);
    expect(play.glow).toBe(1);
    me.alive = false;
    play.flare(me);
    expect(play.glow).toBe(0);
  });
});

describe('where a bot flies away from', () => {
  it('the plasma center, within FLARE_FLEE of the front in Last Clone Standing only', () => {
    const { world, play, rival } = survivalPlay();
    world.field.clock = FLARE_START + 30;
    place(rival, FLARE_FLEE + 10, world.field.clock);
    expect(play.flee(rival)).toBeNull();
    place(rival, FLARE_FLEE - 10, world.field.clock);
    expect(play.flee(rival)!.toArray()).toEqual(flareCenter(world.field.clock, new THREE.Vector3()).toArray());
    world.survival = false;
    expect(play.flee(rival)).toBeNull();
  });
});

describe("the flare's alarm", () => {
  it('a WARNING within FLARE_WARNING of the front, counting down to it, pointing away from the sun', () => {
    const { world, play, raised, me } = survivalPlay();
    world.field.clock = FLARE_START + 30;
    place(me, FLARE_WARNING + 10, world.field.clock);
    play.alarm(me);
    expect(raised).toEqual([]);
    place(me, FLARE_WARNING - 10, world.field.clock);
    play.alarm(me);
    const warning = raised[0];
    expect(warning).toMatchObject({ id: 'flare', level: 'warning', text: `FLARE FRONT · ${FLARE_WARNING - 10} u` });
    expect(warning.seconds).toBeGreaterThan(0);
    expect(warning.direction!.dot(SUN_DIRECTION)).toBeCloseTo(-1, 6);
  });

  it('no countdown once the front holds', () => {
    const { world, play, raised, me } = survivalPlay();
    world.field.clock = FLARE_END + 10;
    place(me, 100, world.field.clock);
    play.alarm(me);
    expect(raised[0]).toMatchObject({ level: 'warning', seconds: null });
  });

  it('CRITICAL in the plasma, saying when a rock shades the clone; nothing for a dead clone or another mode', () => {
    const { world, play, raised, me } = survivalPlay();
    world.field.clock = FLARE_START + 30;
    place(me, -100, world.field.clock);
    play.alarm(me);
    me.inShadow = true;
    play.alarm(me);
    expect(raised.map((report) => [report.level, report.text])).toEqual([
      ['critical', 'SOLAR FLARE · AWAY FROM THE SUN'],
      ['critical', 'SOLAR FLARE · SHADED · AWAY FROM THE SUN'],
    ]);
    me.alive = false;
    play.alarm(me);
    me.alive = true;
    world.survival = false;
    play.alarm(me);
    expect(raised).toHaveLength(2);
  });
});
