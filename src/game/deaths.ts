import { msg } from '../i18n/i18n';
import type { Zone } from '../ship/ship';
import type { ArenaId } from '../world/arenas';

/**
 * What killed a ship without a killer, where this browser saw it happen: a rock, wreckage, deep
 * space, the arena's massive body; or, with a killer, its nova core, its plume, its ram, or a
 * crash right after its shove (a knockout).
 * `ministry`: the Ministry's charge in every hull of the Games, gone off for a ship that stayed outside the arena (see Environment.keepInArena in game/environment).
 * `blast`: the battleship going up; `reactor`: another ship's reactor gone critical close by; `charge`: a mining charge of the campaign.
 */
export type DeathCause = 'rock' | 'wreck' | 'ministry' | 'well' | 'air' | 'sun' | 'flare' | 'battery' | 'exhaust' | 'blast' | 'reactor' | 'charge' | 'nova' | 'self' | 'plume' | 'shower' | 'comet' | 'ram' | 'knockout' | 'burnout' | null;

/** Points for destroying a ship: a kill is worth more than any rock. */
export const KILL_POINTS = 500;
/** A kill in a race is worth less than in a deathmatch: the gates and the finish decide. */
export const RACE_KILL_POINTS = 200;
/**
 * A ship destroyed by a nova core counts as this many kills (and their points) for the holder,
 * because it is funny; the victim loses one kill and its points for it, so everyone has a
 * reason to get out of the blast radius fast.
 */
export const NOVA_KILL_CREDIT = 2;

/**
 * A ship struck by another at this closing speed or more (units/s, 5 m/s) is shoved: a crash of
 * its within KNOCKOUT_SECONDS (s) is a knockout, the shover's kill. Three seconds carry a ship
 * shoved at 40 m/s some 120 m: into the rock beside the line, the housing of a gate, the hull.
 */
export const SHOVE_SPEED = 100;
export const KNOCKOUT_SECONDS = 3;
/** The crashes a shove can end in: what a ship flies into, not what shoots it. */
export const KNOCKOUTS: ReadonlySet<DeathCause> = new Set<DeathCause>(['rock', 'wreck', 'ministry', 'well', 'air', 'sun', 'flare', 'comet']);

/** How a ship that touches an arena's massive body dies, for the sponsor break. */
export const WELL_DEATHS: Partial<Record<ArenaId, string>> = { giant: msg('Crushed in the depths'), hole: msg('Crossed the event horizon') };
/** How the President's battleship killed a ship, for the sponsor break. */
export const FLEET_DEATHS: Partial<Record<NonNullable<DeathCause>, string>> = {
  battery: msg("Shot down by the President's battleship"),
  exhaust: msg("Burned up in the battleship's drive plume"),
  blast: msg('Taken along by the battleship'),
};
/** How a comet killed a ship: its head or its shower. */
export const COMET_DEATHS: Partial<Record<NonNullable<DeathCause>, string>> = {
  comet: msg('Run down by a comet'),
  shower: msg("Riddled by a comet's shower"),
};

/** What a landed hit says where it struck, by the zone it broke. */
export const HIT_WORDS: Record<Zone, string> = { reactor: msg('REACTOR'), drive: msg('DRIVE'), thrusters: msg('ARMOR'), armor: msg('ARMOR') };
/** What the own pilot is told of a hit, by the zone it broke. */
export const ZONE_MESSAGES: Record<Zone, string> = {
  reactor: msg('Reactor breach'),
  drive: msg('Main drive damaged'),
  thrusters: msg('Thrusters damaged'),
  armor: msg('Armor hit'),
};
