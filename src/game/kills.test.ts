import { describe, expect, it } from 'vitest';
import { arenaById } from '../world/arenas';
import { DE } from '../i18n/de';
import { Bot, meanSkill } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { shipFor } from '../test/round';
import { COMET_DEATHS, FLEET_DEATHS, KILL_POINTS, KNOCKOUT_SECONDS, KNOCKOUTS, NOVA_KILL_CREDIT, RACE_KILL_POINTS, WELL_DEATHS, type DeathCause } from './deaths';
import { unpackItems } from './items';
import { attribute, blownApart, DEATH_EASE, deathLine, Ease, EASE_FADE, judgeKill, KILL_EASE, killedBy, killPoints, payKill, respawnDelay, skillOf, takeHeld, type KillRules } from './kills';
import { TRACK_RESPAWN_SECONDS } from './race';
import { BOT_RESPAWN_SECONDS, RESPAWN_SECONDS } from './sponsors';
import { STREAK_SECONDS, Streaks } from './streaks';

const CAUSES: DeathCause[] = [null, 'rock', 'wreck', 'ministry', 'well', 'air', 'sun', 'flare', 'battery', 'exhaust', 'blast', 'reactor', 'charge', 'nova', 'self', 'plume', 'shower', 'comet', 'ram', 'knockout', 'burnout'];

/** A ship `shover` shoved at `at` (s). */
function shoved(at: number, shover: Ship = shipFor('shover')) {
  const victim = shipFor('victim');
  victim.shovedBy = shover;
  victim.shovedAt = at;
  return { victim, shover };
}

describe('the knockout', () => {
  it('puts a crash within KNOCKOUT_SECONDS of a shove down to the shover, the crash kept as what', () => {
    for (const cause of KNOCKOUTS) {
      const { victim, shover } = shoved(10);
      expect(attribute(victim, null, cause, undefined, 10 + KNOCKOUT_SECONDS)).toEqual({ killer: shover, cause: 'knockout', what: cause ?? undefined });
    }
    const { victim, shover } = shoved(10);
    expect(attribute(victim, null, 'rock', 'gate', 11)).toEqual({ killer: shover, cause: 'knockout', what: 'gate' });
  });

  it('leaves a death alone too late after the shove, not a crash, with a killer, or of a ship another browser runs', () => {
    const late = shoved(10).victim;
    expect(attribute(late, null, 'rock', undefined, 10 + KNOCKOUT_SECONDS + 0.01)).toEqual({ killer: null, cause: 'rock', what: undefined });
    for (const cause of CAUSES.filter((c) => !KNOCKOUTS.has(c))) {
      const { victim } = shoved(10);
      expect(attribute(victim, null, cause, 'x', 11)).toEqual({ killer: null, cause, what: 'x' });
    }
    const { victim } = shoved(10);
    const shooter = shipFor('shooter');
    expect(attribute(victim, shooter, 'rock', undefined, 11).killer).toBe(shooter);
    victim.owner = 'peer';
    expect(attribute(victim, null, 'rock', undefined, 11).cause).toBe('rock');
    expect(attribute(shipFor('unshoved'), null, 'rock', undefined, 11).cause).toBe('rock');
  });
});

describe('what a kill is worth', () => {
  const rules = (over: Partial<KillRules> = {}): KillRules => ({ roundOver: false, own: null, killPoints: KILL_POINTS, streaks: new Streaks(), ...over });

  it('is fewer points in a race', () => {
    expect(killPoints('race')).toBe(RACE_KILL_POINTS);
    expect(killPoints('deathmatch')).toBe(KILL_POINTS);
  });

  it('pays a kill of the other side, counts it in the killer streak and ends the victim one', () => {
    const killer = shipFor('killer', 'human', true);
    const victim = shipFor('victim');
    const r = rules({ own: killer });
    r.streaks.kill(victim.id, 0);
    const first = judgeKill(victim, killer, null, 1, r);
    expect(first).toEqual({ counts: true, teamKill: false, scored: true, ownKill: true, credit: 1, streak: 1, bonus: 0 });
    const second = judgeKill(shipFor('next'), killer, null, 1 + STREAK_SECONDS, r);
    expect(second.streak).toBe(2);
    expect(second.bonus).toBe(KILL_POINTS / 2);
    // the victim's streak ended: its next kill starts one anew
    expect(r.streaks.kill(victim.id, 1)).toBe(1);
    expect(payKill(victim, killer, null, second, KILL_POINTS)).toBe(KILL_POINTS);
    expect(killer.score).toBe(KILL_POINTS * 1.5);
    expect(killer.kills).toBe(1);
  });

  it('costs the killer a kill of the own side, with no streak', () => {
    const killer = shipFor('killer', 'human', true);
    const victim = shipFor('victim');
    killer.team = victim.team = 0;
    const score = judgeKill(victim, killer, 'ram', 0, rules({ own: killer }));
    expect(score).toEqual({ counts: true, teamKill: true, scored: false, ownKill: false, credit: 1, streak: 0, bonus: 0 });
    expect(payKill(victim, killer, 'ram', score, KILL_POINTS)).toBe(-KILL_POINTS);
    expect(killer.score).toBe(-KILL_POINTS);
    expect(killer.kills).toBe(0);
  });

  it('counts a nova kill twice, with no bonus, and takes one out of the victim pocket', () => {
    const killer = shipFor('killer');
    const victim = shipFor('victim');
    const r = rules();
    r.streaks.kill(killer.id, 0);
    const score = judgeKill(victim, killer, 'nova', 1, r);
    expect(score).toMatchObject({ scored: true, ownKill: false, credit: NOVA_KILL_CREDIT, streak: 2, bonus: 0 });
    expect(payKill(victim, killer, 'nova', score, KILL_POINTS)).toBe(KILL_POINTS * NOVA_KILL_CREDIT);
    expect(killer.kills).toBe(NOVA_KILL_CREDIT);
    expect(victim.kills).toBe(-1);
    expect(victim.score).toBe(-KILL_POINTS);
  });

  it('pays nothing after the round end, without a killer, for a ship killing itself, or to a killer another browser runs', () => {
    const killer = shipFor('killer');
    const victim = shipFor('victim');
    for (const [k, r] of [
      [killer, rules({ roundOver: true })],
      [null, rules()],
      [victim, rules()],
    ] as const) {
      const score = judgeKill(victim, k, null, 0, r);
      expect(score.counts).toBe(false);
      expect(payKill(victim, k, null, score, KILL_POINTS)).toBeNull();
    }
    killer.owner = 'peer';
    const remote = judgeKill(victim, killer, 'nova', 0, rules());
    // a remote killer's streak is its own browser's
    expect(remote.streak).toBe(0);
    expect(payKill(victim, killer, 'nova', remote, KILL_POINTS)).toBeNull();
    expect(killer.score).toBe(0);
    // the victim this browser runs still pays the nova's second kill
    expect(victim.score).toBe(-KILL_POINTS);
  });
});

describe('a dead clone', () => {
  it('waits by the track, the own ship and a bot', () => {
    expect(respawnDelay(true, true)).toBe(TRACK_RESPAWN_SECONDS);
    expect(respawnDelay(true, false)).toBe(TRACK_RESPAWN_SECONDS);
    expect(respawnDelay(false, true)).toBe(RESPAWN_SECONDS);
    expect(respawnDelay(false, false)).toBe(BOT_RESPAWN_SECONDS);
  });

  it('is blown apart by a blast, a warhead or a drive shot to nothing, and else breaks up', () => {
    const blown = new Set<DeathCause>(['self', 'ministry', 'nova', 'blast', 'reactor', 'charge', 'battery']);
    for (const cause of CAUSES) expect(blownApart(cause, undefined, 1)).toBe(blown.has(cause));
    expect(blownApart(null, 'torpedo', 1)).toBe(true);
    expect(blownApart('rock', 'laser', 0)).toBe(true);
    expect(blownApart('rock', 'laser', 2e-6)).toBe(false);
  });

  it('gives up what it held, packed for the room', () => {
    const ship = shipFor('holder');
    expect(takeHeld(ship)).toEqual({ kinds: [], packed: 0 });
    ship.twin = true;
    ship.plating = 2;
    ship.nova = true;
    const held = takeHeld(ship);
    expect(held.kinds).toEqual(['twin', 'plating', 'nova']);
    expect(unpackItems(held.packed)).toEqual({ twin: true, plating: 2, nova: true, decoys: 0 });
    expect([ship.twin, ship.plating, ship.nova]).toEqual([false, 0, false]);
  });

  it('knows a bot skill and none of a Host', () => {
    const ship = shipFor('bot');
    const skills = { aim: 0.2, reflexes: 0.5, daring: 0.8 };
    const bots = [new Bot(ship, skills)];
    expect(skillOf(ship, bots)).toBe(meanSkill(skills));
    expect(skillOf(shipFor('host'), bots)).toBeNull();
  });
});

describe('the words for a death', () => {
  const hole = arenaById('hole')!;

  it('names the killer in every line with one, its side included', () => {
    const killer = shipFor('killer');
    const victim = shipFor('victim');
    const lines = new Set(['nova', 'self', 'plume', 'ram', 'knockout', null].map((cause) => deathLine(victim, killer, cause as DeathCause, hole)));
    killer.team = victim.team = 1;
    lines.add(deathLine(victim, killer, null, hole));
    expect(lines.size).toBe(7);
    for (const line of lines) expect(line).toContain('{name}');
  });

  it('says what killed a clone without a killer, the arena own well its own', () => {
    const victim = shipFor('victim');
    const lines = CAUSES.map((cause) => deathLine(victim, null, cause, hole));
    expect(deathLine(victim, null, 'well', hole)).toBe(WELL_DEATHS.hole);
    expect(deathLine(victim, null, 'well', { id: 'belt' })).toBe('Crashed');
    expect(deathLine(victim, null, 'battery', hole)).toBe(FLEET_DEATHS.battery);
    expect(deathLine(victim, null, 'shower', hole)).toBe(COMET_DEATHS.shower);
    for (const line of lines) expect(line).not.toContain('{name}');
    expect(new Set(lines).size).toBeGreaterThan(10);
  });

  it('feeds the kill feed the arena for its well, air and sun, and else what struck', () => {
    for (const cause of ['well', 'air', 'sun'] as const) expect(killedBy(cause, hole)).toBe(hole.name);
    const named = new Set(CAUSES.map((cause) => killedBy(cause, hole)));
    expect(named).toEqual(new Set([hole.name, 'Solar flare', 'Burnout', 'Mining charge', 'Battleship', 'Comet', 'Ministry', 'Crash']));
  });

  it('is a text the catalogs translate, every one', () => {
    const killer = shipFor('killer');
    const victim = shipFor('victim');
    const all = CAUSES.flatMap((cause) => [deathLine(victim, killer, cause, hole), deathLine(victim, null, cause, hole), killedBy(cause, hole)]);
    for (const text of all) expect(DE[text], text).toBeTruthy();
  });
});

describe('how easy the bots go on the Host', () => {
  it('rises with each death of the own clone to a killer, up to 1, falls with its kills, and fades', () => {
    const own = shipFor('me');
    const bot = shipFor('bot1');
    const ease = new Ease();
    ease.died(own, bot, own);
    expect(ease.level).toBe(DEATH_EASE);
    for (let i = 0; i < 5; i++) ease.died(own, bot, own);
    expect(ease.level).toBe(1);
    ease.died(bot, own, own);
    expect(ease.level).toBeCloseTo(1 - KILL_EASE, 12);
    // a crash of its own, a bot killing a bot: no change
    ease.died(own, null, own);
    ease.died(own, own, own);
    ease.died(bot, shipFor('bot2'), own);
    expect(ease.level).toBeCloseTo(1 - KILL_EASE, 12);
    ease.fade(EASE_FADE / 2);
    expect(ease.level).toBeCloseTo(0.5 - KILL_EASE, 12);
    ease.fade(EASE_FADE);
    expect(ease.level).toBe(0);
    ease.died(bot, own, own);
    expect(ease.level).toBe(0);
  });
});
