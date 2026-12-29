import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateTowards } from '../detthree';
import { t } from '../i18n/i18n';
import { Bot, evenSkills, pressOn, skillsFrom, type Skill } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { MASS } from '../world/bodies';
import { raySphere, type AsteroidField } from '../world/asteroids';
import type { Raiders, Rivals } from '../game/botbrief';
import { BOT_GEAR, hullLooks } from '../game/hangar';
import type { Cabin, Destroyed } from '../game/ports';
import { CAMPAIGN, RASK } from '../music/lines';
import { CUTTER_HEAT, CUTTER_REACH, HABIT_NEAR, PROLOGUE, takeChip, takeTag, type Campaign, type Mission } from './campaign';
import { CHIPS, isHuntPlace, tagId, tagOf, TAGS_PER_PLACE, type HuntPlace } from './finds';
import { chipId, type Find, type Hunt } from './hunt';
import { coinText } from './texts';
import { RacingLine } from '../game/racingline';
import type { SchoolContext } from '../game/school';
import { lookingAt } from '../game/spawn';

/** A claim-jumper (see DrillActors.jumpers) holds SAW_DISTANCE off its rig (units, 400 m); what it sees and heeds there, see game/botbrief. */
export const SAW_DISTANCE = 8000;
/** The claim-jumpers' side (see Ship.team): the three brothers fight together, the Host stays on none. */
export const JUMPER_TEAM = 1;
/** The side the Host and a mission's wingman fly on (see SchoolContext.wingman), apart from the raiders'. */
export const ALLY_TEAM = 2;
/** The ids of the raiders that turn up in an ambush, apart from the actors' they shoot down (`jumper0` …), so no streak or wreck of one is taken for the other's. */
const AMBUSH_PREFIX = 'raider';
/** A mission's race rivals (see DrillActors.racers): their names, the Rockborn kids', and how far apart they start beside the Host (units, 60 m). */
const RIVAL_NAMES = ['Nix', 'Bean', 'Spark'];
const RIVAL_GAP = 1200;

/** Where a claim-jumper and a rival start, where a flock's ship looks as it is set out, and the way up they are turned by. */
const jumperAt = new THREE.Vector3();
const rivalAt = new THREE.Vector3();
const flockAhead = new THREE.Vector3();
/** A ship of a flock turns its nose into the way it is held along, this fast at most (rad/s); one moved less than FLOCK_STILL in a step (units) keeps it where it points. */
const FLOCK_TURN = 1.5;
const FLOCK_STILL = 5;
const upward = new THREE.Vector3();
const facing = new THREE.Matrix4();
/** A gunner's shot: its direction, its end, and where it passed the own hull. */
const shotDirection = new THREE.Vector3();
const shotEnd = new THREE.Vector3();
const shotHit = new THREE.Vector3();

/** The round as the drill's people read it: its clock and own clone, its ships as a drill adds and takes them, and a ship's death. */
export interface DrillWorld {
  readonly time: number;
  readonly me: Ship | null;
  /** A ship of the drill's in the round, flown by no Host (a drill's ships carry its lean load). */
  addShip(id: string, name: string, type: 'human' | 'alien'): Ship;
  removeShip(ship: Ship): void;
  /** A bot of the drill's, flown with the round's bots from now on. */
  enlist(bot: Bot): void;
  readonly destroyed: Destroyed;
}

/** What only the game shows of the drill's people: a gunner's beam from `from` to `to`, and where it sparked on the own hull (null: it missed). */
export interface DrillCues {
  gunnerShot(from: THREE.Vector3, to: THREE.Vector3, hit: THREE.Vector3 | null): void;
}

/**
 * The people a drill of the flight school or a job of the campaign sets out (see SchoolContext):
 * the target drone, the sparring bot, a mission's raiders (`jumpers`), its race rivals
 * (`racers`), its wingman and a flock held in formation; spawned and taken away as the drills
 * ask, and none of them printed again once shot down (see staysDown). The game and the job
 * harness (src/test/jobs) both run them through this.
 */
export class DrillActors {
  /** The flight school's target drone. */
  drone: Ship | null = null;
  /** The flight school's sparring bot, and whether it may fire. */
  sparring: { bot: Bot; armed: boolean } | null = null;
  /** A mission's wingman (see SchoolContext.wingman): a bot on the Host's side, ALLY_TEAM, no clone after its death. */
  ally: Bot | null = null;
  /** A drill's flock (see SchoolContext.flock): ships held where the drill puts them, flying no will of their own (the Parade's other new Hosts' clones). */
  readonly flockShips: Ship[] = [];
  /** When the flock was put in its places last (s). */
  private flockedAt = 0;
  /**
   * A mission's raiders at a target (see campaign/missions): the Saw Brothers sawing at a rig
   * (`rock` the rock it stands on), or scrappers at an ore barge (no rock: the hull the drill set
   * out), or guards of a hull (the Tallymen at their tug), who fight every ship they see, or the
   * Loose at a convoy of ice tugs (`hooks`), whose shots at it are harpoons; their bots, the
   * target's middle (moved with it), how far off it they hold, their hits on it so far; with
   * `spares`, they never finish a clone (see game/laser, SPARED_HULL).
   */
  jumpers: Raiders | null = null;
  /**
   * A mission's race (see campaign/missions, The Peak Run): its rival bots, the rings and their
   * facings and the radius of their openings, the racing line round them, the laps; each rival's rings passed and the side of its
   * next ring's plane it was on; the rivals that finished.
   */
  racers: Rivals | null = null;
  /** How many claim-jumpers, raiders and guards were sent so far: each gets an id of its own (`jumper0`, `jumper1` …), a wave in turns never taking a fallen one's, so no streak or wreck of one is taken for the next's. */
  private jumperSerial = 0;

  constructor(
    private readonly world: DrillWorld,
    private readonly cues: DrillCues,
  ) {}

  /** The round over: nobody of the drill's is left (the ships themselves go with the round's). */
  clear() {
    this.drone = null;
    this.flockShips.length = 0;
    this.sparring = null;
    this.ally = null;
    this.jumpers = null;
    this.racers = null;
  }

  /** The Host's habits are counted (see campaign/campaign, Habits): in a mission's fight (`mission`) against raiders who fire in earnest, until Blackout is done. */
  learning(campaign: Campaign, mission: boolean): boolean {
    return mission && !!this.jumpers && !this.jumpers.blanks && !campaign.done.includes('blackout');
  }

  /** A beam of the Host's in a fight: a shot, and a hit if it ended on a raider. Kept with the campaign's next change. */
  countShot(campaign: Campaign, mission: boolean, struck: Ship | null) {
    if (!this.learning(campaign, mission)) return;
    const habits = campaign.habits;
    habits.shots++;
    if (struck && this.jumpers!.bots.some((bot) => bot.ship === struck)) habits.hits++;
  }

  /** The seconds of fight while a raider is alive, and those of them with the nearest within HABIT_NEAR. Kept with the campaign's next change. */
  watchHabits(campaign: Campaign, mission: boolean, me: Ship | null, dt: number) {
    if (!me?.alive || !this.learning(campaign, mission)) return;
    let nearest = Infinity;
    for (const bot of this.jumpers!.bots) if (bot.ship.alive) nearest = Math.min(nearest, bot.ship.flight.position.distanceTo(me.flight.position));
    if (nearest === Infinity) return;
    campaign.habits.fight += dt;
    if (nearest < HABIT_NEAR) campaign.habits.near += dt;
  }

  /** A ship of the drill's shot down stays down: the drone, the sparring bot, the wingman, a raider, a race rival. */
  staysDown(ship: Ship): boolean {
    return ship === this.drone || ship === this.sparring?.bot.ship || ship === this.ally?.ship || this.isRaider(ship) || !!this.racers?.bots.some((b) => b.ship === ship);
  }

  /** Whether a ship is one of the mission's raiders. */
  isRaider(ship: Ship | null): boolean {
    return !!this.jumpers?.bots.some((b) => b.ship === ship);
  }

  /** A mission's raiders: two press the fight on the Host, the rest held back (see bots, pressOn). */
  press(me: Ship) {
    if (this.jumpers) pressOn(this.jumpers.bots, me);
  }

  /** The target drone keeps its drive turned to the pilot, wherever the pilot flies: the drills train hitting the drive, not getting around the armor. */
  turnDrone(ship: Ship, me: Ship) {
    if (ship === this.drone && me.alive) ship.flight.orientation.setFromRotationMatrix(facing.lookAt(me.flight.position, ship.flight.position, me.flight.up(upward)));
  }

  // ---- the target drone and the sparring bot ----

  /** A defenseless target for the flight school, its drive towards the pilot: the one place a laser hurts. */
  spawnDrone(position: THREE.Vector3, velocity: THREE.Vector3, name = t('Target drone'), mass: number = MASS.ship) {
    const me = this.world.me!;
    this.drone ??= this.world.addShip('drone', name, me.type === 'human' ? 'alien' : 'human');
    this.drone.name = name;
    this.drone.body.mass = mass;
    this.drone.spawn(position, lookingAt(me.flight.position, position, me.flight.up(upward)), this.world.time);
    this.drone.flight.velocity.copy(velocity);
    this.drone.protectedUntil = this.world.time;
  }

  removeDrone() {
    if (this.drone) this.world.removeShip(this.drone);
    this.drone = null;
  }

  /** The flight school's sparring bot, facing the pilot; an unarmed one only flies. */
  spawnSparring(position: THREE.Vector3, armed: boolean, skill: number) {
    const me = this.world.me!;
    if (this.sparring) this.world.removeShip(this.sparring.bot.ship);
    const ship = this.world.addShip('sparring', t('Sparring bot'), me.type === 'human' ? 'alien' : 'human');
    const bot = new Bot(ship, evenSkills(skill));
    bot.armed = armed;
    this.world.enlist(bot);
    this.sparring = { bot, armed };
    ship.spawn(position, lookingAt(position, me.flight.position, me.flight.up(upward)), this.world.time);
    ship.protectedUntil = this.world.time;
  }

  removeSparring() {
    if (this.sparring) this.world.removeShip(this.sparring.bot.ship);
    this.sparring = null;
  }

  /**
   * A flight school gunner's shot: a red beam from a point through another and on. It costs
   * no hull; a beam that passes the own ship closer than its radius sparks on it and shakes
   * the link, so the pilot sees a jink that came too late.
   */
  drillShot(from: THREE.Vector3, through: THREE.Vector3): boolean {
    const me = this.world.me!;
    const direction = shotDirection.subVectors(through, from).normalize();
    const end = shotEnd.copy(from).addScaledVector(direction, from.distanceTo(through) * 2);
    const distance = raySphere(from, direction, me.flight.position, me.radius);
    this.cues.gunnerShot(from, end, distance === null ? null : shotHit.copy(from).addScaledVector(direction, distance));
    return distance !== null;
  }

  // ---- a mission's raiders ----

  /**
   * Raiders at a target (see jumpers): `count` bots of `skill` named from `names` around it,
   * `hold` off it, each firing at it while no ship comes near (see BotBrief.sawPoint); `rock` the rock a
   * rig stands on, or null for a hull of the drill's; `guard`: guarding it instead.
   */
  spawnJumpers(rock: string | null, rig: THREE.Vector3, count: number, skill: Skill | readonly Skill[], names: readonly string[] = ['Saw'], hold = SAW_DISTANCE, guard = false, hooks = false, prefix = 'jumper') {
    this.removeJumpers();
    const bots: Bot[] = [];
    for (let i = 0; i < count; i++) {
      const ship = this.world.addShip(`${prefix}${this.jumperSerial++}`, names[i % names.length], i % 2 ? 'alien' : 'human');
      // brothers: one side, never at each other
      ship.team = JUMPER_TEAM;
      const bot = new Bot(ship, skillsFrom(Array.isArray(skill) ? (skill[i] ?? skill[skill.length - 1]) : (skill as Skill)));
      this.world.enlist(bot);
      bots.push(bot);
      const angle = (i / count) * Math.PI * 2;
      const at = jumperAt.set(cos(angle) * hold, hold * 0.5, sin(angle) * hold).add(rig);
      ship.spawn(at, lookingAt(at, rig, upward.set(0, 1, 0)), this.world.time);
      ship.protectedUntil = this.world.time;
    }
    this.jumpers = { bots, rock, rig: rig.clone(), hold, hits: 0, guard, hooks, spares: false, blanks: false };
  }

  moveJumpers(to: THREE.Vector3) {
    this.jumpers?.rig.copy(to);
  }

  removeJumpers() {
    for (const bot of this.jumpers?.bots ?? []) this.world.removeShip(bot.ship);
    this.jumpers = null;
  }

  get jumpersDown(): number {
    return this.jumpers?.bots.filter((b) => !b.ship.alive).length ?? 0;
  }

  get rigWear(): number {
    return this.jumpers?.hits ?? 0;
  }

  brawl() {
    for (const bot of this.jumpers?.bots ?? []) bot.ship.team = -1;
  }

  blanks() {
    if (!this.jumpers) return;
    this.jumpers.blanks = true;
    // a torpedo homes on what it locked and cannot be fired wide: the actors' tubes are empty
    for (const bot of this.jumpers.bots) bot.ship.torpedoes = 0;
  }

  cutterGear() {
    for (const bot of [...(this.jumpers?.bots ?? []), ...(this.racers?.bots ?? [])]) {
      bot.ship.outfit({ ...bot.ship.perks, laserReach: CUTTER_REACH, laserHeat: CUTTER_HEAT });
      bot.ship.torpedoes = 0;
    }
  }

  armLeader() {
    const leader = this.jumpers?.bots[0]?.ship;
    leader?.outfit(hullLooks(leader.type, BOT_GEAR));
  }

  ambush(count: number, skill: number, names: readonly string[], hold: number) {
    const actors = this.jumpers?.bots.map((bot) => bot.ship) ?? [];
    const rig = this.jumpers?.rig ?? new THREE.Vector3();
    // the actors stay out of the new raiders' removal: they go down to them instead
    this.jumpers = null;
    this.spawnJumpers(null, rig, count, skill, names, hold, false, false, AMBUSH_PREFIX);
    const raiders = this.jumpers!.bots;
    actors.forEach((actor, i) => {
      if (actor.alive) this.world.destroyed(actor, raiders[i % raiders.length].ship, null, 'laser');
      this.world.removeShip(actor);
    });
  }

  get jumperKills(): number[] {
    return this.jumpers?.bots.map((bot) => bot.ship.kills) ?? [];
  }

  get leaderHull(): number {
    return this.jumpers?.bots[0]?.ship.hull ?? 0;
  }

  spareClones() {
    if (this.jumpers) this.jumpers.spares = true;
    if (this.racers) this.racers.spares = true;
  }

  standDown(to: THREE.Vector3) {
    if (!this.jumpers) return;
    this.jumpers.guard = false;
    this.jumpers.rig.copy(to);
    this.jumpers.hold = 0;
  }

  jumperNear(point: THREE.Vector3, reach: number): boolean {
    return !!this.jumpers?.bots.some((bot) => bot.ship.alive && bot.ship.flight.position.distanceTo(point) < reach);
  }

  get leaderDown(): boolean {
    return !!this.jumpers && !this.jumpers.bots[0].ship.alive;
  }

  // ---- a mission's race rivals ----

  /** A mission's rivals at the start of their race (see racers): `count` bots of `skill` (or each of its own `skills`) named from `names`, beside `start`, facing the first of the openings (`radius` theirs). */
  spawnRacers(rings: THREE.Vector3[], normals: THREE.Vector3[], radius: number, laps: number, count: number, skill: number, start: THREE.Vector3, names: readonly string[] = RIVAL_NAMES, skills?: readonly number[]) {
    this.removeRacers();
    const bots: Bot[] = [];
    for (let i = 0; i < count; i++) {
      const ship = this.world.addShip(`racer${i}`, names[i % names.length], i % 2 ? 'human' : 'alien');
      const bot = new Bot(ship, evenSkills(skills?.[i] ?? skill));
      this.world.enlist(bot);
      bots.push(bot);
      const at = rivalAt.set((i + 1) * RIVAL_GAP * (i % 2 ? 1 : -1), 0, 0).applyQuaternion(lookingAt(start, rings[0], upward.set(0, 1, 0))).add(start);
      ship.spawn(at, lookingAt(at, rings[0], upward.set(0, 1, 0)), this.world.time);
      ship.protectedUntil = this.world.time;
    }
    this.racers = { bots, rings, normals, radius, line: new RacingLine(rings, true), laps, passed: bots.map(() => 0), sides: bots.map(() => NaN), openings: bots.map(() => ({ center: rings[0], facing: normals[0], radius })), finished: 0, spares: false };
  }

  removeRacers() {
    for (const bot of this.racers?.bots ?? []) this.world.removeShip(bot.ship);
    this.racers = null;
  }

  get racersFinished(): number {
    return this.racers?.finished ?? 0;
  }

  // ---- a mission's wingman and flock ----

  /** A wingman on the Host's side (see SchoolContext.wingman), facing the way the Host looks up. */
  wingman(name: string, skill: Skill, at: THREE.Vector3) {
    this.removeWingman();
    const me = this.world.me!;
    const ship = this.world.addShip('wingman', name, 'human');
    const bot = new Bot(ship, skillsFrom(skill));
    this.world.enlist(bot);
    this.ally = bot;
    ship.team = me.team = ALLY_TEAM;
    ship.spawn(at, lookingAt(at, me.flight.position, me.flight.up(upward)), this.world.time);
    ship.protectedUntil = this.world.time;
  }

  /** The wingman gone, and the Host on no side again. */
  removeWingman() {
    if (this.ally) this.world.removeShip(this.ally.ship);
    this.ally = null;
    const me = this.world.me;
    if (me) me.team = -1;
  }

  flock(positions: readonly THREE.Vector3[], names: readonly string[], velocity: THREE.Vector3, burning = false) {
    const dt = Math.max(0, this.world.time - this.flockedAt);
    this.flockedAt = this.world.time;
    while (this.flockShips.length > positions.length) this.world.removeShip(this.flockShips.pop()!);
    positions.forEach((at, i) => {
      let ship = this.flockShips[i];
      if (!ship) {
        ship = this.world.addShip(`flock${i}`, names[i % names.length], i % 2 ? 'alien' : 'human');
        ship.spawn(at, lookingAt(at, flockAhead.copy(at).add(velocity), upward.set(0, 1, 0)), this.world.time);
        // in formation, never a target
        ship.protectedUntil = Infinity;
        this.flockShips.push(ship);
      }
      if (dt > 0 && at.distanceTo(ship.flight.position) > FLOCK_STILL) rotateTowards(ship.flight.orientation, lookingAt(ship.flight.position, at, upward.set(0, 1, 0)), FLOCK_TURN * dt);
      ship.flight.position.copy(at);
      ship.flight.velocity.copy(velocity);
      if (burning) ship.loudAt = this.world.time;
    });
  }
}

/** The round as the campaign's finds read it: the job in hand (null: none), whether the clone stands in a scene in person, the place, its field, the clock and the campaign, changed and kept through `keepCampaign`. */
export interface FindWorld {
  readonly mission: Mission | null;
  readonly inPerson: boolean;
  readonly venue: { readonly id: string };
  readonly field: AsteroidField;
  readonly time: number;
  readonly campaign: Campaign;
  keepCampaign(change: (campaign: Campaign) => void): void;
}

/** What only the game shows of a find: its words up on screen as a recording (see music/transmission, showRecorded), and a chip's track to play from now. */
export interface FindCues {
  recorded(speaker: string, words: string, seconds: number): void;
  playChip(title: string): void;
}

/**
 * The black boxes and data chips of the place a job of the campaign is flown at (see
 * campaign/hunt), in the cockpit only: Nicole names the nearest within its ping once a visit, and
 * the hull takes what it flies within reach of. A black box's last words go up on screen, its
 * place's last one brings the families' reward over Rask's comm; a chip's track plays next.
 */
export class Finds {
  /** The finds Nicole has named on this visit, and the place of the visit. */
  private readonly pinged = new Set<string>();
  private pingedAt: HuntPlace | null = null;

  constructor(
    private readonly world: FindWorld,
    private readonly hunt: Pick<Hunt, 'update'>,
    private readonly cabin: Cabin,
    private readonly cues: FindCues,
  ) {}

  /** The visit over (a job left for the menu): the next one names its finds again. */
  leave() {
    this.pingedAt = null;
  }

  /** One step of the own clone `me` at the place: the nearest find named, the one within reach taken. */
  seek(me: Ship) {
    const world = this.world;
    // nothing is hidden for the prologue's link: Nicole's HUD boots with the bare few (see CampaignRun.booted)
    const place = world.mission && world.mission.id !== PROLOGUE && !world.inPerson && isHuntPlace(world.venue.id) ? world.venue.id : null;
    // each find named once a visit: a scene in person on the way (no place) keeps what was named
    if (place && place !== this.pingedAt) {
      this.pinged.clear();
      this.pingedAt = place;
    }
    const found = (id: string) => world.campaign.tags.includes(id) || world.campaign.chips.some((chip) => chipId(chip) === id);
    const { near, take } = this.hunt.update(place, world.field, found, me.alive ? me.flight.position : null, world.time);
    if (near && !this.pinged.has(near.id) && this.cabin.say(near.kind === 'tag' ? CAMPAIGN.blackBoxPing : CAMPAIGN.chipPing, 'chatter')) this.pinged.add(near.id);
    if (take && place) this.take(take, place);
  }

  /** A find taken: kept with the campaign, and what it holds shown, played or paid. */
  private take(find: Find, place: HuntPlace) {
    const world = this.world;
    this.pinged.add(find.id);
    this.cabin.beep(1320, 0.12, 0.15);
    if (find.kind === 'chip') {
      world.keepCampaign((campaign) => takeChip(campaign, place));
      this.cabin.say(CAMPAIGN.chipTaken, 'urgent');
      this.cues.recorded('Radio 2584', t('Found on a data chip: {title}', { title: CHIPS[place] }), 8);
      this.cues.playChip(CHIPS[place]);
      return;
    }
    let paid: ReturnType<typeof takeTag> = null;
    world.keepCampaign((campaign) => (paid = takeTag(campaign, find.id)));
    const { tag } = tagOf(find.id)!;
    this.cabin.say(CAMPAIGN.blackBoxTaken, 'urgent');
    this.cues.recorded(`${tag.name} · ${t(tag.role)}`, t(tag.words), 10);
    const reward = paid as ReturnType<typeof takeTag>;
    if (!reward?.complete) {
      this.cabin.flash(world.time, t('Black box {n} of {total} here', { n: this.tagsAt(place), total: TAGS_PER_PLACE }), 3);
      return;
    }
    // the families' reward, over Rask's comm once Nicole has said her line
    this.cabin.say(RASK.families, 'lesson');
    this.cabin.flash(world.time, world.campaign.held ? t('The families pay {kept} ☉.', { kept: coinText(reward.kept) }) : t('The families pay {kept} ☉ for you, {cut} ☉ for the yard.', { kept: coinText(reward.kept), cut: coinText(reward.cut) }), 5);
  }

  /** How many of a place's black boxes the campaign has found. */
  tagsAt(place: HuntPlace): number {
    return Array.from({ length: TAGS_PER_PLACE }, (_, index) => tagId(place, index)).filter((id) => this.world.campaign.tags.includes(id)).length;
  }
}

/** What of the flight school's context the drill's people answer (see lendActors). */
export type ActorContext = Pick<
  SchoolContext,
  | 'drone'
  | 'spawnDrone'
  | 'removeDrone'
  | 'bot'
  | 'spawnBot'
  | 'removeBot'
  | 'fireAt'
  | 'spawnJumpers'
  | 'moveJumpers'
  | 'removeJumpers'
  | 'jumpersDown'
  | 'rigWear'
  | 'brawl'
  | 'blanks'
  | 'cutterGear'
  | 'armLeader'
  | 'ambush'
  | 'jumperKills'
  | 'leaderHull'
  | 'spareClones'
  | 'standDown'
  | 'jumperNear'
  | 'leaderDown'
  | 'spawnRacers'
  | 'removeRacers'
  | 'racersFinished'
  | 'wingman'
  | 'removeWingman'
  | 'flock'
>;

/**
 * Lays the drill's people onto a flight school's context (`context`, the game's or the job
 * harness's): every member of ActorContext answered by `actors`, its values read as they are now.
 */
export function lendActors<T extends object>(context: T, actors: DrillActors): T & ActorContext {
  const lent: ActorContext = {
    get drone() {
      return actors.drone;
    },
    spawnDrone: (position, velocity, name, mass) => actors.spawnDrone(position, velocity, name, mass),
    removeDrone: () => actors.removeDrone(),
    get bot() {
      return actors.sparring?.bot.ship ?? null;
    },
    spawnBot: (position, armed, skill) => actors.spawnSparring(position, armed, skill),
    removeBot: () => actors.removeSparring(),
    fireAt: (from, through) => actors.drillShot(from, through),
    spawnJumpers: (rock, rig, count, skill, names, hold, guard, hooks) => actors.spawnJumpers(rock, rig, count, skill, names, hold, guard, hooks),
    moveJumpers: (to) => actors.moveJumpers(to),
    removeJumpers: () => actors.removeJumpers(),
    get jumpersDown() {
      return actors.jumpersDown;
    },
    get rigWear() {
      return actors.rigWear;
    },
    brawl: () => actors.brawl(),
    blanks: () => actors.blanks(),
    cutterGear: () => actors.cutterGear(),
    armLeader: () => actors.armLeader(),
    ambush: (count, skill, names, hold) => actors.ambush(count, skill, names, hold),
    get jumperKills() {
      return actors.jumperKills;
    },
    get leaderHull() {
      return actors.leaderHull;
    },
    spareClones: () => actors.spareClones(),
    standDown: (to) => actors.standDown(to),
    jumperNear: (point, reach) => actors.jumperNear(point, reach),
    get leaderDown() {
      return actors.leaderDown;
    },
    spawnRacers: (rings, normals, radius, laps, count, skill, start, names, skills) => actors.spawnRacers(rings, normals, radius, laps, count, skill, start, names, skills),
    removeRacers: () => actors.removeRacers(),
    get racersFinished() {
      return actors.racersFinished;
    },
    wingman: (name, skill, at) => actors.wingman(name, skill, at),
    removeWingman: () => actors.removeWingman(),
    flock: (positions, names, velocity, burning) => actors.flock(positions, names, velocity, burning),
  };
  return Object.defineProperties(context, Object.getOwnPropertyDescriptors(lent)) as T & ActorContext;
}
