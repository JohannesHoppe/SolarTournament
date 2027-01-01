import { describe, expect, it } from 'vitest';
import { NEEDS } from './talks';
import { BOND_MAX } from './bill';
import { BOND, CUTTER_HEAT, CUTTER_REACH, campaignFrom, complete, trialPassed, FIN_RADIATOR, freshCampaign, hullOf, LASER_PRICE, MISSIONS, OVERHAUL_PRICE, PANELS_PRICE, PLATING_PRICE, RADIATORS_PRICE, TUBE_PRICE, DRIVE_ONE_PRICE, SECOND_TUBE_PRICE, THRUSTERS_ONE_PRICE, PLATING_TWO_PRICE, DRIVE_TWO_PRICE, OVERDRIVE_PRICE, THRUSTERS_TWO_PRICE, THRUSTERS_THREE_PRICE, PLATING_THREE_PRICE, DRIVE_THREE_PRICE, TUBES_TWO_PRICE, TUBES_THREE_PRICE, nextMission, outfitFor, sideTrips, PATCHED_THRUSTERS, RANKS, rankOf, ratingsOf, SCRAP_DRIVE, SCRAP_THRUSTERS, SPARE_SKILL, spareSkills, YARD_CUT, gold, goldOf, hasMedal, medal, MEDAL_SHARE, ON_AIR, STYLE_PER_RANK, styleRatings, sideJobAt, bars, clonesLost, flownAgain, PROLOGUE, startsAtOnce } from './campaign';
import { evenSkills } from '../ship/bots';
import { TORPEDOES } from '../game/torpedoes';
import { DRIVE_STEP, PLATING_STEP, RADIATOR_STEP, STOCK, THRUSTER_STEP } from '../game/hangar';
import { COURIER_PLACES, CUTTER_PRICE, MINING_PLACES } from './missions';
import { takeChip, takeTag } from './campaign';
import { FAMILIES_PAY, tagId, TAGS_PER_PLACE } from './finds';
import { PLACE_PEOPLE } from './standing';
import { campaignFor } from '../test/jobsuite';
import type { Campaign } from './campaign';

describe('the campaign Lot 7731', () => {
  it('starts with the debt owed and the first mission next', () => {
    const campaign = freshCampaign();
    expect(campaign.bond).toBe(BOND);
    expect(nextMission(campaign)?.id).toBe(MISSIONS[0].id);
  });

  it('pays a mission once, less the yard’s cut while the debt is unpaid, the cut paying it off', () => {
    const campaign = freshCampaign();
    const mission = { ...MISSIONS[0], pay: 1000 };
    expect(complete(campaign, mission)).toMatchObject({ kept: 1000 * (1 - YARD_CUT), cut: 1000 * YARD_CUT });
    expect(campaign.coins).toBe(600);
    expect(campaign.bond).toBe(BOND - 400);
    // done once: flown again it pays nothing
    expect(complete(campaign, mission)).toMatchObject({ kept: 0, cut: 0 });
    expect(campaign.done).toEqual([mission.id]);
    // a debt nearly paid takes only what is left
    campaign.bond = 100;
    campaign.done = [];
    expect(complete(campaign, mission)).toMatchObject({ kept: 900, cut: 100 });
    expect(campaign.bond).toBe(0);
  });

  it('offers the side trips once their mission is done, never as the story’s next one, and leaves the drill reached in the story as it was', () => {
    const campaign = freshCampaign();
    const story = MISSIONS.filter((mission) => !mission.side);
    // the side trips to Mercury and Venus; the courier runs come once each place's first job is done
    const trips = (c: typeof campaign) => sideTrips(c).filter((mission) => !sideJobAt(mission)).map((mission) => mission.id);
    const upTo = story.findIndex((mission) => mission.id === 'pilotEpisode');
    campaign.done = story.slice(0, upTo).map((mission) => mission.id);
    expect(trips(campaign)).toEqual([]);
    complete(campaign, story[upTo]);
    expect(trips(campaign)).toEqual(['terminatorRun']);
    expect(nextMission(campaign)?.id).toBe(story[upTo + 1].id);
    campaign.step = 3;
    complete(campaign, MISSIONS.find((mission) => mission.id === 'terminatorRun')!);
    expect(campaign.step).toBe(3);
    expect(trips(campaign)).toEqual(['mercuryEcho']);
    // Venus once Colateral Cola has signed the Host (Swing Shift's sponsor night)
    campaign.done = story.slice(0, story.findIndex((mission) => mission.id === 'swingShift') + 1).map((mission) => mission.id);
    expect(trips(campaign)).toEqual(['terminatorRun', 'cloudLine', 'stuntDouble']);
    // the whole story done, the side trips still wait, and a courier run at every place that has one
    campaign.done = story.map((mission) => mission.id);
    expect(nextMission(campaign)).toBeNull();
    expect(trips(campaign)).toEqual(['terminatorRun', 'cloudLine', 'stuntDouble']);
    expect(sideTrips(campaign).filter((mission) => mission.courier).length).toBe(COURIER_PLACES.length);
    expect(sideTrips(campaign).filter((mission) => mission.ambush).length).toBe(COURIER_PLACES.length);
    expect(sideTrips(campaign).filter((mission) => mission.mining).length).toBe(MINING_PLACES.length);
    // a place's courier run only once its first job is done
    campaign.done = story.slice(0, story.findIndex((mission) => mission.id === 'rheasilvia')).map((mission) => mission.id);
    expect(sideTrips(campaign).some((mission) => mission.courier === 'rheasilvia')).toBe(false);
    complete(campaign, MISSIONS.find((mission) => mission.id === 'rheasilvia')!);
    expect(sideTrips(campaign).some((mission) => mission.courier === 'rheasilvia')).toBe(true);
  });

  it('offers every side job it builds: a job a people’s standing opens only where a people counts the Host, and each reached by flying the board', () => {
    for (const mission of MISSIONS.filter((job) => job.standing)) expect(PLACE_PEOPLE[sideJobAt(mission)!], mission.id).toBeDefined();
    // the whole story done, then every side job the board offers flown, without a rumor, everybody's need found out, until it offers none
    const campaign = freshCampaign();
    campaign.needs.found = [...NEEDS];
    campaign.done = MISSIONS.filter((mission) => !mission.side && !mission.pit).map((mission) => mission.id);
    for (let offered = sideTrips(campaign); offered.length; offered = sideTrips(campaign)) for (const mission of offered) complete(campaign, mission);
    const never = MISSIONS.filter((mission) => mission.side && !mission.bar && !campaign.done.includes(mission.id)).map((mission) => mission.id);
    expect(never).toEqual([]);
  });

  it('gives the jobs’ flights the campaign as a Host has it when a side job comes up: a chain of side jobs followed down to the story job that offers its first', () => {
    const job = (id: string) => MISSIONS.find((mission) => mission.id === id)!;
    const story = (campaign: Campaign) => campaign.done.filter((id) => !job(id).side);
    const first = campaignFor(job('bounty:rheasilvia:1'));
    for (const tier of ['bounty:rheasilvia:2', 'bounty:rheasilvia:3']) {
      const campaign = campaignFor(job(tier));
      // the story only as far as the first tier's, the hull as it was then
      expect(story(campaign), tier).toEqual(story(first));
      expect(hullOf(campaign), tier).toEqual(hullOf(first));
    }
    expect(campaignFor(job('bounty:rheasilvia:3')).done).toEqual([...first.done, 'bounty:rheasilvia:1', 'bounty:rheasilvia:2']);
    // an echo after its side trip: the trip done, the story up to the job that offers the trip
    for (const [echo, trip] of [['mercuryEcho', 'terminatorRun'], ['venusEcho', 'cloudLine']]) {
      const campaign = campaignFor(job(echo));
      expect(campaign.done, echo).toEqual([...campaignFor(job(trip)).done, trip]);
    }
  });

  it('takes what the Host lost on the job off the pay before the yard takes its cut, never below nothing', () => {
    const campaign = freshCampaign();
    const mission = { ...MISSIONS[0], pay: 300 };
    // seven hits of the tourists at ☉ 10 each
    expect(complete(campaign, mission, 70)).toMatchObject({ kept: Math.round(230 * (1 - YARD_CUT)), cut: Math.round(230 * YARD_CUT) });
    campaign.done = [];
    expect(complete(campaign, mission, 500)).toMatchObject({ kept: 0, cut: 0 });
  });

  it('reads back what it keeps, and takes anything else for a fresh start', () => {
    const campaign = freshCampaign();
    campaign.step = 3;
    complete(campaign, MISSIONS[0]);
    campaign.step = 2;
    expect(campaignFrom(JSON.stringify(campaign))).toEqual(campaign);
    expect(campaignFrom(null)).toEqual(freshCampaign());
    expect(campaignFrom('{oops')).toEqual(freshCampaign());
    // a mission it does not know is passed over, a number out of reach held in it
    expect(campaignFrom(JSON.stringify({ done: ['later', MISSIONS[0].id], step: -4, coins: 'x', bond: 1e9, ratings: -3, parts: ['cutter', 'warp'], modules: ['radar', 'psychic'], choices: ['quietManSpared', 'mercy'] }))).toEqual({ ...freshCampaign(), done: [MISSIONS[0].id], bond: BOND_MAX, parts: ['cutter'], modules: ['radar'], choices: ['quietManSpared'] });
    // a medal only for a job done that has one
    const paying = MISSIONS.find((mission) => hasMedal(mission))!;
    const unpaid = MISSIONS.find((mission) => !hasMedal(mission))!;
    expect(campaignFrom(JSON.stringify({ done: [paying.id, unpaid.id], medals: [paying.id, unpaid.id, MISSIONS[MISSIONS.length - 1].id, 'later'] })).medals).toEqual([paying.id]);
    // the habits as kept, never more hits than shots nor more seconds up close than of fight
    expect(campaignFrom(JSON.stringify({ habits: { shots: 40, hits: 90, fight: 120.7, near: 500 } })).habits).toEqual({ shots: 40, hits: 40, fight: 120, near: 120 });
    expect(campaignFrom(JSON.stringify({ habits: 'all' })).habits).toEqual({ shots: 0, hits: 0, fight: 0, near: 0 });
    // black boxes and chips only of the places that hide them, each once, in the order found
    expect(campaignFrom(JSON.stringify({ tags: ['occator:1', 'boneyard:0', 'boneyard:3', 'atlantis:0', 7, 'occator:1'], chips: ['io', 'belt', 'io', null, 'boneyard'], opened: ['boneyard', 'belt', 'boneyard'] }))).toMatchObject({ tags: ['occator:1', 'boneyard:0'], chips: ['io', 'boneyard'], opened: ['boneyard'] });
    expect(campaignFrom(JSON.stringify({ tags: 'all', chips: {}, opened: 'all' }))).toMatchObject({ tags: [], chips: [], opened: [] });
    // what the job in hand came to, as kept with its step; a mission done starts the next one afresh
    expect(campaignFrom(JSON.stringify({ step: 2, run: { fine: 70, style: 25.4, gold: true } })).run).toEqual({ fine: 70, style: 25, gold: true });
    expect(campaignFrom(JSON.stringify({ run: { fine: -5, gold: 'yes' } })).run).toEqual({ fine: 0, style: 0, gold: false });
    const left = freshCampaign();
    left.run = { fine: 70, style: 25, gold: true };
    complete(left, MISSIONS[0]);
    expect(left.run).toEqual({ fine: 0, style: 0, gold: false });
  });

  it('keeps whether the Host has been to the Gullet, and opens it on the star map once Occator is reached, every time, never as a job', () => {
    const campaign = freshCampaign();
    expect(campaign.gullet).toBe(false);
    campaign.gullet = true;
    expect(campaignFrom(JSON.stringify(campaign)).gullet).toBe(true);
    // only a plain yes counts
    expect(campaignFrom(JSON.stringify({ gullet: 'yes' })).gullet).toBe(false);
    const story = MISSIONS.filter((mission) => !mission.side);
    campaign.done = story.slice(0, story.findIndex((mission) => mission.id === 'occator')).map((mission) => mission.id);
    expect(bars(campaign)).toEqual([]);
    complete(campaign, MISSIONS.find((mission) => mission.id === 'occator')!);
    expect(bars(campaign).map((mission) => mission.id)).toEqual(['gullet']);
    const gullet = bars(campaign)[0];
    // never the story's next mission, never a side trip, nothing to pay
    expect(nextMission(campaign)?.id).not.toBe('gullet');
    expect(sideTrips(campaign)).not.toContain(gullet);
    expect(gullet.pay).toBe(0);
    expect(gullet.ratings).toBeUndefined();
  });

  it('keeps the black boxes found and pays the families once a place’s are all found, less the yard’s cut while the debt is unpaid', () => {
    const campaign = freshCampaign();
    expect(takeTag(campaign, tagId('boneyard', 0))).toEqual({ complete: false, kept: 0, cut: 0 });
    // found once, it is found
    expect(takeTag(campaign, tagId('boneyard', 0))).toBeNull();
    expect(takeTag(campaign, 'boneyard:9')).toBeNull();
    // another place's does not complete this one's
    expect(takeTag(campaign, tagId('rheasilvia', 1))?.complete).toBe(false);
    expect(takeTag(campaign, tagId('boneyard', 2))?.complete).toBe(false);
    expect(takeTag(campaign, tagId('boneyard', 1))).toEqual({ complete: true, kept: FAMILIES_PAY * (1 - YARD_CUT), cut: FAMILIES_PAY * YARD_CUT });
    expect(campaign.coins).toBe(FAMILIES_PAY * (1 - YARD_CUT));
    expect(campaign.bond).toBe(BOND - FAMILIES_PAY * YARD_CUT);
    expect(campaign.tags).toHaveLength(4);
    // with the debt held, nobody takes a cut
    const held = { ...freshCampaign(), held: true };
    for (let k = 0; k < TAGS_PER_PLACE - 1; k++) takeTag(held, tagId('io', k));
    expect(takeTag(held, tagId('io', TAGS_PER_PLACE - 1))).toEqual({ complete: true, kept: FAMILIES_PAY, cut: 0 });
    // a chip is found once
    expect(takeChip(campaign, 'io')).toBe(true);
    expect(takeChip(campaign, 'io')).toBe(false);
    expect(campaignFrom(JSON.stringify(campaign))).toEqual(campaign);
  });

  it('pays a job’s medal once, for a clean run, less the yard’s cut while the debt is unpaid', () => {
    const campaign = freshCampaign();
    const job = MISSIONS.find((mission) => hasMedal(mission) && mission.pay >= 1000)!;
    const bonus = Math.round(job.pay * MEDAL_SHARE);
    // a clone lost: no medal
    expect(medal(campaign, job, false)).toBeNull();
    expect(campaign.medals).toEqual([]);
    // clean: the bonus, the yard's cut taken from it
    const coins = campaign.coins;
    const bond = campaign.bond;
    expect(medal(campaign, job, true)).toBe(bonus - Math.round(bonus * YARD_CUT));
    expect(campaign.coins - coins).toBe(bonus - Math.round(bonus * YARD_CUT));
    expect(bond - campaign.bond).toBe(Math.round(bonus * YARD_CUT));
    // once only
    expect(medal(campaign, job, true)).toBeNull();
    // once the benefactor holds the debt, nobody takes a cut
    const held = { ...freshCampaign(), held: true };
    expect(medal(held, job, true)).toBe(bonus);
    // a job that pays nothing, or a trial, has none
    for (const mission of MISSIONS.filter((m) => m.pay === 0 || m.trial)) expect(medal(freshCampaign(), mission, true)).toBeNull();
  });

  it('pays the ratings a job’s moments earned from style with its own, the first time, double on the broadcast', () => {
    const campaign = freshCampaign();
    const job = MISSIONS.find((mission) => mission.id === 'pilotEpisode')!;
    const other = MISSIONS.find((mission) => !mission.onAir)!;
    expect(styleRatings(5, job)).toBe(5 * STYLE_PER_RANK * ON_AIR);
    expect(styleRatings(5, other)).toBe(5 * STYLE_PER_RANK);
    expect(complete(campaign, job, 0, 50).ratings).toBe(ratingsOf(job, campaign) + 50);
    // flown again, nothing
    expect(complete(campaign, job, 0, 50).ratings).toBe(0);
  });

  it('pays a time trial’s gold once, for its gold time, and only a job with a gold time has one', () => {
    const campaign = { ...freshCampaign(), held: true };
    const trial = MISSIONS.find((mission) => goldOf(mission) !== null)!;
    expect(gold(campaign, trial, false)).toBeNull();
    expect(gold(campaign, trial, true)).toBe(Math.round(trial.pay * MEDAL_SHARE));
    expect(gold(campaign, trial, true)).toBeNull();
    expect(campaign.golds).toEqual([trial.id]);
    for (const mission of MISSIONS.filter((m) => goldOf(m) === null)) expect(gold(freshCampaign(), mission, true)).toBeNull();
    // every gold time lies within its trial's time limit
    expect(MISSIONS.filter((m) => goldOf(m) !== null && !m.courier).map((m) => m.id).sort()).toEqual(['geyserField', 'tigerStripes', 'valhallaSprint']);
    expect(MISSIONS.filter((m) => m.courier).every((m) => goldOf(m) !== null)).toBe(true);
    expect(campaignFrom(JSON.stringify({ done: [trial.id, MISSIONS[0].id], golds: [trial.id, MISSIONS[0].id] })).golds).toEqual([trial.id]);
  });

  it('lets Spare fight as the Host fought until Io: its aim by the hits, its daring by the time up close, fair either way', () => {
    // too little to tell: Spare's own skill
    expect(spareSkills({ shots: 10, hits: 10, fight: 600, near: 600 })).toEqual(evenSkills(SPARE_SKILL));
    expect(spareSkills({ shots: 400, hits: 100, fight: 20, near: 20 })).toEqual(evenSkills(SPARE_SKILL));
    // a Host landing one beam in three, up close half the time
    const middling = spareSkills({ shots: 300, hits: 100, fight: 600, near: 300 });
    expect(middling.aim).toBeCloseTo(0.75);
    expect(middling.daring).toBeCloseTo(0.6);
    expect(middling.reflexes).toBe(SPARE_SKILL);
    // a sharpshooter who keeps away, and a brawler who misses: within the fair bounds
    const sniper = spareSkills({ shots: 300, hits: 290, fight: 600, near: 0 });
    const brawler = spareSkills({ shots: 300, hits: 0, fight: 600, near: 600 });
    expect(sniper.aim).toBeLessThan(0.9);
    expect(sniper.daring).toBeGreaterThan(0.3);
    expect(brawler.aim).toBeGreaterThan(0.3);
    expect(brawler.daring).toBeLessThan(0.9);
    expect(sniper.aim).toBeGreaterThan(brawler.aim);
    expect(brawler.daring).toBeGreaterThan(sniper.daring);
  });

  it('counts a mission’s ratings once and in full, and names the rank they raise the Host to', () => {
    const campaign = freshCampaign();
    expect(rankOf(campaign.ratings)).toBe('Unrated');
    const ranks: string[] = [];
    for (const mission of MISSIONS) {
      const done = complete(campaign, mission);
      expect(done.ratings).toBe(ratingsOf(mission, campaign));
      if (done.rank) ranks.push(done.rank);
    }
    // chapter 1 lifts the Host into the background of the feeds, chapter 2 onto the local ones, chapter 4 onto the regional ones, Hollow Jack's bounty to a sponsor's notice, chapter 10 into prime time, the Ring Trials to a Contender
    expect(campaign.ratings).toBe(MISSIONS.reduce((sum, mission) => sum + ratingsOf(mission, campaign), 0));
    expect(ranks).toEqual(['Background', 'Local Feed', 'Regional Feed', 'Sponsored', 'Prime Time', 'Contender']);
    expect(complete(campaign, MISSIONS[1]).ratings).toBe(0);
    expect(RANKS.map((rank) => rank.from)).toEqual([...RANKS.map((rank) => rank.from)].sort((a, b) => a - b));
    expect(rankOf(49)).toBe('Unrated');
    expect(rankOf(12000)).toBe('Contender');
  });

  it('has Nicole start as a salvaged unit: none of her modules installed, none by the missions before chapter 3, targeting with its laser for the Ore Barge, the racing line for the Stickney Grand, the radar for Pilot Episode, the threat warnings for Dose, her own voice before Spare hails and the wells at the Ninth', () => {
    const campaign = freshCampaign();
    expect(campaign.modules).toEqual([]);
    for (const mission of MISSIONS) {
      if (mission.id === 'oreBarge') expect(campaign.modules).toEqual([]);
      if (mission.id === 'stickneyGrand') expect(campaign.modules).toEqual(['targeting']);
      if (mission.id === 'pilotEpisode') expect(campaign.modules).toEqual(['targeting', 'racingLine']);
      if (mission.id === 'dose') expect(campaign.modules).toEqual(['targeting', 'racingLine', 'radar']);
      if (mission.id === 'helloHost') expect(campaign.modules).toEqual(['targeting', 'racingLine', 'radar', 'threat']);
      if (mission.id === 'theDrain') expect(campaign.modules).not.toContain('wells');
      // each fitted as its job begins, there to be used in it
      outfitFor(campaign, mission);
      if (mission.id === 'stickneyGrand') expect(campaign.modules).toContain('racingLine');
      if (mission.id === 'theDrain') expect(campaign.modules).toContain('wells');
      complete(campaign, mission);
    }
    expect(campaign.modules).toEqual(['targeting', 'racingLine', 'radar', 'threat', 'voice', 'wells']);
    expect(campaignFrom(JSON.stringify({ done: [] })).modules).toEqual([]);
  });

  it('grinds the depot’s grey off in Scout Two: the old livery shows on the hull from then on', () => {
    const campaign = freshCampaign();
    expect(hullOf(campaign).stripped).toBe(false);
    complete(campaign, MISSIONS.find((mission) => mission.id === 'scoutTwo')!);
    expect(hullOf(campaign).stripped).toBe(true);
    expect(campaignFrom(JSON.stringify({ parts: ['stripped'] })).parts).toEqual(['stripped']);
  });

  it('overhauls the drive for the Stickney Grand: a stock ship’s push, paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 1000, bond: 20000 };
    expect(hullOf(campaign).drive).toBe(SCRAP_DRIVE);
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'stickneyGrand')!);
    expect(hullOf(campaign).drive).toBe(STOCK.drive);
    expect([campaign.coins, campaign.bond]).toEqual([0, 20000 + OVERHAUL_PRICE - 1000]);
  });

  it('takes no cut once Debt Day has the benefactor hold the debt: its own pay and every one after kept in full, the debt as it stands', () => {
    const campaign = { ...freshCampaign(), bond: 20000 };
    const debtDay = MISSIONS.find((mission) => mission.id === 'debtDay')!;
    const paid = complete(campaign, debtDay);
    expect(campaign.held).toBe(true);
    expect([paid.kept, paid.cut, campaign.bond]).toEqual([debtDay.pay, 0, 20000]);
    const later = complete(campaign, MISSIONS.find((mission) => mission.id === 'stickneyGrand')!);
    expect(later.cut).toBe(0);
  });

  it('starts with a bare left flank and closes it with armor panels for Pilot Episode, paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 500, bond: 20000 };
    expect(hullOf(campaign).bareFlank).toBe(true);
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'pilotEpisode')!);
    expect(hullOf(campaign).bareFlank).toBe(false);
    expect([campaign.coins, campaign.bond]).toEqual([0, 20000 + PANELS_PRICE - 500]);
  });

  it('fits Radiators I for Dose: the radiators a step up, the missing fin still short of a stock ship, paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 400, bond: 20000 };
    const before = hullOf(campaign).cooling;
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'dose')!);
    expect(hullOf(campaign).cooling).toBeCloseTo(before + RADIATOR_STEP, 10);
    expect(hullOf(campaign).cooling).toBeLessThan(1);
    expect([campaign.coins, campaign.bond]).toEqual([0, 20000 + RADIATORS_PRICE - 400]);
  });

  it('pays the Quiet Man’s full ratings for him shot down, fewer for him let go, and keeps the choice', () => {
    const quiet = MISSIONS.find((mission) => mission.id === 'quietMan')!;
    const shot = freshCampaign();
    expect(complete(shot, quiet).ratings).toBe(250);
    const spared = { ...freshCampaign(), choices: ['quietManSpared' as const] };
    expect(complete(spared, quiet).ratings).toBe(100);
    expect(campaignFrom(JSON.stringify(spared)).choices).toEqual(['quietManSpared']);
  });

  it('fits a torpedo tube at Io, one torpedo a clone, and Main Drive I, the drive a step past stock, both for Blackout, each paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 500, bond: 20000, parts: ['drive' as const] };
    expect(hullOf(campaign).torpedoes).toBe(-TORPEDOES);
    const blackout = MISSIONS.find((mission) => mission.id === 'blackout')!;
    outfitFor(campaign, blackout);
    expect(STOCK.torpedoes + TORPEDOES + hullOf(campaign).torpedoes).toBe(1);
    expect(hullOf(campaign).drive).toBeCloseTo(STOCK.drive + DRIVE_STEP, 10);
    expect([campaign.coins, campaign.bond]).toEqual([0, 20000 + TUBE_PRICE - 500 + DRIVE_ONE_PRICE]);
    // fitted once, paid once, however often the job begins
    outfitFor(campaign, blackout);
    expect(campaign.bond).toBe(20000 + TUBE_PRICE - 500 + DRIVE_ONE_PRICE);
  });

  it('keeps the Host’s choice of Nicole’s voice, clean unless chosen otherwise, and reads anything but true as clean', () => {
    expect(freshCampaign().crackle).toBe(false);
    expect(campaignFrom(JSON.stringify({ crackle: true })).crackle).toBe(true);
    expect(campaignFrom(JSON.stringify({ crackle: 'yes' })).crackle).toBe(false);
  });

  it('gives Nicole her own voice back at Enceladus, for nothing, with Plating II: the module free, the plating every hit two steps of the hangar less, paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['plating' as const] };
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'helloHost')!);
    expect(campaign.modules).toContain('voice');
    expect(hullOf(campaign).damage).toBeCloseTo(STOCK.damage - 2 * PLATING_STEP, 10);
    expect(campaign.bond).toBe(20000 + PLATING_TWO_PRICE);
  });

  it('passes a trial of the Ring Trials by its mode: a place on the podium, the side leading, the battleship down', () => {
    const outcome = { place: 3, sideLeads: false, battleshipDown: false };
    expect(trialPassed({ mode: 'race', arena: 'rings', podium: 3 }, outcome)).toBe(true);
    expect(trialPassed({ mode: 'deathmatch', arena: 'rings', podium: 2 }, outcome)).toBe(false);
    expect(trialPassed({ mode: 'flag', arena: 'rings', podium: 1 }, outcome)).toBe(false);
    expect(trialPassed({ mode: 'flag', arena: 'rings', podium: 1 }, { ...outcome, sideLeads: true })).toBe(true);
    expect(trialPassed({ mode: 'fleet', arena: 'rings', podium: 1 }, { ...outcome, battleshipDown: true })).toBe(true);
    expect(MISSIONS.filter((mission) => mission.trial).map((mission) => mission.trial!.mode)).toEqual(['race', 'race', 'deathmatch', 'flag', 'fleet', 'deathmatch']);
  });

  it('fits the overdrive for the Sweep and Thrusters II for the Geyser Field, Thrusters III for the Heart Run: the Loose’s hack, and the thrusters two and three steps past stock, each paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['thrusters' as const, 'thrustersOne' as const] };
    expect(hullOf(campaign).overdrive).toBe(false);
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'theSweep')!);
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'geyserField')!);
    expect(hullOf(campaign).overdrive).toBe(true);
    expect(hullOf(campaign).thrusters).toBeCloseTo(STOCK.thrusters + 2 * THRUSTER_STEP, 10);
    expect(campaign.bond).toBe(20000 + OVERDRIVE_PRICE + THRUSTERS_TWO_PRICE);
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'heartRun')!);
    expect(hullOf(campaign).thrusters).toBeCloseTo(STOCK.thrusters + 3 * THRUSTER_STEP, 10);
    expect(campaign.bond).toBe(20000 + OVERDRIVE_PRICE + THRUSTERS_TWO_PRICE + THRUSTERS_THREE_PRICE);
  });

  it('fits Main Drive III and Radiators III off the Ladder for Granary: each the hangar’s third step, each paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['drive' as const, 'driveOne' as const, 'driveTwo' as const, 'radiators' as const, 'radiatorsTwo' as const] };
    const before = hullOf(campaign).cooling;
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'granary')!);
    expect(hullOf(campaign).drive).toBeCloseTo(STOCK.drive + 3 * DRIVE_STEP, 10);
    expect(hullOf(campaign).cooling).toBeCloseTo(before + RADIATOR_STEP, 10);
    expect(campaign.bond).toBe(20000 + 2 * DRIVE_THREE_PRICE);
  });

  it('fits Torpedo tubes II and III from Granary for the Drain: four torpedoes a clone, every tube there is, each paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['tube' as const, 'secondTube' as const, 'tubesOne' as const] };
    expect(STOCK.torpedoes + TORPEDOES + hullOf(campaign).torpedoes).toBe(3);
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'theDrain')!);
    expect(STOCK.torpedoes + TORPEDOES + hullOf(campaign).torpedoes).toBe(4);
    expect(campaign.bond).toBe(20000 + TUBES_TWO_PRICE + TUBES_THREE_PRICE);
  });

  it('fits Plating III from Pluto for Haumea’s Ring: every hit hurts three of the hangar’s steps less, paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['plating' as const, 'platingTwo' as const] };
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'haumeaRing')!);
    expect(hullOf(campaign).damage).toBeCloseTo(STOCK.damage - 3 * PLATING_STEP, 10);
    expect(campaign.bond).toBe(20000 + PLATING_THREE_PRICE);
  });

  it('fits Main Drive II and Radiators II at Iapetus for the last of the Tallymen: each the hangar’s second step, each paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['drive' as const, 'driveOne' as const, 'radiators' as const] };
    const before = hullOf(campaign).cooling;
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'lastTallymen')!);
    expect(hullOf(campaign).drive).toBeCloseTo(STOCK.drive + 2 * DRIVE_STEP, 10);
    expect(hullOf(campaign).cooling).toBeCloseTo(before + RADIATOR_STEP, 10);
    expect(campaign.bond).toBe(20000 + 2 * DRIVE_TWO_PRICE);
  });

  it('fits the second tube and Thrusters I from Titan for the Plume Yacht: two torpedoes, a stock ship’s, and the thrusters a step past stock, each paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 0, bond: 20000, parts: ['tube' as const, 'thrusters' as const] };
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'plumeYacht')!);
    expect(STOCK.torpedoes + TORPEDOES + hullOf(campaign).torpedoes).toBe(2);
    expect(hullOf(campaign).thrusters).toBeCloseTo(STOCK.thrusters + THRUSTER_STEP, 10);
    expect(campaign.bond).toBe(20000 + SECOND_TUBE_PRICE + THRUSTERS_ONE_PRICE);
  });

  it('fits Plating I from Europa for the Flux Tube Race: every hit hurting a step less, paid as the laser is', () => {
    const campaign = { ...freshCampaign(), coins: 400, bond: 20000 };
    const before = hullOf(campaign).damage;
    outfitFor(campaign, MISSIONS.find((mission) => mission.id === 'fluxTubeRace')!);
    expect(hullOf(campaign).damage).toBeCloseTo(before - PLATING_STEP, 10);
    expect([campaign.coins, campaign.bond]).toEqual([0, 20000 + PLATING_PRICE - 400]);
  });

  it('fits the military laser from Occator’s market for the Ore Barge: paid from the wallet as far as it holds, the rest on the debt, the Games\' own laser in place of the cutter', () => {
    const campaign = { ...freshCampaign(), coins: 2500, bond: 20000, parts: ['cutter' as const] };
    const barge = MISSIONS.find((mission) => mission.id === 'oreBarge')!;
    outfitFor(campaign, barge);
    expect([campaign.coins, campaign.bond]).toEqual([0, 20000 + LASER_PRICE - 2500]);
    const hull = hullOf(campaign);
    expect([hull.laser, hull.laserReach, hull.laserHeat]).toEqual([true, 1, 1]);
    const rich = { ...freshCampaign(), coins: 9000, parts: [] };
    outfitFor(rich, barge);
    expect([rich.coins, rich.bond]).toEqual([9000 - LASER_PRICE, BOND]);
  });

  it('starts on the scrap hull: a weak drive and thrusters, no laser, torpedoes, overdrive or dodge', () => {
    const hull = hullOf(freshCampaign());
    expect(hull.drive).toBe(SCRAP_DRIVE);
    expect(hull.thrusters).toBe(SCRAP_THRUSTERS);
    expect(TORPEDOES + hull.torpedoes).toBe(0);
    expect([hull.laser, hull.overdrive, hull.dodge, hull.hook, hull.nanobots, hull.selfDestruct]).toEqual([false, false, false, false, false, false]);
    // one fin of two: a quarter less radiator, and no course to hold in air
    expect(hull.fins).toBe(1);
    expect(hull.cooling).toBe(1 - FIN_RADIATOR);
  });

  it('has Colateral Cola weld the left fin on after Swing Shift’s sponsor night, free: two fins and their radiators for the Qualifying Heat, before every race in thick air', () => {
    const campaign = freshCampaign();
    const coins = campaign.coins;
    const heat = MISSIONS.findIndex((mission) => mission.id === 'qualifyingHeat');
    outfitFor(campaign, MISSIONS[heat]);
    expect(campaign.parts).toEqual(['fin']);
    expect(campaign.coins).toBe(coins);
    const hull = hullOf(campaign);
    expect([hull.fins, hull.cooling]).toEqual([2, 1]);
    // Crisp signs the Host in Swing Shift; the Circuit's other race in Titan's haze comes after the heat, and the Cloud Line under Venus's clouds waits on Swing Shift
    expect(MISSIONS.findIndex((mission) => mission.id === 'swingShift')).toBeLessThan(heat);
    expect(MISSIONS.findIndex((mission) => mission.id === 'circuitFinal')).toBeGreaterThan(heat);
    expect(MISSIONS.find((mission) => mission.id === 'cloudLine')!.side).toBe('swingShift');
  });

  it('fits the mining cutter on the debt for the Docking Lane, the job that first shoots: a laser of short reach that runs hot', () => {
    const campaign = freshCampaign();
    const lane = MISSIONS.find((mission) => mission.id === 'dockingLane')!;
    expect(MISSIONS.findIndex((mission) => mission.id === 'firstCut')).toBeLessThan(MISSIONS.indexOf(lane));
    outfitFor(campaign, lane);
    expect(campaign.parts).toEqual(['cutter']);
    expect(campaign.bond).toBe(BOND + CUTTER_PRICE);
    const hull = hullOf(campaign);
    expect([hull.laser, hull.laserReach, hull.laserHeat]).toEqual([true, CUTTER_REACH, CUTTER_HEAT]);
    // begun again, fitted once
    outfitFor(campaign, lane);
    expect(campaign.bond).toBe(BOND + CUTTER_PRICE);
  });

  it('has Pim weld the thrusters up when the hull is docked, free, the debt untouched, and her welds show', () => {
    const campaign = freshCampaign();
    expect(hullOf(campaign).patched).toBe(false);
    complete(campaign, MISSIONS.find((mission) => mission.id === 'coldBoot')!);
    expect(hullOf(campaign).patched).toBe(true);
    expect(campaign.parts).toEqual(['patch']);
    expect(campaign.bond).toBe(BOND);
    expect(hullOf(campaign).thrusters).toBe(PATCHED_THRUSTERS);
  });

  it('gives every mission a name and drills to fly, a trial at least its briefing before its round', () => {
    for (const mission of MISSIONS) {
      expect(mission.name).not.toBe('');
      // a trial at least its briefing; every other job's drill briefs itself in flight (see Drill.flying)
      expect(mission.drills.length).toBeGreaterThan(0);
      for (const drill of mission.drills) expect(drill.line).not.toBe('');
    }
  });
});

describe('the first ten minutes', () => {
  it('flies the prologue at once from the menu while it is not done, the star map after it', () => {
    const campaign = freshCampaign();
    expect(startsAtOnce(campaign)).toBe(true);
    complete(campaign, MISSIONS.find((mission) => mission.id === PROLOGUE)!);
    expect(startsAtOnce(campaign)).toBe(false);
  });

  it('offers the print’s choice only once a clone was lost', () => {
    const campaign = freshCampaign();
    expect(clonesLost(campaign)).toBe(false);
    campaign.scars.stone = 1;
    expect(clonesLost(campaign)).toBe(true);
  });

  it('keeps a job’s pay owed when its fine took all of it, and pays it once on a flight again', () => {
    const campaign = freshCampaign();
    const live = MISSIONS.find((mission) => mission.id === 'liveTarget')!;
    complete(campaign, live, live.pay);
    expect(campaign.owed).toEqual(['liveTarget']);
    // the state read back keeps it, for a job done only
    expect(campaignFrom(JSON.stringify(campaign)).owed).toEqual(['liveTarget']);
    expect(campaignFrom(JSON.stringify({ ...campaign, done: [] })).owed).toEqual([]);
    // flown again for nothing again: still owed
    expect(flownAgain(campaign, live, live.pay)).toMatchObject({ kept: 0, cut: 0 });
    expect(campaign.owed).toEqual(['liveTarget']);
    // flown again with something earned: paid, less the yard's cut, and settled
    const paid = flownAgain(campaign, live, 100);
    expect(paid.kept + paid.cut).toBe(live.pay - 100);
    expect(paid.cut).toBe(Math.round((live.pay - 100) * YARD_CUT));
    expect(campaign.owed).toEqual([]);
    expect(flownAgain(campaign, live, 0)).toMatchObject({ kept: 0, cut: 0 });
  });

  it('gives every story job a goal on the board, a line of some eight to fourteen words', () => {
    const story = MISSIONS.filter((mission) => !mission.side && !mission.bar && !mission.pit && !mission.open);
    for (const mission of story) {
      expect(mission.goal, mission.id).toBeTruthy();
      const words = mission.goal!.split(/\s+/).length;
      expect(words, `${mission.id}: ${mission.goal}`).toBeGreaterThanOrEqual(7);
      expect(words, `${mission.id}: ${mission.goal}`).toBeLessThanOrEqual(14);
    }
    // side jobs have none: the board writes their own lines for them
    for (const mission of MISSIONS.filter((mission) => mission.side)) expect(!!mission.goal, mission.id).toBe(!!mission.errand);
  });
});
