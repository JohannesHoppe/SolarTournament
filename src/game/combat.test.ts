import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Campaign } from '../campaign/campaign';
import { setFromAxisAngle } from '../detthree';
import { COMPUTER } from '../music/lines';
import type { Bot } from '../ship/bots';
import { LASER_RANGE, type Ship } from '../ship/ship';
import { DEFAULT_ARENA } from '../world/arenas';
import type { Wreck } from '../world/wrecks';
import { beamRock, beamTorpedo, beamWorld, beamWreck, recordingCabin, recordingSparks, shipFor, type Call, type Layout } from '../test/round';
import { blastClock } from './blasts';
import type { Raiders } from './botbrief';
import { Combat, DEBRIS_HEARING, FRIEND_WARNING, type CombatWorld } from './combat';
import { SCRAPE_COLOR } from './contacts';
import { KILL_POINTS, NOVA_KILL_CREDIT } from './deaths';
import { DEATH_EASE, Ease } from './kills';
import { SPARED_HULL } from './laser';
import { Moments } from './moments';
import { Streaks } from './streaks';
import { PLATING_COLOR } from './weapons';

const UP = new THREE.Vector3(0, 1, 0);

/** The round as a test sets it up: every member writable. */
type Writable<T> = { -readonly [K in keyof T]: T[K] };

/** A raid of `ships` with what it spares (see game/laser, Raid). */
const raidOf = (ships: Ship[], over: Partial<Raiders> = {}): Raiders => ({ bots: ships.map((ship) => ({ ship }) as Bot), rock: null, rig: new THREE.Vector3(), hold: 0, hits: 0, guard: false, hooks: false, spares: false, blanks: false, ...over });

/**
 * A round with the own ship `me` (a Host's, local) at the origin, whatever lies on its nose where
 * `layout` puts it (see beamWorld); every send, part, cue and port call kept in order.
 */
function round(layout: Layout = {}) {
  const me = shipFor('me', 'human', true);
  const ships: Ship[] = [me];
  const calls: Call[] = [];
  const log =
    (name: string) =>
    (...args: unknown[]) =>
      void calls.push([name, ...args]);
  const { world: beam } = beamWorld(layout, ships);
  const school = { harpoon: false, barge: null as number | null, harpoonAlong: () => school.harpoon, bargeRay: () => school.barge, struck: log('struck'), mission: null };
  const world: Writable<CombatWorld> = {
    ...beam,
    time: 100,
    me,
    bots: [],
    jumpers: null,
    school: null,
    campaign: {} as Campaign,
    campaignHull: false,
    online: { sendNova: log('sendNova'), sendFire: log('sendFire'), sendHit: log('sendHit'), sendWreck: log('sendWreck'), sendDestroyed: log('sendDestroyed') },
    wrecks: { ...beam.wrecks, hit: () => wrecks.breaks, spawn: log('spawn') },
    fleet: null,
    probes: { drop: log('drop') },
    course: null,
    state: 'playing',
    venue: DEFAULT_ARENA,
    roundMode: 'deathmatch',
    roundOver: false,
    drone: null,
    outAt: new Map(),
    kick: 0,
  };
  const wrecks = { breaks: false };
  const out = new Set<Ship>();
  const attacked = { now: false };
  const ease = new Ease();
  const run = { cleanRun: true, cloneLost: log('cloneLost') };
  const parts = {
    run,
    arsenal: { novaBlast: log('novaBlast'), reactorBlast: log('reactorBlast') },
    weapons: { shootDown: log('shootDown') },
    fleetPlay: { hit: log('fleetHit') },
    actors: { countShot: log('countShot') },
    attackers: { attacked: () => attacked.now },
    moments: new Moments(),
    streaks: new Streaks(),
    lastStanding: { out: (ship: Ship) => out.has(ship) },
    ease,
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const combat = new Combat(world, parts, sparks, cabin, {
    beam: log('beam'),
    blank: log('blank'),
    hit: log('hit'),
    popup: (_point, text, kind) => void calls.push(['popup', text, kind]),
    shatterWreck: log('shatterWreck'),
    replay: log('replay'),
    cloneDied: log('cloneDied'),
    named: (kind, name) => [`[${kind}]`, name],
    kill: (killer, victim) => void calls.push(['kill', killer.name, victim.id]),
    moment: log('moment'),
    out: log('out'),
    commentOnDeath: log('commentOnDeath'),
  });
  /**
   * A ship of the round `distance` (units) along `me`'s nose, flying its way (its drive towards
   * `me`), or turned about (its armor towards it); `aside` (units) off the nose's line, where its
   * own beam passes `me` by.
   */
  const ahead = (id: string, distance: number, turned = false, aside = 0) => {
    const ship = shipFor(id);
    ship.flight.position.copy(me.flight.forward(new THREE.Vector3())).multiplyScalar(distance).addScaledVector(UP, aside);
    if (turned) setFromAxisAngle(ship.flight.orientation, UP, Math.PI);
    ships.push(ship);
    return ship;
  };
  const named = (name: string) => calls.filter((call) => call[0] === name);
  return { me, ships, beam, world, school, wrecks, out, attacked, ease, run, parts, sparks, cabin, combat, calls, named, ahead };
}

describe('a laser fired', () => {
  it('sets off a nova core instead, told to the room at the field’s blast clock', () => {
    const r = round();
    r.me.nova = true;
    r.me.protectedUntil = 200;
    r.combat.fireLaser(r.me);
    expect(r.me.nova).toBe(false);
    expect(r.me.loudAt).toBe(100);
    expect(r.me.protectedUntil).toBe(100);
    expect(r.calls.map((call) => call[0])).toEqual(['sendNova', 'novaBlast']);
    expect(r.named('novaBlast')[0][3]).toBe(blastClock(7));
  });

  it('flies wide and harmless as an actor’s blank shot, shown only', () => {
    const r = round();
    r.world.jumpers = raidOf([r.me], { blanks: true });
    r.combat.fireLaser(r.me);
    expect(r.calls.map((call) => call[0])).toEqual(['blank']);
    const [, start, end] = r.named('blank')[0] as [string, THREE.Vector3, THREE.Vector3];
    expect(end.distanceTo(r.me.nose(new THREE.Vector3()))).toBeCloseTo(LASER_RANGE, 3);
    expect(start).toBeInstanceOf(THREE.Vector3);
  });

  it('shows, sends and sounds a beam on nothing, the own shot counted for the campaign', () => {
    const r = round();
    r.combat.fireLaser(r.me);
    expect(r.calls.map((call) => call[0])).toEqual(['beam', 'sendFire', 'countShot']);
    expect(r.cabin.calls).toEqual([['play', 'laser', { volume: 0.7 }]]);
    expect(r.sparks.calls).toEqual([]);
  });

  it('a bot’s beam is neither heard nor counted', () => {
    const r = round();
    const bot = r.ahead('bot1', -3000, false, 5000);
    r.combat.fireLaser(bot);
    expect(r.calls.map((call) => call[0])).toEqual(['beam', 'sendFire']);
    expect(r.cabin.calls).toEqual([]);
  });

  it('sparks on a solid; the drill hears the Host’s beam end there; a raider’s beam wears the barge or hangs a harpoon on the tug', () => {
    const r = round({ solid: 5000 });
    r.world.school = r.school;
    r.combat.fireLaser(r.me);
    expect(r.sparks.calls[0]).toEqual(['sparks', expect.any(Array), r.me.color.getHex(), 30]);
    expect(r.named('struck')).toHaveLength(1);
    // a raider's beam on the barge it raids wears it down
    const raider = r.ahead('raider', -3000, false, 5000);
    const raid = (r.world.jumpers = raidOf([raider]));
    r.school.barge = 4000;
    r.combat.fireLaser(raider);
    expect(raid.hits).toBe(1);
    r.school.barge = null;
    r.combat.fireLaser(raider);
    expect(raid.hits).toBe(1);
    // the Loose hang a harpoon on the tug instead of a beam: nothing more of the shot
    raid.hooks = true;
    r.school.harpoon = true;
    const before = r.calls.length;
    r.combat.fireLaser(raider);
    expect(r.calls.length).toBe(before);
    r.school.harpoon = false;
    r.combat.fireLaser(raider);
    expect(r.calls.length).toBeGreaterThan(before);
    // a raid at a rock leaves the barge alone
    raid.hooks = false;
    raid.rock = 'rock';
    r.school.barge = 4000;
    r.combat.fireLaser(raider);
    expect(raid.hits).toBe(1);
  });

  it('shoots a torpedo down after the beam is shown', () => {
    const r = round({ torpedo: 3000 });
    r.combat.fireLaser(r.me);
    expect(r.calls.map((call) => call[0])).toEqual(['beam', 'sendFire', 'shootDown', 'countShot']);
    expect(r.named('shootDown')[0][1]).toBe(beamTorpedo);
  });

  it('tells another browser’s ship it was hit, with the own pilot’s feedback; spares one still protected', () => {
    const r = round();
    const drive = r.ahead('p:a', 3000);
    drive.owner = 'a';
    r.combat.fireLaser(r.me);
    expect(r.calls.map((call) => call[0])).toEqual(['beam', 'sendFire', 'sendHit', 'hit', 'popup', 'countShot']);
    expect(r.named('popup')[0].slice(2)).toEqual(['hit']);
    expect(r.cabin.calls).toContainEqual(['beep', 1320, undefined, undefined, undefined]);
    expect(r.cabin.calls).toContainEqual(['jolt', 0.5]);
    expect(r.sparks.calls).toEqual([['sparks', expect.any(Array), r.me.color.getHex(), 60]]);
    // its armor: a word, no jolt
    setFromAxisAngle(drive.flight.orientation, UP, Math.PI);
    r.cabin.calls.length = 0;
    r.combat.fireLaser(r.me);
    expect(r.named('popup')[1].slice(2)).toEqual(['armor']);
    expect(r.cabin.calls.filter((call) => call[0] === 'jolt')).toEqual([]);
    // a bot's shot from behind the own clone, dead and out of its way: told, no feedback here
    const bot = r.ahead('bot2', -3000);
    r.me.alive = false;
    r.calls.length = 0;
    r.combat.fireLaser(bot);
    expect(r.calls.map((call) => call[0])).toEqual(['beam', 'sendFire', 'sendHit']);
    // protected: nothing told
    drive.protectedUntil = 1000;
    r.calls.length = 0;
    r.combat.fireLaser(r.me);
    expect(r.calls.map((call) => call[0])).toEqual(['beam', 'sendFire', 'countShot']);
  });

  it('hits a ship this browser runs; Nicole warns when it is one of the own side, not in the flight school', () => {
    const r = round();
    const ally = r.ahead('bot1', 3000, true);
    ally.team = r.me.team = 1;
    r.combat.fireLaser(r.me);
    expect(ally.hull).toBeLessThan(100);
    expect(r.cabin.calls).toContainEqual(['say', COMPUTER.friendHit, 'urgent']);
    // at most every FRIEND_WARNING seconds
    r.cabin.calls.length = 0;
    r.world.time += FRIEND_WARNING / 2;
    r.combat.fireLaser(r.me);
    expect(r.cabin.calls.filter((call) => call[0] === 'say')).toEqual([]);
    r.world.time += FRIEND_WARNING;
    r.world.school = r.school;
    r.combat.fireLaser(r.me);
    expect(r.cabin.calls.filter((call) => call[0] === 'say')).toEqual([]);
  });

  it('holes a plate of wreckage, which shatters on its next and is told', () => {
    const r = round({ wreck: 4000 });
    r.combat.fireLaser(r.me);
    expect(r.sparks.calls).toEqual([['sparks', expect.any(Array), r.me.color.getHex(), 40]]);
    expect(r.named('shatterWreck')).toEqual([]);
    r.wrecks.breaks = true;
    r.combat.fireLaser(r.me);
    expect(r.named('sendWreck')).toEqual([['sendWreck', beamWreck.id]]);
    expect(r.named('shatterWreck')).toEqual([['shatterWreck', beamWreck as Wreck]]);
  });

  it('hits a part of the battleship, or only sparks on its plain hull', () => {
    const r = round({ fleet: 4000 });
    r.world.fleet = r.beam.fleet as CombatWorld['fleet'];
    r.combat.fireLaser(r.me);
    expect(r.named('fleetHit')).toHaveLength(1);
    expect(r.named('fleetHit')[0][2]).toBe(2);
    r.world.fleet = { raycast: () => ({ distance: 4000, zone: -1 }) } as unknown as CombatWorld['fleet'];
    r.combat.fireLaser(r.me);
    expect(r.named('fleetHit')).toHaveLength(1);
    expect(r.sparks.calls.at(-1)).toEqual(['sparks', expect.any(Array), r.me.color.getHex(), 30]);
  });

  it('only scorches rock; a beam on a rig is counted; a claim-jumper’s wears the rig it saws at', () => {
    const r = round({ rock: 6000 });
    r.combat.fireLaser(r.me);
    expect(r.sparks.calls.map((call) => [call[0], call.at(-1)])).toEqual([
      ['sparks', 40],
      ['debris', 120],
    ]);
    const [, , normal] = r.sparks.calls[1] as [string, number[], number[]];
    expect(new THREE.Vector3(...normal).length()).toBeCloseTo(1, 6);
    expect(r.combat.rigBeams).toBe(0);
    const rig = round({ rock: 6000, part: true });
    rig.combat.fireLaser(rig.me);
    expect(rig.combat.rigBeams).toBe(1);
    const jumper = rig.ahead('jumper', -3000, false, 5000);
    const raid = (rig.world.jumpers = raidOf([jumper], { rock: beamRock.id }));
    rig.sparks.calls.length = 0;
    rig.combat.fireLaser(jumper);
    expect(raid.hits).toBe(1);
    expect(rig.sparks.calls.map((call) => call[0])).toEqual(['sparks']);
    expect(rig.combat.rigBeams).toBe(1);
  });
});

describe('a laser hit on a ship this browser runs', () => {
  const origin = new THREE.Vector3(0, 0, 3000);
  const into = new THREE.Vector3(0, 0, -1);

  it('burns plating instead of the drive, told to its own pilot', () => {
    const r = round();
    r.me.plating = 2;
    const forward = r.me.flight.forward(new THREE.Vector3());
    r.combat.applyLaserHit(r.me, forward.clone().multiplyScalar(-3000), forward, null);
    expect(r.sparks.calls[0]).toEqual(['sparks', expect.any(Array), PLATING_COLOR.getHex(), 80]);
    expect(r.cabin.calls).toEqual([['flash', 100, 'Plating holds', 1.2]]);
    // the last plate burnt away
    r.me.plating = 1;
    for (let i = 0; i < 100 && r.me.plating > 0; i++) r.combat.applyLaserHit(r.me, forward.clone().multiplyScalar(-3000), forward, null);
    expect(r.cabin.calls.at(-1)).toEqual(['flash', 100, 'Plating gone', 1.2]);
    // another's plating: no word
    const said = r.cabin.calls.length;
    const other = r.ahead('bot1', 3000);
    other.plating = 2;
    r.combat.applyLaserHit(other, new THREE.Vector3(), forward, r.me, 3000);
    expect(r.cabin.calls).toHaveLength(said);
  });

  it('only scorches a hull a raider who spares clones has worn down', () => {
    const r = round();
    const raider = r.ahead('raider', 3000);
    r.world.jumpers = raidOf([raider], { spares: true });
    r.me.hull = SPARED_HULL;
    r.combat.applyLaserHit(r.me, origin, into, raider);
    expect(r.sparks.calls).toEqual([['sparks', expect.any(Array), raider.color.getHex(), 30]]);
    expect(r.me.hull).toBe(SPARED_HULL);
  });

  it('does nothing to a protected hull', () => {
    const r = round();
    r.me.protectedUntil = 1000;
    r.combat.applyLaserHit(r.me, origin, into, null);
    expect([...r.sparks.calls, ...r.cabin.calls, ...r.calls]).toEqual([]);
  });

  it('turns a bot hit in the drive to its shooter, and gives the Host’s beam its feedback', () => {
    const r = round();
    const target = r.ahead('bot1', 3000);
    let struck: Ship | null = null;
    r.world.bots = [{ ship: target, struck: (shooter: Ship) => void (struck = shooter) } as unknown as Bot];
    r.combat.applyLaserHit(target, new THREE.Vector3(), r.me.flight.forward(new THREE.Vector3()), r.me, 3000);
    expect(struck).toBe(r.me);
    expect(r.calls.map((call) => call[0])).toEqual(['hit', 'popup']);
    expect(r.cabin.calls.slice(0, 2)).toEqual([
      ['beep', 1320, 0.08, undefined, undefined],
      ['jolt', 0.5],
    ]);
    // its armor only clinks, and no bot turns
    struck = null;
    const armored = r.ahead('bot2', 3000, true);
    r.cabin.calls.length = 0;
    r.combat.applyLaserHit(armored, new THREE.Vector3(), r.me.flight.forward(new THREE.Vector3()), r.me, 3000);
    expect(struck).toBe(null);
    expect(r.cabin.calls).toEqual([['beep', 660, 0.04, undefined, undefined]]);
  });

  it('tells its own pilot: the damage, the zone, Nicole unless she names the attacker, the hull and the link', () => {
    const r = round();
    const shooter = r.ahead('bot1', 3000, true);
    r.combat.applyLaserHit(r.me, origin, into, shooter);
    expect(r.cabin.calls.map((call) => call[0])).toEqual(['damaged', 'flash', 'say', 'play', 'beep', 'linkHit']);
    expect(r.sparks.calls[0][2]).toBe(shooter.color.getHex());
    r.attacked.now = true;
    r.cabin.calls.length = 0;
    r.combat.applyLaserHit(r.me, origin, into, shooter);
    expect(r.cabin.calls.map((call) => call[0])).toEqual(['damaged', 'flash', 'play', 'beep', 'linkHit']);
    // a beam of no one (a battery, the shower): grey sparks, Nicole says it
    r.cabin.calls.length = 0;
    r.combat.applyLaserHit(r.me, origin, into, null);
    expect(r.sparks.calls.at(-1)?.[2]).toBe(SCRAPE_COLOR.getHex());
    expect(r.cabin.calls.map((call) => call[0])).toContain('say');
  });

  it('shakes the link hardest when the reactor goes, and destroys the ship', () => {
    const r = round();
    const forward = r.me.flight.forward(new THREE.Vector3());
    r.me.drive = 1e-9;
    r.combat.applyLaserHit(r.me, forward.clone().multiplyScalar(-3000), forward, null, undefined, 'shower', 1.5);
    expect(r.cabin.calls).toContainEqual(['linkHit', 1, 0.5]);
    expect(r.me.alive).toBe(false);
    expect(r.named('kill')).toEqual([['kill', expect.any(String), 'me']]);
  });
});

describe('a ship destroyed', () => {
  it('ends the clean run, costs the campaign’s hull a scar, sets the reactor off and waits the clone out', () => {
    const r = round();
    r.world.campaignHull = true;
    r.me.drive = 0;
    const light = new THREE.PointLight();
    light.intensity = 3;
    r.me.engineLight = light;
    r.combat.shipDestroyed(r.me, null, 'rock', 'rock', 900, 'note');
    expect(r.run.cleanRun).toBe(false);
    expect(r.named('cloneLost')).toEqual([['cloneLost', 'rock', 'rock']]);
    expect(r.named('reactorBlast')).toHaveLength(1);
    expect(r.me.respawnAt).toBeGreaterThan(100);
    expect(light.intensity).toBe(0);
    expect(r.combat.deathCause).toEqual(expect.any(String));
    // a self-destruct or a nova sets no reactor off
    const other = round();
    other.me.drive = 0;
    other.combat.shipDestroyed(other.me, null, 'self');
    other.combat.shipDestroyed(other.me, null, 'nova');
    expect(other.named('reactorBlast')).toEqual([]);
  });

  it('replays the own clone’s kill and names its killer with the mark; the bots go easier', () => {
    const r = round();
    const killer = r.ahead('bot1', 3000);
    r.combat.shipDestroyed(r.me, killer, null, 'laser');
    expect(r.named('replay')).toEqual([['replay', killer, r.me]]);
    expect(r.cabin.calls).toContainEqual(['flash', 100, expect.stringContaining('bot1'), 3]);
    expect(r.combat.deathCause).toContain('[bot]');
    expect(r.combat.deathCause).toContain('bot1');
    expect(r.ease.level).toBe(DEATH_EASE);
    expect(r.named('cloneDied')).toHaveLength(1);
    // not in the flight school, nor on a track, nor once the round is no longer flown
    for (const change of [(w: Writable<CombatWorld>) => void (w.school = {} as CombatWorld['school']), (w: Writable<CombatWorld>) => void (w.course = { track: {} } as CombatWorld['course']), (w: Writable<CombatWorld>) => void (w.state = 'results')]) {
      const again = round();
      change(again.world);
      again.combat.shipDestroyed(again.me, again.ahead('bot1', 3000), null, 'laser');
      expect(again.named('replay')).toEqual([]);
    }
  });

  it('pays the own pilot’s kill where it happened, its moment, the jolt and the kill feed', () => {
    const r = round();
    const victim = r.ahead('bot1', 3000);
    victim.owner = null;
    r.combat.shipDestroyed(victim, r.me, null, 'laser');
    expect(r.me.score).toBe(KILL_POINTS);
    expect(r.named('popup')).toEqual([['popup', `+${KILL_POINTS}`, 'kill']]);
    expect(r.world.kick).toBe(2);
    expect(r.cabin.calls).toContainEqual(['beep', 1760, 0.12, 0.15, 0.09]);
    expect(r.named('kill')).toEqual([['kill', 'me', 'bot1']]);
    expect(r.named('commentOnDeath')).toHaveLength(1);
    expect(r.named('sendDestroyed')).toHaveLength(1);
    // a second kill soon after is a streak: its moment for the broadcast
    const second = r.ahead('bot2', 3000);
    r.combat.shipDestroyed(second, r.me, null, 'laser');
    expect(r.named('moment')[0][1]).toBe('double');
    // a nova's kill counts twice
    const third = r.ahead('bot3', 3000);
    r.world.time += 100;
    r.combat.shipDestroyed(third, r.me, 'nova');
    expect(r.named('popup').at(-1)).toEqual(['popup', `Nova kill +${KILL_POINTS * NOVA_KILL_CREDIT}`, 'kill']);
  });

  it('a knockout is the own pilot’s moment', () => {
    const r = round();
    const victim = r.ahead('bot1', 3000);
    victim.shovedBy = r.me;
    victim.shovedAt = 99;
    r.combat.shipDestroyed(victim, null, 'rock', 'rock');
    expect(r.named('moment')).toEqual([['moment', 'knockout', 0]]);
  });

  it('costs the own pilot a kill of its own side, told where it happened', () => {
    const r = round();
    const ally = r.ahead('bot1', 3000);
    ally.team = r.me.team = 1;
    r.combat.shipDestroyed(ally, r.me, null, 'laser');
    expect(r.me.score).toBe(-KILL_POINTS);
    expect(r.named('popup')).toEqual([['popup', `FRIENDLY FIRE ${-KILL_POINTS}`, 'hit']]);
    expect(r.cabin.calls).toContainEqual(['beep', 220, 0.25, 0.15, undefined]);
  });

  it('drops what the clone held as probes, never in the flight school; another browser’s kill of it is told by that browser', () => {
    const r = round();
    r.me.twin = true;
    r.combat.shipDestroyed(r.me, null, 'rock');
    expect(r.named('drop')).toHaveLength(1);
    expect(r.me.twin).toBe(false);
    const school = round();
    school.world.school = {} as CombatWorld['school'];
    school.me.twin = true;
    school.combat.shipDestroyed(school.me, null, 'rock');
    expect(school.named('drop')).toEqual([]);
    const remote = round();
    const theirs = remote.ahead('p:a', 3000);
    theirs.owner = 'a';
    remote.combat.shipDestroyed(theirs, remote.me, null, 'laser', 0, undefined, true);
    expect(remote.named('sendDestroyed')).toEqual([]);
    expect(remote.named('spawn')[0].at(-1)).toBe(true);
  });

  it('is heard by the own clone only near enough, and only alive', () => {
    const r = round();
    r.combat.shipDestroyed(r.ahead('bot1', DEBRIS_HEARING / 2), null, 'rock');
    expect(r.cabin.calls.filter((call) => call[0] === 'play')).toHaveLength(1);
    r.combat.shipDestroyed(r.ahead('bot2', DEBRIS_HEARING * 2), null, 'rock');
    r.me.alive = false;
    r.combat.shipDestroyed(r.ahead('bot3', 100), null, 'rock');
    expect(r.cabin.calls.filter((call) => call[0] === 'play')).toHaveLength(1);
  });

  it('puts the last clone out in Last Clone Standing, the own one told by Nicole; the drone dies unremarked', () => {
    const r = round();
    r.out.add(r.me);
    const bot = r.ahead('bot1', 3000);
    r.out.add(bot);
    r.combat.shipDestroyed(bot, null, 'rock');
    r.combat.shipDestroyed(r.me, null, 'rock');
    expect(r.world.outAt.get(bot)).toBe(100);
    expect(r.named('out')).toHaveLength(2);
    expect(r.cabin.calls.filter((call) => call[0] === 'say')).toEqual([['say', COMPUTER.out, 'urgent']]);
    expect(r.named('commentOnDeath')).toEqual([]);
    const drone = r.ahead('drone', 3000);
    r.world.drone = drone;
    r.combat.shipDestroyed(drone, null, 'rock');
    expect(r.named('commentOnDeath')).toEqual([]);
  });

  it('remembers the killer for revenge, never one of the own side', () => {
    const r = round();
    const ally = r.ahead('bot1', 3000);
    ally.team = r.me.team = 1;
    r.combat.shipDestroyed(r.me, ally, null, 'laser');
    expect(r.parts.moments.ownKill('bot1', 1, false, 200)).toBe(null);
  });
});
