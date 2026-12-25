import { msg } from '../i18n/i18n';
import { meanSkill, type Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import type { ArenaProfile } from '../world/arenas';
import { COMET_DEATHS, FLEET_DEATHS, KILL_POINTS, KNOCKOUT_SECONDS, KNOCKOUTS, NOVA_KILL_CREDIT, RACE_KILL_POINTS, WELL_DEATHS, type DeathCause } from './deaths';
import { killScore } from './friendly';
import { packItems, type ItemKind } from './items';
import { TRACK_RESPAWN_SECONDS, type RoundMode } from './race';
import { BOT_RESPAWN_SECONDS, RESPAWN_SECONDS } from './sponsors';
import { streakBonus, type Streaks } from './streaks';

/**
 * Kill accounting: whom a ship's death is put down to, what the kill is worth and to whom, how
 * long its next clone waits, how it goes (blown apart or broken up), what it held, and the words
 * for it, and how easy the bots go on the Host. Combat.shipDestroyed (game/combat) reads these in
 * its order and does what they say; every browser scores the ships it runs.
 */

/** Whom a death is put down to: its killer, its cause and what struck it. */
export interface Attribution {
  killer: Ship | null;
  cause: DeathCause;
  what: string | undefined;
}

/** A crash soon after a shove is the shover's knockout; the victim's browser decides it. */
export function attribute(victim: Ship, killer: Ship | null, cause: DeathCause, what: string | undefined, now: number): Attribution {
  const shover = victim.shovedBy;
  if (!killer && shover && victim.owner === null && KNOCKOUTS.has(cause) && now - victim.shovedAt <= KNOCKOUT_SECONDS) {
    killer = shover;
    what ??= cause ?? undefined;
    cause = 'knockout';
  }
  return { killer, cause, what };
}

/** Points for a kill: less in a race, where the gates and the finish decide. */
export function killPoints(mode: RoundMode): number {
  return mode === 'race' ? RACE_KILL_POINTS : KILL_POINTS;
}

/** The skill of a bot (see meanSkill), null for a Host's ship. */
export function skillOf(ship: Ship, bots: readonly Bot[]): number | null {
  const bot = bots.find((b) => b.ship === ship);
  return bot ? meanSkill(bot.own) : null;
}

/** How long a dead clone's next one waits (s): on a track at once, the own one a Host's wait, any other a bot's. */
export function respawnDelay(track: boolean, own: boolean): number {
  return track ? TRACK_RESPAWN_SECONDS : own ? RESPAWN_SECONDS : BOT_RESPAWN_SECONDS;
}

/**
 * How the own clone died, for the sponsor break (a `msg` key): with a killer, a line whose
 * `{name}` the killer's marked name takes; without, what killed it where it died.
 */
export function deathLine(victim: Ship, killer: Ship | null, cause: DeathCause, venue: Pick<ArenaProfile, 'id'>): string {
  if (killer) {
    return cause === 'nova'
      ? msg('Vaporized by the nova of {name}')
      : cause === 'self'
        ? msg('Taken along by the self-destruct of {name}')
      : cause === 'reactor'
        ? msg('Taken along by the reactor of {name}')
      : cause === 'plume'
        ? msg('Grilled in the drive plume of {name}')
        : cause === 'ram'
          ? msg('Rammed by {name}')
          : cause === 'knockout'
            ? msg('Knocked out by {name}')
            : killer.allyOf(victim)
              ? msg('Friendly fire · shot down by {name}')
              : msg('Shot down by {name}');
  }
  const fleetDeath = cause && FLEET_DEATHS[cause];
  const cometDeath = cause && COMET_DEATHS[cause];
  if (cause === 'self') return msg('Self-destructed');
  else if (cause === 'burnout') return msg('Boosted the drive to burnout');
  else if (cause === 'charge') return msg('Caught in a mining charge');
  else if (cause === 'well') return WELL_DEATHS[venue.id] ?? msg('Crashed');
  else if (cause === 'air') return msg('Burned up in the clouds');
  else if (cause === 'sun') return msg('Burned up in the sunlight');
  else if (cause === 'flare') return msg('Burned up in the solar flare');
  else if (fleetDeath || cometDeath) return (fleetDeath || cometDeath)!;
  else if (cause === 'ministry') return msg('Blown up by the Ministry · left the field');
  else return msg('Crashed');
}

/**
 * What the kill feed names for a death without a killer (a `msg` key, or the arena's name for
 * its well, air and sun). Remote ships do not report how they crashed: "Crash" covers rocks and
 * wreckage alike.
 */
export function killedBy(cause: DeathCause, venue: Pick<ArenaProfile, 'name'>): string {
  const fleetDeath = cause && FLEET_DEATHS[cause];
  const cometDeath = cause && COMET_DEATHS[cause];
  return cause === 'well' || cause === 'air' || cause === 'sun' ? venue.name : cause === 'flare' ? msg('Solar flare') : cause === 'burnout' ? msg('Burnout') : cause === 'charge' ? msg('Mining charge') : fleetDeath ? msg('Battleship') : cometDeath ? msg('Comet') : cause === 'ministry' ? msg('Ministry') : msg('Crash');
}

/** What a kill is worth (see judgeKill). */
export interface KillScore {
  /** A killer other than the victim, before the round's end. */
  counts: boolean;
  /** A kill of the own side (see game/friendly). */
  teamKill: boolean;
  /** A kill of the other side. */
  scored: boolean;
  /** Scored by the own pilot. */
  ownKill: boolean;
  /** How many kills it counts as: a nova's twice. */
  credit: number;
  /** The killer's streak with this kill, if this browser runs the killer (see game/streaks). */
  streak: number;
  /** The streak's bonus on top of the kill's points. */
  bonus: number;
}

/** What scores a kill, beside the killer and the cause. */
export interface KillRules {
  roundOver: boolean;
  /** The own pilot's ship. */
  own: Ship | null;
  /** What a kill is worth in the round (see killPoints). */
  killPoints: number;
  streaks: Streaks;
}

/**
 * A kill judged at `now` (s): a kill of the own side (friendly fire, a shove, a plume, a ram)
 * costs the killer as much as one of the other side gives; none counts after the round's end.
 * A kill of the other side by a ship this browser runs counts in its streak and earns its bonus;
 * the victim's streak is over.
 */
export function judgeKill(victim: Ship, killer: Ship | null, cause: DeathCause, now: number, rules: KillRules): KillScore {
  const counts = !!killer && killer !== victim && !rules.roundOver;
  const teamKill = counts && killer!.allyOf(victim);
  const scored = counts && !teamKill;
  const ownKill = scored && killer?.isLocal === true && killer === rules.own;
  const credit = cause === 'nova' ? NOVA_KILL_CREDIT : 1;
  const streak = scored && killer!.owner === null ? rules.streaks.kill(killer!.id, now) : 0;
  const bonus = streakBonus(streak, rules.killPoints, cause === 'nova');
  rules.streaks.end(victim.id);
  return { counts, teamKill, scored, ownKill, credit, streak, bonus };
}

/**
 * Whether a ship is blown apart: a reactor gone critical, a warhead, a self-destruct, the
 * Ministry's charge or a nova blows it apart; anything else breaks it up slowly (see Wrecks.spawn).
 */
export function blownApart(cause: DeathCause, what: string | undefined, drive: number): boolean {
  return cause === 'self' || cause === 'ministry' || cause === 'nova' || cause === 'blast' || cause === 'reactor' || cause === 'charge' || cause === 'battery' || what === 'torpedo' || drive <= 1e-6;
}

/** What a dead clone held: the items that fly out again as probes, and the same packed for the room (see packItems). */
export interface Held {
  kinds: ItemKind[];
  packed: number;
}

/** Takes what the dead clone held off its ship. */
export function takeHeld(victim: Ship): Held {
  const kinds: ItemKind[] = [];
  if (victim.twin) kinds.push('twin');
  if (victim.plating > 0) kinds.push('plating');
  if (victim.nova) kinds.push('nova');
  const packed = packItems(victim.twin, victim.plating, victim.nova);
  victim.twin = false;
  victim.plating = 0;
  victim.nova = false;
  return { kinds, packed };
}

/**
 * Pays a kill out to the ships this browser runs. A nova's second kill comes out of the victim's
 * pocket: whoever lets novas catch it again and again goes below zero. The killer gets the kill's
 * points (negative for one of the own side) and the streak's bonus. Returns the points the killer
 * got, or null when this browser does not pay it.
 */
export function payKill(victim: Ship, killer: Ship | null, cause: DeathCause, score: KillScore, points: number): number | null {
  if (score.scored && cause === 'nova' && victim.owner === null) {
    victim.kills--;
    victim.score -= points;
  }
  if (!score.counts || !killer || killer.owner !== null) return null;
  const paid = killScore(score.teamKill, points, score.credit);
  killer.score += paid + score.bonus;
  if (score.scored) killer.kills += score.credit;
  return paid;
}

/** Each death of the Host by an enemy raises the bots' ease (see Bot.ease) by DEATH_EASE in a solo round; a kill by the Host lowers it by KILL_EASE. */
export const DEATH_EASE = 0.35;
export const KILL_EASE = 0.1;
/** The ease fades away over this many seconds of game time. */
export const EASE_FADE = 90;

/** How much the bots go easy on the Host, 0..1 (see DEATH_EASE): the game's and the job harness's alike. */
export class Ease {
  level = 0;

  /** Time passes: the ease fades. */
  fade(dt: number) {
    this.level = Math.max(0, this.level - dt / EASE_FADE);
  }

  /** A ship died: the Host's clone to a killer raises the ease, a kill by the Host lowers it. */
  died(victim: Ship, killer: Ship | null, own: Ship | null) {
    if (victim === own && killer && killer !== victim) this.level = Math.min(1, this.level + DEATH_EASE);
    if (killer === own && victim !== own) this.level = Math.max(0, this.level - KILL_EASE);
  }
}
