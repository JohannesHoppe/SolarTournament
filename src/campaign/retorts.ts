import { msg } from '../i18n/i18n';
import { CAMPAIGN, CRISP, HEDDA, KESH, PERIHELION, PIM, PRESIDENT, QUILL, RASK, SAW, SPARE, TALLY, VEY } from '../music/lines';
import { charge } from './bill';
import type { Campaign } from './campaign';
import type { Line, Script } from './talks';
import { satisfy } from './wants';

/**
 * The Host's big mouth, the player's to use or not (docs/campaign/STORY.md, "The Host's
 * character"): between the jobs of the story somebody says something, and there are three ways to
 * take it, always in this order: the decent answer, his own, and none at all. None of the three is
 * the right one everywhere. His own may cost him (coins, a blanket, the heating in his seat), or
 * be the very thing somebody has waited years to hear; and whoever wants to know how far it goes may
 * push it once more. Nothing tells beforehand which it will be. Each talk ends within two
 * answers, and the first answer always leads out.
 */

/** What Ma Tally puts on the debt for each of the Host's farewells (Solar Coins): a third of what Repo Men pays. */
const LIP_BILL = 500;
/** The Ministry's fine for a joke about its wall, and what Crisp keeps for one about his cola (Solar Coins): felt, never more than two thirds of the job's pay for both. */
const WALL_BILL = 300;
const COLA_BILL = 200;
/** The President's fine for a word nobody asked for (Solar Coins): out of the wallet, the debt being settled by then; and what somebody gives a Host who keeps his mouth shut. */
const FRESHER_BILL = 1000;
const SILENCE_TIP = 500;
/** What Crisp pays the first man who tells him the truth about his cola, on top of the fine he hands back (Solar Coins). */
const HONESTY_FEE = 400;

const bill = (coins: number) => (campaign: Campaign) => charge(campaign, coins);
const pay = (coins: number) => (campaign: Campaign) => {
  campaign.coins += coins;
};
/** A bill struck off again, where it went. */
const strike = (coins: number) => (campaign: Campaign) => {
  if (campaign.bond > 0) campaign.bond = Math.max(0, campaign.bond - coins);
  else campaign.coins += coins;
};
/** Canapés and champagne, for a man who lives on paste. */
const fed = (campaign: Campaign) => satisfy(campaign.wants, 'food');
/** The third way: nothing said, whatever that brings. */
const mum = (says: string[], more: Pick<Line<never>, 'thinks' | 'keeps'> = {}): Line<never> => ({ text: msg('Say nothing.'), says, to: 'over', ...more });

/** Canister Sweep: Rask counts his canisters. */
const blanket: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.canisterSweepDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Four canisters, Rask. As ordered.'), says: [RASK.count], to: 'over' },
      { text: msg('Your cellar smells like your armpits, Rask.'), says: [RASK.blanket], to: 'more' },
      mum([RASK.noComplaints]),
    ],
    more: [
      { text: msg('All right, sorry. It smells lovely.'), says: [RASK.tooLate], to: 'over', thinks: msg('It was a good blanket. It only had one hole.') },
      { text: msg('Give nine your perfume while you’re at it.'), says: [RASK.pillow], to: 'over', thinks: msg('I had a pillow?') },
      mum([], { thinks: msg('It was a good blanket. It only had one hole.') }),
    ],
  },
};

/** Saw Brothers: the last of the three, on his way out. */
const benno: Script<'open'> = {
  start: 'open',
  opening: [SAW.lost],
  morning: [],
  lines: {
    open: [
      { text: msg('Go home, boys. Nobody else gets hurt today.'), says: [SAW.nice], to: 'over' },
      { text: msg('Three brothers, and not one brain between you!'), says: [SAW.brain], to: 'over' },
      mum([SAW.worse]),
    ],
  },
};

/** Repo Men: Ma Tally, her cable cut. */
const instalments: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.repoMenDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Can we talk about instalments, Ma?'), says: [TALLY.instalments], to: 'over', keeps: bill(100) },
      { text: msg('Kiss my exhaust, Ma.'), says: [TALLY.noted], to: 'more', keeps: bill(LIP_BILL) },
      mum([TALLY.silenceFree]),
    ],
    more: [
      { text: msg('Sorry. That slipped out.'), says: [TALLY.apology], to: 'over', keeps: bill(50) },
      { text: msg('And when you’re done, the other nozzle.'), says: [TALLY.laughed], to: 'over', keeps: strike(LIP_BILL) },
      mum([], { thinks: msg('500 ☉ for four words. I should learn to shut up. I won’t.') }),
    ],
  },
};

/** Wall Run: the President’s wall, which listens. */
const wallJoke: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.wallRunDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Forty people. Not bad for one night.'), says: [CAMPAIGN.wallWave], to: 'over' },
      { text: msg('Nice wall. Has nobody told him you can just fly round it?'), says: [CAMPAIGN.wallFine], to: 'more', keeps: bill(WALL_BILL) },
      mum([CAMPAIGN.wallQuiet]),
    ],
    more: [
      { text: msg('Hey, wall! That was a joke!'), says: [CAMPAIGN.wallSorry], to: 'over' },
      { text: msg('It’s ugly, too. And it’s crooked.'), says: [CAMPAIGN.wallAgain], to: 'over', keeps: bill(WALL_BILL) },
      mum([]),
    ],
  },
};

/** Stickney Grand: Perihelion, who meant to lap the Host. */
const politeLap: Script<'open'> = {
  start: 'open',
  opening: [CAMPAIGN.stickneyGrandDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Good race, Perihelion.'), says: [PERIHELION.goodRace], to: 'over' },
      { text: msg('Hey, Perihelion! Weren’t you going to lap me?'), says: [PERIHELION.debris], to: 'over' },
      mum([PERIHELION.speechless]),
    ],
  },
};

/** Pilot Episode: Pim’s new plates have held. */
const weld: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.pilotEpisodeDone],
  morning: [],
  lines: {
    open: [
      { text: msg('That’s a good weld, Pim.'), says: [PIM.goodWeld], to: 'over' },
      { text: msg('Pim, were you drunk when you welded that?'), says: [PIM.seatHeater], to: 'more' },
      mum([PIM.crooked]),
    ],
    more: [
      { text: msg('All right! It’s a beautiful weld!'), says: [PIM.heaterBack], to: 'over' },
      { text: msg('A rat with a lighter welds better.'), says: [PIM.cushion], to: 'over', thinks: msg('My arse is freezing. It’s a good weld, too.') },
      mum([], { thinks: msg('My arse is freezing. It’s a good weld, too.') }),
    ],
  },
};

/** Valhalla Sprint: the show has cut Nicole’s talk out of the recording, and asked for it. */
const oneMinute: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.valhallaSprintDone],
  morning: [],
  lines: {
    open: [
      { text: msg('I like it when you talk, Nicole.'), says: [CAMPAIGN.likeTalk], to: 'over' },
      { text: msg('Nicole, can you shut up for one minute?'), says: [CAMPAIGN.minute], to: 'more', thinks: msg('She’s really doing it. God, it’s quiet in here.') },
      mum([], { thinks: msg('What does the Ministry want with her voice?') }),
    ],
    more: [
      { text: msg('Nicole? I didn’t mean it.'), says: [CAMPAIGN.minuteOver], to: 'over' },
      { text: msg('Can you do that all day?'), says: [CAMPAIGN.fortyLeft], to: 'over' },
      mum([CAMPAIGN.minuteOver]),
    ],
  },
};

/** Sponsor Night: Bellamy Crisp in the galley, a can in his hand. */
const brakeFluid: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CRISP.hello],
  morning: [],
  lines: {
    open: [
      { text: msg('An honor, Mister Crisp.'), says: [CRISP.honor], to: 'over' },
      { text: msg('Taste the win? It tastes like brake fluid.'), says: [CRISP.brakeFluid], to: 'more', keeps: bill(COLA_BILL) },
      mum([CRISP.speechless]),
    ],
    more: [
      { text: msg('It grows on you.'), says: [CRISP.grows], to: 'over' },
      { text: msg('Old brake fluid.'), says: [CRISP.fourHundred], to: 'over', keeps: pay(COLA_BILL + HONESTY_FEE) },
      mum([]),
    ],
  },
};

/** Office Hours: the Commissioner, whom the Host likes on sight; there is no rude answer here, only a clumsy one. */
const ninth: Script<'open'> = {
  start: 'open',
  opening: [QUILL.body],
  morning: [],
  lines: {
    open: [
      { text: msg('I haven’t seen the seventh. The ninth is doing fine.'), says: [QUILL.fine], to: 'over', thinks: msg('Behave. Just this once, behave.') },
      { text: msg('And what do you do with the old ones?'), says: [QUILL.oldOnes], to: 'over' },
      mum([QUILL.staring]),
    ],
  },
};

/** The invitation to a trial nobody had mentioned. */
const fifthTrial: Script<'open'> = {
  start: 'open',
  opening: [QUILL.invitation],
  morning: [],
  lines: {
    open: [
      { text: msg('Thank you, Commissioner.'), says: [QUILL.manners], to: 'over' },
      { text: msg('Another trial? You said four!'), says: [QUILL.afterFour], to: 'over' },
      mum([QUILL.silentYes]),
    ],
  },
};

/** Geyser Field: Admiral Vey and his medal. Nobody is left in him to be insulted. */
const medal: Script<'open'> = {
  start: 'open',
  opening: [VEY.medal],
  morning: [],
  lines: {
    open: [
      { text: msg('Thank you, Admiral. That’s all I needed.'), says: [VEY.thanked], to: 'over' },
      { text: msg('Shove your medal, you old butcher.'), says: [VEY.dismissed], to: 'over', thinks: msg('He didn’t even hear it. That’s worse.') },
      mum([VEY.atEase]),
    ],
  },
};

/** The Parade: the President. The one place where the board asks the Host to keep his mouth shut, and pays for it. */
const neverBetter: Script<'open' | 'more'> = {
  start: 'open',
  opening: [PRESIDENT.ship],
  morning: [],
  lines: {
    open: [
      { text: msg('Thank you, Mister President.'), says: [PRESIDENT.thanksMe], to: 'over' },
      { text: msg('Never been better? I’ve seen fresher corpses.'), says: [PRESIDENT.fresher], to: 'more', keeps: bill(FRESHER_BILL) },
      mum([PRESIDENT.smart], { keeps: pay(SILENCE_TIP) }),
    ],
    more: [
      { text: msg('I said you look fresh.'), says: [PRESIDENT.fresh], to: 'over' },
      { text: msg('And they smelled better.'), says: [PRESIDENT.another], to: 'over', keeps: bill(FRESHER_BILL) },
      mum([]),
    ],
  },
};

/** Rask’s office: the plant on the crate, dead for years. */
const plant: Script<'open' | 'more'> = {
  start: 'open',
  opening: [RASK.dockingLaneDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Thanks, Rask.'), says: [RASK.payMe], to: 'over' },
      { text: msg('Your plant looks like shit. Ever watered it?'), says: [RASK.plant], to: 'more' },
      mum([]),
    ],
    more: [
      { text: msg('Water would do. The wet stuff.'), says: [RASK.water], to: 'over' },
      { text: msg('Did it die of the smell?'), says: [RASK.plantName], to: 'over' },
      mum([]),
    ],
  },
};

/** Claim Survey: what the Host thinks of the ship, and who feels meant. */
const tin: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.claimSurveyDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Nice flying, us two.'), says: [CAMPAIGN.steered], to: 'over' },
      { text: msg('What a piece of junk this is.'), says: [CAMPAIGN.notMe], to: 'more' },
      mum([]),
    ],
    more: [
      { text: msg('Not you. The tin around you.'), says: [CAMPAIGN.tinSays], to: 'over' },
      { text: msg('If the boot fits.'), says: [CAMPAIGN.ownBrakes], to: 'over' },
      mum([CAMPAIGN.longSilence]),
    ],
  },
};

/** Groove Shoot: what the seat smells of. */
const lastOne: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.grooveShootDone],
  morning: [],
  lines: {
    open: [
      { text: msg('You’re famous now, Nicole.'), says: [CAMPAIGN.washHull], to: 'over' },
      { text: msg('The seat pinches, and it stinks of the last one in here.'), says: [CAMPAIGN.lastWasYou], to: 'more' },
      mum([]),
    ],
    more: [
      { text: msg('Then he should have washed.'), says: [CAMPAIGN.noTime], to: 'over' },
      { text: msg('It’s a flying dustbin.'), says: [CAMPAIGN.dustbin], to: 'over' },
      mum([]),
    ],
  },
};

/** Sponsor Night: the first breath of Patience’s galley. */
const airing: Script<'open' | 'more'> = {
  start: 'open',
  opening: [HEDDA.guest],
  morning: [],
  lines: {
    open: [
      { text: msg('Cozy, your place.'), says: [HEDDA.kitchen], to: 'over' },
      { text: msg('God, it stinks in here. Somebody should air the place.'), says: [HEDDA.whichWindow], to: 'more' },
      mum([HEDDA.yourNose]),
    ],
    more: [
      { text: msg('Ever heard of air filters?'), says: [HEDDA.filters], to: 'over' },
      { text: msg('The hatch would do.'), says: [HEDDA.youFirst], to: 'over' },
      mum([], { thinks: msg('It’s the socks. It has to be the socks.') }),
    ],
  },
};

/** The Parade’s end: the Host awake on the Ministry’s ship, and it is clean there. */
const cleanSheets: Script<'open' | 'more'> = {
  start: 'open',
  opening: [PIM.ugly],
  morning: [],
  lines: {
    open: [
      { text: msg('Hey, Pim. Good to see you.'), says: [PIM.noCrying], to: 'over' },
      { text: msg('It’s nice here! The last place was a dump, and it stank.'), says: [PIM.youStank], to: 'more' },
      mum([PIM.ownMouth]),
    ],
    more: [
      { text: msg('Smell that! Soap!'), says: [PIM.washDay], to: 'over' },
      { text: msg('I’m never lying on that mattress again.'), says: [PIM.nextOne], to: 'over' },
      mum([]),
    ],
  },
};

/** The Parade: the Host’s first steps into the Ballroom, and he is impressed in spite of himself. */
const canapes: Script<'open' | 'more'> = {
  start: 'open',
  opening: [QUILL.ballroom],
  morning: [],
  lines: {
    open: [
      { text: msg('It’s beautiful, Commissioner.'), says: [QUILL.carpet], to: 'over' },
      { text: msg('Wow. Are there salmon canapés? Bet there are. But first, champagne.'), says: [QUILL.canapes], to: 'more', keeps: fed },
      mum([], { thinks: msg('My boots are leaving marks on the marble.') }),
    ],
    more: [
      { text: msg('Two? I’ll take the tray.'), says: [QUILL.tray], to: 'over' },
      { text: msg('These go in my pocket. For Pim.'), says: [QUILL.sawNothing], to: 'over' },
      mum([], { thinks: msg('One glass here costs more than my old blanket. Tastes better, too.') }),
    ],
  },
};

/** Ore Barge: Rask has just sold the Host’s debt over the comm. */
const sofa: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CAMPAIGN.oreBargeDone],
  morning: [],
  lines: {
    open: [
      { text: msg('We did well, Nicole.'), says: [CAMPAIGN.wellDone], to: 'over' },
      { text: msg('Rask sold me. Like an old sofa.'), says: [CAMPAIGN.sofa], to: 'more' },
      mum([], { thinks: msg('Shoot Rask. I hadn’t even thought of that. Damn, that would have been good.') }),
    ],
    more: [
      { text: msg('What does he get for you?'), says: [CAMPAIGN.soldTwice], to: 'over' },
      { text: msg('I’m in better condition than any sofa.'), says: [CAMPAIGN.goodCondition], to: 'over' },
      mum([]),
    ],
  },
};

/** Flux Tube Race: Perihelion has looked at the Host for a whole lap. */
const stare: Script<'open'> = {
  start: 'open',
  opening: [CAMPAIGN.fluxTubeRaceDone],
  morning: [],
  lines: {
    open: [
      { text: msg('What’s his problem?'), says: [CAMPAIGN.notUsed], to: 'over' },
      { text: msg('Hey, Perihelion! Take a picture!'), says: [PERIHELION.photo], to: 'over' },
      mum([]),
    ],
  },
};

/** Qualifying Heat: the Host’s name on a can of Colateral Cola. */
const onACan: Script<'open'> = {
  start: 'open',
  opening: [CAMPAIGN.qualifyingHeatDone],
  morning: [],
  lines: {
    open: [
      { text: msg('Do we get one for free?'), says: [CAMPAIGN.fourCoins], to: 'over' },
      { text: msg('Great. My name on a can of piss.'), says: [CAMPAIGN.specialEdition], to: 'over' },
      mum([]),
    ],
  },
};

/** Plume Yacht: Crisp, who has just been shot at in earnest. */
const clown: Script<'open' | 'more'> = {
  start: 'open',
  opening: [CRISP.after],
  morning: [],
  lines: {
    open: [
      { text: msg('As long as nobody got hurt.'), says: [CRISP.threeActors], to: 'over' },
      { text: msg('You nearly got us killed, you clown!'), says: [CRISP.clown], to: 'more' },
      mum([]),
    ],
    more: [
      { text: msg('You should have heard yourself scream.'), says: [CRISP.screamed], to: 'over' },
      { text: msg('And your yacht’s ugly.'), says: [CRISP.prizes], to: 'over' },
      mum([]),
    ],
  },
};

/** The Sweep: Spare, who looks like the Host and thinks like him. */
const sameNose: Script<'open' | 'more'> = {
  start: 'open',
  opening: [SPARE.after],
  morning: [],
  lines: {
    open: [
      { text: msg('Any time.'), says: [SPARE.notTuesdays], to: 'over' },
      { text: msg('I had no idea my nose looks like that.'), says: [SPARE.betterNose], to: 'more' },
      mum([SPARE.sameHere]),
    ],
    more: [
      { text: msg('You’re just jealous.'), says: [SPARE.ofMyself], to: 'over' },
      { text: msg('Your boots stink, too.'), says: [SPARE.yourBoots], to: 'over' },
      mum([]),
    ],
  },
};

/** Granary: the settlers’ letters, carried for nothing. His mouth is wrong here, and he knows it. */
const brochure: Script<'open'> = {
  start: 'open',
  opening: [CAMPAIGN.kilnDone],
  morning: [],
  lines: {
    open: [
      { text: msg('At least we took the letters for free.'), says: [CAMPAIGN.grumbled], to: 'over' },
      { text: msg('Who buys a beach from a brochure? Idiots.'), says: [CAMPAIGN.nowhereElse], to: 'over', thinks: msg('Right. That was shitty of me.') },
      mum([]),
    ],
  },
};

/** Pest Control: Kesh’s job, and what the Host thinks of rats. */
const rats: Script<'open' | 'more'> = {
  start: 'open',
  opening: [KESH.pests],
  morning: [],
  lines: {
    open: [
      { text: msg('Consider them gone.'), says: [KESH.whenGone], to: 'over' },
      { text: msg('Rats? Rats are disgusting.'), says: [KESH.nobodyLikes], to: 'more' },
      mum([KESH.pale]),
    ],
    more: [
      { text: msg('And if one of them looks like Rask?'), says: [KESH.rasksLikeness], to: 'over' },
      { text: msg('Do I get danger money?'), says: [KESH.thisBig], to: 'over' },
      mum([], { thinks: msg('Those little hands. Ugh.') }),
    ],
  },
};

export const RETORTS = { rats, sofa, stare, onACan, clown, sameNose, brochure, canapes, plant, tin, lastOne, airing, cleanSheets, blanket, benno, instalments, wallJoke, politeLap, weld, oneMinute, brakeFluid, ninth, fifthTrial, medal, neverBetter } as const;
