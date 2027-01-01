import { describe, expect, it } from 'vitest';
import { BLACK_SHAKE, BLACK_TREMOR, type Campaign } from '../campaign/campaign';
import { GLOVE_STEADY } from '../campaign/kit';
import { HICCUP_EVERY, SQUINT_SHAKE } from '../campaign/prints';
import { IDLE } from '../input/input';
import { CloneHands, type HandWorld } from './hands';

/** The hands of a clone in a world the test sets, the dice at `dice`, the hiccups counted. */
function hands(quirk: Campaign['quirk'] = null, kit: Campaign['kit'] = []) {
  const world = { time: 100, campaignHull: true as boolean, campaign: { quirk, kit }, stage: null as object | null } satisfies HandWorld;
  const me = { alive: true, extreme: 0 };
  const seen = { hiccups: 0 };
  let dice = 1;
  const clone = new CloneHands(world, () => seen.hiccups++, () => dice);
  const stick = { ...IDLE, yaw: 0.1, pitch: -0.2, thrust: 1 };
  return { clone, world, me, seen, stick, step: (read = stick) => clone.step(read, me, 1 / 60), setDice: (value: number) => (dice = value) };
}

describe("the own clone's hands", () => {
  it('pass the stick on as it is, and rest in a scene in person', () => {
    const h = hands();
    expect(h.step()).toEqual(h.stick);
    h.world.stage = {};
    expect(h.step()).toEqual(IDLE);
  });

  it('tremble after a print in the back room, never past full deflection, until the tremble or the round is over', () => {
    const h = hands();
    h.clone.printedInBackRoom();
    expect(h.step().yaw).toBeCloseTo(0.1 + BLACK_SHAKE);
    expect(h.step().pitch).toBeCloseTo(-0.2 + BLACK_SHAKE);
    expect(h.step().thrust).toBe(1);
    expect(h.step({ ...IDLE, yaw: 1 }).yaw).toBe(1);
    h.setDice(0);
    expect(h.step({ ...IDLE, pitch: -1 }).pitch).toBe(-1);
    expect(h.step().yaw).toBeCloseTo(0.1 - BLACK_SHAKE);
    h.world.time += BLACK_TREMOR;
    expect(h.step()).toEqual(h.stick);
    h.clone.printedInBackRoom();
    h.clone.reset();
    expect(h.step()).toEqual(h.stick);
  });

  it('tremble half as much in gloves', () => {
    const h = hands(null, ['gloves']);
    h.clone.printedInBackRoom();
    expect(h.step().yaw).toBeCloseTo(0.1 + BLACK_SHAKE * GLOVE_STEADY);
  });

  it('aim with a black eye as with a squint', () => {
    expect(hands('blackEye').step()).toEqual(hands('squint').step());
    expect(hands('blackEye').step().yaw).toBeCloseTo(0.1 + SQUINT_SHAKE);
  });

  it("squint for a misprint's whole life, on top of a tremble, and only in the campaign's hull", () => {
    const h = hands('squint');
    expect(h.step().yaw).toBeCloseTo(0.1 + SQUINT_SHAKE);
    h.clone.printedInBackRoom();
    expect(h.step().yaw).toBeCloseTo(0.1 + SQUINT_SHAKE + BLACK_SHAKE);
    h.clone.reset();
    h.world.campaignHull = false;
    expect(h.step()).toEqual(h.stick);
  });

  it('hiccup every few seconds from a full pause after the print, but not dead nor in a scene', () => {
    const h = hands('hiccups');
    h.clone.printed();
    h.step();
    expect(h.seen.hiccups).toBe(0);
    h.world.time += HICCUP_EVERY[1];
    h.me.alive = false;
    h.step();
    h.me.alive = true;
    h.world.stage = {};
    h.step();
    expect(h.seen.hiccups).toBe(0);
    h.world.stage = null;
    h.setDice(0);
    h.step();
    h.step();
    expect(h.seen.hiccups).toBe(1);
    h.world.time += HICCUP_EVERY[0];
    h.step();
    expect(h.seen.hiccups).toBe(2);
  });

  it('go late under extreme g, a dead clone\'s not', () => {
    const h = hands();
    h.setDice(0.5);
    h.step({ ...IDLE });
    h.me.extreme = 1;
    expect(h.step({ ...IDLE, yaw: 1 }).yaw).toBeLessThan(0.5);
    h.me.alive = false;
    expect(h.step({ ...IDLE, yaw: 1 }).yaw).toBe(1);
  });
});
