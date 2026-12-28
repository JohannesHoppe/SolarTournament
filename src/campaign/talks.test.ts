import { describe, expect, it } from 'vitest';
import { CAMPAIGN, HEDDA, PIM, QUILL, RASK } from '../music/lines';
import { campaignFrom, freshCampaign } from './campaign';
import { brood, Conversation, missedFrom, needsFrom, type TalkId } from './talks';

/** A talk with the answers given in turn, by how they start. */
function talk(id: TalkId, campaign = freshCampaign(), ...starts: string[]) {
  const said: string[] = [];
  const happened: string[] = [];
  const thought: string[] = [];
  const chat = new Conversation(id, { campaign, keep: (change) => change(campaign), say: (lines) => said.push(...lines), think: (what) => thought.push(what), happen: (what) => happened.push(what) });
  const answer = (start: string) => {
    const found = chat.answers().find(({ text }) => text.startsWith(start));
    if (!found) throw new Error(`no answer "${start}" among ${chat.answers().map(({ text }) => text)}`);
    chat.pick(found);
  };
  starts.forEach(answer);
  return { chat, campaign, said, thought, happened, answer, texts: () => chat.answers().map(({ text }) => text) };
}
const later = () => Object.assign(freshCampaign(), { done: ['swingShift'] });

describe('The first words in Rask’s cellar', () => {
  it('end with the lever whatever the Host asks, by the first answer twice at the quickest', () => {
    const quick = talk('cellar', undefined, 'What’s going', 'What for');
    expect(quick.chat.opening).toEqual([RASK.stillHere, PIM.linkFailed, RASK.again]);
    expect(quick.said).toEqual([RASK.couchFourteen, RASK.forThis]);
    expect(quick.happened).toEqual(['lever']);
    expect(quick.chat.over).toBe(true);
    const slow = talk('cellar', undefined, 'Where are', 'Let me out');
    // each asked once; what leads on is always there
    expect(slow.texts()).toEqual(['What’s going on? Who am I?']);
    slow.answer('What’s going');
    slow.answer('And if');
    expect(slow.texts()).toEqual(['What for?']);
    slow.answer('What for');
    expect(slow.said).toEqual([RASK.trousers, PIM.neverAwake, RASK.couchFourteen, RASK.stay, RASK.forThis]);
    expect(slow.happened).toEqual(['lever']);
  });
});

describe('Quill’s word with the Host', () => {
  it('and Hedda’s evening open with three answers and end whatever is answered', () => {
    for (const id of ['quill', 'evening'] as const) {
      const ends = (path: number[]): void => {
        const { chat } = talk(id);
        for (const i of path) chat.pick(chat.answers()[i]);
        if (chat.over) return expect(chat.answers()).toEqual([]);
        const open = chat.answers().length;
        expect(open).toBeGreaterThanOrEqual(2);
        expect(open).toBeLessThanOrEqual(3);
        expect(path.length).toBeLessThan(5);
        for (let i = 0; i < open; i++) ends([...path, i]);
      };
      ends([]);
      expect(talk(id).chat.answers()).toHaveLength(3);
      expect(talk(id).chat.opening).toHaveLength(1);
    }
  });

  it('takes a no with a laugh, at once or on second thought, and nothing happens', () => {
    for (const path of [['No, thank'], ['Which form', 'On second'], ['Which of', 'And the ninth', 'On second']]) {
      const { chat, said, happened } = talk('quill', undefined, ...path);
      expect(said.at(-1)).toBe(QUILL.refused);
      expect(chat.over).toBe(true);
      expect(happened).toEqual([]);
    }
  });

  it('goes to her shuttle only when the Host says yes twice, and says good morning', () => {
    const { chat, said, happened } = talk('quill', undefined, 'Which form', 'Then we do');
    expect(said).toEqual([QUILL.noForm, HEDDA.notHere, QUILL.shuttle]);
    expect(happened).toEqual(['night']);
    chat.wake();
    expect(said.slice(-2)).toEqual([QUILL.morning, CAMPAIGN.quillNight]);
  });

  it('meets her need by asking which of her bodies was she, and takes no answer that is not open', () => {
    const { chat, said, campaign } = talk('quill', undefined, 'Which of', 'Then say');
    expect(said).toEqual([QUILL.which, QUILL.toFirst]);
    expect(campaign.needs).toEqual({ found: ['quill'], met: ['quill'] });
    chat.pick({ text: 'x', says: ['x'], to: 'open' });
    expect(said).toHaveLength(2);
  });
});

describe('Hedda in her galley', () => {
  it('tells nobody new what she needs, and never the same thing twice a visit', () => {
    const early = talk('galley', undefined, 'When were', 'And if', 'What is');
    expect(early.said).toEqual([HEDDA.offDuty, HEDDA.tooEarly, HEDDA.creak]);
    expect(early.campaign.needs.found).toEqual([]);
    expect(early.texts()).toEqual([]);
    expect(early.chat.over).toBe(false);
    // on the next visit she can be asked again
    expect(talk('galley', early.campaign).texts()).toHaveLength(2);
    expect(talk('galley', undefined, 'When were', 'Who do you talk').said.at(-1)).toBe(HEDDA.theShip);
  });

  it('names a bottle once she knows the Host, sends Pim to bed for it, and is the captain again after', () => {
    const { campaign } = talk('galley', later(), 'When were', 'And if');
    expect(campaign.needs).toEqual({ found: ['hedda'], met: [] });
    expect(talk('galley', campaign, 'About that').said).toEqual([HEDDA.bottleFirst]);
    campaign.kit.push('bottle');
    const visit = talk('galley', campaign, 'I brought');
    expect(visit.said).toEqual([HEDDA.bed, CAMPAIGN.watch]);
    expect(visit.chat.over).toBe(true);
    const evening = talk('evening', campaign, 'You’re listening', 'I’d like');
    expect(campaign.kit).toEqual([]);
    expect(campaign.needs.met).toEqual(['hedda']);
    expect(evening.said).toEqual([HEDDA.bolts, HEDDA.stay, HEDDA.hatch]);
    expect(evening.happened).toEqual(['night']);
    evening.chat.wake();
    expect(evening.said.slice(-2)).toEqual([HEDDA.captainAgain, CAMPAIGN.watchOver]);
    campaign.kit.push('bottle');
    const after = talk('galley', campaign, 'Slept');
    expect(after.said).toEqual([HEDDA.onTheBridge]);
    expect(after.texts().some((text) => text.startsWith('I brought'))).toBe(false);
  });

  it('has had her evening whether or not anybody stays', () => {
    for (const [answer, line] of [['Let’s just', HEDDA.sit], ['I’d better', HEDDA.goodEvening]] as const) {
      const { said, happened, campaign } = talk('evening', later(), 'To the captain', answer);
      expect(said.at(-1)).toBe(line);
      expect(happened).toEqual([]);
      expect(campaign.needs.met).toEqual(['hedda']);
    }
  });
});

it('reads the needs back as kept, whatever an edit made of them', () => {
  expect(needsFrom({ found: ['hedda', 'nobody', 'hedda'], met: ['hedda', 'quill'] })).toEqual({ found: ['hedda'], met: ['hedda'] });
  for (const broken of [undefined, null, 7, { found: 'hedda' }]) expect(needsFrom(broken)).toEqual({ found: [], met: [] });
  expect(campaignFrom(JSON.stringify({ ...freshCampaign(), needs: { found: ['quill'], met: [] } })).needs).toEqual({ found: ['quill'], met: [] });
});

describe('an offer turned down', () => {
  it('is regretted at once and as the next clone is printed, once, and Quill can be called back from the galley', () => {
    const no = talk('quill', undefined, 'No, thank');
    expect(no.thought).toHaveLength(1);
    const { campaign } = no;
    expect(campaign.missed).toEqual({ offers: ['quill'], stewing: 'quill' });
    expect(brood(campaign)).toContain('idiot');
    expect(brood(campaign)).toBeNull();
    const out = talk('galley', campaign, 'Has the', 'Tell her');
    expect([out.said, out.thought.length]).toEqual([[HEDDA.quillCalls, HEDDA.out], 1]);
    const back = talk('galley', campaign, 'Has the', 'Put her');
    expect([back.said, back.happened]).toEqual([[HEDDA.quillCalls, QUILL.calls], ['night']]);
    back.chat.wake();
    expect(back.said.slice(-2)).toEqual([QUILL.morning, CAMPAIGN.quillNight]);
    expect(talk('galley', campaign).texts().some((text) => text.startsWith('Has the'))).toBe(false);
  });

  it('of Hedda’s stands open for another bottle, until he stays or sits with her', () => {
    const { campaign, thought } = talk('evening', later(), 'To the captain', 'I’d better');
    expect(thought).toHaveLength(1);
    expect(campaign.missed.offers).toEqual(['hedda']);
    expect(talk('galley', campaign, 'About that').said).toEqual([HEDDA.bottleFirst]);
    campaign.kit.push('bottle');
    expect(talk('galley', campaign, 'I brought').chat.over).toBe(true);
    talk('evening', campaign, 'To the captain', 'Let’s just');
    expect(campaign.missed).toEqual({ offers: [], stewing: null });
    expect(talk('galley', campaign).texts()).toContain('Slept well, Captain?');
  });

  it('is read back as kept, whatever an edit made of it', () => {
    expect(missedFrom({ offers: ['hedda', 'pim'], stewing: 'hedda' })).toEqual({ offers: ['hedda'], stewing: 'hedda' });
    for (const broken of [undefined, null, 7, { offers: 'quill', stewing: 'quill' }]) expect(missedFrom(broken)).toEqual({ offers: [], stewing: null });
  });
});
