import { describe, expect, it } from 'vitest';
import { castOf, PIM, RASK, speakerOf, STRANGERS } from './lines';

describe('Who a line stands under', () => {
  it('is what the Host sees until the name has fallen, and the name from then on', () => {
    expect([RASK.stillHere, PIM.linkFailed, PIM.notImportant].map(speakerOf)).toEqual(['The fat man', 'The girl', 'The welder']);
    expect([RASK.mister, PIM.iWeld, PIM.meet].map(speakerOf)).toEqual(['Rask', 'Pim', 'Pim']);
    // the lines in which the names fall
    expect(RASK.mister).toContain('Rask');
    expect(PIM.iWeld).toContain('Pim');
    expect(RASK.pim).toContain('Pim');
  });

  it('gives no name away in a line said before it, and marks only lines somebody says', () => {
    for (const line of Object.keys(STRANGERS)) {
      expect(castOf(line), line).not.toBeNull();
      expect(line).not.toMatch(/Rask|Pim/);
    }
  });
});
