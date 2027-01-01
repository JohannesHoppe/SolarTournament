import { describe, expect, it } from 'vitest';
import { ABEL, CAMPAIGN, CRISP, DOUBLE, FRESH, HEDDA, HOTLINE, KESH, PERIHELION, PIM, PRESIDENT, QUILL, RASK, SATIN, SPARE, TALLY, TOMA, VELVET, VEY, YELKA } from '../music/lines';
import { campaignFrom, freshCampaign } from './campaign';
import { BOXES, brood, callsHim, Conversation, HALF_THE_BILL, JAR, missedFrom, needsFrom, type TalkId, WARM_HOUR, WEEKS_TAB } from './talks';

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

describe('A Perfect Match', () => {
  const rich = (coins = 2000) => Object.assign(freshCampaign(), { coins });

  it('finds the one match only where the boxes are clicked away, and takes the coins of a Host who pays', () => {
    const { answer, texts, campaign, said, chat } = talk('app', rich(), 'Free is good', 'Fine. Tick both');
    expect([campaign.coins, said.at(-1)]).toEqual([2000 - BOXES, CAMPAIGN.matchNone]);
    // paid once, the coins gone: the free way stays
    expect(texts()).toEqual(['Goes without saying. Next.', 'And they charge extra for that? Crooks.']);
    for (const start of ['Goes without', 'Yes, yes', 'A hundred']) answer(start);
    expect([chat.over, campaign.coins]).toEqual([true, 2000 - BOXES]);
    expect(talk('app', rich(BOXES - 1), 'Free is good').texts()).toHaveLength(2);
  });

  it('sees the helmet off before anybody eats, and the evening through to the bill split to the coin', () => {
    const evening = talk('date', rich(), 'I’m waiting', 'You didn’t', 'Exactly', 'Have you', 'The cheapest');
    expect(evening.happened).toEqual([]);
    evening.answer('You can’t eat');
    expect(evening.happened).toEqual(['helmet']);
    for (const start of ['Not bad', 'You eat like', 'Should we']) evening.answer(start);
    expect(evening.said.slice(-2)).toEqual([SPARE.couldTry, SPARE.nah]);
    evening.answer('Nah');
    evening.answer('500');
    expect([evening.chat.over, evening.campaign.coins, evening.campaign.choices]).toEqual([true, 2000 - HALF_THE_BILL, ['keptDate']]);
  });

  it('lets nobody sit there who cannot pay: Spare lends the rest', () => {
    const { campaign, chat } = talk('date', rich(120), 'You didn’t', 'Exactly', 'The cheapest', 'You can’t', 'You look', 'Me neither', 'Should we', 'Nah', 'I don’t have');
    expect([chat.over, campaign.coins, campaign.choices]).toEqual([true, 0, ['keptDate']]);
  });

  it('ends with Nicole’s opinion after the evening, and with the app’s question where the Host walked out', () => {
    const left = talk('date', rich(), 'I’m leaving');
    expect([left.chat.over, left.campaign.coins, left.campaign.choices, left.thought.length]).toEqual([true, 2000, [], 1]);
    const asked = talk('afterwards', left.campaign, 'Delete');
    expect([asked.chat.opening, asked.chat.over]).toEqual([[CAMPAIGN.matchHowWasIt], true]);
    const stayed = talk('afterwards', Object.assign(rich(), { choices: ['keptDate'] }), 'Yeah', 'It’s like');
    expect([stayed.chat.opening, stayed.chat.over]).toEqual([[CAMPAIGN.matchTried], true]);
  });
});

describe('Two for One', () => {
  it('ties every throw, whatever the Host shows, and the one with the coins pays', () => {
    for (const [first, second, third] of [['Rock', 'Paper', 'Scissors'], ['Scissors', 'Scissors', 'Rock']]) {
      const { said, answer, campaign, chat } = talk('double', Object.assign(freshCampaign(), { coins: 1500 }), 'I thought', 'Have you done', 'How much', 'Like hell');
      const shown = { Rock: DOUBLE.rock, Paper: DOUBLE.paper, Scissors: DOUBLE.scissors } as Record<string, string>;
      for (const [throw_, then] of [[first, KESH.tie], [second, KESH.tieTwo], [third, KESH.tieThree]]) {
        answer(throw_);
        expect(said.slice(-2)).toEqual([shown[throw_], then]);
      }
      for (const start of ['Fine', 'You’re coming', 'What do I', 'Can he', 'Don’t']) answer(start);
      expect([chat.over, campaign.coins]).toEqual([true, 1500 - WEEKS_TAB]);
    }
  });

  it('takes what a Host has who cannot pay it all, and never puts him below nothing', () => {
    const { campaign, said } = talk('double', Object.assign(freshCampaign(), { coins: 90 }), 'How much', 'Like hell', 'Rock', 'Rock', 'Rock', 'Take what');
    expect([campaign.coins, said.at(-1)]).toEqual([0, KESH.partPaid]);
  });
});

describe('a big mouth', () => {
  const rich = (coins: number) => Object.assign(freshCampaign(), { coins });
  it('has its price in coins, never more than the Host has, and lets the talk go on', () => {
    for (const [id, path, last, price] of [
      ['double', ['How much', '1,140 ☉ for'], KESH.swill, 10],
      ['app', ['Free', 'And they charge'], CAMPAIGN.matchRemark, 20],
      ['hands', ['Warm Hands', 'What does', '400 ☉? For'], VELVET.consulted, 40],
    ] as const) {
      const { said, campaign, chat, texts } = talk(id, rich(1000), ...path);
      expect([said.at(-1), campaign.coins, chat.over]).toEqual([last, 1000 - price, false]);
      expect(texts().length).toBeGreaterThan(0);
    }
    expect(talk('double', rich(4), 'How much', '1,140 ☉ for').campaign.coins).toBe(0);
  });
});

describe('Table for Twelve', () => {
  it('lets the Host go at once, with nothing held against him', () => {
    const { chat, said, campaign, thought } = talk('party', freshCampaign(), 'I can’t stay');
    expect([chat.over, said, campaign.choices, thought.length]).toEqual([true, [ABEL.paid], [], 1]);
  });

  it('gives the speech to a Host who stays, the berth, and three answers to what he would cost', () => {
    for (const [price, then] of [['The same', ABEL.saving], ['Nothing', ABEL.nothing], ['I can’t promise', ABEL.anyway]] as const) {
      const { chat, said, campaign } = talk('party', freshCampaign(), 'Who else', 'What did you', 'Who are', 'Is there a speech', 'I would', 'A number', price);
      expect([chat.over, said.at(-1), campaign.choices]).toEqual([true, then, ['stayedForCake']]);
      expect(said).toContain(ABEL.noticed);
    }
  });
});

describe('Warm Hands', () => {
  const rich = (coins: number) => Object.assign(freshCampaign(), { coins });
  it('takes the coins and asks for a rating, and he pays for two lies on one sign', () => {
    const { chat, said, answer, campaign, happened, thought, texts } = talk('hands', rich(1000), 'Warm Hands', 'You have', 'The sign', 'What does', 'Is that', 'All right');
    expect([campaign.coins, happened, said.at(-1)]).toEqual([1000 - WARM_HOUR, ['night'], VELVET.thisWay]);
    chat.wake();
    expect(said.at(-1)).toBe(VELVET.rate);
    answer('That was crap');
    expect(texts()).toHaveLength(1);
    answer('Warm hands. Real girls. Two lies on one sign, and I pay');
    expect([chat.over, said.at(-1), thought.length]).toEqual([true, SATIN.bye, 1]);
  });

  it('costs no more than the insult to walk out, and nothing without the coins', () => {
    for (const [coins, no, then, price] of [[1000, '400', SATIN.heard, 40], [WARM_HOUR - 1, 'I don’t', VELVET.free, 0]] as const) {
      const { chat, said, campaign, happened } = talk('hands', rich(coins), 'Warm Hands', 'What does', no, 'Warm hands. Real girls. Two lies on one sign.');
      expect([chat.over, campaign.coins, happened, said.includes(then)]).toEqual([true, coins - price, [], true]);
    }
  });

  it('ends with Hedda, who smells it', () => {
    const { chat, said } = talk('oil', freshCampaign(), 'Don’t ask', 'Thanks');
    expect([chat.over, said]).toEqual([true, [HEDDA.notAsking, HEDDA.coffee, HEDDA.washHands]]);
  });
});

describe('Good Night, Ma', () => {
  it('lets the Host hear him answer before it goes, whatever it asks first', () => {
    const { chat, said } = talk('yelka', freshCampaign(), 'Whose ship', 'What is in the jar', 'I’ll go', 'You’ll hear');
    expect(said).toEqual([YELKA.whose, YELKA.jar, YELKA.listen, YELKA.calling, TOMA.goodNight, YELKA.goodNight, YELKA.thankYou]);
    expect(chat.over).toBe(true);
  });

  it('leaves both ways open in the cabin, and her last message to be heard before either', () => {
    const { answer, texts, campaign, chat } = talk('wren', freshCampaign(), 'What do we do');
    expect(texts()).toHaveLength(3);
    answer('Play her');
    expect(texts()).toEqual(['I’ll change the battery.', 'We’re taking him home.']);
    answer('We’re taking');
    expect([chat.over, campaign.choices]).toEqual([true, ['broughtToma']]);
    expect(talk('wren', freshCampaign(), 'What do we do', 'I’ll change').campaign.choices).toEqual([]);
  });

  it('ends at her table either way, as the Host chose, her jar left or taken', () => {
    const battery = talk('supper', freshCampaign());
    expect(battery.chat.opening).toEqual([YELKA.changed, YELKA.sawHim]);
    battery.answer('Yes. I saw');
    expect(battery.said).toEqual([YELKA.knew, YELKA.sit]);
    battery.answer('I had forgotten');
    battery.answer('Keep it');
    expect([battery.chat.over, battery.campaign.choices, battery.campaign.coins]).toEqual([true, ['leftJar'], 0]);
    const home = talk('supper', Object.assign(freshCampaign(), { choices: ['broughtToma'] }), 'It was quick', 'Thank you, Yelka', 'Thank you. I can');
    expect(home.chat.opening).toEqual([YELKA.brought]);
    expect(home.said).toContain(YELKA.myself);
    expect([home.chat.over, home.campaign.choices, home.campaign.coins]).toEqual([true, ['broughtToma'], JAR]);
  });

  it('keeps her evening call on the radio only where the battery was changed', () => {
    const after = (...choices: ('broughtToma' | 'leftJar')[]) => callsHim(Object.assign(freshCampaign(), { done: ['goodNightMa'], choices }));
    expect([callsHim(freshCampaign()), after('leftJar'), after('broughtToma')]).toEqual([false, true, false]);
  });

  it('has soup on the stove at every visit, and ends with a good night', () => {
    const { chat, said, answer } = talk('soup');
    expect(chat.opening).toEqual([YELKA.again]);
    expect(talk('soup', Object.assign(freshCampaign(), { flown: 1 })).chat.opening).toEqual([YELKA.againTwo]);
    answer('Is there');
    answer('Good night, Ma');
    expect([said.at(-1), chat.over]).toEqual([YELKA.goodNight, true]);
  });
});

describe('The first words in Rask’s cellar', () => {
  it('end with the lever whatever the Host asks, by the first answer five times at the quickest', () => {
    const quick = talk('cellar', undefined, 'Who are you', 'What debts', 'Oh, shit', 'I think it', 'What for');
    expect(quick.chat.opening).toEqual([RASK.stillHere, PIM.linkFailed, RASK.again]);
    expect(quick.said).toEqual([RASK.mister, RASK.memory, PIM.firstTime, RASK.disinfect, RASK.couchFourteen, RASK.forThis]);
    expect(quick.happened).toEqual(['lever']);
    expect(quick.chat.over).toBe(true);
    const slow = talk('cellar', undefined, 'Where are', 'Let me out');
    // each asked once; what leads on is always there
    expect(slow.texts()).toEqual(['Who are you, you fat bastard?']);
    slow.answer('Who are you');
    slow.answer('And who is the girl');
    slow.answer('What debts');
    slow.answer('Oh, shit');
    slow.answer('I think it');
    slow.answer('And if');
    expect(slow.texts()).toEqual(['What for?']);
    slow.answer('What for');
    expect(slow.said).toEqual([RASK.trousers, PIM.neverAwake, RASK.mister, PIM.iWeld, RASK.memory, PIM.firstTime, RASK.disinfect, RASK.couchFourteen, RASK.stay, RASK.forThis]);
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
    for (const path of [['No, thank'], ['For you I’d', 'On second'], ['Which of', 'And the ninth', 'On second']]) {
      const { chat, said, happened } = talk('quill', undefined, ...path);
      expect(said.at(-1)).toBe(QUILL.refused);
      expect(chat.over).toBe(true);
      expect(happened).toEqual([]);
    }
  });

  it('goes to her shuttle only when the Host says yes twice, and says good morning', () => {
    const { chat, said, happened } = talk('quill', undefined, 'For you I’d', 'Then we do');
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

describe('The night before the Long Ladder', () => {
  const eve = (...done: string[]) => Object.assign(freshCampaign(), { done: ['swingShift', 'lastLight', ...done], needs: { found: ['hedda'], met: ['hedda'] } });

  it('has Hedda put her hand on his shoulder, whatever he says, and only once', () => {
    for (const [asked, first] of [['Are you', HEDDA.notOfDying], ['We’ll make', HEDDA.spareMe]] as const) {
      for (const [answer, last] of [['Leave it', HEDDA.twoMinutes], ['Your hand', HEDDA.coldHand]] as const) {
        const before = eve();
        before.wants.level.tenderness = 0.1;
        const { said, campaign, chat } = talk('galley', before, 'You’re still', asked, answer);
        expect(said).toEqual([HEDDA.stillUp, first, HEDDA.herHand, last]);
        expect(campaign.choices).toEqual(['herHand']);
        expect(campaign.wants.level.tenderness).toBe(1);
        expect(chat.over).toBe(false);
        expect(() => talk('galley', campaign, 'You’re still')).toThrow();
      }
    }
  });

  it('is that night alone, and for a Host who had her evening', () => {
    expect(() => talk('galley', eve('haumeaRing'), 'You’re still')).toThrow();
    expect(() => talk('galley', Object.assign(eve(), { needs: { found: ['hedda'], met: [] } }), 'You’re still')).toThrow();
    expect(() => talk('galley', Object.assign(freshCampaign(), { needs: { found: ['hedda'], met: ['hedda'] } }), 'You’re still')).toThrow();
  });
});

describe('What the others need', () => {
  // Hedda's own questions are answered already, so they do not stand before these
  const at = (...done: string[]) => Object.assign(freshCampaign(), { coins: 5, done, needs: { found: ['hedda'], met: ['hedda'] } });
  const through = 'Can you put me through to somebody';

  it.each([
    ['pim', ['pilotEpisode'], ['Pim, why', 'Then put', 'Exactly'], [PIM.tags, PIM.keel, PIM.fumes]],
    ['jack', ['harpoon'], ['What was Hollow', 'Pim, can'], [HEDDA.anselm, PIM.onTheHook]],
    ['tally', ['lastTallymen'], ['What did Ma', 'Send her'], [HEDDA.herBooks, TALLY.oneCoin]],
    ['rask', ['debtDay'], [through, 'Rask', 'Nothing'], [HEDDA.whoTo, RASK.justCall, RASK.myKnee]],
    ['crisp', ['swingShift'], [through, 'Crisp', 'It tastes'], [HEDDA.whoTo, CRISP.theTruth, CRISP.battery]],
    ['spare', ['theSweep'], [through, 'Spare', 'There must', 'That one'], [HEDDA.whoTo, SPARE.allYours, SPARE.whistle, SPARE.mine]],
    ['vey', ['theMemorial'], [through, 'The old', 'I’ve got'], [HEDDA.whoTo, VEY.constance, VEY.stillThere, VEY.happy]],
    ['perihelion', ['firstDeath'], [through, 'Perihelion', 'No. How', 'It never'], [HEDDA.whoTo, PERIHELION.noCheers, PERIHELION.aSecond, PERIHELION.getUp]],
  ])('is met in the galley once the story has got there: %s', (who, done, answers, lines) => {
    expect(() => talk('galley', at(), answers[0])).toThrow();
    const { campaign, said, chat } = talk('galley', at(...done), ...answers);
    expect(said).toEqual(lines);
    expect(campaign.needs.met).toEqual(['hedda', who]);
    expect(campaign.wants.glow).toBeGreaterThan(0);
    expect(campaign.coins).toBe(who === 'tally' ? 4 : 5);
    expect(chat.over).toBe(false);
    // met, it is not asked again
    expect(() => talk('galley', campaign, ...answers.slice(0, 2))).toThrow();
  });

  it('is left open by an answer that passes over it, and offered on the next visit', () => {
    for (const [done, ...answers] of [['pilotEpisode', 'Pim, why', 'Paint is'], ['harpoon', 'What was Hollow', 'Then I know'], ['lastTallymen', 'What did Ma', 'She won’t'], ['debtDay', through, 'Rask', 'Wrong'], ['swingShift', through, 'Crisp', 'It’s'], ['theSweep', through, 'Spare', 'Good taste'], ['theMemorial', through, 'The old', 'I have to'], ['firstDeath', through, 'Perihelion', 'Wrong']]) {
      const { campaign } = talk('galley', at(done), ...answers);
      expect(campaign.needs.met, done).toEqual(['hedda']);
      expect(campaign.needs.found, done).toHaveLength(2);
      talk('galley', campaign, ...answers);
    }
  });

  it('is out of reach for Spare once the Navy has him, and never a coin a Host does not have', () => {
    expect(() => talk('galley', at('theSweep', 'theDeal'), through)).toThrow();
    expect(talk('galley', Object.assign(at('lastTallymen'), { coins: 0 }), 'What did Ma').texts()).toEqual(['She won’t get it from me.']);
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

describe('Automatic Renewal', () => {
  const call = ['Who', 'What are the marks', 'Call BodyPress', 'I want to', 'He died', 'Cancel', 'And what'] as const;

  it('cancels the contract whatever comes after, and lets the Host go or take him for a flight', () => {
    const gone = talk('renewal', freshCampaign(), ...call, 'No. I have');
    expect([gone.chat.over, gone.said.at(-1), gone.campaign.choices]).toEqual([true, FRESH.ready, []]);
    const flown = talk('renewal', freshCampaign(), ...call, 'No. Do you', 'You only');
    expect([flown.chat.over, flown.said.at(-1), flown.campaign.choices]).toEqual([true, FRESH.sit, ['flewHim']]);
    for (const { said } of [gone, flown]) {
      expect(said).toContain(HOTLINE.cancelled);
      // the one question the line has no answer for, and the clone's after it
      expect(said.slice(said.indexOf(HOTLINE.else), said.indexOf(HOTLINE.else) + 2)).toEqual([HOTLINE.else, FRESH.him]);
    }
  });

  it('hears his question in the evening, and takes him along only if the Host says so', () => {
    for (const answer of ['Whatever', 'I don’t know', 'Wait']) {
      const { chat, campaign, said } = talk('firstQuestion', freshCampaign(), answer, 'I have to go');
      expect([chat.over, campaign.choices, said.at(-1), said.includes(CAMPAIGN.quarterToSix)]).toEqual([true, [], FRESH.goodDay, true]);
    }
    for (const [last, then] of [['He won’t', FRESH.noon], ['I’ll leave', FRESH.note]] as const) {
      const { chat, campaign, said } = talk('firstQuestion', freshCampaign(), 'Wait', 'I know', last);
      expect([chat.over, campaign.choices, said.at(-1)]).toEqual([true, ['tookHim'], then]);
    }
  });
});

describe('The President’s applause', () => {
  it('is never enough: he asks for more for as long as the Host claps, and lets him go only once he stops, nothing kept', () => {
    const before = JSON.stringify(freshCampaign());
    const { answer, said, chat, campaign, thought } = talk('applause', freshCampaign(), 'Clap', 'Clap louder', 'Clap even louder');
    for (let k = 0; k < 6; k++) answer(k % 2 ? 'Keep clapping' : 'Clap like');
    expect(chat.over).toBe(false);
    answer('Stop');
    expect([chat.over, said.at(-1), thought.length, JSON.stringify(campaign)]).toEqual([true, PRESIDENT.stopped, 1, before]);
    expect(talk('applause', freshCampaign(), 'Keep your').said).toEqual([PRESIDENT.noHands]);
  });

  it('lets a Host who only presses on through', () => {
    const { chat, answer, texts } = talk('applause');
    for (let k = 0; k < 4; k++) answer(texts()[0]);
    expect(chat.over).toBe(true);
  });
});
