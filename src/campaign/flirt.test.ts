import { describe, expect, it } from 'vitest';
import { CAMPAIGN, HEDDA, QUILL } from '../music/lines';
import { Flirt } from './flirt';

/** The talk with the answers given in turn, by how they start. */
function talk(...starts: string[]) {
  const said: string[] = [];
  const happened: string[] = [];
  const flirt = new Flirt({ say: (lines) => said.push(...lines), happen: (what) => happened.push(what) });
  for (const start of starts) flirt.pick(flirt.answers().find(({ text }) => text.startsWith(start))!);
  return { flirt, said, happened };
}

describe('Quill’s word with the Host', () => {
  it('opens with three answers and ends whatever is answered', () => {
    const ends = (path: number[]): void => {
      const { flirt } = talk();
      for (const i of path) flirt.pick(flirt.answers()[i]);
      if (flirt.over) return expect(flirt.answers()).toEqual([]);
      const open = flirt.answers().length;
      expect(open).toBeGreaterThanOrEqual(2);
      expect(open).toBeLessThanOrEqual(3);
      expect(path.length).toBeLessThan(5);
      for (let i = 0; i < open; i++) ends([...path, i]);
    };
    ends([]);
    expect(talk().flirt.answers()).toHaveLength(3);
  });

  it('takes a no with a laugh, at once or on second thought, and nothing happens', () => {
    for (const path of [['No, thank'], ['Which form', 'On second'], ['Which of', 'And the ninth', 'On second']]) {
      const { flirt, said, happened } = talk(...path);
      expect(said.at(-1)).toBe(QUILL.refused);
      expect(flirt.over).toBe(true);
      expect(happened).toEqual([]);
    }
  });

  it('goes to her shuttle only when the Host says yes twice, and says good morning', () => {
    const { flirt, said, happened } = talk('Which form', 'Then we do');
    expect(said).toEqual([QUILL.noForm, HEDDA.notHere, QUILL.shuttle]);
    expect(happened).toEqual(['night']);
    flirt.wake();
    expect(said.slice(-2)).toEqual([QUILL.morning, CAMPAIGN.quillNight]);
  });

  it('answers who asks which of her bodies was she, and takes no answer that is not open', () => {
    const { flirt, said } = talk('Which of', 'Then say');
    expect(said).toEqual([QUILL.which, QUILL.toFirst]);
    flirt.pick({ text: 'x', says: ['x'], to: 'open' });
    expect(said).toHaveLength(2);
  });
});
