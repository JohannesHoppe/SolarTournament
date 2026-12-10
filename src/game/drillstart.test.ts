import { describe, expect, it } from 'vitest';
import { drillStart, seededHands } from '../test/drillstart';
import { longTest } from '../test/timeout';
import { freshCampaign } from '../campaign/campaign';
import { COURSES, SCHOOL_COURSES } from './school';

describe('every drill of the flight school begins fairly', () => {
  seededHands();

  it('catches a drill that fails at once, and passes one a Host has time for', () => {
    const drill = (fail: () => string | null) => ({ name: 'test', drills: [{ line: 'Go.', keys: [], done: () => false, fail }] });
    expect(drillStart(drill(() => 'Too late.'), freshCampaign(), 0, [])).toMatch(/^test drill 0: failed after 0\.\d+ s: Too late\.$/);
    expect(drillStart(drill(() => null), freshCampaign(), 0, [])).toBeNull();
  });

  it('each drill of each course, entered where a Host left off, goes live and neither fails nor kills a resting Host before it could act', () => {
    const unfair: string[] = [];
    const over: string[] = [];
    for (const course of SCHOOL_COURSES) {
      COURSES[course].forEach((_, index) => {
        const verdict = drillStart({ name: course, drills: COURSES[course] }, freshCampaign(), index, over);
        if (verdict) unfair.push(verdict);
      });
    }
    expect(unfair).toEqual([]);
    // on a keyboard every drill is flown
    expect(over).toEqual([]);
  }, longTest(240_000));
});
