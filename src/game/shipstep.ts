import * as THREE from 'three';
import type { DrillActors } from '../campaign/drillhost';
import { devlog } from '../devlog';
import { t, decimals } from '../i18n/i18n';
import { IDLE, type Controls } from '../input/input';
import { COMPUTER } from '../music/lines';
import type { Bot, Turns } from '../ship/bots';
import type { Ground } from '../ship/flight';
import type { Ship } from '../ship/ship';
import { ARENA_GRACE } from '../world/arena';
import type { ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import type { BotBrief, Raiders } from './botbrief';
import type { CometPlay } from './cometplay';
import type { ShipContacts } from './contacts';
import type { Director } from './director';
import { outside, shaded, type Environment } from './environment';
import type { Helm } from './helm';
import { onDrive, sparesClones, sparesDrives } from './laser';
import type { Cabin } from './ports';
import type { Course } from './race';
import type { RacePlay } from './raceplay';
import { FLARE_BURN, FLARE_HEAT, FLARE_SHADE, flareClearance } from './survival';
import type { SurvivalPlay } from './survivalplay';

/**
 * Every ship of a round stepped in the game's order, between the bots' turns dealt and the ships
 * meeting each other (see Game.updateRound): a ship another browser runs followed, a dead one's
 * next clone (the last clone's black screen, the own clone's sponsor break), a bot told and
 * thinking, the opening's clamps, a raider holding its fire, the shove, the dodge, the pull from
 * outside, the shade and the sun, the flight model and its laser, the strain logged, friction,
 * the race's gates, the arena's edge, the flare, the contacts, the comet and wreckage, a drive's
 * plume; and the own clone's status line on the HUD. What only the game shows goes out through
 * `StepCues`.
 */

/** How long the screen stays black when the last clone dies, with no printer for the next (see Drill.lastClone; s). */
export const NO_CLONE_SECONDS = 4;
/** What a raider holding its fire changes of its controls (see sparesClones). */
const NO_FIRE = { fire: false } as const;
/** The pull from outside on the ship stepped, reused ship after ship. */
const gravity = new THREE.Vector3();

/** The round as its ships' step reads it each time: the round replaces its ships, field, course and school. */
export interface StepWorld {
  readonly ships: readonly Ship[];
  readonly bots: readonly Bot[];
  readonly field: AsteroidField;
  readonly scrapes: { readonly enabled: boolean };
  readonly school: { readonly lastClone: boolean } | null;
  readonly course: Course | null;
  readonly roundOver: boolean;
  readonly survival: boolean;
  readonly venue: Pick<ArenaProfile, 'sunlight'>;
  readonly sunDirection: THREE.Vector3;
  readonly jumpers: Raiders | null;
  readonly spectating: boolean;
  readonly brakePhase: 'off' | 'brake' | 'return';
}

/** The parts of the round a ship's step goes through, in its order. */
export interface StepParts {
  readonly actors: Pick<DrillActors, 'staysDown' | 'turnDrone'>;
  readonly lastStanding: Pick<SurvivalPlay, 'out' | 'watching'>;
  readonly turns: Pick<Turns, 'has'>;
  readonly botBrief: Pick<BotBrief, 'think' | 'act'>;
  readonly environment: Pick<Environment, 'friction' | 'keepInArena' | 'burn' | 'scorch'>;
  readonly race: Pick<RacePlay, 'passGates'>;
  readonly shipContacts: Pick<ShipContacts, 'scrapeRemote' | 'collide' | 'hitWreckage'>;
  readonly cometPlay: Pick<CometPlay, 'strike'>;
  readonly director: Pick<Director, 'handPickedUntil'>;
  readonly helm: Pick<Helm, 'flipping' | 'flipAligned' | 'brake'>;
}

/** What only the game does for a ship's step. */
export interface StepCues {
  /** A drive's trail of exhaust (see view/roundfx). */
  exhaust(ship: Ship, dt: number): void;
  /** A ship's laser fires (see Combat.fireLaser). */
  fire(ship: Ship): void;
  /** A ship's next clone is printed. */
  respawn(ship: Ship): void;
  /** The own clone's next one waits for an ad, if none is under way (see Game.sponsorBreak). */
  sponsorBreak(): void;
  /** The black screen of the last clone, shown or gone. */
  noClone(on: boolean): void;
}

export class ShipStep {
  /** The last clone dead and the screen black (see Drill.lastClone). */
  private noClone = false;
  /** The pilot has been told to return to the field during this excursion. */
  private toldToReturn = false;
  /** The controls of a raider holding its fire, filled anew each step. */
  private readonly heldFire: Controls = { ...IDLE };
  /** The ground under a ship while it rides it (see game/environment, outside). */
  private readonly under: Ground = { normal: new THREE.Vector3(), gap: 0 };

  constructor(
    private readonly world: StepWorld,
    private readonly parts: StepParts,
    private readonly cabin: Pick<Cabin, 'flash' | 'say'>,
    private readonly cues: StepCues,
  ) {}

  /** A round starts with its clones' printers ready. */
  reset() {
    this.cues.noClone(false);
    this.noClone = false;
  }

  /** Every ship of the round for a step of `dt` at `now`: `me` flown by `mine`, every ship held in `clamped` clamps. */
  fly(dt: number, now: number, me: Ship, mine: Controls, clamped: boolean) {
    const { world, parts, cues } = this;
    // removing a ship replaces the list, so the loop safely runs over the list it started with
    for (const ship of world.ships) {
      if (ship.owner !== null) {
        if (ship.alive) outside(world.field, ship, dt, ship.pull, this.under);
        ship.updateRemote(dt, now);
        if (ship.alive && world.scrapes.enabled && world.field.fall > 0) parts.shipContacts.scrapeRemote(ship, now);
        // the synced throttle is all the drive's trail needs
        if (ship.alive) cues.exhaust(ship, dt);
        continue;
      }
      if (!ship.alive) {
        // a mission's claim-jumper (or race rival) shot down stays down
        if (now < ship.respawnAt || parts.actors.staysDown(ship) || parts.lastStanding.out(ship)) continue;
        // the last clone, no printer: black first, then the attempt again (see Drill.lastClone)
        if (ship === me && world.school?.lastClone && !this.noClone) {
          this.noClone = true;
          ship.respawnAt = now + NO_CLONE_SECONDS;
          cues.noClone(true);
          continue;
        }
        if (ship === me && this.noClone) {
          this.noClone = false;
          cues.noClone(false);
        }
        // training clones are free; tournament clones cost an ad
        // on a track over a world a crash costs seconds: back at once, no sponsor break (see TRACK_RESPAWN_SECONDS)
        if (ship !== me || world.school || world.course?.track) cues.respawn(ship);
        else cues.sponsorBreak();
        continue;
      }
      let bot: Bot | null = null;
      for (const b of world.bots) if (b.ship === ship) bot = b;
      // what a bot is told on its turn, what it thinks every step, and what it does besides flying (see game/botbrief)
      const thought = bot ? parts.botBrief.think(bot, parts.turns.has(bot), now) : null;
      if (bot) parts.botBrief.act(bot, clamped, dt, now);
      // the target drone keeps its drive turned to the pilot (see DrillActors.turnDrone)
      parts.actors.turnDrone(ship, me);
      // in the clamps of a round's opening the ship is held: no push, no pull, no shot
      if (clamped) ship.flight.velocity.set(0, 0, 0);
      const steered = clamped ? IDLE : ship === me ? mine : (thought ?? IDLE);
      // a raider who spares clones fires only into a drive (see jumpers); the Loose, harpooning tugs, never into the Magpie's
      const holds = steered.fire && ((sparesClones(world.jumpers, ship) && !onDrive(world.ships, ship)) || (sparesDrives(world.jumpers, ship) && onDrive(world.ships, ship)));
      const controls = holds ? Object.assign(this.heldFire, steered, NO_FIRE) : steered;
      // an overdrive's shove under way reaches the hull over its seconds (see shove)
      ship.shoveStep(dt);
      // a dodge under way pushes over its fraction of a second (see DODGE_THRUST)
      if (!clamped) ship.dodgeStep(dt);
      outside(world.field, ship, dt, gravity, this.under);
      if (clamped) gravity.set(0, 0, 0);
      ship.inShadow = shaded(world.field, ship.flight.position, world.sunDirection);
      ship.sunlight = world.venue.sunlight;
      if (ship.update(dt, now, controls, gravity)) cues.fire(ship);
      if (!clamped) devlog?.strain(ship.name, ship.strain, dt);
      parts.environment.friction(ship, dt, now);
      if (world.course && !world.roundOver) parts.race.passGates(ship, world.course);
      parts.environment.keepInArena(ship, now);
      // a rock between the ship and the sun shades it from the worst of the plasma; the own
      // pilot hears of it through the flare's alarm (see SurvivalPlay.alarm)
      if (world.survival && flareClearance(ship.flight.position, world.field.clock) < 0) parts.environment.burn(ship, ship.inShadow ? FLARE_SHADE : 1, FLARE_HEAT, FLARE_BURN, null, null, 'flare', dt, now);
      parts.shipContacts.collide(ship, dt, now);
      parts.cometPlay.strike(ship, now);
      parts.shipContacts.hitWreckage(ship, now);
      parts.environment.scorch(ship, dt, now);
      cues.exhaust(ship, dt);
    }
  }

  /**
   * The own clone's status line on the HUD for this step: a watching Host's pilot followed, the
   * arena's edge and the Ministry's charge (Nicole says it once an excursion), the flip, the brake,
   * the nanobots at work. `subject` is the ship the screen shows.
   */
  status(now: number, me: Ship, subject: Ship) {
    const { world, parts, cabin } = this;
    const school = !!world.school;
    const outsideArena = me.alive && me.outsideSince !== null;
    if (!outsideArena) this.toldToReturn = false;
    if (world.spectating) {
      const watched = subject === me ? t('the field') : now < parts.director.handPickedUntil ? t('{name} (your pick)', { name: subject.name }) : t('{name} (live, the director cuts)', { name: subject.name });
      cabin.flash(now, t('Tournament full · watching {watched} · Tab: next pilot · you fly as soon as a place is free', { watched }), 0.2);
    } else if (parts.lastStanding.watching()) {
      cabin.flash(now, t('Out · watching {watched} · Tab: next pilot', { watched: subject === me ? t('the field') : subject.name }), 0.2);
    } else if (outsideArena) {
      cabin.flash(now, school ? t('Return to the field') : t('Return to the field — charge in {seconds}s', { seconds: decimals(Math.max(0, ARENA_GRACE - (now - me.outsideSince!)), 1) }), 0.2);
      if (!this.toldToReturn) this.toldToReturn = cabin.say(school ? COMPUTER.arena : COMPUTER.charge, 'urgent');
    } else if (parts.helm.flipping) {
      cabin.flash(now, parts.helm.flipAligned ? t('Flipped · drive brakes') : t('Flip'), 0.2);
    } else if (world.brakePhase !== 'off' && me.alive) {
      cabin.flash(now, world.brakePhase === 'return' ? t('Back on target') : parts.helm.brake.rested ? t('At rest') : t('Braking'), 0.2);
    } else if (me.mending && me.alive) {
      cabin.flash(now, t('Nanobots repairing'), 0.2);
    }
  }
}
