import { expect, it } from 'vitest';
import type { ArenaProfile } from '../world/arenas';
import { DETAIL } from '../world/rocks';
import { testField } from './field';
import { ORDINARY, raceLaps, SPREAD } from './human';
import { longTest } from './timeout';

/** A middling bot, the yardstick of the lap times. */
const SKILL = 0.5;
/** An ordinary Host's lap may take this much longer than the middling bot's. */
const LAP_MARGIN = 1.15;
/** Of the laps of an arena, at most this many may end with more than one gate missed or unfinished; none may end lost. */
const SLIPS = 1;
/** A race test flies a dozen laps: it is given this long (ms), grown under coverage (see timeout). */
const RACE_TIMEOUT = longTest(120_000);

/**
 * The race tests of an arena (see raceLaps): a simulated Host with hands from quick to slow flies
 * a lap, in free drift as every round starts, and with the autopilot; it is never lost, misses at
 * most one gate nearly every time, and an ordinary Host is about as fast as a middling bot. The
 * race tests run in two files, so they run side by side.
 */
export function raceTest(arena: ArenaProfile) {
  for (const autopilot of [false, true]) raceLap(arena, autopilot);
}

/** How far off a trembling thumb holds a gamepad's stick (share of its travel, see Hands.thumb). */
const TREMBLE = 0.07;

/** The same lap with a gamepad and the autopilot: a trembling thumb gets every ordinary and slow hand to the finish. */
export function thumbTest(arena: ArenaProfile) {
  it(
    `a lap in ${arena.id} with a gamepad's stick under a trembling thumb: never lost, every gate passed`,
    () => {
      const { laps, gates } = raceLaps(testField(DETAIL), arena, SKILL, true, [SPREAD[1], SPREAD[3]].map((hands) => ({ ...hands, thumb: TREMBLE })));
      for (const { hands, seed, flight } of laps) expect(flight.crashed ? 'lost' : `${flight.passed} of ${gates}`, `reaction ${hands.reaction} s, seed ${seed}`).toBe(`${gates} of ${gates}`);
    },
    RACE_TIMEOUT,
  );
}

function raceLap(arena: ArenaProfile, autopilot: boolean) {
  it(
    `a lap in ${arena.id} ${autopilot ? 'with the autopilot' : 'in free drift'}, hands from quick to slow: never lost, at most one gate missed nearly every time, an ordinary Host about as fast as a middling bot`,
    () => {
      const { laps, gates, bot } = raceLaps(testField(DETAIL), arena, SKILL, autopilot);
      const lines = laps.map(({ hands, seed, flight }) => `reaction ${hands.reaction} s, seed ${seed}: ${flight.crashed ? 'LOST' : `${flight.passed}/${gates} gates in ${flight.seconds.toFixed(0)} s, ${flight.missed} missed`}`);
      const summary = `${arena.id}: middling bot ${bot.seconds.toFixed(0)} s; ${lines.join('; ')}`;
      console.info(`Host laps in ${summary}`);
      for (const { flight } of laps) expect(flight.crashed, summary).toBe(false);
      expect(laps.filter(({ flight }) => flight.passed < gates || flight.missed > 1).length, summary).toBeLessThanOrEqual(SLIPS);
      const ordinary = Math.min(...laps.filter(({ hands, flight }) => hands === ORDINARY && flight.passed === gates && flight.missed <= 1).map(({ flight }) => flight.seconds));
      expect(ordinary, summary).toBeLessThan(bot.seconds * LAP_MARGIN);
    },
    RACE_TIMEOUT,
  );
}
