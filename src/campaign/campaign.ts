import type { Drill, SchoolContext } from '../game/school';
import type { Mood } from '../music/radio';
import type { Flavor } from '../music/songs';
import type { ArenaId } from '../world/arenas';
import type { RoundMode } from '../game/race';
import { DRIVE_STEP, PLATING_STEP, RADIATOR_STEP, STOCK, THRUSTER_STEP, type Perks } from '../game/hangar';
import { TORPEDOES } from '../game/torpedoes';
import { msg } from '../i18n/i18n';
import { evenSkills, type Skills } from '../ship/bots';
import { BOND_MAX } from './bill';
import { MISSIONS } from './missions';
import { FAMILIES_PAY, isHuntPlace, TAG_IDS, tagId, tagOf, TAGS_PER_PLACE, type HuntPlace } from './finds';
import { freshScars, scarHull, scarsFrom, type Scars } from './scars';
import { barFrom, type BarMemory, freshBar } from './parlor';
import { content, freshWants, HAGGLE, isWork, lived, type Mood as HostMood, satisfy, type Wants, wantsFrom } from './wants';
import { freshMissed, freshNeeds, type Missed, missedFrom, type Need, type Needs, needsFrom } from './talks';
import { BET_ODDS, BET_STAKES, PIT_PURSE, RUMOR_PRICE, RUMORS } from './gullet';
import { fitSalvage, kinOffer, salvageById, salvageFrom, salvageHull, salvageOffer, type Salvage, type SalvageId } from './salvage';
import { GEL_EASE, KITS, type Kit } from './kit';
import { CARDS, LAST_WORDS, LOGBOOK_MOST, LOYALTY_BASKET, LOYALTY_FREE, QUIRKS, SHOT_WORDS, type Card, type Quirk } from './prints';
import { BOUNTY_STANDING, earnStanding, freshStanding, STANDING_AGAIN, STANDING_FIRST, standingFrom, tierAt, type People, type Standing } from './standing';

/**
 * Lot 7731, the solo campaign (see docs/campaign/): the Host's state on the road to the Games,
 * the ship as far as it is fitted, and what a mission pays (its missions in campaign/missions,
 * each a run of drills on the flight school's machinery, see FlightSchool). Solo only: nothing of
 * it reaches an online round.
 */

export { MISSIONS };

/** The debt the Host signed with the yard: what it owes (☉). The yard adds what it fits on credit. */
export const BOND = 25000;
/** The yard's cut of every payout while the debt is unpaid (a share). */
export const YARD_CUT = 0.4;

/**
 * The hull in rack 7731 as the yard sold it: a fighter below any of the Games', its drive at
 * SCRAP_DRIVE of the thrust (a cracked bell), its thrusters at SCRAP_THRUSTERS, no laser, no
 * torpedoes, no overdrive and no dodge (the thrusters cannot take the overload), and one fin
 * of two: its radiators shed FIN_RADIATOR less (each fin is that share of them), and in air it
 * cannot hold its course (see world/air, finSpin). A ship for space only.
 */
export const SCRAP_DRIVE = 0.6;
export const SCRAP_THRUSTERS = 0.5;
/** The thrusters once Pim has welded them (chapter 1): PATCHED_THRUSTERS of a stock ship's. */
export const PATCHED_THRUSTERS = 0.7;
/**
 * Until Pim's welds (the end of Cold Boot) Nicole holds the cracked bell's push to BELL_CAP
 * (units/s, 80 m/s): the flight computer stops accelerating there, as it does at the
 * tournament's limit (see FlightModel.limit). A Host who holds the drive all the way down the
 * lane reaches the depot at a speed the brake takes in some 2 s (see campaign/missions, approach).
 */
export const BELL_CAP = 1600;
/** The share of a ship's radiators each of its two fins is. */
export const FIN_RADIATOR = 0.25;
/**
 * The mining cutter (chapter 1): a laser that reaches CUTTER_REACH of the Games' (400 m) and puts
 * CUTTER_HEAT of a stock shot's heat into the radiators (35 % a shot), made for rock.
 */
export const CUTTER_REACH = 0.04;
export const CUTTER_HEAT = 1.75;

/** The Navy surplus laser bought in Occator's market (chapter 3): the Games' own laser, its price (☉), what the wallet holds of it paid, the rest put on the debt. */
export const LASER_PRICE = 6000;
/** The drive's overhaul at Occator (chapter 3): a new bell of Rockborn make for the cracked one, the main drive to stock; its price (☉), paid as the laser's is. */
export const OVERHAUL_PRICE = 1600;
/** The armor panels over the bare left flank (chapter 4), at Phobos's Navy yards: their price (☉), paid as the laser's is. */
export const PANELS_PRICE = 1500;
/** Radiators I (chapter 5), from a tug yard of the Jupiter lanes: the hangar's first step of the radiators (see RADIATOR_STEP), its price (☉), paid as the laser's is. */
export const RADIATORS_PRICE = 1000;
/** Plating I (chapter 6), at Europa: the hangar's first step of the plating (see PLATING_STEP), its price (☉), paid as the laser's is. */
export const PLATING_PRICE = 1500;
/** The first torpedo tube (chapter 7), fitted by Io's sulfur miners: one torpedo a clone; its price (☉), paid as the laser's is. */
export const TUBE_PRICE = 2000;
/** Main drive I (chapter 7), at Io: the hangar's first step of the main drive (see DRIVE_STEP), its price (☉), paid as the laser's is. */
export const DRIVE_ONE_PRICE = 1000;
/** The hook (chapter 8): Hollow Jack's harpoon on a tug's winch, its fitting's price (☉), paid as the laser's is. */
export const HOOK_PRICE = 1500;
/** The second torpedo tube (chapter 9), from the Circuit's pits: two torpedoes a clone; its price (☉), paid as the laser's is. */
export const SECOND_TUBE_PRICE = 2000;
/** Thrusters I (chapter 9): the hangar's first step of the thrusters (see THRUSTER_STEP), its price (☉), paid as the laser's is. */
export const THRUSTERS_ONE_PRICE = 1000;
/** Plating II (chapter 10), at Enceladus: the hangar's second step of the plating (see PLATING_STEP), its price (☉), paid as the laser's is. */
export const PLATING_TWO_PRICE = 3000;
/** Main drive II and Radiators II (chapter 11), at Iapetus: each the hangar's second step (see DRIVE_STEP, RADIATOR_STEP), each at this price (☉), paid as the laser's is. */
export const DRIVE_TWO_PRICE = 2500;
/** Torpedo tubes I (chapter 12), the trials' prize: the hangar's first step of the tubes (see campaignTubes), its price (☉), paid as the laser's is. */
export const TUBES_ONE_PRICE = 1500;
/** The overdrive (chapter 13), the Loose's hack: its fitting's price (☉), paid as the laser's is. */
export const OVERDRIVE_PRICE = 3000;
/** Thrusters II (chapter 13): the hangar's second step of the thrusters (see THRUSTER_STEP), its price (☉), paid as the laser's is. */
export const THRUSTERS_TWO_PRICE = 2500;
/** Thrusters III (chapter 14): the hangar's third step of the thrusters (see THRUSTER_STEP), its price (☉), paid as the laser's is. */
export const THRUSTERS_THREE_PRICE = 5000;
/** Plating III (chapter 15): the hangar's third step of the plating (see PLATING_STEP), its price (☉), paid as the laser's is. */
export const PLATING_THREE_PRICE = 6000;
/** Main drive III and Radiators III (chapter 16), at the Ladder's depots: each the hangar's third step, each at this price (☉), paid as the laser's is. */
export const DRIVE_THREE_PRICE = 5000;
/** Torpedo tubes II and III (chapter 17), from the Feeders: the hangar's second and third steps of the tubes (see campaignTubes), their prices (☉), paid as the laser's is. */
export const TUBES_TWO_PRICE = 3000;
export const TUBES_THREE_PRICE = 6000;

/** What the yard can fit to the hull: the mining cutter, Pim's patch on the thrusters, her rebuilt thrusters, the military laser, the drive's overhaul, the armor panels, the radiators' and the plating's first steps, a torpedo tube, the main drive's first step, the hook, the second tube, the thrusters' first step, the plating's second, the main drive's and the radiators' second, the tubes' first step, the overdrive, the thrusters' second and third steps, the plating's third, the main drive's and the radiators' third, the tubes' second and third; the left fin Colateral Cola welds on (Sponsor Night); and the depot's grey ground off it (Scout Two). */
export type Part = 'cutter' | 'patch' | 'thrusters' | 'laser' | 'stripped' | 'drive' | 'panels' | 'radiators' | 'plating' | 'tube' | 'driveOne' | 'hook' | 'secondTube' | 'thrustersOne' | 'platingTwo' | 'driveTwo' | 'radiatorsTwo' | 'tubesOne' | 'overdrive' | 'thrustersTwo' | 'thrustersThree' | 'platingThree' | 'driveThree' | 'radiatorsThree' | 'tubesTwo' | 'tubesThree' | 'magpie' | 'fin';
const PARTS: readonly Part[] = ['cutter', 'patch', 'thrusters', 'laser', 'stripped', 'drive', 'panels', 'radiators', 'plating', 'tube', 'driveOne', 'hook', 'secondTube', 'thrustersOne', 'platingTwo', 'driveTwo', 'radiatorsTwo', 'tubesOne', 'overdrive', 'thrustersTwo', 'thrustersThree', 'platingThree', 'driveThree', 'radiatorsThree', 'tubesTwo', 'tubesThree', 'magpie', 'fin'];
/** What the star map calls each part fitted. */
export const PART_NAMES: Record<Part, string> = { cutter: msg('the mining cutter'), patch: msg('the thrusters welded up'), thrusters: msg('the thrusters rebuilt to stock'), laser: msg('the military laser'), stripped: msg('the old livery, the paint ground off'), drive: msg('the main drive overhauled to stock'), panels: msg('armor panels on the bare flank'), radiators: msg('radiators of the first grade'), plating: msg('plating of the first grade'), tube: msg('a torpedo tube'), driveOne: msg('the main drive of the first grade'), hook: msg('the hook, Hollow Jack’s harpoon'), secondTube: msg('a second torpedo tube'), thrustersOne: msg('the thrusters of the first grade'), platingTwo: msg('plating of the second grade'), driveTwo: msg('the main drive of the second grade'), radiatorsTwo: msg('radiators of the second grade'), tubesOne: msg('torpedo tubes of the first grade'), overdrive: msg('the overdrive, the Loose’s hack'), thrustersTwo: msg('the thrusters of the second grade'), thrustersThree: msg('the thrusters of the third grade'), platingThree: msg('plating of the third grade'), driveThree: msg('the main drive of the third grade'), radiatorsThree: msg('radiators of the third grade'), tubesTwo: msg('torpedo tubes of the second grade'), tubesThree: msg('torpedo tubes of the third grade'), magpie: msg('the Magpie’s livery, brushed by hand, its nose, mast and pod rebuilt'), fin: msg('the left fin, Colateral Cola’s') };

/**
 * Nicole's modules (docs/campaign/STORY.md, "Nicole's restoration"): the pieces of the HUD a
 * salvaged flight computer lacks until she installs them, each with a chapter of the story.
 * Navigation (the markers, the course marker, where the flight crosses a ring's plane), the
 * autopilot, the brake and the impact warning are hers from the prologue on, so no module stands
 * for them. Targeting: the crosshair turning orange over a hull, the ships' marks and names.
 * Racing line: the dashed line. Radar: the radar sphere. Threat: TRACKED, LOCKED, ON YOUR TAIL and
 * TORPEDO INBOUND with its countdown. Voice: her own voice, clean (until then thin, see Speaker.thin). Wells: the escape gauge and the orbit readout.
 */
export type Module = 'targeting' | 'racingLine' | 'radar' | 'threat' | 'voice' | 'wells';
const MODULES: readonly Module[] = ['targeting', 'racingLine', 'radar', 'threat', 'voice', 'wells'];
/** What the star map calls each of Nicole's modules. */
export const MODULE_NAMES: Record<Module, string> = { targeting: msg('targeting'), racingLine: msg('racing line'), radar: msg('radar'), threat: msg('threat'), voice: msg('her own voice'), wells: msg('wells') };

/** How the campaign's ship flies as far as it is fitted (see Perks). */
/**
 * Torpedoes the campaign's tubes add past the second tube's two at a step of the hangar's tubes:
 * one at the first step and one more at the third, half what a tournament ship's add (see
 * tubeTorpedoes), for torpedoes are scarce on Lot 7731, as the probes of its jobs are lean.
 */
export const campaignTubes = (step: number) => Math.ceil(step / 2);

export function hullOf(campaign: Campaign): Perks {
  const hull: Perks = { ...STOCK, drive: SCRAP_DRIVE, thrusters: SCRAP_THRUSTERS, torpedoes: -TORPEDOES, laser: false, overdrive: false, dodge: false, fins: 1, cooling: 1 - FIN_RADIATOR, bareFlank: true };
  if (campaign.parts.includes('cutter')) Object.assign(hull, { laser: true, laserReach: CUTTER_REACH, laserHeat: CUTTER_HEAT });
  if (campaign.parts.includes('patch')) Object.assign(hull, { thrusters: PATCHED_THRUSTERS, patched: true });
  // before Pim's welds Nicole holds the cracked bell back (see BELL_CAP)
  else hull.cap = BELL_CAP;
  // Pim's thruster parts from the Peak Run: the thrusters a stock ship's, strong enough for the dodge
  if (campaign.parts.includes('thrusters')) Object.assign(hull, { thrusters: STOCK.thrusters, dodge: true });
  // the Navy surplus laser in place of the cutter: the Games' own
  if (campaign.parts.includes('laser')) Object.assign(hull, { laser: true, laserReach: STOCK.laserReach, laserHeat: STOCK.laserHeat });
  if (campaign.parts.includes('stripped')) hull.stripped = true;
  // the hull in its last stage, the Magpie (a look; it flies as it is fitted)
  if (campaign.parts.includes('magpie')) hull.magpie = true;
  // the cracked bell replaced: the drive pushes as a stock ship's
  if (campaign.parts.includes('drive')) hull.drive = STOCK.drive;
  // the left flank closed with armor panels
  if (campaign.parts.includes('panels')) hull.bareFlank = false;
  // the left fin Colateral Cola's mechanics weld on (Sponsor Night): two fins, the nose held in any air, and its share of the radiators
  if (campaign.parts.includes('fin')) Object.assign(hull, { fins: 2, cooling: hull.cooling + FIN_RADIATOR });
  // the radiators a step up
  if (campaign.parts.includes('radiators')) hull.cooling += RADIATOR_STEP;
  if (campaign.parts.includes('radiatorsTwo')) hull.cooling += RADIATOR_STEP;
  if (campaign.parts.includes('radiatorsThree')) hull.cooling += RADIATOR_STEP;
  // the plating a step up: every hit hurts less
  if (campaign.parts.includes('plating')) hull.damage -= PLATING_STEP;
  // and a second step on the first
  if (campaign.parts.includes('platingTwo')) hull.damage -= PLATING_STEP;
  if (campaign.parts.includes('platingThree')) hull.damage -= PLATING_STEP;
  // a torpedo tube: one torpedo a clone
  if (campaign.parts.includes('tube')) hull.torpedoes = 1 - TORPEDOES;
  // the main drive a step past a stock ship's, once it is overhauled to stock
  if (campaign.parts.includes('driveOne')) hull.drive = STOCK.drive + DRIVE_STEP;
  // and a second step on the first
  if (campaign.parts.includes('driveTwo')) hull.drive = STOCK.drive + 2 * DRIVE_STEP;
  if (campaign.parts.includes('driveThree')) hull.drive = STOCK.drive + 3 * DRIVE_STEP;
  // Jack's harpoon on a tug's winch: the hook
  if (campaign.parts.includes('hook')) hull.hook = true;
  // the second tube: two torpedoes
  if (campaign.parts.includes('secondTube')) hull.torpedoes = 2 - TORPEDOES;
  // the tubes past the second: a torpedo more at the first step and at the third
  if (campaign.parts.includes('tubesOne')) hull.torpedoes = 2 - TORPEDOES + campaignTubes(1);
  if (campaign.parts.includes('tubesTwo')) hull.torpedoes = 2 - TORPEDOES + campaignTubes(2);
  if (campaign.parts.includes('tubesThree')) hull.torpedoes = 2 - TORPEDOES + campaignTubes(3);
  // the thrusters a step past a stock ship's
  if (campaign.parts.includes('thrustersOne')) hull.thrusters = STOCK.thrusters + THRUSTER_STEP;
  if (campaign.parts.includes('thrustersTwo')) hull.thrusters = STOCK.thrusters + 2 * THRUSTER_STEP;
  if (campaign.parts.includes('thrustersThree')) hull.thrusters = STOCK.thrusters + 3 * THRUSTER_STEP;
  // the Loose's reactor dump
  if (campaign.parts.includes('overdrive')) hull.overdrive = true;
  // the clone's own kit: a pressure suit's gel lining (see campaign/kit)
  if (campaign.kit.includes('suit')) hull.gel = GEL_EASE;
  // what the Host learned dying, and the racks' parts off Rask's counter
  scarHull(hull, campaign.scars);
  salvageHull(hull, campaign.salvage.filter((id) => campaign.parts.includes(salvageById(id)!.needs)));
  return hull;
}

export type MissionId = 'cabinVisit' | 'coldBoot' | 'lamplighter' | 'liveTarget' | 'canisterSweep' | 'firstCut' | 'dockingLane' | 'rheasilvia' | 'claimSurvey' | 'cutAndHaul' | 'sawBrothers' | 'peakRun' | 'practiceLog' | 'occator' | 'oreBarge' | 'repoMen' | 'wallRun' | 'scoutTwo' | 'stickneyGrand' | 'debtDay' | 'grooveShoot' | 'pilotEpisode' | 'iceRun' | 'valhallaSprint' | 'callistoEcho' | 'dose' | 'underTheLineae' | 'quietMan' | 'fluxTubeRace' | 'blackout' | 'hollowJack' | 'harpoon' | 'ganymedeEcho' | 'swingShift' | 'qualifyingHeat' | 'pitFight' | 'hazeDuel' | 'circuitFinal' | 'methaneEcho' | 'plumeYacht' | 'helloHost' | 'tigerStripes' | 'theRidge' | 'lastTallymen' | 'trialRace' | 'trialDeathmatch' | 'trialFlag' | 'trialCarrier' | 'veronaDrop' | 'theSweep' | 'geyserField' | 'theMemorial' | 'graveShift' | 'heartRun' | 'plutoEcho' | 'lastLight' | 'haumeaRing' | 'rungTwo' | 'theHunter' | 'granary' | 'granaryEcho' | 'rideComet' | 'theDrain' | 'feedersComet' | 'firstDeath' | 'lastOrbit' | 'theDeal' | 'parade' | 'firstRound' | 'terminatorRun' | 'mercuryEcho' | 'cloudLine' | 'venusEcho' | `courier:${ArenaId}` | `ambush:${ArenaId}` | 'gullet' | `mining:${ArenaId}` | `bounty:${ArenaId}:${number}` | `smuggle:${ArenaId}` | 'pit' | `free:${HuntPlace}` | `scene:${HuntPlace}` | 'galleyVisit' | 'pestControl' | 'keshsCave' | 'goodNightMa' | 'perfectMatch' | 'twoForOne' | 'warmHands' | 'tableForTwelve' | 'automaticRenewal' | 'yelkasTable' | 'stuntDouble';

export interface Mission {
  id: MissionId;
  /** Its name, shown over its drills as a flight school course's is. */
  name: string;
  drills: Drill[];
  /** What a story job is about, in a line, for the star map (see view/board): "Relight six beacons before the shift ends." */
  goal?: string;
  /** What it watches every step, whatever drill it is at (Cold Boot's call to brake, see campaign/missions). */
  watch?: (ctx: SchoolContext) => void;
  /** What it pays the first time (☉, before the yard's cut). */
  pay: number;
  /** The ratings it earns the first time (see RANKS), or what a choice made in it earns; the yard takes no cut of them. */
  ratings?: number | ((campaign: Campaign) => number);
  /** What it changes in the campaign the first time it is done: a part fitted, the debt grown. */
  fit?: (campaign: Campaign) => void;
  /**
   * What is fitted as it begins (see outfitFor): the part bought since the job before, which Pim
   * names in its flight and the job uses at once (its shakedown, see campaign/missions); a job is
   * never a fitting alone.
   */
  outfit?: (campaign: Campaign) => void;
  /** Its music (see Mood in src/music/radio.ts) where a drill or a scene asks for none of its own; calm without. */
  music?: Mood;
  /** Where its clones are printed and face, if not where the place's story starts (see ArenaProfile.start). */
  start?: { at: readonly [number, number, number]; toward: readonly [number, number, number] };
  /**
   * A trial of the Games (the Ring Trials) or the Circuit Final: after its drills, a whole round of `mode` in `arena`
   * against the Games' rivals, flown in the campaign's hull; passed when the Host places among
   * the first `podium` (a race, a deathmatch), the Host's side leads at the end (Capture the
   * Flag) or the battleship is down (the President's Fleet). Failed, the round is flown again.
   */
  trial?: {
    mode: RoundMode;
    arena: ArenaId;
    podium: number;
    /** Flown against the Games' whole roster of house pilots, all eight, and Spare among them in his grey (the first round of the Games, see game/solo, houseRivals). */
    house?: boolean;
    /** Flown against these instead of the Games' rivals, each with its skill (the Circuit Final's field). */
    rivals?: { readonly names: readonly string[]; readonly skills: readonly number[] };
    /** What Nicole says as it is won, and as it is lost. */
    won?: string;
    lost?: string;
  };
  /**
   * A side trip (Mercury, Venus): offered on the star map beside the next job once the mission
   * `side` names is done, and flown whenever the Host likes, never in the story's order; always
   * from its start, and leaving the drill reached in the story's next mission as it was.
   */
  side?: MissionId;
  /** On the broadcast (Lanes Watch's Pilot Episode): the moments of style pay ON_AIR times the ratings (see styleRatings). */
  onAir?: boolean;
  /** A courier run (see campaign/missions, COURIER_PLACES): the place it is flown at, which the star map names. */
  courier?: ArenaId;
  /** An ambush (see campaign/missions, ambush): the place it is fought at, which the star map names. */
  ambush?: ArenaId;
  /** A mining run (see campaign/missions, miningRun): the place it is flown at, which the star map names. */
  mining?: ArenaId;
  /**
   * A place to go in person between the jobs (the Gullet, see campaign/missions): offered on the
   * star map by a button of its own once the mission `side` names is done, always, however often
   * it was visited, with what the board says of it; never a job, so it pays nothing, is never
   * counted as done and leaves the story's next mission as it was.
   */
  bar?: string;
  /** The scene a chapter begins with, only watched (see campaign/missions, OPENINGS): the place it is at. */
  opens?: HuntPlace;
  /** A smuggling run (see campaign/missions, smuggling): the place it is flown at. */
  smuggle?: ArenaId;
  /** Pest control (see campaign/missions, the warren): the place whose rats it vents. */
  pest?: ArenaId;
  /** A small job that meets what somebody needs (see campaign/talks): whose, and where; on the board only once the Host found the need out, for no coins. */
  need?: { who: Need; place: ArenaId };
  /** A story met once at a place between the jobs (Good Night, Ma, see campaign/missions): the place the board lists it at. It asks the Host for a decision that stands, so it is never flown again. */
  errand?: ArenaId;
  /** What has to have happened to the Host before the board offers it, beyond the job it starts from. */
  offered?(campaign: Campaign): boolean;
  /** A bounty (see campaign/missions, bounties): the place its target is hunted at, and which of the place's three it is (1 to 3). */
  bounty?: { place: ArenaId; tier: number };
  /** A night in the Pit under the Gullet (see campaign/gullet): offered by Kesh, never on the board's lists, never done; it ends when the clone does. */
  pit?: boolean;
  /** The standing its place's people must hold the Host at before the star map offers it (see campaign/standing, standingTier). */
  standing?: number;
  /**
   * A flight with no end of its own (a free flight at a place, a visit to Patience's galley, see
   * campaign/missions): never done, paying nothing, left through the pause menu for the star map.
   */
  open?: boolean;
}

/** The place a side job of the star map is flown at (a courier run, an ambush, a mining or smuggling run, a bounty), or null for any other mission. */
export const sideJobAt = (mission: Mission): ArenaId | null => mission.courier ?? mission.ambush ?? mission.mining ?? mission.smuggle ?? mission.pest ?? mission.need?.place ?? mission.errand ?? mission.bounty?.place ?? null;

/** Whether the Host passed a trial (see Mission.trial): placed `place` (from 1) in a race or deathmatch, their side leading in Capture the Flag, the battleship down in the President's Fleet. */
export function trialPassed(trial: NonNullable<Mission['trial']>, outcome: { place: number; sideLeads: boolean; battleshipDown: boolean }): boolean {
  if (trial.mode === 'flag') return outcome.sideLeads;
  if (trial.mode === 'fleet') return outcome.battleshipDown;
  return outcome.place <= trial.podium;
}

/**
 * The sound of each place of the campaign, chosen by hand (docs/campaign/STORY.md, Music): the
 * flavor its calm music and its fights are played in. The Boneyard drones warm and low over the
 * racks (drive's pedal bass) and fights in the clang of the yard (industrial); Rheasilvia travels
 * on the steady pulse of the ore lines (motorik) and fights the claim-jumpers in acid; Occator,
 * the Rockborn's capital, hums with the chords of a city at night (rave) and fights in schranz.
 */
export const PLACE_MUSIC: Partial<Record<ArenaId, { calm: Flavor; fight: Flavor }>> = {
  boneyard: { calm: 'drive', fight: 'industrial' },
  rheasilvia: { calm: 'motorik', fight: 'acid' },
  occator: { calm: 'rave', fight: 'schranz' },
  callisto: { calm: 'ebm', fight: 'hard' },
};

/**
 * The ranks of the feeds' attention (docs/campaign/STORY.md, "Rating ranks"): from how many
 * ratings on a pilot holds each. Ratings are earned by missions and never spent; the story
 * gives the last rank, Chosen, and no number does.
 */
export const RANKS: readonly { name: string; from: number }[] = [
  { name: msg('Unrated'), from: 0 },
  // seen in a crowd shot
  { name: msg('Background'), from: 50 },
  { name: msg('Local Feed'), from: 250 },
  { name: msg('Regional Feed'), from: 1200 },
  { name: msg('Sponsored'), from: 3500 },
  { name: msg('Prime Time'), from: 7000 },
  { name: msg('Contender'), from: 12000 },
];

/** The rank a pilot holds with these ratings (its English name, see RANKS). */
export const rankOf = (ratings: number): string => RANKS.reduce((rank, step) => (ratings >= step.from ? step.name : rank), RANKS[0].name);

/** The rank held with these ratings, from how many ratings on it is held, and the next rank and from how many (null past the last). */
export function rankProgress(ratings: number): { rank: string; from: number; next: { name: string; from: number } | null } {
  const at = RANKS.reduce((held, step, i) => (ratings >= step.from ? i : held), 0);
  return { rank: RANKS[at].name, from: RANKS[at].from, next: RANKS[at + 1] ?? null };
}

/**
 * What gets the Host out of Rask's cellar once the debt is held (Debt Day, see Campaign.held;
 * Nicole names them as Groove Shoot is flown): the rank of Contender (see RANKS), a sponsor
 * (Colateral Cola's deal, Sponsor Night at Swing Shift's end) and the Ministry's trial (its
 * invitation to the Final Trial, on the Verona Drop).
 */
export type Goal = 'contender' | 'sponsor' | 'trial';
export const GOAL_NAMES: Record<Goal, string> = { contender: msg('Rank Contender'), sponsor: msg('A sponsor'), trial: msg('The Ministry’s trial') };
export const CONTENDER = RANKS[RANKS.length - 1].from;
/** The goals and whether each is met, once Nicole has named them (in the Stickney Grand); none before. */
export function goalsOf(campaign: Campaign): { goal: Goal; met: boolean }[] {
  if (!campaign.done.includes('stickneyGrand')) return [];
  return [
    { goal: 'contender', met: campaign.ratings >= CONTENDER },
    { goal: 'sponsor', met: campaign.done.includes('swingShift') },
    { goal: 'trial', met: campaign.done.includes('veronaDrop') },
  ];
}

/** The campaign as the browser keeps it: the missions done, the drill reached in the running one, the wallet, what the debt still asks, the ratings, the parts fitted, Nicole's modules installed. */
export interface Campaign {
  done: MissionId[];
  /** Jobs done whose pay their fine took whole (Live Target's tourists wanting their money back): flown again, each pays once more (see flownAgain). */
  owed: MissionId[];
  /** The drill reached in the next mission (0: its start). */
  step: number;
  coins: number;
  bond: number;
  ratings: number;
  parts: Part[];
  modules: Module[];
  /** The debt bought by an anonymous benefactor (Debt Day, chapter 4): from then on nobody takes a cut, and the debt stands as it is. */
  held: boolean;
  /** What the Host chose where the story asks (see Choice), for what remembers it later. */
  choices: Choice[];
  /** Nicole's voice through the old voice board's narrow band once her own is back (the module `voice`), as the Host chose on the star map: a look only. */
  crackle: boolean;
  /** How the Host fights, counted until the link cut at Io (see Habits). */
  habits: Habits;
  /** The jobs flown clean, each worth its medal's bonus once (see medal). */
  medals: MissionId[];
  /** The time trials flown within their gold time, each worth its bonus once (see gold). */
  golds: MissionId[];
  /** What the next mission has come to so far, kept with `step` so it holds when the Host leaves it and comes back: the coins lost on it (see complete's fine), the ratings from style, a gold time flown. */
  run: Run;
  /** The jobs flown clean, untouched and within their gold time, each worth its bonus once (see master). */
  masters: MissionId[];
  /** The clones lost by what killed them (see campaign/scars). */
  scars: Scars;
  /** The parts off Rask's counter in their slots (see campaign/salvage). */
  salvage: SalvageId[];
  /** Jobs flown, the first time or again, each once it is done: what turns Rask's counter (see salvageOffer). */
  flown: number;
  /** Standing with the system's peoples (see campaign/standing). */
  standing: Standing;
  /** The next clones printed in BodyPress's back room, cheap and ragged (see PRINT_PRICE). */
  blackPrint: boolean;
  /** The Host has been to the Gullet, Kesh's bar in Occator's market (see Mission.bar): she greets a regular otherwise than a stranger. */
  gullet: boolean;
  /** What the Gullet remembers of the Host: what was said, the bottles knocked down, the drunk's bottle (see campaign/parlor). */
  bar: BarMemory;
  /** What the campaign's people need, as far as the Host found it out and met it (see campaign/talks). */
  needs: Needs;
  /** What the Host himself needs (see campaign/wants). */
  wants: Wants;
  /** The offers the Host turned down and may still take up (see campaign/talks). */
  missed: Missed;
  /** The bet in Kesh's book (see campaign/gullet): the job and the stake, or null. */
  bet: { mission: MissionId; stake: number } | null;
  /** The rumors Kesh has told, in the order of RUMORS. */
  rumors: number;
  /** The Pit's record: the most waves cleared in a night. */
  pit: number;
  /** The black boxes of the dead found, by id (see campaign/finds, TAG_IDS), in the order found. */
  tags: string[];
  /** The places whose data chip is found (see campaign/finds, CHIPS), in the order found. */
  chips: HuntPlace[];
  /** The places whose chapter's opening scene the Host has seen (see campaign/missions, OPENINGS). */
  opened: HuntPlace[];
  /** What the clone wears besides its printed suit (see campaign/kit): bought, or stripped off its last body; gone with each clone lost. */
  kit: Kit[];
  /** BodyPress's loyalty card: the clones printed so far (see campaign/prints, LOYALTY_FREE). */
  stamps: number;
  /** How the clone flying now came out of the back room wrong, for its one life (see campaign/prints, Quirk), or null. */
  quirk: Quirk | null;
  /** The logbook on Pim's shelf: the clones' last words, each once (see campaign/prints, LAST_WORDS). */
  lastWords: string[];
  /** The death album's cards (see campaign/prints, Card), in the order collected. */
  album: Card[];
  /** The bodies stripped so far (see campaign/remains): the drone's second scripted snatch waits on a Host grown sure of it. */
  stripped: number;
  /** The drone's scripted snatches so far (see campaign/remains, snatchDue): from the first on, a pair of the Host's boots is out there, and Spare turns up in them. */
  snatches: number;
  /** The turn of Rask's cellar whose empty couch he has remarked on (see campaign/prints, emptyCouch). */
  couchTurn: number;
  /** The number of the clone whose link cut in Io's flux tube (Blackout, see cloneNumber): Spare's, from then on; 0 before. */
  spare: number;
}

/**
 * The number the printer stamps on the clone flying now, shown at every new link (docs/campaign/
 * STORY.md, "Clones have numbers"): the first is FIRST_CLONE, and each print counts one on (see
 * printClone), and so does the clone printed after Io's flux tube kept the one before (Spare's).
 */
export const FIRST_CLONE = 31;
export const cloneNumber = (campaign: Pick<Campaign, 'stamps' | 'spare'>): number => FIRST_CLONE + campaign.stamps + (campaign.spare ? 1 : 0);
/** A clone's number as the printer stamps it, four digits: 0031. */
export const cloneLabel = (n: number): string => String(n).padStart(4, '0');

/** Pays `amount` into the wallet less the yard's cut while the debt is unpaid (the cut pays the debt off): what the Host kept and what the yard took. */
function payOut(campaign: Campaign, amount: number): { kept: number; cut: number } {
  const cut = campaign.held ? 0 : Math.min(campaign.bond, Math.round(amount * YARD_CUT));
  campaign.bond -= cut;
  campaign.coins += amount - cut;
  return { kept: amount - cut, cut };
}

/**
 * A black box taken (see campaign/finds): kept, and once its place's are all found, the families'
 * reward paid, FAMILIES_PAY less the yard's cut while the debt is unpaid. Null for one already
 * found or unknown; else whether the place's set is complete and what it paid.
 */
export function takeTag(campaign: Campaign, id: string): { complete: boolean; kept: number; cut: number } | null {
  const found = tagOf(id);
  if (!found || campaign.tags.includes(id)) return null;
  campaign.tags.push(id);
  const complete = Array.from({ length: TAGS_PER_PLACE }, (_, index) => tagId(found.place, index)).every((tag) => campaign.tags.includes(tag));
  return { complete, ...(complete ? payOut(campaign, FAMILIES_PAY) : { kept: 0, cut: 0 }) };
}

/** A place's data chip taken: kept; false for one already found. */
export function takeChip(campaign: Campaign, place: HuntPlace): boolean {
  if (campaign.chips.includes(place)) return false;
  campaign.chips.push(place);
  return true;
}

/** What a mission in hand has come to so far (see Campaign.run). */
export interface Run {
  fine: number;
  style: number;
  gold: boolean;
}
export const freshRun = (): Run => ({ fine: 0, style: 0, gold: false });

/** A medal's bonus, and a gold time's: this share of its job's pay, paid once, as the job's pay is (the yard's cut taken while the debt is unpaid). */
export const MEDAL_SHARE = 0.25;

/** A job's gold time (s), the gold of its time trial (see Drill.gold); null for a job without one. */
export const goldOf = (mission: Mission): number | null => mission.drills.find((drill) => drill.gold !== undefined)?.gold ?? null;

/** The bonus a medal or a gold pays, less the yard's cut while the debt is unpaid: paid into the wallet, the bonus kept returned. */
function bonusOf(campaign: Campaign, mission: Mission): number {
  return payOut(campaign, Math.round(mission.pay * MEDAL_SHARE)).kept;
}

/**
 * A time trial flown within its gold time (see goldOf) wins the job's gold, the first time or on
 * any flight again: its bonus paid once, as a medal's. The bonus kept, or null for none won now.
 */
export function gold(campaign: Campaign, mission: Mission, golden: boolean): number | null {
  if (!golden || goldOf(mission) === null || campaign.golds.includes(mission.id)) return null;
  campaign.golds.push(mission.id);
  return bonusOf(campaign, mission);
}

/** Whether a job has a medal to win: one that pays, flown on the flight school's drills (a trial's round is judged by its place). */
export const hasMedal = (mission: Mission) => mission.pay > 0 && !mission.trial;

/**
 * A job flown clean, from its first drill to its last without a clone lost, wins its medal, the
 * first time it is flown so or on any flight again (see hasMedal): its bonus paid once, less the
 * yard's cut while the debt is unpaid. The bonus kept, or null for no medal won now.
 */
export function medal(campaign: Campaign, mission: Mission, clean: boolean): number | null {
  if (!clean || !hasMedal(mission) || campaign.medals.includes(mission.id)) return null;
  campaign.medals.push(mission.id);
  return bonusOf(campaign, mission);
}

/**
 * How the Host fights in the campaign, counted in every fight against a mission's raiders until
 * Blackout is done (see campaign/drillhost, DrillActors.watchHabits), the minute the clone that is to become Spare is lost at
 * Io: its beams fired at them and the hits among them, the seconds of fight (a raider alive) and
 * those of them with the nearest raider within HABIT_NEAR. Spare remembers all of it (see spareSkills).
 */
export interface Habits {
  shots: number;
  hits: number;
  fight: number;
  near: number;
}

/** Within this of the nearest raider, the Host fights up close (units, 600 m): a dogfight's turning range, beyond it a duel of long shots. */
export const HABIT_NEAR = 12000;
/** Fewer shots or seconds of fight than these, and the habits tell nothing yet: Spare flies SPARE_SKILL throughout. */
const HABIT_SHOTS = 30;
const HABIT_FIGHT = 60;
/** Spare's aim is the Host's share of hits times HABIT_AIM_GAIN (a Host who lands one beam in three aims like a bot of 0.75), his daring its share of fight up close times HABIT_DARING_GAIN. */
const HABIT_AIM_GAIN = 2.25;
const HABIT_DARING_GAIN = 1.2;
/** Spare is never worse than SPARE_LEAST at anything, nor better than SPARE_MOST: he is a fair fight whoever the Host is. */
const SPARE_LEAST = 0.35;
const SPARE_MOST = 0.85;
/** Spare's skill where the habits tell nothing, and always his reflexes: a clone's hands are the Host's hands. */
export const SPARE_SKILL = 0.8;

/** Spare's skills (see Habits): he fights as the Host fought until Io, hitting as often and closing in as much. */
export function spareSkills(habits: Habits): Skills {
  if (habits.shots < HABIT_SHOTS || habits.fight < HABIT_FIGHT) return evenSkills(SPARE_SKILL);
  const fair = (value: number) => Math.min(SPARE_MOST, Math.max(SPARE_LEAST, value));
  return { aim: fair((habits.hits / habits.shots) * HABIT_AIM_GAIN), reflexes: SPARE_SKILL, daring: fair((habits.near / habits.fight) * HABIT_DARING_GAIN) };
}

const freshHabits = (): Habits => ({ shots: 0, hits: 0, fight: 0, near: 0 });
/** The most of any count the browser keeps: far beyond what a campaign fires or fights. */
const HABITS_MAX = 10_000_000;

/** The choices the story asks of the Host: the Quiet Man let go when he turned away (The Quiet Man, chapter 6); Spare asked for before signing (The Deal, chapter 18); Yelka's son brought home, where her battery would have been changed else, and her jar of coins left on her table (Good Night, Ma); the evening with Spare had to its end, where the Host would have walked out else (A Perfect Match); Hedda's hand on his shoulder, the night before the Long Ladder (see campaign/talks); his own cabin moved into (see campaign/cabin). */
export type Choice = 'quietManSpared' | 'askedForSpare' | 'broughtToma' | 'leftJar' | 'keptDate' | 'warmHands' | 'stayedForCake' | 'flewHim' | 'tookHim' | 'herHand' | 'ownCabin';
const CHOICES: readonly Choice[] = ['quietManSpared', 'askedForSpare', 'broughtToma', 'leftJar', 'keptDate', 'warmHands', 'stayedForCake', 'flewHim', 'tookHim', 'herHand', 'ownCabin'];

export const freshCampaign = (): Campaign => ({
  done: [],
  owed: [],
  step: 0,
  coins: 0,
  bond: BOND,
  ratings: 0,
  parts: [],
  modules: [],
  held: false,
  choices: [],
  crackle: false,
  habits: freshHabits(),
  medals: [],
  golds: [],
  run: freshRun(),
  masters: [],
  scars: freshScars(),
  salvage: [],
  flown: 0,
  standing: freshStanding(),
  blackPrint: false,
  gullet: false,
  bar: freshBar(),
  needs: freshNeeds(),
  wants: freshWants(),
  missed: freshMissed(),
  bet: null,
  rumors: 0,
  pit: 0,
  tags: [],
  chips: [],
  opened: [],
  kit: [],
  stamps: 0,
  quirk: null,
  lastWords: [],
  album: [],
  stripped: 0,
  snatches: 0,
  couchTurn: 0,
  spare: 0,
});

/** Every line a clone can die saying (see campaign/prints, LAST_WORDS): the logbook keeps no other. */
const SAID = new Set([...Object.values(LAST_WORDS).flat(), SHOT_WORDS]);

/** A campaign from what the browser kept; anything it cannot read is a fresh start, a mission or part it does not know is passed over. */
export function campaignFrom(text: string | null): Campaign {
  const fresh = freshCampaign();
  if (!text) return fresh;
  try {
    const kept = JSON.parse(text) as Partial<Campaign>;
    const ids = new Set<string>(MISSIONS.map((mission) => mission.id));
    const done = Array.isArray(kept.done) ? kept.done.filter((id): id is MissionId => typeof id === 'string' && ids.has(id)) : [];
    const parts = Array.isArray(kept.parts) ? PARTS.filter((part) => kept.parts!.includes(part)) : [];
    const modules = Array.isArray(kept.modules) ? MODULES.filter((module) => kept.modules!.includes(module)) : [];
    const choices = Array.isArray(kept.choices) ? CHOICES.filter((choice) => kept.choices!.includes(choice)) : [];
    const number = (value: unknown, fallback: number, max: number) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.floor(value), max) : fallback);
    const fought = (typeof kept.habits === 'object' && kept.habits !== null ? kept.habits : {}) as Partial<Habits>;
    const shots = number(fought.shots, 0, HABITS_MAX);
    const fight = number(fought.fight, 0, HABITS_MAX);
    // never more hits than shots, nor more seconds up close than of fight
    const habits = { shots, hits: Math.min(shots, number(fought.hits, 0, HABITS_MAX)), fight, near: Math.min(fight, number(fought.near, 0, HABITS_MAX)) };
    // a medal only for a job done that has one
    const medals = Array.isArray(kept.medals) ? done.filter((id) => kept.medals!.includes(id) && hasMedal(MISSIONS.find((mission) => mission.id === id)!)) : [];
    // a gold only for a job done with a gold time
    const golds = Array.isArray(kept.golds) ? done.filter((id) => kept.golds!.includes(id) && goldOf(MISSIONS.find((mission) => mission.id === id)!) !== null) : [];
    // black boxes and chips only of places that hide them, each once, in the order found
    const tags = Array.isArray(kept.tags) ? [...new Set(kept.tags.filter((id): id is string => typeof id === 'string' && TAG_IDS.includes(id)))] : [];
    const places = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter((place): place is HuntPlace => typeof place === 'string' && isHuntPlace(place)))] : []);
    const chips = places(kept.chips);
    const run = (typeof kept.run === 'object' && kept.run !== null ? kept.run : {}) as Partial<Run>;
    const standing = standingFrom(kept.standing);
    return {
      run: { fine: number(run.fine, 0, 1_000_000), style: number(run.style, 0, 1_000_000), gold: run.gold === true },
      done,
      // a job still owing its pay only if it is done
      owed: Array.isArray(kept.owed) ? done.filter((id) => kept.owed!.includes(id)) : [],
      step: number(kept.step, 0, 1000),
      coins: number(kept.coins, 0, 10_000_000),
      bond: number(kept.bond, BOND, BOND_MAX),
      ratings: number(kept.ratings, 0, 1_000_000),
      parts,
      modules,
      held: kept.held === true,
      choices,
      crackle: kept.crackle === true,
      habits,
      medals,
      golds,
      // a master only for a job done that has a medal
      masters: Array.isArray(kept.masters) ? done.filter((id) => kept.masters!.includes(id) && hasMedal(MISSIONS.find((mission) => mission.id === id)!)) : [],
      scars: scarsFrom(kept.scars),
      salvage: salvageFrom(kept.salvage),
      flown: number(kept.flown, 0, 1_000_000),
      standing,
      blackPrint: kept.blackPrint === true,
      gullet: kept.gullet === true,
      bar: barFrom(kept.bar),
      needs: needsFrom(kept.needs),
      wants: wantsFrom(kept.wants),
      missed: missedFrom(kept.missed),
      // a bet only on a job done with a gold time, at a stake of the book's
      bet: kept.bet && typeof kept.bet === 'object' && done.includes(kept.bet.mission) && goldOf(MISSIONS.find((mission) => mission.id === kept.bet!.mission)!) !== null && BET_STAKES.includes(kept.bet.stake) ? { mission: kept.bet.mission, stake: kept.bet.stake } : null,
      rumors: number(kept.rumors, 0, RUMORS.length),
      pit: number(kept.pit, 0, 10_000),
      tags,
      chips,
      opened: places(kept.opened),
      // the kit and the album only of what exists, each once; the logbook only lines the clones can say
      kit: Array.isArray(kept.kit) ? KITS.filter((kit) => kept.kit!.includes(kit)) : [],
      stamps: number(kept.stamps, 0, 1_000_000),
      quirk: QUIRKS.find((quirk) => quirk === kept.quirk) ?? null,
      lastWords: Array.isArray(kept.lastWords) ? [...new Set(kept.lastWords.filter((words): words is string => typeof words === 'string' && SAID.has(words)))].slice(-LOGBOOK_MOST) : [],
      album: Array.isArray(kept.album) ? [...new Set(kept.album.filter((card): card is Card => (CARDS as readonly unknown[]).includes(card)))] : [],
      stripped: number(kept.stripped, 0, 1_000_000),
      snatches: number(kept.snatches, 0, 2),
      couchTurn: number(kept.couchTurn, 0, 1_000_000),
      spare: number(kept.spare, 0, 1_000_000),
    };
  } catch {
    return fresh;
  }
}

/**
 * The prologue (Cold Boot): the first link into the hull, flown before the star map means
 * anything. Lot 7731 taken from the menu flies it at once (see startsAtOnce), and Nicole's HUD
 * boots in it with the bare few (see CampaignRun.booted).
 */
export const PROLOGUE: MissionId = 'coldBoot';
/** Whether Lot 7731 taken from the menu starts the prologue at once instead of opening the star map: nothing of the story done yet. */
export const startsAtOnce = (campaign: Campaign): boolean => !campaign.done.includes(PROLOGUE);
/** Whether the campaign has lost a clone yet: BodyPress's choice of counter or back room on the star map only means something then. */
export const clonesLost = (campaign: Campaign): boolean => Object.values(campaign.scars).some((deaths) => deaths > 0);

/** The next mission of the story, or null once every mission built is done; side trips are never it (see Mission.side). */
export const nextMission = (campaign: Campaign): Mission | null => MISSIONS.find((mission) => !mission.side && !mission.pit && !campaign.done.includes(mission.id)) ?? null;

/** The side trips on offer: those whose mission to start from is done and that are not done themselves (see Mission.side); a bar is none. */
export const sideTrips = (campaign: Campaign): Mission[] => MISSIONS.filter((mission) => mission.side && !mission.bar && campaign.done.includes(mission.side) && !campaign.done.includes(mission.id) && (!mission.need || campaign.needs.found.includes(mission.need.who)) && (mission.offered?.(campaign) ?? true) && (!mission.standing || tierAt(campaign.standing, sideJobAt(mission)!) >= mission.standing || rumored(campaign, mission)));

/** The bars open to the Host: those whose mission to start from is done, every time (see Mission.bar). */
export const bars = (campaign: Campaign): Mission[] => MISSIONS.filter((mission) => mission.bar && mission.side && campaign.done.includes(mission.side));

/** The ratings a mission earns the first time, for the choices the campaign holds. */
export const ratingsOf = (mission: Mission, campaign: Campaign): number => (typeof mission.ratings === 'function' ? mission.ratings(campaign) : (mission.ratings ?? 0));

/**
 * Ratings from style (docs/campaign/STORY.md, "Ratings from style"): a big moment of the own pilot
 * in a job (a streak, a revenge, a knockout, a torpedo kill: see game/moments) earns
 * STYLE_PER_RANK ratings per step of its rank, ON_AIR times as many in a job on the broadcast
 * (Mission.onAir); paid with the job's ratings, the first time it is done.
 */
export const STYLE_PER_RANK = 5;
export const ON_AIR = 2;
export const styleRatings = (rank: number, mission: Mission) => rank * STYLE_PER_RANK * (mission.onAir ? ON_AIR : 1);
/** A part just fitted, used in its shakedown in time (see campaign/missions, shakedown): these ratings on top of the job's, the first time it is flown. */
export const SHAKEDOWN_RATINGS = 10;

/**
 * What a job fits as it begins (see Mission.outfit), the first time it is flown: once, whether it is
 * then done or left (each fitting is kept once and paid once, see campaign/missions buy).
 */
export function outfitFor(campaign: Campaign, mission: Mission) {
  mission.outfit?.(campaign);
}

/** A job done (`style` the ratings its moments earned, see styleRatings): paid the first time, less the yard's cut while the debt is unpaid, and what it fits fitted. */
/**
 * A mission done: it counts, what it fits is fitted, its pay less `fine` (what the Host lost on
 * the job: the tourists' hits of Live Target) goes to the Host's wallet less the yard's cut while
 * the debt is unpaid (the cut pays the debt off), its ratings count in full, and the next
 * mission starts at its beginning. Returns what the Host kept, what the yard took, the ratings
 * earned and the rank reached, if the ratings raised it.
 */
export function complete(campaign: Campaign, mission: Mission, fine = 0, style = 0): { kept: number; cut: number; ratings: number; rank: string | null; standing: { people: People; tier: number } | null; haggled: number; mood: HostMood | null } {
  const first = !campaign.done.includes(mission.id);
  const haggles = content(campaign);
  if (first) {
    campaign.done.push(mission.id);
    outfitFor(campaign, mission);
    mission.fit?.(campaign);
  }
  // a side trip leaves the story's next mission where the Host left it
  if (!mission.side) {
    campaign.step = 0;
    campaign.run = freshRun();
  }
  const pay = first ? Math.max(0, mission.pay - fine) : 0;
  // a first flight whose fine took the whole pay leaves it owed, paid on a flight again
  if (first && mission.pay > 0 && pay === 0 && !campaign.owed.includes(mission.id)) campaign.owed.push(mission.id);
  // the debt's holder takes its cut until the benefactor holds the debt
  const { kept, cut } = payOut(campaign, pay);
  // a Host with all he needs talks the client up a little
  const haggled = haggles ? payOut(campaign, Math.round(pay * HAGGLE)).kept : 0;
  const ratings = first ? ratingsOf(mission, campaign) + style : 0;
  const before = rankOf(campaign.ratings);
  campaign.ratings += ratings;
  const rank = rankOf(campaign.ratings);
  campaign.flown++;
  const place = sideJobAt(mission);
  const standing = place && first ? earnStanding(campaign.standing, place, mission.bounty ? BOUNTY_STANDING : STANDING_FIRST) : null;
  return { kept, cut, ratings, rank: rank !== before ? rank : null, standing, haggled, mood: moodAfter(campaign, mission) };
}

/** What a job does to the Host himself (see campaign/wants); null for a visit, which is no work. */
const moodAfter = (campaign: Campaign, mission: Mission) => (isWork(mission) ? lived(campaign, thrilling(mission)) : null);
/** A job with a race, a clock to beat or a fight for money in it. */
const thrilling = (mission: Mission) => goldOf(mission) !== null || !!(mission.trial || mission.ambush || mission.bounty);

/**
 * A side job of the star map pays AGAIN_SHARE of its pay on every flight again (the client hires
 * whoever is there), less `fine` and the yard's cut while the debt is unpaid; every other job flown
 * again pays nothing but its medals.
 */
export const AGAIN_SHARE = 0.2;

/** A job flown again done: a side job's fee and its people's standing (see AGAIN_SHARE, campaign/standing), the counter turned. */
export function flownAgain(campaign: Campaign, mission: Mission, fine = 0): { kept: number; cut: number; standing: { people: People; tier: number } | null; mood: HostMood | null } {
  const fee = feeAgain(campaign, mission, fine);
  return { ...fee, mood: moodAfter(campaign, mission) };
}

function feeAgain(campaign: Campaign, mission: Mission, fine: number): { kept: number; cut: number; standing: { people: People; tier: number } | null } {
  campaign.flown++;
  // a job whose first pay its fine took whole pays it now, as the first time, until it has paid something
  if (campaign.owed.includes(mission.id)) {
    const pay = Math.max(0, mission.pay - fine);
    if (pay > 0) campaign.owed.splice(campaign.owed.indexOf(mission.id), 1);
    return { ...payOut(campaign, pay), standing: null };
  }
  const place = sideJobAt(mission);
  if (!place) return { kept: 0, cut: 0, standing: null };
  const pay = Math.max(0, Math.round(mission.pay * AGAIN_SHARE) - fine);
  return { ...payOut(campaign, pay), standing: earnStanding(campaign.standing, place, STANDING_AGAIN) };
}

/**
 * A job flown as a master flies it: clean (not one clone lost), untouched (not one hit taken) and,
 * where it has a gold time, within it, the first time or on any flight again: its bonus paid once,
 * as a medal's (see hasMedal). The bonus kept, or null for none won now.
 */
export function master(campaign: Campaign, mission: Mission, clean: boolean, untouched: boolean, golden: boolean): number | null {
  if (!clean || !untouched || !hasMedal(mission) || (goldOf(mission) !== null && !golden) || campaign.masters.includes(mission.id)) return null;
  campaign.masters.push(mission.id);
  return bonusOf(campaign, mission);
}

/**
 * Every clone the campaign loses is printed again, and the print is paid (docs/campaign/STORY.md,
 * "Prints"): PRINT_PRICE at BodyPress's counter, or BLACK_PRINT_PRICE in its back room, whose clones
 * boot ragged (see BLACK_GLITCH, BLACK_TREMOR). What the wallet lacks goes on the debt while it is
 * unpaid and not held, up to BOND_MAX; once it is held, BodyPress prints the rest on the house.
 */
export const PRINT_PRICE = 40;
export const BLACK_PRINT_PRICE = 10;
/** A back-room clone's first seconds: its link glitching, and its hands trembling (the stick off by up to BLACK_SHAKE of a full deflection). */
export const BLACK_GLITCH = 3;
export const BLACK_TREMOR = 8;
export const BLACK_SHAKE = 0.25;

/**
 * A clone printed: stamped on BodyPress's loyalty card (see campaign/prints), its price taken (see
 * PRINT_PRICE; nothing for every LOYALTY_FREE-th, and the LOYALTY_BASKET-th brings the gift basket,
 * a bottle in it), what the wallet paid and what went on the debt returned (a debt paid off takes
 * nothing more on: what the wallet lacks is forgiven), and whether it was on the house and brought
 * the basket.
 */
export function printClone(campaign: Campaign): { paid: number; owed: number; free: boolean; basket: boolean } {
  campaign.stamps++;
  const free = campaign.stamps % LOYALTY_FREE === 0;
  const basket = campaign.stamps === LOYALTY_BASKET;
  if (basket && !campaign.kit.includes('bottle')) campaign.kit.push('bottle');
  const price = free ? 0 : campaign.blackPrint ? BLACK_PRINT_PRICE : PRINT_PRICE;
  const paid = Math.min(campaign.coins, price);
  campaign.coins -= paid;
  // the shortfall goes on the debt only while there is one, unpaid and not held
  const owed = campaign.held || campaign.bond <= 0 ? 0 : Math.min(price - paid, BOND_MAX - campaign.bond);
  campaign.bond += owed;
  return { paid, owed, free, basket };
}

/** Whether the campaign's hull takes a part off Rask's counter: it has what the part is fitted to (see Salvage.needs). */
export const takesSalvage = (campaign: Campaign) => (part: Salvage) => campaign.parts.includes(part.needs);

/** The parts on Rask's counter now: the racks' turning parts after the jobs flown, and the peoples' own for their Kin (see campaign/salvage). */
export const counterOf = (campaign: Campaign): Salvage[] => [...salvageOffer(campaign.flown, takesSalvage(campaign), campaign.salvage), ...kinOffer(campaign.standing, takesSalvage(campaign), campaign.salvage)];

/** A part bought off Rask's counter, if it is on it and the wallet holds its price: paid, and fitted into its slot (see fitSalvage). */
export function buySalvage(campaign: Campaign, id: SalvageId): boolean {
  const part = counterOf(campaign).find((offered) => offered.id === id);
  if (!part || campaign.coins < part.price) return false;
  campaign.coins -= part.price;
  campaign.salvage = fitSalvage(campaign.salvage, id);
  return true;
}

/** Whether a rumor Kesh told opens a side job before its people would trust the Host with it (see campaign/gullet, RUMORS). */
export function rumored(campaign: Campaign, mission: Mission): boolean {
  return RUMORS.slice(0, campaign.rumors).some((rumor) => (rumor.job === 'smuggle' ? mission.smuggle === rumor.place : mission.bounty?.place === rumor.place && mission.bounty.tier === (rumor.job === 'bounty2' ? 2 : 3)));
}

/** A rumor bought for a drink, if Kesh has one left and the wallet the price: her word on it, or null. */
export function buyRumor(campaign: Campaign): string | null {
  if (campaign.rumors >= RUMORS.length || campaign.coins < RUMOR_PRICE) return null;
  campaign.coins -= RUMOR_PRICE;
  return RUMORS[campaign.rumors++].word;
}

/** A bet placed in Kesh's book on a job done with a gold time: the stake taken from the wallet; false if it cannot be. */
export function placeBet(campaign: Campaign, mission: Mission, stake: number): boolean {
  if (!campaign.done.includes(mission.id) || goldOf(mission) === null || !BET_STAKES.includes(stake) || campaign.coins < stake || campaign.bet) return false;
  campaign.coins -= stake;
  campaign.bet = { mission: mission.id, stake };
  return true;
}

/** Whether a mission is a job: never a visit to a bar, a night in the Pit or a flight with no end of its own (see Mission.bar, pit, open). */
export const isJob = (mission: Mission) => !mission.bar && !mission.pit && !mission.open;

/** Whether a mission keeps where the Host left it (see Campaign.step): a job of the story, never a side job. */
export const keepsStep = (mission: Mission) => isJob(mission) && !mission.side;

/** The bet settled once its job is flown again (golden: within its gold time) or another job is taken: what it paid back (BET_ODDS times the stake on gold), or 0 lost; null with no bet on `mission`. */
export function settleBet(campaign: Campaign, mission: Mission, golden: boolean): number | null {
  if (!campaign.bet) return null;
  const won = campaign.bet.mission === mission.id && golden ? campaign.bet.stake * BET_ODDS : 0;
  campaign.coins += won;
  campaign.bet = null;
  return won;
}

/** A night in the Pit ended with `waves` cleared: Kesh's purse paid in cash (PIT_PURSE a wave, no cut), the record kept; whether it is a new one. */
export function pitNight(campaign: Campaign, waves: number): { purse: number; record: boolean } {
  const purse = waves * PIT_PURSE;
  campaign.coins += purse;
  satisfy(campaign.wants, 'thrill');
  const record = waves > campaign.pit;
  if (record) campaign.pit = waves;
  return { purse, record };
}
