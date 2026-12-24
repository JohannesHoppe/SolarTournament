import { describe, expect, it } from 'vitest';
import { allLines, CHATTER, COMPUTER, soberly, TIPS } from './lines';

/** Until the Ministry changes her at the Parade, the campaign's Nicole never flirts (docs/campaign/STORY.md, section 4). */
describe("the campaign's Nicole", () => {
  const spoken = [...Object.values(COMPUTER), ...Object.values(TIPS), ...Object.values(CHATTER).flat()];

  it('never flirts, whatever the round has her say', () => {
    for (const line of spoken) expect(soberly(line)).not.toMatch(/darling|sweetheart|\blove\b|handsome|big guy|my hero|a girl like me|you are special|missed you/i);
  });

  it('says only lines she has a voice for, and leaves a sober one as it is', () => {
    const voiced = new Set(allLines('sys'));
    for (const line of spoken) expect(voiced.has(soberly(line)), line).toBe(true);
    expect(soberly(COMPUTER.torpedo)).toBe(COMPUTER.torpedo);
  });
});
