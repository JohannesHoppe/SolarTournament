import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../i18n/i18n';
import { CAMPAIGN, HEDDA, KESH, RASK, RASK_GRUMBLES, SPARE } from '../music/lines';
import { BOT_GEAR, STOCK } from '../game/hangar';
import { SPARE_NAME } from '../game/solo';
import { skillsOf } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { recordingCabin, shipFor, type Call } from '../test/round';
import { BOND_MAX } from './bill';
import { BLACK_PRINT_PRICE, freshCampaign, goldOf, hasMedal, hullOf, MEDAL_SHARE, MISSIONS, nextMission, PRINT_PRICE, rankOf, SHAKEDOWN_RATINGS, sideJobAt, spareSkills, styleRatings, type Mission } from './campaign';
import { CABIN_VISIT, OPENINGS } from './missions';
import { CampaignRun, lacking, type RunWorld } from './run';
import { ALBUM_ROW_PAY, ALBUM_ROW_RATINGS, LAST_WORDS, LOYALTY_FREE } from './prints';
import { coinText, goldText, masterText, medalText, salvageText, scarText, skillScales, standingText } from './texts';

const byId = (id: string) => MISSIONS.find((mission) => mission.id === id)!;
/** A job with a medal and a gold time to win, and a side job that pays a fee flown again. */
const golden = MISSIONS.find((mission) => hasMedal(mission) && goldOf(mission) !== null && !mission.side)!;
const sideJob = MISSIONS.find((mission) => mission.side && sideJobAt(mission) && mission.pay > 0 && hasMedal(mission))!;

/** The campaign's run in Node: its round as the run reads it, the cabin it speaks through and the game's cues it gives, in order. */
function flown() {
  const me = shipFor('me', 'human', true);
  const world: { -readonly [K in keyof RunWorld]: RunWorld[K] } & { place: number } = {
    me,
    time: 300,
    roundEndsAt: 300,
    flags: null,
    fleet: null,
    course: null,
    place: 1,
    standings: () => [...Array<Ship>(world.place - 1).fill(shipFor('rival')), me],
    school: null,
  };
  const cabin = recordingCabin();
  const cues: Call[] = [];
  const run = new CampaignRun(world, cabin, {
    fly: () => void cues.push(['fly', run.mission?.id]),
    flyTrial: (trial) => void cues.push(['flyTrial', trial.mode]),
    closeBoard: () => void cues.push(['closeBoard']),
    fetchCast: () => void cues.push(['fetchCast']),
    clearSchoolHud: () => void cues.push(['clearSchoolHud']),
    showMenu: () => void cues.push(['showMenu']),
    showBoard: (open) => void cues.push(['showBoard', open]),
    notice: (text) => void cues.push(['notice', text]),
    payday: (card) => void cues.push(['payday', card.mission]),
    hidePayday: () => void cues.push(['hidePayday']),
    body: (kit, cause, seed) => void cues.push(['body', [...kit], cause, seed]),
    remembered: (memory) => void cues.push(['remembered', memory]),
    recorded: (speaker, words) => void cues.push(['recorded', speaker, words]),
    glitch: (strength, seconds) => void cues.push(['glitch', strength, seconds]),
    // the clock stands, and every die shows its lowest: no grumble (silent), the first last words, a back-room print misprinted
  }, () => world.time, () => 0);
  return { me, world, cabin, cues, run, campaign: run.campaign };
}

describe('the campaign texts', () => {
  it('words a scar, a medal, a gold time, a master and a standing with their bonuses', () => {
    expect(scarText('stone', 2)).toBe('Scar: Stone Memory II, the impact warning 1 s earlier.');
    expect(scarText('flinch', 1)).toBe('Scar: Flinch I, every hit 3 % softer.');
    expect(medalText(1250)).toBe(`Medal: flown clean, not one clone lost. ${coinText(1250)} ☉ bonus.`);
    expect(goldText(75)).toBe('Gold time. 75 ☉ bonus.');
    expect(masterText(75)).toBe('Master: no clone lost, no hit taken, gold time beaten. 75 ☉ bonus.');
    expect(standingText({ people: 'rockborn', tier: 1 })).toBe('the Rockborn count you as Known.');
    expect(standingText(null)).toBe('');
  });

  it('scales a bot’s skills in five pips each', () => {
    const scales = skillScales({ aim: 0.4, reflexes: 1, daring: 0 });
    expect(scales).toContain('aria-label="Aim 2 of 5"');
    expect(scales).toContain('aria-label="Reflexes 5 of 5"');
    expect(scales).toContain('aria-label="Daring 0 of 5"');
    expect(scales.match(/<i class="on"><\/i>/g)).toHaveLength(7);
    expect(scales.match(/<i><\/i>/g)).toHaveLength(8);
  });

  it('words what a part off Rask’s counter changes, each share signed, the torpedoes counted', () => {
    expect(salvageText({ change: { laserReach: 0.1, laserHeat: 0.25 } })).toBe('+10 % laser reach, +25 % laser heat');
    expect(salvageText({ change: { damage: -0.08, torpedoes: -2 } })).toBe('−8 % damage taken, −2 torpedoes');
    expect(salvageText({ change: {} })).toBe('');
  });
});

describe('what the controls sheet strikes through', () => {
  it('names the gear a ship lacks, and the charges only once a job’s are all set', () => {
    expect(lacking(STOCK, false, { issued: 0, carried: 0 })).toEqual(new Set(['hook', 'selfDestruct']));
    expect(lacking({ ...STOCK, ...BOT_GEAR, selfDestruct: true }, true, { issued: 3, carried: 1 })).toEqual(new Set());
    expect(lacking({ ...STOCK, laser: false, dodge: false, overdrive: false, torpedoes: -99 }, true, { issued: 3, carried: 0 })).toEqual(new Set(['fire', 'dodge', 'overdrive', 'torpedo', 'selfDestruct', 'charge']));
  });
});

describe('the parts fitted as a job begins', () => {
  const story = MISSIONS.filter((mission) => !mission.side && !mission.pit && !mission.open);
  const before = (id: string) => story.slice(0, story.findIndex((mission) => mission.id === id)).map((mission) => mission.id);

  it('fits what the job uses as it is taken, and pays a shakedown used in time its ratings, never on a job flown again', () => {
    const { run, campaign } = flown();
    campaign.done = before('dockingLane');
    run.startMission(byId('dockingLane'));
    expect(campaign.parts).toContain('cutter');
    run.shakedown();
    expect(run.missionStyle).toBe(SHAKEDOWN_RATINGS);
    // flown again: nothing fitted anew, no ratings
    campaign.done.push('dockingLane');
    run.startMission(byId('dockingLane'));
    run.shakedown();
    expect(run.missionStyle).toBe(0);
  });

  it('fits the next job’s parts as the story runs on into it', () => {
    const { run, campaign } = flown();
    campaign.done = before('grooveShoot');
    run.startMission(byId('grooveShoot'));
    expect(campaign.parts).not.toContain('panels');
    run.finish();
    expect(run.mission?.id).toBe('pilotEpisode');
    expect(campaign.parts).toContain('panels');
    expect(campaign.modules).toContain('radar');
  });
});

describe('the campaign as it is flown', () => {
  it('boots Nicole’s HUD with the bare few in the prologue only', () => {
    const { run, world } = flown();
    // a round of the Games: everything
    expect(run.booted()).toBe(true);
    run.startMission();
    world.school = { mission: run.mission };
    expect(run.mission?.id).toBe('coldBoot');
    expect(run.booted()).toBe(false);
    run.startMission(byId('lamplighter'));
    expect(run.booted()).toBe(true);
  });

  it('flies the story’s next mission from its start, clean, the board shut and the cast fetched first', () => {
    const { run, cues } = flown();
    run.startMission();
    expect(run.mission?.id).toBe(MISSIONS[0].id);
    expect([run.flyingAgain, run.cleanRun, run.untouched, run.missionStep(), run.trialOf]).toEqual([false, true, true, 0, null]);
    expect(cues).toEqual([['closeBoard'], ['fetchCast'], ['fly', MISSIONS[0].id]]);
  });

  it('begins a chapter with its scene, once, and goes on into its job; from the star map it is watched again and leads back there', () => {
    const { run, cues } = flown();
    const [prologue, first] = MISSIONS;
    const scene = OPENINGS.lamplighter!;
    run.keep((campaign) => void campaign.done.push(prologue.id));
    run.startMission();
    expect(run.mission).toBe(scene);
    expect([run.missionStep(), run.cleanRun]).toEqual([0, true]);
    // left before its end, it is not seen yet
    run.leave();
    run.startMission();
    expect(run.mission).toBe(scene);
    cues.length = 0;
    expect(run.finish()).toBe(true);
    expect(run.mission?.id).toBe(first.id);
    expect(run.campaign.opened).toEqual(['boneyard']);
    expect(cues).toEqual([['clearSchoolHud'], ['fly', 'lamplighter']]);
    expect([run.campaign.done, run.campaign.coins]).toEqual([[prologue.id], freshCampaign().coins]);
    // seen: the job at once
    run.leave();
    run.startMission();
    expect(run.mission?.id).toBe(first.id);
    // and again from the star map
    run.startMission(scene);
    cues.length = 0;
    run.finish();
    expect(run.mission).toBeNull();
    expect(cues).toContainEqual(['showBoard', true]);
    expect(run.campaign.opened).toEqual(['boneyard']);
    // a job the Host left halfway goes on without it
    run.keep((campaign) => void ((campaign.opened = []), (campaign.step = 1)));
    run.startMission();
    expect(run.mission?.id).toBe(first.id);
  });

  it('takes a job up where the Host left it, with what its run came to, and never clean', () => {
    const { run, campaign } = flown();
    campaign.step = 2;
    campaign.run = { fine: 50, style: 15, gold: true };
    run.startMission();
    expect(run.missionStep()).toBe(2);
    expect([run.cleanRun, run.untouched, run.missionFine, run.missionStyle, run.goldRun]).toEqual([false, false, 50, 15, true]);
  });

  it('flies a job done before again from its start, and loses a bet on another job the moment one is taken', () => {
    const { run, campaign } = flown();
    campaign.step = 2;
    campaign.done.push(golden.id);
    campaign.bet = { mission: MISSIONS[1].id, stake: 100 };
    run.startMission(golden);
    expect([run.flyingAgain, run.missionStep(), run.cleanRun]).toEqual([true, 0, true]);
    expect(campaign.bet).toBeNull();
    run.leave();
    expect([run.mission, run.trialOf, run.flyingAgain]).toEqual([null, null, false]);
  });

  it('does nothing once all that is built is flown', () => {
    const { run, campaign, cues } = flown();
    campaign.done.push(...MISSIONS.map((mission) => mission.id));
    expect(nextMission(campaign)).toBeNull();
    run.startMission();
    expect([run.mission, cues]).toEqual([null, []]);
  });

  it('lends the flight computer every module but in a mission, where Nicole has only those installed', () => {
    const { run, world, campaign } = flown();
    expect(run.aid('radar')).toBe(true);
    world.school = { mission: null };
    expect(run.aid('radar')).toBe(true);
    world.school = { mission: MISSIONS[0] };
    expect(run.aid('radar')).toBe(false);
    campaign.modules.push('radar');
    expect(run.aid('radar')).toBe(true);
    // the Ministry's firmware darkens an aid for the mission, and every one lights again
    run.dim('radar');
    expect(run.aid('radar')).toBe(false);
    run.dim(null);
    expect(run.aid('radar')).toBe(true);
  });

  it('judges the first round of the Games: a lost one sulks, a passed one glitches with the old Nicole and names who can thaw her', () => {
    const round = byId('firstRound');
    const lost = flown();
    lost.run.trialOf = round;
    lost.world.place = round.trial!.podium + 1;
    expect(lost.run.judgeTrial()).toContain('failed');
    expect(lost.cabin.calls).toContainEqual(['say', CAMPAIGN.firstRoundLost, 'lesson']);
    for (const asked of [false, true]) {
      const won = flown();
      if (asked) won.campaign.choices.push('askedForSpare');
      won.run.trialOf = round;
      won.world.place = 1;
      expect(won.run.judgeTrial()).not.toContain('failed');
      expect(won.cues.some(([cue]) => cue === 'glitch')).toBe(true);
      expect(won.cabin.calls).toContainEqual(['say', [CAMPAIGN.firstRoundDone, CAMPAIGN.remember, CAMPAIGN.certified, asked ? SPARE.medical : HEDDA.medical], 'lesson']);
    }
  });

  it('takes an aid dark with a glitch of the link and a falling tone, once; every aid lit again for a new attempt', () => {
    const { run, world, campaign, cabin } = flown();
    world.school = { mission: MISSIONS[0] };
    campaign.modules.push('radar', 'wells');
    run.dim('radar');
    run.dim('radar');
    expect(run.aid('radar')).toBe(false);
    expect(run.aid('wells')).toBe(true);
    expect(cabin.calls.filter(([call]) => call === 'linkHit')).toHaveLength(1);
    const tones = cabin.calls.filter(([call]) => call === 'beep').map(([, frequency]) => frequency as number);
    expect(tones).toHaveLength(2);
    expect(tones[1]).toBeLessThan(tones[0]);
    run.dim(null);
    expect(run.aid('radar')).toBe(true);
  });

  it('keeps the drill a job reached with its run, but none of a side job or a job flown again', () => {
    const { run, campaign } = flown();
    run.mission = MISSIONS[1];
    run.missionFine = 20;
    run.goldRun = true;
    run.reached(3);
    expect([campaign.step, campaign.run]).toEqual([3, { fine: 20, style: 0, gold: true }]);
    run.mission = sideJob;
    run.reached(5);
    run.mission = MISSIONS[1];
    run.flyingAgain = true;
    run.reached(6);
    expect(campaign.step).toBe(3);
  });

  it('counts a hit on the own hull against a master’s run, and style’s ratings only in a job flown for the first time', () => {
    const { run, me } = flown();
    run.untouched = true;
    run.watch(me);
    expect(run.untouched).toBe(true);
    me.hull -= 1;
    run.watch(me);
    expect(run.untouched).toBe(false);
    expect(run.style(2)).toBeNull();
    run.mission = byId('pilotEpisode');
    expect(run.style(2)).toBe(styleRatings(2, run.mission));
    expect(run.missionStyle).toBe(styleRatings(2, run.mission));
    run.flyingAgain = true;
    expect(run.style(2)).toBeNull();
  });

  it('keeps what a drill hands the campaign: the fine, the debt up to its cap, a gold time, a choice once, the Gullet', () => {
    const { run, campaign } = flown();
    run.fine(70);
    run.goldTime();
    run.owe(500);
    expect([run.missionFine, run.goldRun, campaign.bond]).toEqual([70, true, 25_500]);
    run.owe(BOND_MAX);
    expect(campaign.bond).toBe(BOND_MAX);
    run.choose('quietManSpared');
    run.choose('quietManSpared');
    expect(campaign.choices).toEqual(['quietManSpared']);
    // a job flown again changes no story
    campaign.choices = [];
    run.flyingAgain = true;
    run.choose('quietManSpared');
    expect(campaign.choices).toEqual([]);
    run.visitGullet();
    expect(campaign.gullet).toBe(true);
  });
});

describe('a clone of the campaign lost', () => {
  it('gets its own words the first time, once: Nicole’s, and Rask’s while he holds the debt; no grumble beside them', () => {
    const { run, campaign, cabin } = flown();
    run.mission = byId('lamplighter');
    campaign.done.push('coldBoot');
    run.cloneLost('rock', undefined);
    expect(cabin.calls.filter(([call]) => call === 'say')).toEqual([['say', [CAMPAIGN.firstClone, RASK.printer], 'lesson']]);
    cabin.calls.length = 0;
    run.cloneLost('rock', undefined);
    expect(cabin.calls.flatMap(([call, lines]) => (call === 'say' ? [lines] : [])).flat()).not.toContain(CAMPAIGN.firstClone);
    // once the debt is held, Nicole's alone
    const held = flown();
    held.campaign.held = true;
    held.run.cloneLost('rock', undefined);
    expect(held.cabin.calls.filter(([call]) => call === 'say')).toEqual([['say', [CAMPAIGN.firstClone], 'lesson']]);
  });

  it('has the Host curse himself once for the offer he turned down', () => {
    const { run, campaign, cabin } = flown();
    run.mission = byId('lamplighter');
    campaign.missed = { offers: ['quill'], stewing: 'quill' };
    const flashed = () => cabin.calls.flatMap(([call, , text]) => (call === 'flash' ? [String(text)] : [])).filter((text) => text.includes('You think'));
    run.cloneLost('rock', undefined);
    expect(flashed()).toHaveLength(1);
    run.cloneLost('rock', undefined);
    expect(flashed()).toHaveLength(1);
  });

  it('is printed again at BodyPress’s counter, from the wallet', () => {
    const { run, campaign, cabin } = flown();
    campaign.coins = 100;
    campaign.stamps = 1;
    run.cloneLost(null, undefined);
    expect(campaign.coins).toBe(100 - PRINT_PRICE);
    expect([run.blackPrinted, cabin.calls]).toEqual([false, [['flash', 300, `Last words: “${LAST_WORDS.beam[0]}” Next clone printed: ${PRINT_PRICE} ☉.`, 3]]]);
  });

  it('puts what the wallet lacks on the debt, and boots a back-room print ragged', () => {
    const { run, campaign, cabin } = flown();
    campaign.blackPrint = true;
    campaign.coins = 4;
    campaign.stamps = 1;
    run.cloneLost(null, undefined);
    expect([campaign.coins, campaign.bond, run.blackPrinted]).toEqual([0, 25_000 + BLACK_PRINT_PRICE - 4, true]);
    expect(cabin.calls).toEqual([['flash', 300, `Last words: “${LAST_WORDS.beam[0]}” Next clone printed: 4 ☉ paid, ${BLACK_PRINT_PRICE - 4} ☉ on the debt.`, 3]]);
    // and it came out of the back room wrong (the die's lowest throw)
    expect(campaign.quirk).toBe('leftHanded');
  });

  it('deepens a scar, said and shown with the print, and outfits the hull with it', () => {
    const { run, campaign, cabin, me } = flown();
    campaign.coins = 100;
    campaign.stamps = 1;
    campaign.scars.flinch = 2;
    const before = me.perks.damage;
    run.cloneLost(null, 'laser');
    expect(campaign.scars.flinch).toBe(3);
    expect(cabin.calls).toEqual([
      ['say', CAMPAIGN.scar, undefined],
      ['flash', 300, `Scar: Flinch I, every hit 3 % softer. Last words: “${LAST_WORDS.beam[0]}” Next clone printed: ${PRINT_PRICE} ☉.`, 5],
    ]);
    expect(me.perks).toEqual(hullOf(campaign));
    expect(me.perks.damage).toBeLessThan(before);
  });

  it('dies in its kit, which stays on its body where it died (never in the prologue or the Pit), its last words in the logbook and its death’s card in the album', () => {
    const { run, campaign, cues, me } = flown();
    run.mission = byId('lamplighter');
    campaign.coins = 1000;
    campaign.kit = ['boots', 'suit'];
    me.outfit(hullOf(campaign));
    run.cloneLost(null, 'torpedo', true);
    expect(campaign.kit).toEqual([]);
    expect(me.perks.gel).toBe(1);
    expect(cues).toContainEqual(['body', ['boots', 'suit'], null, 'lamplighter:1']);
    expect(campaign.lastWords).toEqual([LAST_WORDS.warhead[0]]);
    expect(campaign.album).toEqual(['ownTorpedo']);
    cues.length = 0;
    run.mission = byId('coldBoot');
    run.cloneLost('rock', undefined);
    expect(cues.filter(([cue]) => cue === 'body')).toEqual([]);
  });

  it('pays a full row of the death album, and every tenth print is on BodyPress’s card with its jingle', () => {
    const { run, campaign, cabin } = flown();
    campaign.coins = 0;
    campaign.album = ['rock', 'wreck', 'ram'];
    campaign.stamps = LOYALTY_FREE - 1;
    run.cloneLost('knockout', undefined);
    expect(campaign.coins).toBe(ALBUM_ROW_PAY);
    expect(campaign.ratings).toBe(ALBUM_ROW_RATINGS);
    expect(campaign.bond).toBe(25_000);
    expect(cabin.calls.filter(([call]) => call === 'say')).toContainEqual(['say', CAMPAIGN.loyaltyFree, 'chatter']);
    expect(cabin.calls.filter(([call]) => call === 'beep').length).toBe(4);
    expect(String(cabin.calls.find(([call]) => call === 'flash')![2])).toContain('free');
  });

  it('names a misprint as the next clone’s link comes up, or the body still wearing the Host’s things, or now and then plays the last words back', () => {
    const { run, campaign, cabin, cues, world } = flown();
    campaign.quirk = 'hiccups';
    run.linked(true);
    expect(cabin.calls).toEqual([['say', CAMPAIGN.quirkHiccups, 'chatter']]);
    campaign.quirk = null;
    cabin.calls.length = 0;
    run.linked(true);
    expect(cabin.calls).toEqual([['say', CAMPAIGN.bodyLeft, 'chatter']]);
    // no last words yet: nothing
    cabin.calls.length = 0;
    run.linked(false);
    expect(cabin.calls).toEqual([]);
    run.cloneLost('rock', undefined);
    cabin.calls.length = 0;
    run.linked(false);
    expect(cabin.calls).toEqual([['say', CAMPAIGN.lastWords, 'chatter']]);
    expect(cues).toContainEqual(['recorded', 'The last clone', LAST_WORDS.stone[0]]);
    // not again so soon
    cabin.calls.length = 0;
    world.time += 10;
    run.linked(false);
    expect(cabin.calls).toEqual([]);
  });

  it('is the night’s one in the Pit: none printed after it, a scar still shown', () => {
    const { run, campaign, cabin } = flown();
    run.mission = byId('pit');
    campaign.coins = 100;
    run.cloneLost(null, undefined);
    expect([campaign.coins, cabin.calls]).toEqual([100, [['flash', 300, `Last words: “${LAST_WORDS.beam[0]}”`, 3]]]);
    cabin.calls.length = 0;
    campaign.scars.stone = 2;
    run.cloneLost('rock', undefined);
    expect(cabin.calls).toEqual([
      ['say', CAMPAIGN.scar, undefined],
      ['flash', 300, `Scar: Stone Memory I, the impact warning 0.5 s earlier. Last words: “${LAST_WORDS.stone[0]}”`, 5],
    ]);
  });
});

describe('a mission’s end', () => {
  it('pays a night in the Pit and leaves for the board', () => {
    const { run, cues, cabin } = flown();
    run.mission = byId('pit');
    run.endPit();
    expect(run.mission).toBeNull();
    expect(cabin.calls).toEqual([]);
    expect(cues).toEqual([['clearSchoolHud'], ['showMenu'], ['showBoard', true], ['notice', 'The Pit: 0 waves. 0 ☉ from Kesh’s purse.']]);
  });

  it('is nothing for a course of the flight school', () => {
    const { run, cues } = flown();
    expect(run.finish()).toBe(false);
    expect(cues).toEqual([]);
  });

  it('flies a trial’s round once its drills are done, and judges it by its place at the round’s end', () => {
    const { run, cues, world, campaign } = flown();
    const trial = byId('trialRace');
    run.mission = trial;
    expect(run.finish()).toBe(true);
    expect([run.trialOf, cues]).toEqual([trial, [['flyTrial', 'race']]]);
    world.place = trial.trial!.podium + 1;
    expect(run.judgeTrial()).toBe(`${nameOf(trial)} failed. It waits on the star map.`);
    expect([run.trialOf, run.mission, campaign.done]).toEqual([null, null, []]);
  });

  it('flies a failed trial’s round again at once, neither board nor briefing between, and offers none once it is passed or left', () => {
    const { run, cues, world, campaign } = flown();
    const trial = byId('trialRace');
    run.mission = trial;
    run.finish();
    world.place = trial.trial!.podium + 1;
    run.judgeTrial();
    expect(run.canRetry).toBe(true);
    run.again();
    expect([run.trialOf, run.mission, run.canRetry]).toEqual([trial, trial, false]);
    expect(cues).toEqual([['flyTrial', 'race'], ['flyTrial', 'race']]);
    // left for the menu from the results: gone
    run.judgeTrial();
    run.leave();
    run.again();
    expect([run.trialOf, run.canRetry, cues.length]).toEqual([null, false, 2]);
    // passed the second time, it is paid as any other
    run.startTrial(trial);
    world.place = 1;
    run.judgeTrial();
    expect([run.canRetry, campaign.done]).toEqual([false, [trial.id]]);
  });

  it('says a trial’s beat once a round, held until there is silence for it', () => {
    const { run, me, cabin } = flown();
    run.beat();
    run.startTrial(byId('trialDeathmatch'));
    run.beat();
    expect(cabin.calls).toEqual([]);
    me.kills = 1;
    const say = cabin.say;
    cabin.say = () => false;
    run.beat();
    expect(cabin.calls).toEqual([]);
    cabin.say = say;
    run.beat();
    run.beat();
    expect(cabin.calls).toEqual([
      ['say', SPARE.trial, undefined],
      ['flash', 300, `Spare: ${SPARE.trial}`, 5],
    ]);
    // a round flown again has its beat again
    run.startTrial(byId('trialDeathmatch'));
    run.beat();
    expect(cabin.calls).toHaveLength(4);
  });

  it('pays a trial passed, and only turns the counter of one flown again', () => {
    const { run, world, campaign } = flown();
    const trial = byId('trialDeathmatch');
    run.trialOf = trial;
    world.place = trial.trial!.podium;
    const passed = run.judgeTrial();
    expect(passed.startsWith(`${nameOf(trial)} done: ${coinText(campaign.coins)} ☉ for you, `)).toBe(true);
    expect(campaign.done).toEqual([trial.id]);
    const flownBefore = campaign.flown;
    run.trialOf = trial;
    run.flyingAgain = true;
    expect(run.judgeTrial()).toBe(`${nameOf(trial)} done.`);
    expect([campaign.flown, run.flyingAgain]).toEqual([flownBefore + 1, false]);
    run.trialOf = trial;
    world.time = 100;
    expect(run.judgeTrial()).toBe(`${nameOf(trial)} failed. It waits on the star map.`);
  });

  it('flies the Circuit Final against its own field, and has Nicole say how it went', () => {
    const { run, world, cabin } = flown();
    const final = byId('circuitFinal');
    const { rivals, won, lost } = final.trial!;
    run.startTrial(final);
    expect(rivals!.names.map((name) => run.rivalSkills(name).aim)).toEqual(rivals!.skills);
    // a house pilot's own skills are untouched where a field of its own does not name it, and in every other round
    expect(run.rivalSkills('Halley')).toEqual(skillsOf('Halley'));
    world.place = 2;
    cabin.calls.length = 0;
    run.judgeTrial();
    expect(cabin.calls).toContainEqual(['say', lost, 'lesson']);
    run.again();
    world.place = 1;
    run.judgeTrial();
    expect(cabin.calls).toContainEqual(['say', won, 'lesson']);
    expect(run.rivalSkills('Vega')).toEqual(skillsOf('Vega'));
    run.trialOf = byId('firstRound');
    expect(run.rivalSkills(SPARE_NAME)).toEqual(spareSkills(run.campaign.habits));
  });

  it('judges Capture the Flag by the side leading and the President’s Fleet by the battleship down', () => {
    const { run, world, me } = flown();
    me.team = 1;
    run.trialOf = byId('trialFlag');
    world.flags = { leading: 0, carrying: () => -1 };
    expect(run.judgeTrial()).toContain('failed');
    run.trialOf = byId('trialFlag');
    world.flags = { leading: 1, carrying: () => -1 };
    expect(run.judgeTrial()).not.toContain('failed');
    run.trialOf = byId('trialCarrier');
    world.fleet = { lost: false, zones: [], broken: () => false };
    expect(run.judgeTrial()).toContain('failed');
    run.trialOf = byId('trialCarrier');
    world.fleet = { lost: true, zones: [], broken: () => false };
    expect(run.judgeTrial()).not.toContain('failed');
  });

  it.each([['a bar', byId('gullet')], ['the Host’s cabin', CABIN_VISIT]])('ends a visit to %s on the board, nothing paid or counted', (_, visit) => {
    const { run, cues, campaign } = flown();
    const { done } = structuredClone(campaign);
    run.mission = visit;
    expect(run.finish()).toBe(true);
    expect(campaign.done).toEqual(done);
    expect([run.mission, campaign.coins, cues]).toEqual([null, 0, [['clearSchoolHud'], ['showMenu'], ['showBoard', true]]]);
  });

  it('pays a job flown again only its medals, and Kesh the bet on its gold time', () => {
    const { run, cues, cabin, campaign } = flown();
    campaign.done.push(golden.id);
    campaign.held = true;
    campaign.bet = { mission: golden.id, stake: 100 };
    run.mission = golden;
    run.flyingAgain = true;
    run.cleanRun = run.untouched = run.goldRun = true;
    expect(run.finish()).toBe(true);
    const bonus = Math.round(golden.pay * MEDAL_SHARE);
    expect([run.mission, run.flyingAgain, campaign.medals, campaign.golds, campaign.masters]).toEqual([null, false, [golden.id], [golden.id], [golden.id]]);
    expect(cues[0]).toEqual(['notice', [medalText(bonus), goldText(bonus), masterText(bonus), `Kesh pays your bet: ${coinText(campaign.coins - 3 * bonus)} ☉.`].join(' ')]);
    // its payday card, then the board
    expect(cues[1]).toEqual(['payday', golden.name]);
    expect(run.paydayShown).toBe(true);
    expect(run.finish()).toBe(true);
    expect(cues).toHaveLength(2);
    run.afterPayday(false);
    expect(cues.slice(2)).toEqual([['hidePayday'], ['clearSchoolHud'], ['showMenu'], ['showBoard', true]]);
    expect(cabin.calls).toEqual([['say', KESH.betWon, undefined]]);
  });

  it('pays a side job flown again its fee, its yard’s cut named, and a lost bet', () => {
    const { run, cues, cabin, campaign } = flown();
    campaign.done.push(sideJob.id);
    campaign.medals.push(sideJob.id);
    campaign.masters.push(sideJob.id);
    campaign.bet = { mission: sideJob.id, stake: 100 };
    run.mission = sideJob;
    run.flyingAgain = true;
    run.finish();
    const notice = cues.find(([cue]) => cue === 'notice')![1] as string;
    expect(notice).toMatch(new RegExp(`^${nameOf(sideJob)} done again: [\\d,]+ ☉ for you, [\\d,]+ ☉ for the yard\\.`));
    expect(notice).toContain('Not fast enough for gold: Kesh keeps your stake.');
    expect(cabin.calls).toEqual([['say', KESH.betLost, undefined]]);
  });

  it('says nothing of a job flown again that won nothing', () => {
    const { run, cues, cabin, campaign } = flown();
    campaign.done.push(MISSIONS[0].id);
    run.mission = MISSIONS[0];
    run.flyingAgain = true;
    run.finish();
    expect(cues).toEqual([['clearSchoolHud'], ['showMenu'], ['showBoard', true]]);
    expect(cabin.calls).toEqual([]);
  });

  it('pays a job done with its medal, shows its payday card, Rask names the garnish once, and the story runs on into the next mission once the card is closed', () => {
    const { run, cues, cabin, campaign } = flown();
    const job = MISSIONS[1];
    run.mission = job;
    run.cleanRun = true;
    run.missionFine = 30;
    expect(run.finish()).toBe(true);
    expect([run.mission?.id, run.missionFine, run.cleanRun, run.untouched, run.goldRun, run.missionStyle]).toEqual([MISSIONS[0].id, 0, true, true, false, 0]);
    expect(campaign.done).toEqual([job.id]);
    expect(cues[0]).toEqual(['clearSchoolHud']);
    expect(cues[1]).toEqual(['payday', job.name]);
    expect(cues[2][1]).toMatch(new RegExp(`^${nameOf(job)} done: [\\d,]+ ☉ for you, [\\d,]+ ☉ for the yard, \\d+ ratings\\. You still owe [\\d,]+ ☉\\. Medal: flown clean`));
    expect(cabin.calls).toEqual([['say', [RASK.garnish, CAMPAIGN.ratings], 'lesson']]);
    // the story waits on the card; Continue flies the next job
    expect(run.finish()).toBe(true);
    expect(cues).toHaveLength(3);
    run.afterPayday(false);
    expect(cues.slice(3)).toEqual([['hidePayday'], ['fly', MISSIONS[0].id]]);
    // closed twice, nothing more
    run.afterPayday(false);
    expect(cues).toHaveLength(5);
  });

  it('charges nothing for a clone lost under the payday card, and the next job begins clean', () => {
    const { run, campaign } = flown();
    run.mission = MISSIONS[1];
    run.cleanRun = true;
    run.finish();
    const before = JSON.stringify(campaign);
    run.cleanRun = false;
    run.untouched = false;
    run.missionStyle = 30;
    run.cloneLost('rock', undefined);
    expect(JSON.stringify(campaign)).toBe(before);
    run.afterPayday(false);
    expect([run.cleanRun, run.untouched, run.missionStyle]).toEqual([true, true, 0]);
  });

  it('takes the payday card to the star map, and the pause menu’s way out shuts it', () => {
    const { run, cues } = flown();
    run.mission = MISSIONS[1];
    run.finish();
    run.afterPayday(true);
    expect(cues.slice(-4)).toEqual([['hidePayday'], ['clearSchoolHud'], ['showMenu'], ['showBoard', true]]);
    expect(run.mission).toBeNull();
    const left = flown();
    left.run.mission = MISSIONS[1];
    left.run.finish();
    left.run.leave();
    expect(left.cues.at(-1)).toEqual(['hidePayday']);
    expect(left.run.paydayShown).toBe(false);
  });

  it('pays a job done under the benefactor without the yard’s cut, a job of no pay as done, and the menu once all is flown', () => {
    const { run, cues, campaign } = flown();
    campaign.done.push(...MISSIONS.filter((mission) => !mission.side && mission !== MISSIONS[1]).map((mission) => mission.id));
    campaign.held = true;
    run.mission = MISSIONS[1];
    run.finish();
    expect(run.mission).toBeNull();
    expect(cues[1]).toEqual(['payday', MISSIONS[1].name]);
    expect(cues[2][1]).toMatch(new RegExp(`^${nameOf(MISSIONS[1])} done: [\\d,]+ ☉ for you, \\d+ ratings\\.`));
    run.afterPayday(false);
    expect(cues.slice(3)).toEqual([['hidePayday'], ['showMenu']]);
    cues.length = 0;
    run.mission = byId('mercuryEcho');
    run.finish();
    expect(cues).toEqual([['clearSchoolHud'], ['payday', byId('mercuryEcho').name], ['notice', `${nameOf(byId('mercuryEcho'))} done. The feeds rank you: ${t(rankOf(campaign.ratings))}.`]]);
    run.afterPayday(false);
    expect(cues.slice(3)).toEqual([['hidePayday'], ['clearSchoolHud'], ['showMenu'], ['showBoard', true]]);
  });

  it('lets whoever holds the debt grumble about a clone lost in a job now and then, under the print’s price', () => {
    const me = shipFor('me', 'human', true);
    const world = { me, time: 0, roundEndsAt: 300, flags: null, fleet: null, course: null, standings: () => [me], school: null };
    const cabin = recordingCabin();
    // never silent
    const run = new CampaignRun(world, cabin, { fly() {}, flyTrial() {}, closeBoard() {}, fetchCast() {}, clearSchoolHud() {}, showMenu() {}, showBoard() {}, notice() {}, payday() {}, hidePayday() {}, remembered() {}, body() {}, recorded() {}, glitch() {} }, () => 0, () => 0.99);
    run.mission = byId('lamplighter');
    run.campaign.done.push('coldBoot');
    // a clone lost before: the first one's own words are said (see the next test)
    run.campaign.stamps = 1;
    run.cloneLost('rock', undefined);
    const said = cabin.calls.find(([call]) => call === 'say');
    expect(RASK_GRUMBLES as readonly string[]).toContain(said![1]);
    expect(cabin.calls.find(([call]) => call === 'flash')![2]).toContain('Rask: ');
    // too soon after: only the print
    cabin.calls.length = 0;
    run.cloneLost('rock', undefined);
    expect(cabin.calls.filter(([call]) => call === 'say')).toEqual([]);
  });
});

/** A mission's name as the Host reads it (English in Node). */
function nameOf(mission: Mission) {
  return t(mission.name);
}

describe('two tabs of the campaign', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keep each other’s progress: a change goes on top of what the other tab kept', () => {
    const first = flown();
    const second = flown();
    first.run.keep((campaign) => (campaign.coins = 700));
    second.run.keep((campaign) => (campaign.ratings = 90));
    expect([second.campaign.coins, second.campaign.ratings]).toEqual([700, 90]);
    first.run.reread();
    expect([first.campaign.coins, first.campaign.ratings]).toEqual([700, 90]);
  });
});

describe('a bill once the debt is settled', () => {
  it('goes to the wallet, never below nothing, and on the debt while there is one', () => {
    const { run, campaign } = flown();
    const bond = campaign.bond;
    run.owe(100);
    expect(campaign.bond).toBe(bond + 100);
    campaign.bond = 0;
    campaign.coins = 60;
    run.owe(100);
    expect([campaign.bond, campaign.coins]).toEqual([0, 0]);
  });
});
