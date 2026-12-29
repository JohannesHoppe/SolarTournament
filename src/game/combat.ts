import * as THREE from 'three';
import type { Campaign } from '../campaign/campaign';
import type { DrillActors } from '../campaign/drillhost';
import type { CampaignRun } from '../campaign/run';
import type { Remains } from '../campaign/remains';
import { devlog } from '../devlog';
import { t } from '../i18n/i18n';
import { COMPUTER } from '../music/lines';
import type { Online } from '../net/online';
import type { Bot } from '../ship/bots';
import { METERS_PER_UNIT } from '../ship/flight';
import { LASER_RANGE, type Ship } from '../ship/ship';
import type { Kind } from '../view/marks';
import type { ArenaProfile } from '../world/arenas';
import type { Wreck, Wrecks } from '../world/wrecks';
import type { Arsenal } from './arsenal';
import { blastClock } from './blasts';
import type { BroadcastState } from './broadcast';
import type { Raiders } from './botbrief';
import { SCRAPE_COLOR } from './contacts';
import { HIT_WORDS, ZONE_MESSAGES, type DeathCause } from './deaths';
import type { Fleet } from './fleet';
import type { FleetPlay } from './fleetplay';
import type { Probes } from './items';
import { attribute, blownApart, deathLine, judgeKill, killedBy, killPoints, payKill, respawnDelay, skillOf, takeHeld, type Ease } from './kills';
import { blankShot, laserStrike, traceBeam, type Attackers, type BeamWorld, type Sparing } from './laser';
import type { Moment, Moments } from './moments';
import type { Cabin, Sparks } from './ports';
import type { Course, RoundMode } from './race';
import type { FlightSchool } from './school';
import type { Streaks } from './streaks';
import type { SurvivalPlay } from './survivalplay';
import { PLATING_COLOR, type Weapons } from './weapons';

/**
 * What a laser shot and a ship's death do in a round, in their order: a shot's nova, its beam
 * shown, sent and dealt (game/laser decides where it ends and what it does to the hull it ends
 * on), a hit's feedback, and a ship this browser runs or another reports broken up (game/kills
 * decides whom it is put down to and what it is worth). What only the game shows of it (the
 * beam, the HUD's marks, the kill cam, the clone's dying link, the broadcast) goes out through
 * `CombatCues`.
 */

/** Explosions closer than this pelt the own hull with audible debris. */
export const DEBRIS_HEARING = 6000;
/** Nicole warns of friendly fire (a trigger pulled with the nose on a ship of the own side, or a hit on one) at most this often (s). */
export const FRIEND_WARNING = 15;

/** The round as its shots and deaths read it each time: the round replaces its ships, field, battleship and flight school. */
export interface CombatWorld extends BeamWorld {
  readonly me: Ship | null;
  readonly bots: readonly Bot[];
  readonly jumpers: Raiders | null;
  readonly racers: Sparing | null;
  readonly school: Pick<FlightSchool, 'harpoonAlong' | 'bargeRay' | 'struck' | 'mission'> | null;
  readonly campaign: Campaign;
  readonly campaignHull: boolean;
  readonly online: Pick<Online, 'sendNova' | 'sendFire' | 'sendHit' | 'sendWreck' | 'sendDestroyed'> | null;
  readonly wrecks: Pick<Wrecks, 'raycast' | 'hit' | 'spawn'>;
  readonly fleet: Fleet | null;
  readonly probes: Pick<Probes, 'drop'>;
  readonly course: Pick<Course, 'track'> | null;
  readonly state: BroadcastState;
  readonly venue: ArenaProfile;
  readonly roundMode: RoundMode;
  readonly roundOver: boolean;
  readonly drone: Ship | null;
  readonly outAt: Map<Ship, number>;
  /** Strength of the camera's jolt, 0..2 (see Cabin.jolt). */
  kick: number;
}

/** The parts of the round a shot or a death reaches into. */
export interface CombatParts {
  readonly run: Pick<CampaignRun, 'cleanRun' | 'cloneLost'>;
  readonly arsenal: Pick<Arsenal, 'novaBlast' | 'reactorBlast'>;
  readonly weapons: Pick<Weapons, 'shootDown'>;
  readonly fleetPlay: Pick<FleetPlay, 'hit'>;
  readonly actors: Pick<DrillActors, 'countShot'>;
  readonly attackers: Pick<Attackers, 'attacked'>;
  readonly moments: Pick<Moments, 'died' | 'ownKill'>;
  readonly streaks: Streaks;
  readonly lastStanding: Pick<SurvivalPlay, 'out'>;
  readonly ease: Ease;
  /** The own clone's body and the drone that comes for it (see campaign/remains): a beam at the drone is fined. */
  readonly remains: Pick<Remains, 'beam'>;
}

/** What only the game shows of a shot or a death. */
export interface CombatCues {
  /** A beam shown and kept for the kill cam. */
  beam(start: THREE.Vector3, end: THREE.Vector3, color: THREE.Color): void;
  /** An actor's blank shot shown, nothing kept. */
  blank(start: THREE.Vector3, end: THREE.Vector3, color: THREE.Color): void;
  /** The HUD's hit marker. */
  hit(): void;
  /** A word or points popping up on screen where something happened. */
  popup(point: THREE.Vector3, text: string, kind: 'hit' | 'armor' | 'kill'): void;
  /** A piece of wreckage bursts. */
  shatterWreck(wreck: Wreck): void;
  /** The kill of the own clone replayed by the kill cam. */
  replay(killer: Ship, victim: Ship): void;
  /** The own clone dies: its link breaks down, its last picture rots, its radio fades out. */
  cloneDied(): void;
  /** A killer's name with its mark (see view/marks). */
  named(kind: Kind, name: string): (string | Node)[];
  /** The kill feed's line. */
  kill(killer: { kind: Kind; name: string }, victim: Ship): void;
  /** One of the own pilot's big moments for the broadcast (see game/moments). */
  moment(moment: Moment, bonus: number): void;
  /** The last clone of a ship in Last Clone Standing is out: the announcer says so. */
  out(victim: Ship): void;
  /** The broadcast's word on a death (see Broadcast.commentOnDeath). */
  commentOnDeath(victim: Ship, killer: Ship | null, cause: DeathCause): void;
}

const scratch = new THREE.Vector3();
const forward = new THREE.Vector3();
const muzzle = new THREE.Vector3();
const normal = new THREE.Vector3();
/** A laser beam's ends, reused shot after shot. */
const beamEnd = new THREE.Vector3();
const beamStart = new THREE.Vector3();

export class Combat {
  /** How the own clone died last, for the sponsor break. */
  deathCause: string | (string | Node)[] = t('Your clone is dead');
  /** The own clone's beams that struck what stands on a rock, a rig or a buoy, so far (see SchoolContext.rigBeams). */
  rigBeams = 0;
  /** When Nicole last warned of friendly fire (see FRIEND_WARNING). */
  private friendWarnedAt = -Infinity;

  constructor(
    private readonly world: CombatWorld,
    private readonly parts: CombatParts,
    private readonly sparks: Sparks,
    private readonly cabin: Cabin,
    private readonly cues: CombatCues,
  ) {}

  /** A ship fires its laser: its nova core goes off, or the beam ends where game/laser's traceBeam says and is shown, sent and its hit dealt. */
  fireLaser(shooter: Ship) {
    const world = this.world;
    shooter.loudAt = world.time;
    // shooting ends the own spawn protection: nobody fires from behind it
    shooter.protectedUntil = Math.min(shooter.protectedUntil, world.time);
    // with a nova core, the next shot is the nova
    if (shooter.nova) {
      shooter.nova = false;
      const position = shooter.flight.position.clone();
      const at = blastClock(world.field.clock);
      world.online?.sendNova(shooter, position, at);
      this.parts.arsenal.novaBlast(shooter, position, at);
      return;
    }
    const origin = shooter.nose(muzzle);
    const direction = shooter.flight.forward(forward);
    // an actor's shot for the cameras (see SchoolContext.blanks): wide of its mark, harmless
    if (blankShot(world.jumpers, shooter, direction)) {
      const start = shooter.muzzle(beamStart);
      this.cues.blank(start, beamEnd.copy(origin).addScaledVector(direction, LASER_RANGE), shooter.color);
      return;
    }
    const { asteroidHit, wreckHit, struck, fleetHit, blocked, torpedoHit, length: beamLength } = traceBeam(world, shooter, origin, direction);
    if (blocked !== null) this.sparks.sparks(beamEnd.copy(origin).addScaledVector(direction, beamLength), shooter.color, 30);
    // a raider's beam on the hull it raids, the drill's barge, wears it down (see jumpers)
    const raid = world.jumpers;
    if (raid && raid.rock === null && blocked !== null && raid.bots.some((b) => b.ship === shooter)) {
      // the Loose fire harpoons, never beams, at the tugs they raid: the cable holds the tug (see Markers.hook)
      if (raid.hooks) {
        if (world.school?.harpoonAlong(origin, direction, blocked + 1, shooter)) return;
      } else if (world.school?.bargeRay(origin, direction, blocked + 1) !== null) raid.hits++;
    }

    // the beam's ends are copied wherever they are kept (the effects, the kill cam, the message)
    const end = beamEnd.copy(origin).addScaledVector(direction, beamLength);
    // the Host's beam on a hull the drill set out: the drill hears where it ended (a tug's winch)
    if (blocked !== null && shooter === world.me) world.school?.struck(end);
    const start = shooter.muzzle(beamStart);
    this.cues.beam(start, end, shooter.color);
    world.online?.sendFire(shooter, start, end);
    if (shooter.isLocal) this.cabin.play('laser', { volume: 0.7 });
    // after the beam: the other browsers take a torpedo shot down only with the beam that did it
    if (torpedoHit) this.parts.weapons.shootDown(torpedoHit.torpedo, shooter);

    // the ship the beam ended on: another peer simulates it and applies the damage, or this one
    if (struck && struck.owner !== null) {
      if (world.time >= struck.protectedUntil) {
        world.online?.sendHit(struck, origin, direction, shooter);
        this.sparks.sparks(end, shooter.color, 60);
        if (shooter.isLocal) {
          this.cues.hit();
          this.cabin.beep(1320);
          this.landed(end, t(struck.tailToward(direction) ? HIT_WORDS.drive : HIT_WORDS.armor), struck.tailToward(direction));
        }
      }
    } else if (struck) this.applyLaserHit(struck, origin, direction, shooter, beamLength);
    if (struck && shooter === world.me && struck.allyOf(shooter)) this.warnFriend(COMPUTER.friendHit);
    if (shooter === world.me) this.parts.actors.countShot(world.campaign, !!world.school?.mission, struck);
    // the campaign's own beam past BodyPress's reclamation drone: fined (see campaign/remains)
    if (shooter === world.me && world.campaignHull) this.parts.remains.beam(origin, end);

    // a beam holes a plate and shoves it, its next shatters it; the hulk takes a burst
    if (wreckHit) {
      this.sparks.sparks(end, shooter.color, 40);
      if (world.wrecks.hit(wreckHit.wreck, direction)) {
        world.online?.sendWreck(wreckHit.wreck.id);
        this.cues.shatterWreck(wreckHit.wreck);
      }
    }
    if (fleetHit) {
      if (fleetHit.zone >= 0) this.parts.fleetPlay.hit(world.fleet!, fleetHit.zone, shooter, end);
      else this.sparks.sparks(end, shooter.color, 30);
    }

    // a beam into the well's body (a planet's clouds, a black hole) is simply gone
    const asteroid = asteroidHit?.asteroid;
    if (asteroid) {
      // a beam on a rig or a buoy, not on the rock it stands on (the campaign fines it)
      if (shooter === world.me && asteroidHit!.part) this.rigBeams++;
      // a claim-jumper's beam on the rig it saws at wears the rig down, never the rock (see jumpers)
      const jumpers = world.jumpers;
      if (jumpers && asteroidHit!.part && asteroid.id === jumpers.rock && jumpers.bots.some((b) => b.ship === shooter)) {
        jumpers.hits++;
        this.sparks.sparks(end, shooter.color, 40);
        return;
      }
      // the beam only scorches rock: sparks and a spray of grit where it burns in, nothing
      // breaks (the Games' rock is the sponsors', and only a comet's head or the Rockborn's
      // charges break it, see game/charges)
      normal.subVectors(end, asteroid.object.position).normalize();
      this.sparks.sparks(end, shooter.color, 40);
      this.sparks.debris(end, normal, 120);
    }
  }

  /** Feedback for a hit the own laser landed: a word where it struck, and a jolt for one that hurt. */
  landed(point: THREE.Vector3, word: string, hurt = true) {
    this.cues.popup(point, word, hurt ? 'hit' : 'armor');
    if (hurt) this.cabin.jolt(0.5);
  }

  /**
   * A laser beam struck a ship this browser simulates: damage, feedback, destruction, whichever
   * side the shooter is on (friendly fire). Also called for beams from other peers. What it does
   * to the ship game/laser's laserStrike decides; this shows it.
   */
  applyLaserHit(ship: Ship, origin: THREE.Vector3, direction: THREE.Vector3, shooter: Ship | null, distance?: number, cause: DeathCause = null, weight = 1) {
    const world = this.world;
    // where the beam meets the ship
    const along = distance ?? scratch.subVectors(ship.flight.position, origin).dot(direction);
    const { kind, status, zone, serious } = laserStrike(ship, origin, direction, shooter, world.time, weight, world.jumpers, world.racers);
    // plating (an item) took a hit into the drive
    if (kind === 'plating') {
      this.sparks.sparks(scratch.copy(origin).addScaledVector(direction, along), PLATING_COLOR, 80);
      if (ship.isLocal) this.cabin.flash(world.time, ship.plating ? t('Plating holds') : t('Plating gone'), 1.2);
      return;
    }
    // one who spares clones only scorches a hull or a drive worn down
    if (kind === 'spared') {
      this.sparks.sparks(scratch.copy(origin).addScaledVector(direction, along), shooter!.color, 30);
      return;
    }
    if (status === 'protected') return;
    // a bot hit in the drive turns to the shooter, from however far it fired
    if (shooter && serious) world.bots.find((bot) => bot.ship === ship)?.struck(shooter, world.time);
    this.sparks.sparks(scratch.copy(origin).addScaledVector(direction, along), shooter?.color ?? SCRAPE_COLOR, 60);
    if (shooter?.isLocal) {
      this.cues.hit();
      // the drive rings out, the armor only clinks
      this.cabin.beep(zone === 'reactor' ? 1760 : serious ? 1320 : 660, serious ? 0.08 : 0.04);
      this.landed(scratch, t(HIT_WORDS[zone]), serious);
    }
    if (ship.isLocal) {
      // a hit into the drive is told at once; the armor's scorch marks are chatter
      this.cabin.damaged();
      this.cabin.flash(world.time, t(ZONE_MESSAGES[zone]), 1.5);
      if (!(shooter && shooter !== ship && this.parts.attackers.attacked(shooter))) this.cabin.say(COMPUTER[zone], serious ? 'urgent' : 'chatter');
      this.cabin.play(serious ? 'hitDirt' : 'hit', { volume: serious ? 1.2 : 0.7 });
      this.cabin.beep(220, 0.25, 0.12);
      this.cabin.linkHit(zone === 'reactor' ? 1 : serious ? 0.7 : 0.3, serious ? 0.5 : 0.2);
    }
    if (status === 'destroyed') this.shipDestroyed(ship, shooter, cause, cause ?? 'laser');
  }

  /**
   * `cause` says what killed a ship without a killer, where this browser saw it happen; `what`
   * and `impact` (units/s) say it more closely for the development log (a laser, a torpedo; the
   * rock, a battleship's hull or a gate struck, and how fast). `blast` says how the owner of a
   * ship another browser runs saw it break up (see Game.remoteDestroyed, Wrecks.spawn); null for a ship
   * this browser runs, which this browser judges itself. It travels as an argument, since the
   * reactor's blast below can destroy another ship before this one's wreckage is spawned.
   */
  shipDestroyed(victim: Ship, killer: Ship | null, cause: DeathCause = null, what?: string, impact = 0, note?: string, blast: boolean | null = null) {
    const world = this.world;
    const me = world.me;
    if (victim === me) this.parts.run.cleanRun = false;
    ({ killer, cause, what } = attribute(victim, killer, cause, what, world.time));
    if (victim === me && world.campaignHull) this.parts.run.cloneLost(cause, what, killer === victim);
    // a drive shot to nothing: its reactor went critical, and takes a little of the space round it along
    if (victim.drive <= 0 && cause !== 'self' && cause !== 'nova') this.parts.arsenal.reactorBlast(victim);
    devlog?.death({
      t: Math.round(world.time * 10) / 10,
      ship: victim.name,
      skill: skillOf(victim, world.bots),
      cause: cause === 'knockout' || cause === 'ram' || !what ? (cause ?? 'unknown') : what,
      into: cause === 'knockout' ? (what ?? null) : null,
      killer: killer?.name ?? null,
      range: killer ? Math.round(killer.flight.position.distanceTo(victim.flight.position) * METERS_PER_UNIT) : null,
      position: [Math.round(victim.flight.position.x * METERS_PER_UNIT), Math.round(victim.flight.position.y * METERS_PER_UNIT), Math.round(victim.flight.position.z * METERS_PER_UNIT)],
      speed: Math.round(victim.flight.velocity.length() * METERS_PER_UNIT),
      impact: Math.round(impact * METERS_PER_UNIT),
      note: note ?? null,
    });
    victim.respawnAt = world.time + respawnDelay(!!world.course?.track, victim === me);
    if (victim.engineLight) victim.engineLight.intensity = 0;
    // the bots go easy on a Host who keeps dying, less on one who kills (see game/kills, Ease)
    this.parts.ease.died(victim, killer, me);
    if (victim === me && killer && killer !== victim) {
      // the moments before the kill, again, in slow motion, from behind the shooter; not on a track, where the next clone is back at once
      if (!world.school && world.state === 'playing' && !world.course?.track) {
        this.cues.replay(killer, victim);
        this.cabin.flash(world.time, t('Kill cam · {name} · Enter skips', { name: killer.name }), 3);
      }
    }
    if (victim === me) {
      const line = t(deathLine(victim, killer, cause, world.venue));
      if (killer) {
        // the killer's name with its mark goes where the translation puts {name}
        const [before, after = ''] = line.split('{name}');
        this.deathCause = [before, ...this.cues.named(killer.kind, killer.name), after];
      } else this.deathCause = line;
    }
    // a kill of the Host's own is bigger: more fire, a jolt, and the points where it happened
    const points = killPoints(world.roundMode);
    const score = judgeKill(victim, killer, cause, world.time, { roundOver: world.roundOver, own: me, killPoints: points, streaks: this.parts.streaks });
    const { ownKill, credit, streak, bonus } = score;
    this.sparks.explosion(victim.flight.position, victim.radius * (ownKill ? 3 : 2), victim.flight.velocity.clone().multiplyScalar(0.3));
    if (ownKill) {
      this.cues.popup(victim.flight.position, credit > 1 ? t('Nova kill +{points}', { points: points * credit }) : `+${points + bonus}`, 'kill');
      world.kick = 2;
      this.cabin.play('kill', { volume: 1.1 });
    }
    const apart = blast ?? blownApart(cause, what, victim.drive);
    world.wrecks.spawn(victim.id, victim.deaths, victim.flight.position, victim.flight.velocity, victim.radius, world.time, apart);
    // what the clone held flies out again, as probes for whoever gets there first; told the room
    // with the death below, so every browser drops the same probes
    const held = takeHeld(victim);
    if (held.kinds.length && !world.school) world.probes.drop(victim.id, victim.deaths, held.kinds, victim.flight.position, victim.flight.velocity, world.time);
    if (victim.isLocal) {
      this.cabin.play('explosion', { volume: 1.6, rate: 0.6 });
      // the clone dies: its link breaks down in a burst, its last picture rots, its radio fades out
      this.cues.cloneDied();
    } else {
      this.hearDebris(victim.flight.position, victim.radius);
    }
    // online, the owner of the victim announces the destruction; each peer scores its own ships
    if (victim.owner === null) world.online?.sendDestroyed(victim, killer, cause === 'nova', apart, held.packed);
    const paid = payKill(victim, killer, cause, score, points);
    if (paid !== null && killer) {
      if (score.scored && killer.isLocal) {
        this.cabin.beep(1320, 0.07, 0.15);
        this.cabin.beep(1760, 0.12, 0.15, 0.09);
      }
      // the own pilot killed one of its own side: the points it costs, where it happened
      if (score.teamKill && killer === me) {
        this.cues.popup(victim.flight.position, t('FRIENDLY FIRE {points}', { points: paid }), 'hit');
        this.cabin.flash(world.time, t('Friendly fire · {name} down', { name: victim.name }), 2);
        this.cabin.beep(220, 0.25, 0.15);
      }
    }
    // an own side's killer is no one to take revenge on
    if (victim === me) this.parts.moments.died(killer && killer !== victim && !killer.allyOf(victim) ? killer.id : null);
    if (ownKill) {
      const moment = this.parts.moments.ownKill(victim.id, streak, cause === 'nova', world.time) ?? (cause === 'knockout' ? 'knockout' : null);
      if (moment) this.cues.moment(moment, bonus);
    }
    this.cues.kill(killer ?? { kind: null, name: t(killedBy(cause, world.venue)) }, victim);
    // the last clone of a ship in Last Clone Standing: out, and everyone hears it
    if (this.parts.lastStanding.out(victim)) {
      world.outAt.set(victim, world.time);
      this.cues.out(victim);
      if (victim === me) this.cabin.say(COMPUTER.out, 'urgent');
    } else if (victim !== world.drone) this.cues.commentOnDeath(victim, killer, cause);
  }

  /** In vacuum an explosion is only heard when its debris rattles against the own hull. */
  hearDebris(position: THREE.Vector3, size: number) {
    const me = this.world.me;
    if (!me?.alive) return;
    const distance = Math.max(0, position.distanceTo(me.flight.position) - size);
    if (distance > DEBRIS_HEARING) return;
    this.cabin.play('explosion', { volume: 0.8 * (1 - distance / DEBRIS_HEARING), rate: 1.7 });
  }

  /** Nicole warns of friendly fire, at most every FRIEND_WARNING seconds and never in the flight school. */
  warnFriend(line: string) {
    if (this.world.school || this.world.time - this.friendWarnedAt < FRIEND_WARNING) return;
    if (this.cabin.say(line, 'urgent')) this.friendWarnedAt = this.world.time;
  }
}
