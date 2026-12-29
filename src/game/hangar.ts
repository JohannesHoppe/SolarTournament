import type { ShipType } from '../assets';
import { msg } from '../i18n/i18n';
import { storageGet, storageSet } from '../storage';
import { coursesFrom, type SchoolCourse } from './school';
import { MAX_SPEED } from '../ship/flight';

/**
 * The hangar: Solar Coins, the currency of the United Solar States, and what a Host buys with
 * them for its ships. Every point a Host scores in a round (solo or online) is paid out in
 * coins at its end. Each of the two interceptors has its upgrades, each in LEVELS steps: five
 * that change how the ship flies and fights, two that only change how it looks. A Host who has
 * bought every upgrade of both interceptors is given the third ship, the Sovereign: a trophy that
 * flies like a fully upgraded interceptor and looks like nothing else.
 *
 * Online, an upgrade counts for at most ONLINE_LEVEL of its steps, so a Host who has played a
 * lot meets newcomers almost on equal terms; the looks always count in full. What a Host owns
 * lives in its browser (see the privacy policy): a value no Host can own there is not used, and
 * the game names whoever put it there (see hangarFrom); online the cap holds for everyone anyway.
 */

/**
 * The ships of the Games a Host flies: the two interceptors, which have upgrades, the Sovereign
 * once earned, and the Magpie once the campaign is done (the campaign's own hull in its last
 * stage, see campaign/campaign).
 */
export type TournamentShip = ShipType;
export type HangarShip = Exclude<TournamentShip, 'sovereign' | 'magpie'>;
/** The trophies: ships that fly with every upgrade and wear every look, earned rather than bought. */
export const trophy = (ship: TournamentShip): ship is 'sovereign' | 'magpie' => ship === 'sovereign' || ship === 'magpie';
export const HANGAR_SHIPS: readonly HangarShip[] = ['human', 'alien'];

export type UpgradeId = 'radiators' | 'thrusters' | 'drive' | 'tubes' | 'plating' | 'neon' | 'flame';

export interface Upgrade {
  id: UpgradeId;
  name: string;
  /** What each step does, in a few words. */
  note: string;
  /** Coins for each step, in order. */
  prices: readonly number[];
  /** Only the looks change. */
  looks: boolean;
}

/** Steps of every upgrade. */
export const LEVELS = 3;
/** Online every upgrade counts for at most this many of its steps. */
export const ONLINE_LEVEL = 1;
/** What a round's points are worth in coins: one each. */
export const COINS_PER_POINT = 1;

/**
 * The upgrades. What they do per step: radiators shed heat 15 % faster, the thrusters push and
 * turn 8 % harder, the main drive pushes 5 % harder (the speed limit stays), the torpedo tubes
 * hold two more torpedoes at the first and at the third step, the plating takes 7 % of every
 * damage away and renews the hull's plates (see ship/plating). The neon trim lays racing stripes
 * in the Host's tint down the top of the hull from nose to stern, each step its own, the third
 * with a light chasing along them (see view/neon); the drive flame burns xenon's smooth blue,
 * argon's violet-pink in a train of glowing bunches, then hydrogen's white-magenta in a faster
 * train with its bells glowing with heat (see view/flame).
 */
export const UPGRADES: readonly Upgrade[] = [
  { id: 'radiators', name: msg('Radiators'), note: msg('Your laser cools faster'), prices: [1000, 2500, 5000], looks: false },
  { id: 'thrusters', name: msg('Thrusters'), note: msg('Sharper turns and sidesteps'), prices: [1000, 2500, 5000], looks: false },
  { id: 'drive', name: msg('Main drive'), note: msg('More push, same speed limit'), prices: [1000, 2500, 5000], looks: false },
  { id: 'tubes', name: msg('Torpedo tubes'), note: msg('More torpedoes per ship'), prices: [1500, 3000, 6000], looks: false },
  { id: 'plating', name: msg('Plating'), note: msg('Every hit hurts less'), prices: [1500, 3000, 6000], looks: false },
  { id: 'neon', name: msg('Neon trim'), note: msg('Neon racing stripes in your color'), prices: [500, 1500, 3000], looks: true },
  { id: 'flame', name: msg('Drive flame'), note: msg('Xenon, argon, hydrogen'), prices: [500, 1500, 3000], looks: true },
];

/**
 * The gear: what a stock ship does not carry at all, bought for each interceptor on its own (the
 * Sovereign carries all of it). The hook (harpoon, cable and winch), the nanobots that mend the
 * drive and the thrusters (see ship/ship, NANO_WAIT), the self-destruct that takes a rival close
 * by along. Online it counts in full: an advantage on purpose, bought with the coins of rounds
 * played. The flight school lends its training clones the hook for its drills.
 */
export type GearId = 'hook' | 'nanobots' | 'selfDestruct';

export interface Gear {
  id: GearId;
  name: string;
  note: string;
  price: number;
}

export const GEAR: readonly Gear[] = [
  { id: 'hook', name: msg('Hook'), note: msg('Harpoon, cable and winch'), price: 2000 },
  { id: 'nanobots', name: msg('Nanobots'), note: msg('They mend the drive and the thrusters'), price: 3000 },
  { id: 'selfDestruct', name: msg('Self-destruct'), note: msg('Takes a rival close by along'), price: 4000 },
];

/** The self-destruct (see Arsenal.holdSelfDestruct): held this long (s) it goes off, and takes every ship within this (units, 60 m, about two ship lengths) along. */
export const SELF_DESTRUCT_HOLD = 1;
export const SELF_DESTRUCT_RADIUS = 1200;

/** What a Host owns: its coins, the steps of every upgrade of each interceptor, the gear of each, and the ship it flies. */
export interface Hangar {
  coins: number;
  levels: Record<HangarShip, Record<UpgradeId, number>>;
  gear: Record<HangarShip, Record<GearId, boolean>>;
  ship: TournamentShip;
}

/** How a ship flies and fights with its upgrades: multipliers on the stock ship, and torpedoes on top. */
export interface Perks {
  cooling: number;
  thrusters: number;
  drive: number;
  torpedoes: number;
  /** The torpedo tubes' step, 0 (stock) to LEVELS, for the racks the hull shows (see shownLooks). */
  tubes: number;
  /** Share of every damage the hull takes. */
  damage: number;
  /** The looks: neon trim and drive flame, 0 (stock) to LEVELS. */
  neon: number;
  flame: number;
  /** The gear the ship carries (see GEAR). */
  hook: boolean;
  nanobots: boolean;
  selfDestruct: boolean;
  /** What every ship of the Games has and the campaign's scrap hull lacks until it is fitted (see campaign/campaign): the laser, the overdrive, the dodge. */
  laser: boolean;
  overdrive: boolean;
  dodge: boolean;
  /** The fins on its struts (see world/air, FINS): radiators, and in air what keeps it on its course. */
  fins: number;
  /** The laser's reach (a share of LASER_RANGE) and the heat of a shot (a share of a stock shot's): the campaign's mining cutter reaches short and runs hot. */
  laserReach: number;
  laserHeat: number;
  /** A look: plates welded over the thrusters' housings (the campaign's hull once Pim has welded its thrusters up, see campaign/campaign); only a hull that carries them shows them. */
  patched: boolean;
  /** A look: the depot's grey ground off and the scout's old livery under it (the campaign's hull from Scout Two on, see campaign/campaign); only a hull that carries it shows it. */
  stripped: boolean;
  /** The left flank without its armor panels (the campaign's hull until they are fitted): a beam from that side counts double (see Ship.laserHit). */
  bareFlank: boolean;
  /** A look: the campaign's hull in its last stage, the Magpie (from chapter 13 on, and the tournament's Magpie, see MAGPIE_LOOKS); only a hull that carries it shows it. */
  magpie: boolean;
  /**
   * The speed the flight computer stops the ship's own pushes at (units/s, see FlightModel.limit):
   * the tournament's limit, or less on the campaign's hull while its cracked bell is held back
   * (see campaign/campaign, BELL_CAP).
   */
  cap: number;
  /** How much of every push on the hull the clone feels (a share, see Ship.strain): all of it in a printed suit, less in the campaign's pressure suit with its gel lining (see campaign/kit, GEL_EASE). */
  gel: number;
}

export const STOCK: Readonly<Perks> = {
  cooling: 1,
  thrusters: 1,
  drive: 1,
  torpedoes: 0,
  tubes: 0,
  damage: 1,
  neon: 0,
  flame: 0,
  hook: false,
  nanobots: false,
  selfDestruct: false,
  laser: true,
  overdrive: true,
  dodge: true,
  fins: 2,
  laserReach: 1,
  laserHeat: 1,
  patched: false,
  stripped: false,
  bareFlank: false,
  magpie: false,
  cap: MAX_SPEED,
  gel: 1,
};

/** How the Magpie looks wherever it flies in the Games: the campaign's hull in its last stage, welded, its old livery bared, both flanks closed. */
export const MAGPIE_LOOKS = { patched: true, stripped: true, bareFlank: false, magpie: true } as const satisfies Partial<Perks>;

/** A ship's perks with its hull's looks: the Magpie always in its last stage (see MAGPIE_LOOKS), whoever flies it. */
export const hullLooks = (type: ShipType, perks: Perks): Perks => (type === 'magpie' ? { ...perks, ...MAGPIE_LOOKS } : perks);

/**
 * A bot's ship: stock, with the hook and the nanobots, so a round's rivals hook and mend as a
 * Host who bought them does; no bot carries the self-destruct, since no bot decides when to blow
 * itself up.
 */
export const BOT_GEAR: Readonly<Perks> = { ...STOCK, hook: true, nanobots: true };

/** What each step of the radiators adds to their cooling (a share of the stock's). */
export const RADIATOR_STEP = 0.15;
/** What each step of the thrusters adds to their push (a share of the stock's). */
export const THRUSTER_STEP = 0.08;
/** What each step of the main drive adds to its push (a share of the stock's). */
export const DRIVE_STEP = 0.05;
/** What each step of the plating takes off every hit (a share of it). */
export const PLATING_STEP = 0.07;

/** The steps of the upgrades a ship shows (see shownLooks) and other browsers are told of (see packLooks). */
export type Looks = { flame: number; neon: number; radiators: number; drive: number; thrusters: number; tubes: number; plating: number };
/** The step a multiplier of an upgrade stands for (`per`: what a step adds), 0 to LEVELS. */
const stepOf = (value: number, per: number) => Math.max(0, Math.min(LEVELS, Math.round((value - 1) / per)));
/** The steps of a ship's upgrades as its perks hold them. */
export const stepsOf = (perks: Perks): Looks => ({
  flame: perks.flame,
  neon: perks.neon,
  radiators: stepOf(perks.cooling, RADIATOR_STEP),
  drive: stepOf(perks.drive, DRIVE_STEP),
  thrusters: stepOf(perks.thrusters, THRUSTER_STEP),
  tubes: perks.tubes,
  plating: stepOf(2 - perks.damage, PLATING_STEP),
});

/**
 * What a ship's hull shows of its upgrades: its steps, but the trophies' as they are built. The
 * Sovereign takes no trimmings and needs none: no stripes, no colored flame, no bolt-ons, no
 * plates renewed, only what its drive and thrusters do (their jets as long and their puffs as
 * large as its steps make them). The Magpie, Lot 7731 as Pim finished it, keeps everything she
 * welded on over the campaign: the third step's stripes, flame, radiator fins and tube racks,
 * fixed, and her plates welded from scraps, never the depot's spares (nor does the campaign's
 * hull before it show any).
 */
export function shownLooks(type: ShipType, perks: Perks): Looks {
  const steps = stepsOf(perks);
  if (type === 'sovereign') return { ...steps, flame: 0, neon: 0, radiators: 0, tubes: 0, plating: 0 };
  if (perks.magpie) return { ...steps, flame: LEVELS, neon: LEVELS, radiators: LEVELS, tubes: LEVELS, plating: 0 };
  if (type === 'magpie') return { ...steps, plating: 0 };
  return steps;
}

/**
 * How far the plating has mended the hull (0 as the depot hands it out .. LEVELS whole, see
 * ship/armor, HURT): an interceptor by its step; Lot 7731 by a step once its bare left flank is
 * closed, and one for each step of its plating.
 */
export function mendedStep(type: ShipType, perks: Perks): number {
  const { plating } = stepsOf(perks);
  if (type !== 'magpie') return plating;
  return perks.bareFlank ? 0 : Math.min(LEVELS, 1 + plating);
}

/**
 * What other browsers are told of a ship's upgrades (a ship state's `lo`), two bits a step from
 * the lowest in the order of LOOK_STEPS: the looks in full, and the radiators (so they heat it in a
 * planet's air as its own browser does, see view/reentry), the main drive (its jet and its plume,
 * which grills them, see ship/plume), the thrusters (their puffs), the torpedo tubes (their
 * racks) and the plating (the plates it renews, see ship/plating), each online at most
 * ONLINE_LEVEL; at most MAX_LOOKS, every step within its cap (fitsLooks).
 */
const LOOK_STEPS: readonly [keyof Looks, number][] = [
  ['flame', LEVELS],
  ['neon', LEVELS],
  ['radiators', ONLINE_LEVEL],
  ['drive', ONLINE_LEVEL],
  ['thrusters', ONLINE_LEVEL],
  ['tubes', ONLINE_LEVEL],
  ['plating', ONLINE_LEVEL],
];
export const packLooks = (perks: Perks) => {
  const steps = stepsOf(perks);
  return LOOK_STEPS.reduce((packed, [key, cap], i) => packed + (Math.min(cap, steps[key]) << (2 * i)), 0);
};
export const MAX_LOOKS = LOOK_STEPS.reduce((packed, [, cap], i) => packed + (cap << (2 * i)), 0);
const stepIn = (looks: number, i: number) => (looks >> (2 * i)) & 3;
/** Whether a `lo` another browser sent holds every step within its cap. */
export const fitsLooks = (looks: number) => looks >= 0 && looks <= MAX_LOOKS && LOOK_STEPS.every(([, cap], i) => stepIn(looks, i) <= cap);
/** Another browser's ship as `lo` tells it (see packLooks): stock but for these steps. */
export function unpackLooks(looks: number, type: ShipType): Perks {
  const step = (key: keyof Looks) => stepIn(looks, LOOK_STEPS.findIndex(([name]) => name === key));
  return hullLooks(type, {
    ...STOCK,
    cooling: 1 + RADIATOR_STEP * step('radiators'),
    drive: 1 + DRIVE_STEP * step('drive'),
    thrusters: 1 + THRUSTER_STEP * step('thrusters'),
    tubes: step('tubes'),
    damage: 1 - PLATING_STEP * step('plating'),
    neon: step('neon'),
    flame: step('flame'),
  });
}

const noLevels = (): Record<UpgradeId, number> => Object.fromEntries(UPGRADES.map((upgrade) => [upgrade.id, 0])) as Record<UpgradeId, number>;

const noGear = (): Record<GearId, boolean> => Object.fromEntries(GEAR.map((gear) => [gear.id, false])) as Record<GearId, boolean>;

export const emptyHangar = (): Hangar => ({ coins: 0, levels: { human: noLevels(), alien: noLevels() }, gear: { human: noGear(), alien: noGear() }, ship: 'human' });

/**
 * The wallet: a Host holds at most what the hangar sells, every step of every upgrade and all the
 * gear of both interceptors (131,000 coins). More would buy nothing, so a round's payout stops
 * there, and the hangar says the wallet is full.
 */
export const WALLET =
  HANGAR_SHIPS.length * (UPGRADES.reduce((sum, upgrade) => sum + upgrade.prices.reduce((a, b) => a + b, 0), 0) + GEAR.reduce((sum, gear) => sum + gear.price, 0));

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** A hangar as the browser kept it, whether a hand put in what no Host can own, and what of it could not be read. */
export interface KeptHangar {
  hangar: Hangar;
  /** Coins beyond the wallet, a step below none or beyond the last, the Sovereign flown without both interceptors complete: only an edit puts these there. */
  cheated: boolean;
  /** What could not be read and counts as stock (the entry, its coins, its levels or one of them): a half-written entry or a format of another version, never a reason to call anyone a cheater. */
  unreadable: string[];
}

/**
 * Reads a hangar the browser kept (none: stock). What is missing or unreadable is stock; an
 * upgrade, a ship or a field this game does not know is passed over. Coins below the wallet are
 * the Host's business, whatever they are.
 */
export function hangarFrom(text: string | null): KeptHangar {
  const kept: KeptHangar = { hangar: emptyHangar(), cheated: false, unreadable: [] };
  if (text === null) return kept;
  const { hangar, unreadable } = kept;
  let entry: unknown;
  try {
    entry = JSON.parse(text);
  } catch {
    entry = undefined;
  }
  if (!isRecord(entry)) {
    unreadable.push('entry');
    return kept;
  }
  const { coins, levels, ship } = entry;
  if (typeof coins === 'number') {
    if (coins > WALLET) kept.cheated = true;
    else hangar.coins = coins;
  } else if (coins !== undefined) unreadable.push('coins');
  if (isRecord(levels)) {
    for (const interceptor of HANGAR_SHIPS) {
      const steps = levels[interceptor];
      if (steps === undefined) continue;
      if (!isRecord(steps)) {
        unreadable.push(`levels.${interceptor}`);
        continue;
      }
      for (const upgrade of UPGRADES) {
        const level = steps[upgrade.id];
        if (level === undefined) continue;
        if (typeof level === 'number' && (level < 0 || level > LEVELS)) kept.cheated = true;
        else if (Number.isInteger(level)) hangar.levels[interceptor][upgrade.id] = level as number;
        else unreadable.push(`levels.${interceptor}.${upgrade.id}`);
      }
    }
  } else if (levels !== undefined) unreadable.push('levels');
  const { gear } = entry;
  if (isRecord(gear)) {
    // a hangar that keeps one set of gear (not one per interceptor) carries it on both
    const shared = GEAR.some(({ id }) => gear[id] !== undefined);
    for (const interceptor of HANGAR_SHIPS) {
      const pieces = shared ? gear : gear[interceptor];
      if (pieces === undefined) continue;
      if (!isRecord(pieces)) {
        unreadable.push(shared ? 'gear' : `gear.${interceptor}`);
        continue;
      }
      for (const { id } of GEAR) {
        if (pieces[id] === undefined) continue;
        if (typeof pieces[id] === 'boolean') hangar.gear[interceptor][id] = pieces[id];
        else unreadable.push(shared ? `gear.${id}` : `gear.${interceptor}.${id}`);
      }
    }
  } else if (gear !== undefined) unreadable.push('gear');
  // the Magpie is the campaign's to give (see Earned.magpieEarned), which the hangar does not hold
  if (ship === 'human' || ship === 'alien' || ship === 'magpie') hangar.ship = ship;
  // the Sovereign is judged only on steps read in full: an unreadable step is no reason to call anyone a cheater
  else if (ship === 'sovereign' && !kept.cheated) {
    if (sovereignEarned(hangar)) hangar.ship = ship;
    else if (unreadable.length === 0) kept.cheated = true;
  }
  return kept;
}

/** A hangar as no Host could own it put right before it is kept: coins within the wallet, every step within its upgrade, the Sovereign only when earned. */
export function keepable(hangar: Hangar): Hangar {
  hangar.coins = Math.min(hangar.coins, WALLET);
  for (const ship of HANGAR_SHIPS) for (const upgrade of UPGRADES) hangar.levels[ship][upgrade.id] = Math.max(0, Math.min(LEVELS, Math.floor(hangar.levels[ship][upgrade.id])));
  if (hangar.ship === 'sovereign' && !sovereignEarned(hangar)) hangar.ship = 'human';
  return hangar;
}

/** The price of the next step of an upgrade of a ship, or null when it is complete. */
export function nextPrice(hangar: Hangar, ship: HangarShip, id: UpgradeId): number | null {
  const level = hangar.levels[ship][id];
  return level < LEVELS ? UPGRADES.find((upgrade) => upgrade.id === id)!.prices[level] : null;
}

/** Buys the next step of an upgrade: true when the coins sufficed. */
export function buy(hangar: Hangar, ship: HangarShip, id: UpgradeId): boolean {
  const price = nextPrice(hangar, ship, id);
  if (price === null || price > hangar.coins) return false;
  hangar.coins -= price;
  hangar.levels[ship][id]++;
  return true;
}

/** Buys a piece of gear for an interceptor: true when the coins sufficed and it did not carry it yet. */
export function buyGear(hangar: Hangar, ship: HangarShip, id: GearId): boolean {
  const price = GEAR.find((gear) => gear.id === id)!.price;
  if (hangar.gear[ship][id] || price > hangar.coins) return false;
  hangar.coins -= price;
  hangar.gear[ship][id] = true;
  return true;
}

/** Every upgrade of an interceptor bought to its last step. */
export const complete = (hangar: Hangar, ship: HangarShip) => UPGRADES.every((upgrade) => hangar.levels[ship][upgrade.id] >= LEVELS);

/** The Sovereign is earned: both interceptors complete. */
export const sovereignEarned = (hangar: Hangar) => HANGAR_SHIPS.every((ship) => complete(hangar, ship));

/** Pays out a round: its points in coins (never negative), as far as the wallet holds them. Returns the coins paid. */
export function payOut(hangar: Hangar, points: number): number {
  const coins = Math.max(0, Math.min(Math.floor(points * COINS_PER_POINT), WALLET - hangar.coins));
  hangar.coins += coins;
  return coins;
}

/** What the Host owns: Solar Coins, the upgrades of its ships, the ship it flies (see hangarFrom). */
export const HANGAR_KEY = 'solartournament.hangar';
/** The flight school's courses a Host has completed (a list); once the basic training is among them, the menu leads with the solo round. */
export const SCHOOL_DONE_KEY = 'solartournament.school';
/** The Host's best score of a round of the Games. */
export const BEST_SCORE_KEY = 'solartournament.best';
/** The ships on show above the logo, in the order the arrows step through them. */
const SHOWN: readonly TournamentShip[] = ['human', 'alien', 'sovereign', 'magpie'];

/** What only the game answers or shows of what the Host has earned. */
export interface EarnedCues {
  /** The campaign is done (its last mission flown): the Magpie is the Host's. */
  magpieDone(): boolean;
  /** The kept entries were read: `cheated`, they hold what no Host can own and were not taken. */
  read(cheated: boolean): void;
}

/**
 * What the Host has earned as the browser keeps it: the hangar, the courses of the flight school
 * completed, the best score, and the ship flown and the one on show. A value only a hand puts
 * there (see hangarFrom) is named on screen and not used: the game goes on with what it last read
 * (stock, when it read nothing yet), until the entry holds possible values again or is cleared;
 * nothing is kept over a hangar a hand edited. What cannot be read counts as stock, with a
 * warning in development only.
 */
export class Earned {
  hangar = emptyHangar();
  coursesDone = new Set<SchoolCourse>();
  /** The browser keeps values no Host can own: the screen says what it thinks of that, and nothing is kept over them. */
  tampered = false;
  /** The ship the Host flies, and the one on show above the logo. */
  selectedShip: TournamentShip = 'human';
  shipShown: TournamentShip = 'human';
  /** The hangar's and the completed courses' entries as last read, so a change to them is noticed. */
  private kept: [string | null, string | null] = [null, null];

  constructor(private readonly cues: EarnedCues) {}

  /** Reads the hangar and the completed courses as the browser keeps them. */
  read() {
    this.kept = [storageGet(HANGAR_KEY), storageGet(SCHOOL_DONE_KEY)];
    const { hangar, cheated, unreadable } = hangarFrom(this.kept[0]);
    const courses = coursesFrom(this.kept[1]);
    if (import.meta.env.DEV && unreadable.length > 0) console.warn(`unreadable in ${HANGAR_KEY}, taken as stock: ${unreadable.join(', ')}`);
    if (import.meta.env.DEV && !courses) console.warn(`${SCHOOL_DONE_KEY} unreadable, taken as no course`);
    this.coursesDone = courses ?? new Set();
    this.tampered = cheated;
    if (!cheated) {
      this.hangar = hangar;
      if (hangar.ship === 'magpie' && !this.magpieEarned()) hangar.ship = 'human';
      this.selectedShip = this.shipShown = hangar.ship;
    }
    this.cues.read(cheated);
  }

  /** Reads the kept entries again when they changed since (another tab, or a hand). */
  watch() {
    if (storageGet(HANGAR_KEY) !== this.kept[0] || storageGet(SCHOOL_DONE_KEY) !== this.kept[1]) this.read();
  }

  /** Keeps the hangar (put right, see keepable) or the completed courses; never over a hangar a hand edited, which is named first and stays until the Host puts it right. */
  keep(key: typeof HANGAR_KEY | typeof SCHOOL_DONE_KEY) {
    this.watch();
    if (this.tampered && key === HANGAR_KEY) return;
    storageSet(key, key === HANGAR_KEY ? JSON.stringify(keepable(this.hangar)) : JSON.stringify([...this.coursesDone]));
    this.kept = [storageGet(HANGAR_KEY), storageGet(SCHOOL_DONE_KEY)];
  }

  /** The Magpie is the Host's for the Games once the campaign is done (its last mission flown). */
  magpieEarned() {
    return this.cues.magpieDone();
  }

  /** Whether the Host has earned a ship: the interceptors always, the trophies once won. */
  earned(ship: TournamentShip) {
    return ship === 'sovereign' ? sovereignEarned(this.hangar) : ship === 'magpie' ? this.magpieEarned() : true;
  }

  /** The next (`step` 1) or the previous (-1) ship on show; one that is earned becomes the ship the Host flies, kept. Returns whether it did. */
  turn(step: number): boolean {
    this.shipShown = SHOWN[(SHOWN.indexOf(this.shipShown) + step + SHOWN.length) % SHOWN.length];
    if (!this.earned(this.shipShown)) return false;
    this.selectedShip = this.hangar.ship = this.shipShown;
    this.keep(HANGAR_KEY);
    return true;
  }

  /** The best score a round of the Games has brought. */
  get best() {
    const kept = Number(storageGet(BEST_SCORE_KEY) ?? 0);
    // an unreadable entry would never be beaten
    return Number.isFinite(kept) ? kept : 0;
  }

  /**
   * A round of the Games ends with `score` for the own clone: a new best is kept, and its points
   * are paid out in coins and kept unless the Host only watched. A round that `counts` not (the
   * flight school's training, a trial of the campaign, which pays in the campaign's own coin)
   * brings neither. Returns the coins paid.
   */
  settle(score: number, counts: boolean, watched: boolean): number {
    if (counts && score > this.best) storageSet(BEST_SCORE_KEY, String(score));
    const coins = counts && !watched ? payOut(this.hangar, score) : 0;
    if (coins > 0) this.keep(HANGAR_KEY);
    return coins;
  }
}

/** Torpedoes a clone carries beyond the standard load for the steps of its tubes: two at the first step and two more at the third. */
export const tubeTorpedoes = (level: number) => 2 * Math.ceil(level / 2);

/** How a ship flies with the steps it has (a trophy: every step), online at most ONLINE_LEVEL of each but the looks. */
export function perksOf(hangar: Hangar, ship: TournamentShip, online: boolean): Perks {
  const step = (id: UpgradeId) => {
    const level = trophy(ship) ? LEVELS : hangar.levels[ship][id];
    return online ? Math.min(level, ONLINE_LEVEL) : level;
  };
  const look = (id: UpgradeId) => (trophy(ship) ? LEVELS : hangar.levels[ship][id]);
  const gear = (id: GearId) => trophy(ship) || hangar.gear[ship][id];
  return hullLooks(ship, {
    ...STOCK,
    cooling: 1 + RADIATOR_STEP * step('radiators'),
    thrusters: 1 + THRUSTER_STEP * step('thrusters'),
    drive: 1 + DRIVE_STEP * step('drive'),
    torpedoes: tubeTorpedoes(step('tubes')),
    tubes: step('tubes'),
    damage: 1 - PLATING_STEP * step('plating'),
    neon: look('neon'),
    flame: look('flame'),
    // the gear counts in full online too (see GEAR)
    hook: gear('hook'),
    nanobots: gear('nanobots'),
    selfDestruct: gear('selfDestruct'),
  });
}
