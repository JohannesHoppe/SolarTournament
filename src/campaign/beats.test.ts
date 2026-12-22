import { describe, expect, it } from 'vitest';
import type { Fleet } from '../game/fleet';
import { GATES } from '../game/race';
import { PERIHELION, PIM, QUILL, SPARE } from '../music/lines';
import type { Ship } from '../ship/ship';
import { shipFor } from '../test/round';
import { type BeatWorld, trialBeat } from './beats';
import { MISSIONS } from './campaign';

const trialOf = (id: string) => MISSIONS.find((mission) => mission.id === id)!.trial!;

/** A round with the own clone at `place`, a core in its tow or not, and the battleship's parts broken or not. */
function round(place = 1, towing = false, parts: readonly boolean[] | null = null) {
  const me = shipFor('me', 'human', true);
  const world: BeatWorld = {
    me,
    flags: { carrying: (id) => (towing && id === 'me' ? 0 : -1) },
    fleet: parts && ({ zones: parts, broken: (zone: number) => parts[zone] } as unknown as Pick<Fleet, 'zones' | 'broken'>),
    course: null,
    standings: () => [...Array<Ship>(place - 1).fill(shipFor('rival')), me],
  };
  return { me, world };
}

describe('the story inside a trial’s round', () => {
  it('has Perihelion speak once the Host is on the podium from the second lap on', () => {
    const { me, world } = round(3);
    expect(trialBeat(trialOf('trialRace'), world)).toBeNull();
    me.gates = GATES + 1;
    expect(trialBeat(trialOf('trialRace'), world)).toBe(PERIHELION.podium);
    const fourth = round(4);
    fourth.me.gates = GATES + 1;
    expect(trialBeat(trialOf('trialRace'), fourth.world)).toBeNull();
    // a Host who only watches stands nowhere
    expect(trialBeat(trialOf('trialRace'), { ...world, standings: () => [] })).toBeNull();
  });

  it('has Perihelion speak in the Circuit Final once the Host leads him well down the track', () => {
    const course = { track: true, count: 20 };
    const { me, world } = round(1);
    me.gates = 7;
    expect(trialBeat(trialOf('circuitFinal'), { ...world, course })).toBeNull();
    me.gates = 8;
    expect(trialBeat(trialOf('circuitFinal'), { ...world, course })).toBe(PERIHELION.leading);
    const second = round(2);
    second.me.gates = 8;
    expect(trialBeat(trialOf('circuitFinal'), { ...second.world, course })).toBeNull();
  });

  it('has Spare speak at the first kill, Pim with a core in tow, Quill at the first part shot off the battleship', () => {
    const { me, world } = round();
    expect(trialBeat(trialOf('trialDeathmatch'), world)).toBeNull();
    me.kills = 1;
    expect(trialBeat(trialOf('trialDeathmatch'), world)).toBe(SPARE.trial);
    expect(trialBeat(trialOf('trialFlag'), world)).toBeNull();
    expect(trialBeat(trialOf('trialFlag'), round(1, true).world)).toBe(PIM.core);
    expect(trialBeat(trialOf('trialFlag'), { ...world, flags: null })).toBeNull();
    expect(trialBeat(trialOf('trialCarrier'), world)).toBeNull();
    expect(trialBeat(trialOf('trialCarrier'), round(1, false, [false, false]).world)).toBeNull();
    expect(trialBeat(trialOf('trialCarrier'), round(1, false, [false, true]).world)).toBe(QUILL.turret);
  });

  it('is silent in the first round of the Games, whose beats come at its end, in a mode no trial flies, and without a clone', () => {
    const { me, world } = round();
    me.kills = 3;
    expect(trialBeat(trialOf('firstRound'), world)).toBeNull();
    expect(trialBeat({ ...trialOf('trialDeathmatch'), mode: 'survival' }, world)).toBeNull();
    expect(trialBeat(trialOf('trialDeathmatch'), { ...world, me: null })).toBeNull();
  });
});
