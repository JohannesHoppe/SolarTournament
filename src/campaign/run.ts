import { brood } from './talks';
import { struck } from './wants';
import { t } from '../i18n/i18n';
import type { Command } from '../input/input';
import { MAX_HULL, type Ship } from '../ship/ship';
import { storageGet, storageSet } from '../storage';
import type { DeathCause } from '../game/deaths';
import type { Perks } from '../game/hangar';
import type { Cabin } from '../game/ports';
import { SPARE_NAME } from '../game/solo';
import { evenSkills, type Skills, skillsOf } from '../ship/bots';
import { TORPEDOES } from '../game/torpedoes';
import { CAMPAIGN, castOf, HEDDA, KESH, RASK, SPARE, speakerOf } from '../music/lines';
import { type BeatWorld, trialBeat } from './beats';
import { beforeOf, debtHolder, FIRST_PAY, type Payday, paydayOf } from './debt';
import { Grumbles } from './grumble';
import { charge } from './bill';
import { type Campaign, campaignFrom, type Choice, complete, flownAgain, freshRun, gold, hullOf, isJob, keepsStep, master, medal, type Mission, type Module, nextMission, outfitFor, pitNight, printClone, PROLOGUE, settleBet, SHAKEDOWN_RATINGS, spareSkills, styleRatings, trialPassed } from './campaign';
import { CAMPAIGN_KEY } from './finds';
import { openingOf, pitWaves } from './missions';
import { scar, scarOf } from './scars';
import type { Kit } from './kit';
import { cardOf, collectCard, LAST_WORDS_GAP, LAST_WORDS_REPLAY, lastWords, logWords, misprint, type Quirk } from './prints';
import { coinText, goldText, masterText, medalText, moodTexts, scarText, standingText, rowsText } from './texts';
import { type MemoryId, memoriesOf } from './memories';

/** The round as the campaign's run reads it: the own clone, the clock and the round's end, how the round stands, and the flight school flown. */
export interface RunWorld extends BeatWorld {
  readonly time: number;
  readonly roundEndsAt: number;
  readonly flags: (NonNullable<BeatWorld['flags']> & { readonly leading: number }) | null;
  readonly fleet: (NonNullable<BeatWorld['fleet']> & { readonly lost: boolean }) | null;
  /** The flight school flown now, with the mission it flies (null: a course), or null in a round of the Games. */
  readonly school: { readonly mission: object | null } | null;
}

/** What only the game does around the campaign's run: rounds, the menu, the star map and its notices. */
export interface RunCues {
  /** A round of the flight school, the mission's drills (see Game.startRound). */
  fly(): void;
  /** A trial's round: a solo round of its mode in its arena against the Games' default rivals or its own (see Mission.trial, rivals), the Host's own choice of a solo round kept (see Mission.trial). */
  flyTrial(trial: NonNullable<Mission['trial']>): void;
  /** The star map shut, if it is open. */
  closeBoard(): void;
  /** The people who call in, fetched ahead of their first call. */
  fetchCast(): void;
  /** The flight school's marker and line gone from the HUD. */
  clearSchoolHud(): void;
  showMenu(): void;
  showBoard(open: boolean): void;
  notice(text: string): void;
  /** The payday card of a job just paid (see view/payday); the story waits on it (see CampaignRun.afterPayday). */
  payday(card: Payday): void;
  hidePayday(): void;
  /** The own clone's body left where it died, wearing what it wore (see campaign/remains), the death's seed. */
  body(kit: readonly Kit[], cause: string | null, seed: string): void;
  /** A good memory just won (see campaign/memories). */
  remembered(memory: MemoryId): void;
  /** Words up on screen as a recording (see music/transmission, showRecorded). */
  recorded(speaker: string, words: string): void;
  /** The link's picture breaking up (see view/glitch). */
  glitch(strength: number, seconds: number): void;
}

/** A job's end before it is reckoned (see campaign/campaign, complete). */
const UNPAID: ReturnType<typeof complete> = { kept: 0, cut: 0, ratings: 0, rank: null, standing: null, haggled: 0, mood: null };
/** How long the certified Nicole's picture breaks up as the old one says her word at the first round's end (s). */
const REMEMBER_GLITCH = 1.6;

/** What Nicole says of a misprinted clone as its link comes up (see campaign/prints, Quirk). */
const QUIRK_LINES: Record<Quirk, string> = { leftHanded: CAMPAIGN.quirkLeft, hiccups: CAMPAIGN.quirkHiccups, squint: CAMPAIGN.quirkSquint, sixthFinger: CAMPAIGN.quirkFinger, blackEye: CAMPAIGN.quirkEye };

/** An aid going dark (see CampaignRun.dim): the link's glitch (strength, seconds), and the HUD's two falling tones (Hz). */
const DIM_GLITCH = [0.45, 0.45] as const;
const DIM_TONES = [660, 440] as const;

/**
 * Lot 7731 as it is flown: the campaign as the browser keeps it, the mission flown now and how its
 * run stands (clean, untouched, in gold time, its fine and its ratings from style), a trial's
 * round judged, a clone lost scarred and printed again, a night in the Pit paid, and a mission
 * done paid with its medals and the story run on (see campaign/campaign).
 */
export class CampaignRun {
  /** The campaign as the browser keeps it. */
  readonly campaign = campaignFrom(storageGet(CAMPAIGN_KEY));
  /** The mission flown now (null: none). */
  mission: Mission | null = null;
  /** The mission whose trial round is being flown (see Mission.trial), its drills done. */
  trialOf: Mission | null = null;
  /** The trial just judged and failed, while its results are on screen (see again). */
  private failed: Mission | null = null;
  /** The running trial's round has had its story beat (see beat). */
  private beatSaid = false;
  /** The mission flown is one done before, flown again for nothing: it keeps no drill reached and runs on into no other. */
  flyingAgain = false;
  /** What the running mission's pay is cut by, as its attempt stands (see SchoolContext.fine). */
  missionFine = 0;
  /** The ratings the running mission's moments earned from style so far (see campaign/campaign, styleRatings). */
  missionStyle = 0;
  /** The running mission is flown clean so far: from its first drill, not one clone lost (see campaign/campaign, medal). */
  cleanRun = false;
  /** The running mission is flown untouched so far: not one hit on the own hull (see campaign/campaign, master). */
  untouched = false;
  /** The running mission's time trial was flown within its gold time (see campaign/campaign, gold). */
  goldRun = false;
  /** The next own clone comes from BodyPress's back room (see campaign/campaign, BLACK_GLITCH). */
  blackPrinted = false;

  /** Whoever holds the debt, grumbling about the dying (see campaign/grumble). */
  private readonly grumbles: Grumbles;
  /** The card of the job just paid, while it is shown: where the story goes once it is closed (see afterPayday). */
  private paying: { next: Mission | null; board: boolean } | null = null;

  /** When Nicole last played a clone's last words back (see linked), and the last clone's. */
  private replayedAt = -Infinity;
  private final: string | null = null;

  constructor(
    private readonly world: RunWorld,
    private readonly cabin: Cabin,
    private readonly cues: RunCues,
    /** A clock that runs on across rounds (s), for how often the holder grumbles; `random` for whether it does, and for a clone's last words and misprints (no shared state). */
    private readonly clock: () => number = () => performance.now() / 1000,
    private readonly random: () => number = Math.random,
  ) {
    this.grumbles = new Grumbles(random);
  }

  /**
   * The own clone printed after a death in the campaign, its link up: Nicole names how a back-room
   * print came out wrong, or now and then plays the last one's last words back (see
   * campaign/prints), or says that its body still lies out there in the Host's kit (`body`).
   */
  linked(body: boolean) {
    const quirk = this.campaign.quirk;
    if (quirk) {
      this.cabin.say(QUIRK_LINES[quirk], 'chatter');
      return;
    }
    if (body) {
      this.cabin.say(CAMPAIGN.bodyLeft, 'chatter');
      return;
    }
    const words = this.final;
    if (!words || this.clock() - this.replayedAt < LAST_WORDS_GAP || this.random() * LAST_WORDS_REPLAY >= 1) return;
    this.replayedAt = this.clock();
    if (this.cabin.say(CAMPAIGN.lastWords, 'chatter')) this.cues.recorded(t('The last clone'), t(words));
  }

  /** The entry as this tab last read or wrote it. */
  private kept = storageGet(CAMPAIGN_KEY);

  /** Takes over what another tab kept since: the campaign is written whole, so an older state here would wipe it out. */
  reread() {
    const text = storageGet(CAMPAIGN_KEY);
    if (text === this.kept) return;
    this.kept = text;
    const campaign = this.campaign as unknown as Record<string, unknown>;
    for (const key of Object.keys(campaign)) delete campaign[key];
    Object.assign(campaign, campaignFrom(text));
  }

  /** Changes the campaign and keeps it, on top of what another tab kept meanwhile; a good deed in it is a memory won. */
  keep(change: (campaign: Campaign) => void) {
    this.reread();
    const before = memoriesOf(this.campaign);
    change(this.campaign);
    storageSet(CAMPAIGN_KEY, JSON.stringify(this.campaign));
    this.kept = storageGet(CAMPAIGN_KEY);
    for (const memory of memoriesOf(this.campaign)) if (!before.includes(memory)) this.cues.remembered(memory);
  }

  /** The own hull fitted anew as the campaign stands (a piece of kit bought or stripped, see campaign/kit), if one flies. */
  refit() {
    this.world.me?.outfit(hullOf(this.campaign));
  }

  /** Whether the own flight computer has a module (see campaign/campaign, Module): every one but in a mission of the campaign, where Nicole has only those installed and not gone dark (see dim). */
  aid(module: Module): boolean {
    return (!this.world.school?.mission && !this.trialOf) || (this.campaign.modules.includes(module) && !this.dimmed.has(module));
  }

  /** Nicole's aids gone dark in the mission flown now (the Ministry's firmware in the Parade, see SchoolContext.dim). */
  private readonly dimmed = new Set<Module>();

  /**
   * One of Nicole's aids dark for the rest of the mission; null lights them all again (a mission
   * begun, an attempt begun anew). The moment it goes the link breaks up (DIM_GLITCH) and the HUD's
   * tone falls, so the Host sees the aid taken rather than finding it gone.
   */
  dim(module: Module | null) {
    if (!module) return this.dimmed.clear();
    if (this.dimmed.has(module)) return;
    this.dimmed.add(module);
    this.cabin.linkHit(...DIM_GLITCH);
    for (const [k, tone] of DIM_TONES.entries()) this.cabin.beep(tone, 0.1, 0.08, k * 0.1);
  }

  /**
   * Whether the own flight computer shows all it knows: anywhere but the campaign's prologue
   * (see PROLOGUE), where Nicole's HUD boots with the bare few, as her salvaged modules are not
   * fitted: speed, the hull, the waypoint and the drill's mark.
   */
  booted(): boolean {
    return !this.world.school?.mission || this.mission?.id !== PROLOGUE;
  }

  /** The drill a mission of the campaign starts at: where the Host left the story's next one, a mission flown again from its start. */
  missionStep(): number {
    return this.flyingAgain || (this.mission && !keepsStep(this.mission)) ? 0 : this.campaign.step;
  }

  /**
   * Flies a mission of the campaign: the next one from the drill the Host reached in it, or one
   * done before from its start, for nothing (see campaign/campaign); on the flight school's
   * machinery.
   */
  startMission(mission = nextMission(this.campaign)) {
    if (!mission) return;
    this.flyingAgain = this.campaign.done.includes(mission.id);
    this.cues.closeBoard();
    this.cues.fetchCast();
    this.mission = mission;
    // what Pim fitted since the job before goes on the hull before it flies (see Mission.outfit)
    if (!this.flyingAgain && mission.outfit) this.keep((campaign) => outfitFor(campaign, mission));
    // a bet in Kesh's book on another job is lost the moment a job is taken (see campaign/gullet)
    if (isJob(mission) && this.campaign.bet && this.campaign.bet.mission !== mission.id) this.keep((campaign) => settleBet(campaign, mission, false));
    // clean only from its first drill; what the job came to before the Host left it holds (see Campaign.run)
    this.cleanRun = this.missionStep() === 0;
    this.untouched = this.cleanRun;
    const run = this.missionStep() > 0 ? this.campaign.run : freshRun();
    this.missionFine = run.fine;
    this.goldRun = run.gold;
    this.missionStyle = run.style;
    this.trialOf = null;
    this.dimmed.clear();
    this.take();
  }

  /** The job a chapter's opening scene leads into, while the scene runs. */
  private follows: Mission | null = null;

  /** Into the mission taken, by the scene its chapter begins with where the Host has not seen it (see OPENINGS). */
  private take() {
    const scene = this.flyingAgain || this.missionStep() > 0 ? null : openingOf(this.mission, this.campaign);
    if (scene) {
      this.follows = this.mission;
      this.mission = scene;
    }
    this.cues.fly();
  }

  /** A trial's round (see Mission.trial), flown in the campaign's hull. */
  startTrial(mission: Mission) {
    this.trialOf = mission;
    this.beatSaid = false;
    this.cues.flyTrial(mission.trial!);
  }

  /** A rival's skills in the round flown now: its own in a trial with a field of its own, Spare's in the first round of the Games (the Host's habits until Io), else the house pilot's of that name. */
  rivalSkills(name: string): Skills {
    const trial = this.trialOf?.trial;
    if (trial?.house && name === SPARE_NAME) return spareSkills(this.campaign.habits);
    const at = trial?.rivals?.names.indexOf(name) ?? -1;
    return at >= 0 ? evenSkills(trial!.rivals!.skills[at]) : skillsOf(name);
  }

  /** Whether the trial just judged was failed and its round can be flown again at once (see again). */
  get canRetry(): boolean {
    return !!this.failed;
  }

  /** The failed trial's round once more, straight from the results screen: neither the star map nor its briefing in between. */
  again() {
    const mission = this.failed;
    if (!mission) return;
    this.failed = null;
    this.mission = mission;
    this.startTrial(mission);
  }

  /** The story's beat inside a trial's round (see campaign/beats), once a round: said into the first silence while what it is about still holds, its words on screen. */
  beat() {
    if (!this.trialOf || this.beatSaid) return;
    const line = trialBeat(this.trialOf.trial!, this.world);
    if (!line || !this.cabin.say(line)) return;
    this.beatSaid = true;
    this.cabin.flash(this.world.time, t('{who}: {line}', { who: t(speakerOf(line)!), line: t(line) }), 5);
  }

  /**
   * A trial's round over (see Mission.trial): flown to its end and passed, the mission is done and
   * paid as any other (nothing when flown again); else it waits on the star map to be flown again.
   * What the results screen says of it.
   */
  judgeTrial(): string {
    const mission = this.trialOf!;
    const trial = mission.trial!;
    this.trialOf = this.mission = this.failed = null;
    const me = this.world.me!;
    const passed = this.world.time >= this.world.roundEndsAt && trialPassed(trial, { place: this.world.standings().indexOf(me) + 1, sideLeads: !!this.world.flags && this.world.flags.leading === me.team, battleshipDown: !!this.world.fleet?.lost });
    // the first round of the Games over: the certified Nicole's cheer, a lost one's sulk, and
    // passed, the old Nicole breaking through once, then a word smuggled in on who can thaw her
    if (trial.house) {
      if (!passed) this.cabin.say(CAMPAIGN.firstRoundLost, 'lesson');
      else {
        this.cues.glitch(1, REMEMBER_GLITCH);
        this.cabin.say([CAMPAIGN.firstRoundDone, CAMPAIGN.remember, CAMPAIGN.certified, this.campaign.choices.includes('askedForSpare') ? SPARE.medical : HEDDA.medical], 'lesson');
      }
    }
    const verdict = passed ? trial.won : trial.lost;
    if (verdict) this.cabin.say(verdict, 'lesson');
    if (!passed) {
      this.failed = mission;
      return t('{mission} failed. It waits on the star map.', { mission: t(mission.name) });
    }
    if (this.flyingAgain) {
      this.flyingAgain = false;
      // flown again, it turns Rask's counter as every job does (see Campaign.flown)
      let mood: ReturnType<typeof flownAgain>['mood'] = null;
      this.keep((campaign) => ({ mood } = flownAgain(campaign, mission)));
      return [t('{mission} done.', { mission: t(mission.name) }), ...moodTexts(mood, this.campaign)].join(' ');
    }
    let paid = UNPAID;
    this.keep((campaign) => (paid = complete(campaign, mission, 0)));
    const done = t('{mission} done: {kept} ☉ for you, {ratings} ratings.', { mission: t(mission.name), kept: coinText(paid.kept), ratings: paid.ratings });
    return [done, paid.rank ? t('The feeds rank you: {rank}.', { rank: t(paid.rank) }) : '', ...moodTexts(paid.mood, this.campaign, paid.haggled)].filter(Boolean).join(' ');
  }

  /**
   * The campaign's own clone lost (see campaign/scars, campaign/campaign printClone): the death
   * counted towards its scar, the next clone's print paid, the hull outfitted with what the Host
   * learned, and a back-room print booted ragged when it comes.
   */
  cloneLost(cause: DeathCause, what: string | undefined, own = false) {
    // under the payday card the job is done and the controls are off: its clone costs nothing and leaves no mark
    if (this.paying) {
      this.world.me!.outfit(hullOf(this.campaign));
      return;
    }
    let scarred: ReturnType<typeof scar> = null;
    let print = { paid: 0, owed: 0, free: false, basket: false };
    let rows = 0;
    let thought: string | null = null;
    // the Pit's clone is the night's one: none printed after it (see endPit)
    const printing = !this.mission?.pit;
    // what the clone wore dies with it, its body left where it died (see campaign/remains)
    const worn = [...this.campaign.kit];
    const words = (this.final = lastWords(cause, what, this.random));
    this.keep((campaign) => {
      scarred = scar(campaign.scars, scarOf(cause, what));
      campaign.kit = [];
      logWords(campaign.lastWords, words);
      rows = collectCard(campaign, cardOf(cause, what, own));
      if (printing) {
        print = printClone(campaign);
        thought = brood(campaign);
      }
      // a back-room print comes out wrong now and then, for its one life (see campaign/prints)
      campaign.quirk = printing && campaign.blackPrint ? misprint(this.random) : null;
    });
    this.blackPrinted = printing && this.campaign.blackPrint;
    this.world.me!.outfit(hullOf(this.campaign));
    if (printing && this.mission && this.mission.id !== PROLOGUE) this.cues.body(worn, cause, `${this.mission.id}:${this.campaign.stamps}`);
    const paid = print.free ? t('Next clone printed on your BodyPress card: free.') : print.owed ? t('Next clone printed: {paid} ☉ paid, {owed} ☉ on the debt.', { paid: coinText(print.paid), owed: coinText(print.owed) }) : t('Next clone printed: {paid} ☉.', { paid: coinText(print.paid) });
    const printed = [t('Last words: “{words}”', { words: t(words) }), printing ? paid : '', rowsText(rows), thought && t('You think: “{thought}”', { thought: t(thought) })].filter(Boolean).join(' ');
    // BodyPress's card: the tenth print's jingle, and the hundredth's basket
    if (print.free) {
      for (const [k, tone] of [523, 659, 784, 1047].entries()) this.cabin.beep(tone, 0.12, 0.12, k * 0.12);
      this.cabin.say(print.basket ? CAMPAIGN.basket : CAMPAIGN.loyaltyFree, 'chatter');
    }
    // the campaign's first clone lost gets its own words, once: Nicole's, and the holder's while it is Rask (no grumble beside them)
    const first = printing && this.campaign.stamps === 1;
    if (first) this.cabin.say(debtHolder(this.campaign) === 'rask' ? [CAMPAIGN.firstClone, RASK.printer] : [CAMPAIGN.firstClone], 'lesson');
    if (!scarred) {
      // whoever holds the debt grumbles about the print now and then (see campaign/grumble), on the comm and under the price
      const line = !first && printing && this.mission && this.mission.id !== PROLOGUE ? this.grumbles.line(debtHolder(this.campaign), this.clock()) : null;
      const said = !!line && this.cabin.say(line);
      if (printed) this.cabin.flash(this.world.time, said ? `${printed} ${castOf(line) ? t('{who}: {line}', { who: t(speakerOf(line)!), line: t(line) }) : t(line)}` : printed, said || thought ? 5 : 3);
      return;
    }
    const { kind, tier } = scarred as NonNullable<ReturnType<typeof scar>>;
    this.cabin.say(CAMPAIGN.scar);
    this.cabin.flash(this.world.time, `${scarText(kind, tier)} ${printed}`.trim(), 5);
  }

  /** The mission left for the star map: nothing paid or counted, the menu and the board open. */
  toBoard() {
    this.mission = null;
    this.cues.clearSchoolHud();
    this.cues.showMenu();
    this.cues.showBoard(true);
  }

  /** A night in the Pit over (see campaign/gullet, pitNight): paid, its record kept, and the board again. */
  endPit() {
    let night = { purse: 0, record: false };
    const waves = pitWaves();
    this.keep((campaign) => (night = pitNight(campaign, waves)));
    if (night.record) this.cabin.say(KESH.pitRecord);
    this.toBoard();
    this.cues.notice(night.record ? t('The Pit: {waves} waves, a new record. {purse} ☉ from Kesh’s purse.', { waves, purse: coinText(night.purse) }) : t('The Pit: {waves} waves. {purse} ☉ from Kesh’s purse.', { waves, purse: coinText(night.purse) }));
  }

  /** The menu: a mission or a trial's round left for it ends there, so no round after it spawns at its start. */
  leave() {
    this.follows = null;
    this.trialOf = this.mission = this.failed = null;
    this.flyingAgain = false;
    if (this.paying) {
      this.paying = null;
      this.cues.hidePayday();
    }
  }

  /** The drill a mission reached, kept with what its run came to, unless the mission keeps no drill reached (see keepsStep). */
  reached(step: number) {
    if (!this.flyingAgain && (!this.mission || keepsStep(this.mission))) {
      this.keep((campaign) => {
        campaign.step = step;
        campaign.run = { fine: this.missionFine, style: this.missionStyle, gold: this.goldRun };
      });
    }
  }

  /** A hit on the own hull, and the run is no master's (see campaign/campaign, master). */
  watch(me: Ship) {
    if (me.alive && me.hull < MAX_HULL) this.untouched = false;
  }

  /** The ratings a moment of a job earns from style (see campaign/campaign, styleRatings), counted; null where none are earned (no mission, or one flown again). */
  style(rank: number): number | null {
    if (!this.mission || this.flyingAgain) return null;
    const ratings = styleRatings(rank, this.mission);
    this.missionStyle += ratings;
    return ratings;
  }

  /** A part just fitted used in its shakedown in time (see SchoolContext.shakedown): its ratings counted with the job's style, the first time it is flown. */
  shakedown() {
    if (this.mission && !this.flyingAgain) this.missionStyle += SHAKEDOWN_RATINGS;
  }

  /** What the running mission's pay is cut by now (see SchoolContext.fine). */
  fine(coins: number) {
    this.missionFine = coins;
  }

  /** A bill on the campaign's debt (see campaign/campaign), as far as the debt may grow; once the debt is settled no job pays one off, so the wallet pays what it can. */
  owe(coins: number) {
    this.keep((campaign) => charge(campaign, coins));
  }

  /** The running mission's time trial flown within its gold time. */
  goldTime() {
    this.goldRun = true;
  }

  /** A choice the story asked of the Host, kept once; a job flown again changes no story. */
  choose(choice: Choice) {
    if (this.flyingAgain) return;
    this.keep((campaign) => {
      if (!campaign.choices.includes(choice)) campaign.choices.push(choice);
    });
  }

  /** The Host has been to the Gullet. */
  visitGullet() {
    this.keep((campaign) => (campaign.gullet = true));
  }

  /**
   * The flight school's drills of a mission all done: a trial's round flown next, a visit to a bar
   * ended, a mission flown again paid its medals (a side job its fee), or a mission done paid and
   * the story run on; whether a mission was flown (false: a course of the flight school).
   */
  finish(): boolean {
    // the story waits on the payday card (see afterPayday)
    if (this.paying) return true;
    // a chapter's opening scene seen: into its job, or back to the star map it was watched from
    const opens = this.mission?.opens;
    if (opens) {
      const { follows } = this;
      this.follows = null;
      this.keep((campaign) => void (campaign.opened.includes(opens) || campaign.opened.push(opens)));
      this.cues.clearSchoolHud();
      if (follows) {
        this.mission = follows;
        this.cues.fly();
      } else this.toBoard();
      return true;
    }
    // a trial's drills done: its round is flown next (see Mission.trial, endRound)
    if (this.mission?.trial && !this.trialOf) {
      this.startTrial(this.mission);
      return true;
    }
    // a visit over, to a bar, the galley or the Host's cabin (see Mission.bar, open): nothing paid or counted, back to the star map
    if (this.mission?.bar || this.mission?.open) {
      this.toBoard();
      return true;
    }
    // a mission flown again done: nothing paid but its medals (a side job its fee), back to the star map
    if (this.mission && this.flyingAgain) {
      const mission = this.mission;
      let bonus: number | null = null;
      let golden: number | null = null;
      let mastered: number | null = null;
      let fee: ReturnType<typeof flownAgain> = { kept: 0, cut: 0, standing: null, mood: null };
      let bet: number | null = null;
      const before = beforeOf(this.campaign);
      this.keep((campaign) => {
        bonus = medal(campaign, mission, this.cleanRun);
        golden = gold(campaign, mission, this.goldRun);
        mastered = master(campaign, mission, this.cleanRun, this.untouched, this.goldRun);
        fee = flownAgain(campaign, mission, this.missionFine);
        bet = settleBet(campaign, mission, this.goldRun);
      });
      this.flyingAgain = false;
      const paid = fee.kept + fee.cut ? (this.campaign.held ? t('{mission} done again: {kept} ☉ for you.', { mission: t(mission.name), kept: coinText(fee.kept) }) : t('{mission} done again: {kept} ☉ for you, {cut} ☉ for the yard.', { mission: t(mission.name), kept: coinText(fee.kept), cut: coinText(fee.cut) })) : '';
      const settled = bet === null ? '' : bet ? t('Kesh pays your bet: {coins} ☉.', { coins: coinText(bet) }) : t('Not fast enough for gold: Kesh keeps your stake.');
      const won = [paid, bonus !== null ? medalText(bonus) : '', golden !== null ? goldText(golden) : '', mastered !== null ? masterText(mastered) : '', standingText(fee.standing), settled, ...moodTexts(fee.mood, this.campaign)].filter(Boolean).join(' ');
      if (won) this.cues.notice(won);
      if (bet !== null) this.cabin.say(bet ? KESH.betWon : KESH.betLost);
      // the card of what it paid, then the board; nothing paid, the board at once
      this.mission = null;
      const card = paydayOf(before, this.campaign, mission, fee, null, [standingText(fee.standing), settled, ...moodTexts(fee.mood, this.campaign)].filter(Boolean));
      if (card) this.payday(card, null, true);
      else this.toBoard();
      return true;
    }
    // a mission of the campaign done: paid (its medal too, if flown clean), and back to the menu
    if (this.mission) {
      const mission = this.mission;
      let paid = UNPAID;
      let bonus: number | null = null;
      let golden: number | null = null;
      let mastered: number | null = null;
      // the first ratings the feeds give: Nicole says what they are for, once
      const unrated = this.campaign.ratings === 0;
      const before = beforeOf(this.campaign);
      this.keep((campaign) => {
        paid = complete(campaign, mission, this.missionFine, this.missionStyle);
        bonus = medal(campaign, mission, this.cleanRun);
        golden = gold(campaign, mission, this.goldRun);
        mastered = master(campaign, mission, this.cleanRun, this.untouched, this.goldRun);
      });
      this.freshJob();
      // the story runs on into its next mission without the menu, from the pad; the menu only
      // once all that is built is flown, and the star map after a side trip
      // a Host on strike flies nothing more of it: the board, until somebody is nice to him (see campaign/wants)
      const board = !!mission.side || struck(this.campaign);
      this.mission = board ? null : nextMission(this.campaign);
      const next = this.mission;
      // the card of what the job paid (see campaign/debt), its figures before what the next job fits
      const card = paydayOf(before, this.campaign, mission, paid, next, [paid.rank ? t('The feeds rank you: {rank}.', { rank: t(paid.rank) }) : '', standingText(paid.standing), ...moodTexts(paid.mood, this.campaign, paid.haggled)].filter(Boolean));
      if (next?.outfit) this.keep((campaign) => outfitFor(campaign, next));
      this.cues.clearSchoolHud();
      if (card) {
        this.payday(card, next, board);
        // the garnish explained once, at the first job that pays; what ratings are for, at the first given
        this.cabin.say([...(mission.id === FIRST_PAY && paid.cut > 0 ? [RASK.garnish] : []), ...(unrated && paid.ratings > 0 ? [CAMPAIGN.ratings] : [])], 'lesson');
      } else this.onward(next, board);
      const done =
        paid.kept + paid.cut === 0
          ? t('{mission} done.', { mission: t(mission.name) })
          : this.campaign.held
            ? t('{mission} done: {kept} ☉ for you, {ratings} ratings.', { mission: t(mission.name), kept: coinText(paid.kept), ratings: paid.ratings })
            : t('{mission} done: {kept} ☉ for you, {cut} ☉ for the yard, {ratings} ratings. You still owe {bond} ☉.', { mission: t(mission.name), kept: coinText(paid.kept), cut: coinText(paid.cut), ratings: paid.ratings, bond: coinText(this.campaign.bond) });
      const ranked = paid.rank ? `${done} ${t('The feeds rank you: {rank}.', { rank: t(paid.rank) })}` : done;
      this.cues.notice([ranked, bonus !== null ? medalText(bonus) : '', golden !== null ? goldText(golden) : '', mastered !== null ? masterText(mastered) : '', standingText(paid.standing), ...moodTexts(paid.mood, this.campaign, paid.haggled)].filter(Boolean).join(' '));
      return true;
    }
    return false;
  }

  /** The payday card shown (see view/payday): the story waits on it for `next` (the board after it for a side job's, or for none). */
  private payday(card: Payday, next: Mission | null, board: boolean) {
    this.paying = { next, board };
    this.cues.payday(card);
  }

  /** A job begins from nothing: no fine, no style, clean, untouched, no gold time. */
  private freshJob() {
    this.missionFine = 0;
    this.cleanRun = true;
    this.untouched = true;
    this.goldRun = false;
    this.missionStyle = 0;
  }

  /** On from a job paid: into the next job, the board after a side job, or the menu once all that is built is flown. */
  private onward(next: Mission | null, board: boolean) {
    // what befell the ship under the card counts for no job
    if (next) {
      this.freshJob();
      this.dimmed.clear();
      this.take();
    }
    else if (board) this.toBoard();
    else this.cues.showMenu();
  }

  /** The payday card closed: on into the next job (Continue), or to the star map (`board`, the board's button). */
  afterPayday(board: boolean) {
    if (!this.paying) return;
    const { next, board: side } = this.paying;
    this.paying = null;
    this.cues.hidePayday();
    if (board) this.toBoard();
    else this.onward(next, side);
  }

  /** Whether a payday card is shown and the story waits on it. */
  get paydayShown(): boolean {
    return !!this.paying;
  }
}

/**
 * What the controls sheet shows grey and struck through: what the ship flown now lacks (in the
 * menu, the ship picked as the hangar fits it): gear not bought, or what the campaign's hull is
 * not fitted with yet; mining charges only in a job that hands them out, once all are set, since
 * nowhere else can a Host have them.
 */
export function lacking(perks: Perks, hook: boolean, charges: { readonly issued: number; readonly carried: number }): Set<Command> {
  const missing: [Command, boolean][] = [
    ['fire', !perks.laser],
    ['dodge', !perks.dodge],
    ['overdrive', !perks.overdrive],
    ['torpedo', TORPEDOES + perks.torpedoes <= 0],
    ['hook', !hook],
    ['selfDestruct', !perks.selfDestruct],
    ['charge', charges.issued > 0 && charges.carried === 0],
  ];
  return new Set(missing.filter(([, lacks]) => lacks).map(([command]) => command));
}
