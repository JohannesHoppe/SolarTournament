import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cos, sin } from '../detmath';
import { COMPUTER } from '../music/lines';
import type { Bot } from '../ship/bots';
import { SILENT_RANGE, type Ship } from '../ship/ship';
import type { AsteroidField } from '../world/asteroids';
import { destroyedLog, recordingCabin, recordingSparks, shipFor, type Call } from '../test/round';
import { DECOY_LURE, Decoys } from './decoys';
import { TORPEDO_HITS, type Fleet } from './fleet';
import { LOCK_ANGLE, LOCK_DISTANCE, TORPEDO_GONE_SLACK, TORPEDO_LAUNCH, torpedoDamage, Torpedoes, type Homing, type Torpedo } from './torpedoes';
import { DECOY_KICK, PLATING_COLOR, TORPEDO_DOWN_POINTS, TORPEDO_FIREBALL, Weapons, type WeaponCues, type WeaponWorld } from './weapons';

const NOW = 100;
const torpedoes = new Torpedoes({ puff: () => undefined } as never);
const decoys = new Decoys(new THREE.Texture());

afterEach(() => {
  for (const torpedo of [...torpedoes.list]) torpedoes.remove(torpedo);
  decoys.clear();
  vi.restoreAllMocks();
});

/** A part of the battleship as a torpedo homes on it, `blast` the zones a torpedo going off breaks. */
function fleetOf(beacons: Homing[] = [], blast: number[] = []) {
  return { beacons, blast: () => blast, touches: () => false } as unknown as Fleet;
}

/**
 * A round with the own ship `me` (a Host's, local) at the origin, the field clear between any two
 * points unless `blind`; every send, cue and port call kept.
 */
function round(options: { blind?: boolean; fleet?: Fleet | null; roundOver?: boolean } = {}) {
  const me = shipFor('me', 'human', true);
  me.loudAt = NOW;
  const ships: Ship[] = [me];
  const sent: Call[] = [];
  const cued: Call[] = [];
  const { destroyed, deaths } = destroyedLog();
  const world: WeaponWorld = {
    time: NOW,
    me,
    ships,
    field: { lineOfSight: () => !options.blind } as unknown as AsteroidField,
    fleet: options.fleet ?? null,
    torpedoes,
    decoys,
    online: {
      sendTorpedo: (id, shooter, target) => void sent.push(['torpedo', id, shooter.id, target?.id ?? null]),
      sendDecoy: (ship) => void sent.push(['decoy', ship.id]),
      sendTorpedoGone: (id, _position, shooter, holder) => void sent.push(['gone', id, shooter?.id ?? null, holder?.id ?? null]),
      sendTorpedoHit: (target, shooter, id) => void sent.push(['hit', target.id, shooter.id, id]),
    },
    roundOver: options.roundOver ?? false,
    destroyed,
  };
  const cues: WeaponCues = {
    hitFleet: (_fleet, zone, shooter, _point, count, weapon) => void cued.push(['hitFleet', zone, shooter.id, count, weapon]),
    hearDebris: (_position, size) => void cued.push(['hearDebris', size]),
    hit: () => void cued.push(['hit']),
    popup: (_point, text, kind) => void cued.push(['popup', text, kind]),
    landed: (_point, word) => void cued.push(['landed', word]),
    moment: (moment) => void cued.push(['moment', moment]),
    warnFriend: (line) => void cued.push(['warnFriend', line]),
    attacked: (shooter) => void cued.push(['attacked', shooter.id]),
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const weapons = new Weapons(world, sparks, cabin, cues);
  /** A ship of the round `distance` (units) along `shooter`'s nose, turned `off` (rad) aside; loud, so the sensors find it. */
  const ahead = (id: string, distance: number, off = 0, shooter: Ship = me) => {
    const ship = shipFor(id);
    ship.loudAt = NOW;
    const forward = shooter.flight.forward(new THREE.Vector3());
    const aside = shooter.flight.up(new THREE.Vector3());
    ship.flight.position.copy(shooter.flight.position).addScaledVector(forward, distance * cos(off)).addScaledVector(aside, distance * sin(off));
    ships.push(ship);
    return ship;
  };
  return { me, ships, sent, cued, deaths, sparks, cabin, weapons, world, ahead };
}

/** A torpedo of `shooter` at a point, flying with a velocity, homing on `target`. */
function torpedoAt(shooter: Ship, target: Homing | null, position: THREE.Vector3, velocity = new THREE.Vector3(), id = `${shooter.id}.t${torpedoes.list.length}`): Torpedo {
  torpedoes.launch(id, shooter, target, position, velocity, NOW, true);
  return torpedoes.list[torpedoes.list.length - 1];
}

describe('a torpedo’s lock', () => {
  it('takes the ship closest to the nose within LOCK_ANGLE and LOCK_DISTANCE, in sight', () => {
    const { me, weapons, ahead } = round();
    ahead('far', LOCK_DISTANCE * 1.01);
    ahead('wide', 10000, LOCK_ANGLE * 1.1);
    const aside = ahead('aside', 10000, 0.2);
    expect(weapons.torpedoTarget(me)).toBe(aside);
    const near = ahead('near', 30000, 0.05);
    expect(weapons.torpedoTarget(me)).toBe(near);
  });

  it('never takes a ship of its own side, a dead one, a silent one out of sensor range, or one out of sight', () => {
    const { me, weapons, ahead } = round();
    const ally = ahead('ally', 10000);
    ally.team = me.team = 1;
    ahead('dead', 10000).alive = false;
    ahead('silent', SILENT_RANGE * 1.5).loudAt = -Infinity;
    expect(weapons.torpedoTarget(me)).toBeNull();
    const close = ahead('close', SILENT_RANGE * 0.5);
    close.loudAt = -Infinity;
    expect(weapons.torpedoTarget(me)).toBe(close);
    expect(round({ blind: true }).weapons.torpedoTarget(me)).toBeNull();
  });

  it('takes a part of the battleship alive in sight, as a ship', () => {
    const beacon: Homing = { id: 'part', name: 'part', alive: true, radius: 100, flight: { position: new THREE.Vector3(), velocity: new THREE.Vector3() }, inSight: () => true };
    const { me, weapons } = round({ fleet: fleetOf([beacon]) });
    beacon.flight.position.copy(me.flight.forward(new THREE.Vector3()).multiplyScalar(5000));
    expect(weapons.torpedoTarget(me)).toBe(beacon);
    (beacon as { alive: boolean }).alive = false;
    expect(weapons.torpedoTarget(me)).toBeNull();
  });
});

describe('firing a torpedo', () => {
  it('launches one from the nose at the lock, ends the spawn protection, tells every browser and the own pilot', () => {
    const { me, sent, cabin, weapons, ahead } = round();
    const target = ahead('target', 10000);
    me.torpedoes = 2;
    me.protectedUntil = NOW + 5;
    weapons.fireTorpedo(me);
    expect(me.torpedoes).toBe(1);
    expect(me.protectedUntil).toBe(NOW);
    expect(torpedoes.list).toHaveLength(1);
    expect(torpedoes.list[0].target).toBe(target);
    expect(torpedoes.list[0].id).toBe('me.0');
    expect(sent).toEqual([['torpedo', 'me.0', 'me', target.id]]);
    expect(cabin.calls).toEqual([
      ['play', 'launch', { volume: 1 }],
      ['play', 'lock', { volume: 0.7 }],
      ['flash', NOW, 'Torpedo away · target', 1.5],
    ]);
    target.alive = false;
    weapons.fireTorpedo(me);
    expect(cabin.calls.at(-1)).toEqual(['flash', NOW, 'Torpedo away · no lock', 1.5]);
  });

  it('fires nothing without a torpedo or a living ship, and tells only its own pilot', () => {
    const { me, cabin, weapons, ahead } = round();
    me.torpedoes = 0;
    weapons.fireTorpedo(me);
    me.torpedoes = 1;
    me.alive = false;
    weapons.fireTorpedo(me);
    expect(torpedoes.list).toHaveLength(0);
    const bot = ahead('bot', 10000);
    weapons.fireTorpedo(bot);
    expect(torpedoes.list).toHaveLength(1);
    expect(cabin.calls).toEqual([]);
  });

  it('a bot fires only at the ship it hunts, when the lock holds it, and never with one of its own side in the way', () => {
    const { me, weapons, ahead } = round();
    me.torpedoes = 4;
    const hunted = ahead('hunted', 20000, 0.1);
    const bot = { ship: me, target: null as Ship | null } as unknown as Bot;
    // no lock, no torpedo
    hunted.alive = false;
    expect(weapons.botTorpedo(bot)).toBe(false);
    hunted.alive = true;
    // the lock on another than the ship it hunts
    const nearer = ahead('nearer', 10000);
    bot.target = hunted;
    expect(weapons.botTorpedo(bot)).toBe(false);
    nearer.alive = false;
    // one of its own side in the line
    const ally = ahead('ally', 8000, 0.1);
    ally.team = me.team = 1;
    expect(weapons.botTorpedo(bot)).toBe(false);
    expect(torpedoes.list).toHaveLength(0);
    ally.alive = false;
    expect(weapons.botTorpedo(bot)).toBe(true);
    expect(torpedoes.list[0].target).toBe(hunted);
    // a bot laying siege to the battleship hunts no ship: whatever it locks on
    bot.target = null;
    expect(weapons.botTorpedo(bot)).toBe(true);
    expect(me.torpedoes).toBe(2);
  });

  it('a drill’s torpedo flies from the drone straight at the own pilot as out of a tube', () => {
    const { me, weapons, ahead } = round();
    const drone = ahead('drone', 10000);
    weapons.drillTorpedo(drone);
    const [torpedo] = torpedoes.list;
    expect(torpedo.target).toBe(me);
    expect(torpedo.position.equals(drone.flight.position)).toBe(true);
    expect(torpedo.velocity.length()).toBeCloseTo(TORPEDO_LAUNCH, 6);
    expect(torpedo.velocity.dot(drone.flight.position)).toBeLessThan(0);
  });
});

describe('a torpedo going off', () => {
  it('flashes, is heard and is gone; tells every browser, the holder of one on a hook its teller', () => {
    const { me, sent, cued, sparks, weapons } = round();
    const torpedo = torpedoAt(me, null, new THREE.Vector3(1, 2, 3));
    const holder = shipFor('holder');
    torpedo.holder = holder;
    weapons.detonate(torpedo, null);
    expect(torpedoes.list).toHaveLength(0);
    expect(sparks.calls).toEqual([['explosion', [1, 2, 3], TORPEDO_FIREBALL, [0, 0, 0]]]);
    expect(cued).toEqual([['hearDebris', TORPEDO_FIREBALL]]);
    expect(sent).toEqual([['gone', torpedo.id, null, 'holder']]);
  });

  it('every part of the battleship close by takes TORPEDO_HITS, credited to the shooter', () => {
    const { me, cued, weapons } = round({ fleet: fleetOf([], [2, 5]) });
    weapons.detonate(torpedoAt(me, null, new THREE.Vector3()), null);
    expect(cued.filter(([kind]) => kind === 'hitFleet')).toEqual([
      ['hitFleet', 2, 'me', TORPEDO_HITS, 'torpedo'],
      ['hitFleet', 5, 'me', TORPEDO_HITS, 'torpedo'],
    ]);
  });

  it('on a ship this browser runs: its warhead, and the own pilot sees the hit landed', () => {
    const { me, sent, cued, weapons, ahead } = round();
    const rival = ahead('rival', 1000);
    weapons.detonate(torpedoAt(me, rival, rival.flight.position.clone()), rival);
    expect(rival.hull).toBeLessThan(100);
    expect(weapons.torpedoesHit).toBe(1);
    expect(sent.filter(([kind]) => kind === 'hit')).toEqual([]);
    expect(cued).toContainEqual(['hit']);
    expect(cued).toContainEqual(['landed', 'TORPEDO']);
  });

  it('on a ship another browser runs: that browser is told, and takes it', () => {
    const { me, sent, weapons, ahead } = round();
    const remote = ahead('remote', 1000);
    remote.owner = 'peer';
    const torpedo = torpedoAt(me, remote, remote.flight.position.clone());
    weapons.detonate(torpedo, remote);
    expect(remote.hull).toBe(100);
    expect(sent).toContainEqual(['hit', remote.id, 'me', torpedo.id]);
  });

  it('on a ship of the own side: Nicole warns of friendly fire; a bot’s torpedo shows the own pilot nothing', () => {
    const { me, cued, weapons, ahead } = round();
    const ally = ahead('ally', 1000);
    ally.team = me.team = 0;
    weapons.detonate(torpedoAt(me, ally, ally.flight.position.clone()), ally);
    expect(cued.at(-1)).toEqual(['warnFriend', COMPUTER.friendHit]);
    const bot = ahead('bot', 2000);
    const before = cued.length;
    weapons.detonate(torpedoAt(bot, me, me.flight.position.clone()), me);
    expect(cued.slice(before).filter(([kind]) => kind === 'hit' || kind === 'landed' || kind === 'warnFriend')).toEqual([]);
  });
});

describe('a torpedo’s hit on a ship this browser runs', () => {
  it('takes its warhead and the energy of the speed the two closed at, and shakes the thrusters', () => {
    const { weapons, ahead } = round();
    const slow = ahead('slow', 1000);
    const fast = ahead('fast', 1000);
    const shooter = ahead('shooter', 5000);
    weapons.applyTorpedoHit(slow, shooter, torpedoAt(shooter, slow, new THREE.Vector3(), new THREE.Vector3(0, 0, 2000)));
    weapons.applyTorpedoHit(fast, shooter, torpedoAt(shooter, fast, new THREE.Vector3(), new THREE.Vector3(0, 0, 6000)));
    expect(100 - slow.hull).toBeCloseTo(torpedoDamage(2000, slow.body.mass) * slow.perks.damage, 9);
    expect(100 - fast.hull).toBeCloseTo(torpedoDamage(6000, fast.body.mass) * fast.perks.damage, 9);
    expect(fast.hull).toBeLessThan(slow.hull);
    expect(slow.thrusters).toBeCloseTo(0.7, 9);
    expect(weapons.torpedoesHit).toBe(0);
  });

  it('plating burns away first; a protected hull takes nothing', () => {
    const { me, sparks, cabin, weapons, ahead } = round();
    const shooter = ahead('shooter', 5000);
    me.plating = 1;
    weapons.applyTorpedoHit(me, shooter, torpedoAt(shooter, me, new THREE.Vector3()));
    expect(me.plating).toBe(0);
    expect(sparks.calls[0].slice(0, 2)).toEqual(['sparks', [0, 0, 0]]);
    expect(sparks.calls[0][2]).toBe(PLATING_COLOR.getHex());
    expect(cabin.calls[0]).toEqual(['flash', NOW, 'Plating gone', 1.5]);
    const guarded = ahead('guarded', 1000);
    guarded.protectedUntil = NOW + 1;
    weapons.applyTorpedoHit(guarded, shooter, torpedoAt(shooter, guarded, new THREE.Vector3()));
    expect(guarded.hull).toBe(100);
    expect(guarded.thrusters).toBe(1);
  });

  it('the own pilot feels it and learns who fired', () => {
    const { me, cued, cabin, weapons, ahead } = round();
    const shooter = ahead('shooter', 5000);
    weapons.applyTorpedoHit(me, shooter, torpedoAt(shooter, me, new THREE.Vector3()));
    expect(cued).toEqual([['attacked', shooter.id]]);
    expect(cabin.calls).toEqual([
      ['damaged'],
      ['flash', NOW, 'Torpedo hit', 1.5],
      ['play', 'hitHard', { volume: 1.4 }],
      ['linkHit', 0.9, 0.6],
    ]);
  });

  it('a hull it breaks is the shooter’s kill by torpedo, and the own pilot’s moment against a rival', () => {
    const { me, deaths, cued, weapons, ahead } = round();
    const rival = ahead('rival', 1000);
    rival.hull = 1;
    weapons.applyTorpedoHit(rival, me, torpedoAt(me, rival, new THREE.Vector3()));
    expect(deaths).toEqual([{ victim: rival, killer: me, cause: null, what: 'torpedo', impact: undefined, note: undefined }]);
    expect(cued.at(-1)).toEqual(['moment', 'torpedo']);
    expect(weapons.torpedoesHit).toBe(1);
  });
});

describe('a torpedo shot down', () => {
  it('earns its shooter TORPEDO_DOWN_POINTS, counted for the drill, with the interception’s moment', () => {
    const { me, sent, cued, weapons, ahead } = round();
    const rival = ahead('rival', 5000);
    const torpedo = torpedoAt(rival, me, new THREE.Vector3());
    weapons.shootDown(torpedo, me);
    expect(torpedoes.list).toHaveLength(0);
    expect(me.score).toBe(TORPEDO_DOWN_POINTS);
    expect(weapons.torpedoesDown).toBe(1);
    expect(sent).toEqual([['gone', torpedo.id, 'me', null]]);
    expect(cued.slice(1)).toEqual([
      ['popup', `TORPEDO DOWN +${TORPEDO_DOWN_POINTS}`, 'points'],
      ['moment', 'interception'],
    ]);
  });

  it('the own torpedo earns nothing, only a jeer; a bot’s points come without a word', () => {
    const { me, cued, weapons, ahead } = round();
    weapons.shootDown(torpedoAt(me, null, new THREE.Vector3()), me);
    expect(me.score).toBe(0);
    expect(cued.at(-1)).toEqual(['popup', 'OWN GOAL', 'hit']);
    const bot = ahead('bot', 5000);
    const before = cued.length;
    weapons.shootDown(torpedoAt(me, bot, new THREE.Vector3()), bot);
    expect(bot.score).toBe(TORPEDO_DOWN_POINTS);
    expect(cued.slice(before)).toEqual([['hearDebris', TORPEDO_FIREBALL]]);
    expect(weapons.torpedoesDown).toBe(0);
  });

  it('by another browser’s ship: only gone here, that browser tells; after the round’s end: no points', () => {
    const { sent, weapons, ahead, me } = round();
    const remote = ahead('remote', 5000);
    remote.owner = 'peer';
    weapons.shootDown(torpedoAt(me, null, new THREE.Vector3()), remote);
    expect(sent).toEqual([]);
    expect(remote.score).toBe(0);
    const over = round({ roundOver: true });
    over.weapons.shootDown(torpedoAt(remote, null, new THREE.Vector3()), over.me);
    expect(over.sent).toHaveLength(1);
    expect(over.me.score).toBe(0);
  });
});

describe('another browser’s torpedoes', () => {
  it('fly here too, and go off where that browser says, unless that is far off their course', () => {
    const { me, weapons } = round();
    weapons.remoteTorpedo('peer.0', me, null, new THREE.Vector3(), new THREE.Vector3(0, 0, 100));
    expect(torpedoes.list[0].own).toBe(false);
    weapons.remoteTorpedoGone('peer.0', new THREE.Vector3(TORPEDO_GONE_SLACK * 1.01, 0, 0));
    weapons.remoteTorpedoGone('unknown', new THREE.Vector3());
    expect(torpedoes.list).toHaveLength(1);
    const where = new THREE.Vector3(TORPEDO_GONE_SLACK * 0.5, 0, 0);
    const torpedo = torpedoes.list[0];
    weapons.remoteTorpedoGone('peer.0', where);
    expect(torpedoes.list).toHaveLength(0);
    expect(torpedo.position.equals(where)).toBe(true);
  });
});

describe('decoys', () => {
  it('a dropped one draws the torpedo homing on its ship, tells every browser, and the own pilot feels the clamp let go', () => {
    const { me, sent, cabin, weapons, ahead } = round();
    const rival = ahead('rival', 5000);
    const torpedo = torpedoAt(rival, me, new THREE.Vector3(0, 0, DECOY_LURE * 0.5));
    me.decoys = 1;
    me.loudAt = -Infinity;
    weapons.dropDecoy(me);
    expect(me.decoys).toBe(0);
    expect(me.loudAt).toBe(NOW);
    expect(decoys.list[0].id).toBe('me:d1');
    expect(decoys.list[0].drawn).toBe(torpedo);
    expect(sent).toEqual([['decoy', 'me']]);
    expect(cabin.calls).toEqual([
      ['flash', NOW, 'Decoy away', 1.2],
      ['play', 'clonk', { volume: 1.2 }],
      ['beep', 660, 0.08, 0.12, 0.12],
      ['jolt', DECOY_KICK],
    ]);
    weapons.dropDecoy(me);
    expect(decoys.list).toHaveLength(1);
  });

  it('another browser’s drops here too, its id apart from the own', () => {
    const { weapons, ahead } = round();
    const remote = ahead('remote', 5000);
    weapons.remoteDecoy(remote, new THREE.Vector3(), new THREE.Vector3());
    expect(decoys.list[0].id).toBe(`${remote.id}:r1`);
    expect(remote.loudAt).toBe(NOW);
  });

  it('a bot drops one at a torpedo homing on it close by, a moment late', () => {
    const { weapons, ahead, cabin } = round();
    const bot = ahead('bot', 5000);
    bot.decoys = 1;
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    weapons.botDecoy(bot, 0.01);
    expect(decoys.list).toHaveLength(0);
    torpedoAt(ahead('rival', 9000), bot, bot.flight.position.clone());
    weapons.botDecoy(bot, 0.01);
    expect(decoys.list).toHaveLength(0);
    random.mockReturnValue(0);
    weapons.botDecoy(bot, 0.01);
    expect(decoys.list).toHaveLength(1);
    expect(cabin.calls).toEqual([]);
  });
});
