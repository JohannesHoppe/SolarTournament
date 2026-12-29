import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOT_NAMES, skillsOf } from '../ship/bots';
import { TINTS } from '../ship/tints';
import { nodeAssets } from '../test/jobs';
import { shipFor } from '../test/round';
import { ARENA_LIMIT } from '../world/arena';
import { DEFAULT_ARENA } from '../world/arenas';
import { Roster, TINT_SECONDS, type RosterWorld } from './roster';
import { BOT_RESPAWN_SECONDS } from './sponsors';
import { DRILL_TORPEDOES } from './torpedoes';

type World = { -readonly [K in keyof RosterWorld]: RosterWorld[K] };

/** A round's roster with `lights` drive lights in a scene; every cue it gives is kept in `calls`. */
function roster(lights = 3) {
  const calls: unknown[][] = [];
  const joined = new Map<string | null, number>();
  const world: World = { assets: nodeAssets(), time: 20, roundId: 1, online: null, school: null, course: null, flags: null, venue: DEFAULT_ARENA, outAt: new Map(), me: null, spectating: false };
  const scene = new THREE.Scene();
  const drive = Array.from({ length: lights }, () => new THREE.PointLight());
  const ships = new Roster(world, scene, drive, {
    respawn: (ship) => void calls.push(['respawn', ship.id]),
    leaving: (ship) => void calls.push(['leaving', ship.id]),
    forget: (ship) => void calls.push(['forget', ship.id]),
    destroyed: (victim, killer, cause, blast) => void calls.push(['destroyed', victim.id, killer?.id ?? null, cause, blast]),
  });
  const online = (selfId: string) => {
    world.online = { selfId, session: { joinedTime: (peer) => joined.get(peer) ?? Infinity } };
  };
  return { world, scene, drive, ships, calls, joined, online };
}

describe('the ships of a round', () => {
  it('puts a ship in the scene with a drive light while one is free', () => {
    const { ships, scene, drive } = roster(2);
    const a = ships.add('a', 'A', 'human', true);
    const b = ships.add('b', 'B', 'alien', false);
    const c = ships.add('c', 'C', 'human', false);
    expect(ships.ships).toEqual([a, b, c]);
    expect(scene.children).toEqual([a.root, b.root, c.root]);
    expect([a.engineLight, b.engineLight, c.engineLight]).toEqual([drive[0], drive[1], null]);
    // a light given back goes dark and to the next ship
    drive[0].intensity = 5;
    ships.remove(a);
    expect(drive[0].intensity).toBe(0);
    expect(ships.add('d', 'D', 'human', false).engineLight).toBe(drive[0]);
  });

  it("loads a drill's ships lean, never the own", () => {
    const { ships, world } = roster();
    world.school = {};
    const own = ships.add('me', 'Me', 'human', true);
    const rival = ships.add('r', 'R', 'human', false);
    expect([own.lean, rival.lean, rival.torpedoes]).toEqual([false, true, DRILL_TORPEDOES]);
    expect(own.torpedoes).not.toBe(DRILL_TORPEDOES);
  });

  it('takes a ship another browser runs in unseen until its owner says it lives', () => {
    const { ships } = roster();
    const source = shipFor('p:x', 'alien');
    source.alive = false;
    const state = { ...source.toState(0, true), n: 'Xeno' };
    const ship = ships.addRemote(state, 'x');
    expect([ship.id, ship.name, ship.type, ship.owner, ship.alive, ship.root.visible]).toEqual(['p:x', 'Xeno', 'alien', 'x', false, false]);
    expect(ship.flight.position.toArray()).toEqual(state.p);
    source.alive = true;
    expect(ships.addRemote({ ...source.toState(0, true), id: 'p:y' }, 'y').alive).toBe(true);
  });

  it('lets a ship go from every screen and every record, the own and the bots', () => {
    const { ships, calls, scene } = roster();
    ships.setBotCount(2);
    const [first] = ships.bots;
    calls.length = 0;
    ships.remove(first.ship);
    expect(calls).toEqual([['leaving', 'bot0'], ['forget', 'bot0']]);
    expect([first.ship.alive, ships.ships.includes(first.ship), ships.bots.includes(first), scene.children.includes(first.ship.root)]).toEqual([false, false, false, false]);
  });

  it("clears the round's ships, every light lent going dark", () => {
    const { ships, calls, scene, drive } = roster();
    ships.add('me', 'Me', 'human', true);
    ships.setBotCount(1);
    drive[0].intensity = drive[1].intensity = 3;
    calls.length = 0;
    ships.clear();
    expect([ships.ships, ships.bots, scene.children]).toEqual([[], [], []]);
    expect(calls).toEqual([['forget', 'me'], ['forget', 'bot0']]);
    expect(drive.map((light) => light.intensity)).toEqual([0, 0, 1]);
  });

  it("reports only what this browser runs, a watching Host's clone not", () => {
    const { ships, world } = roster();
    const me = ships.add('me', 'Me', 'human', true);
    const other = ships.add('p:x', 'X', 'human', false);
    other.owner = 'x';
    ships.setBotCount(1);
    world.me = me;
    expect(ships.owned().map((ship) => ship.id)).toEqual(['me', 'bot0']);
    world.spectating = true;
    expect(ships.owned().map((ship) => ship.id)).toEqual(['bot0']);
  });
});

describe('the bots this browser runs', () => {
  it('fills up with the wanted names not taken, alien and human by turns, each printed', () => {
    const { ships, calls } = roster();
    ships.add('me', BOT_NAMES[1], 'human', true);
    ships.setBotCount(3);
    expect(ships.bots.map((bot) => [bot.ship.id, bot.ship.name, bot.ship.type])).toEqual([
      ['bot0', BOT_NAMES[0], 'alien'],
      ['bot1', BOT_NAMES[2], 'human'],
      ['bot2', BOT_NAMES[3], 'alien'],
    ]);
    expect(ships.bots[1].skills).toEqual(skillsOf(BOT_NAMES[2]));
    expect(calls).toEqual([['respawn', 'bot0'], ['respawn', 'bot1'], ['respawn', 'bot2']]);
  });

  it('names a bot by its number once the wanted names run out', () => {
    const { ships } = roster();
    ships.setBotCount(2, [], ['Solo']);
    expect(ships.bots.map((bot) => bot.ship.name)).toEqual(['Solo', 'Bot 2']);
  });

  it('cuts its bots down from the last', () => {
    const { ships } = roster();
    ships.setBotCount(3);
    ships.setBotCount(1);
    expect(ships.bots.map((bot) => bot.ship.id)).toEqual(['bot0']);
    expect(ships.ships.map((ship) => ship.id)).toEqual(['bot0']);
  });

  it('hands a bot that made room and comes back its counts again, so its torpedoes and wreckage never share an id', () => {
    const { ships, world } = roster();
    ships.setBotCount(1);
    ships.ships[0].deaths = 2;
    ships.ships[0].torpedoesFired = 5;
    ships.setBotCount(0);
    ships.setBotCount(1);
    expect([ships.ships[0].deaths, ships.ships[0].torpedoesFired]).toEqual([2, 5]);
    ships.setBotCount(0);
    world.roundId = 2;
    ships.setBotCount(1);
    expect([ships.ships[0].deaths, ships.ships[0].torpedoesFired]).toEqual([0, 5]);
  });

  it("adopts the bots of a browser that left, by its own ids, a dead one printed after the bots' wait", () => {
    const { ships, calls, online, world } = roster();
    online('self');
    const alive = ships.add('b:gone:0', 'Kessler', 'human', false);
    alive.owner = 'gone';
    alive.alive = true;
    alive.score = 7;
    alive.team = 1;
    const renamed: string[][] = [];
    world.flags = { rename: (...ids) => void renamed.push(ids) };
    world.course = { lapOf: () => 0, wayAt: () => 2 };
    const dead = ships.add('b:gone:1', 'Vex', 'alien', false);
    dead.owner = 'gone';
    dead.alive = false;
    world.outAt.set(dead, 80);
    calls.length = 0;
    ships.setBotCount(2, [alive, dead]);
    expect(world.outAt.get(ships.ships[1])).toBe(80);
    expect(world.outAt.has(ships.ships[0])).toBe(false);
    expect(ships.ships.map((ship) => [ship.id, ship.name, ship.type, ship.owner])).toEqual([
      ['b:self:0', 'Kessler', 'human', null],
      ['b:self:1', 'Vex', 'alien', null],
    ]);
    expect(ships.ships[0].score).toBe(7);
    expect([ships.ships[0].team, ships.ships[0].ways]).toEqual([1, 2]);
    expect(renamed).toEqual([['b:gone:0', 'b:self:0'], ['b:gone:1', 'b:self:1']]);
    expect(ships.ships[1].respawnAt).toBe(world.time + BOT_RESPAWN_SECONDS);
    // the heirs leave the scene; nothing is printed afresh
    expect(calls.filter((call) => call[0] === 'respawn')).toEqual([]);
    expect(calls.filter((call) => call[0] === 'leaving').map((call) => call[1])).toEqual(['b:gone:0', 'b:gone:1']);
  });
});

describe("the Hosts' tints", () => {
  it('settles alike on every browser, by when the Hosts joined, the bots and the trophies keeping their own', () => {
    const { ships, online, joined } = roster();
    online('b');
    const late = ships.add('p:b', 'B', 'human', false);
    const early = ships.add('p:a', 'A', 'human', false);
    for (const ship of [late, early]) ship.wish = 0;
    ships.setBotCount(1);
    const bot = ships.bots[0].ship;
    const botColor = bot.color.getHex();
    joined.set('a', 1);
    joined.set('b', 2);
    ships.tint(100);
    expect(ships.tintedAt).toBe(100 + TINT_SECONDS);
    expect(early.color.getHex()).toBe(new THREE.Color(TINTS[0].hex).getHex());
    expect(late.color.getHex()).not.toBe(new THREE.Color(TINTS[0].hex).getHex());
    expect(bot.color.getHex()).toBe(botColor);
  });
});

describe('a ship another browser saw die', () => {
  it('breaks up where its owner saw it, holding what its clone held', () => {
    const { ships, calls } = roster();
    const victim = ships.add('p:x', 'X', 'human', false);
    const killer = ships.add('p:y', 'Y', 'alien', false);
    victim.alive = true;
    ships.remoteDestroyed(victim, killer, 4, new THREE.Vector3(1, 2, 3), new THREE.Vector3(4, 5, 6), true, false, 1 | (2 << 1) | 8);
    expect([victim.alive, victim.root.visible, victim.deaths, victim.twin, victim.plating, victim.nova]).toEqual([false, false, 4, true, 2, true]);
    expect([victim.flight.position.toArray(), victim.flight.velocity.toArray()]).toEqual([[1, 2, 3], [4, 5, 6]]);
    expect(calls).toEqual([['destroyed', 'p:x', 'p:y', 'nova', false]]);
  });

  it("names the Ministry for a ship blown apart outside the arena with nobody's kill", () => {
    const { ships, calls } = roster();
    const victim = ships.add('p:x', 'X', 'human', false);
    victim.flight.position.set(0, 0, 0);
    ships.remoteDestroyed(victim, null, 1, null, null, true, true);
    ships.remoteDestroyed(victim, null, 1, new THREE.Vector3(ARENA_LIMIT * 2, 0, 0), null, false, true);
    ships.remoteDestroyed(victim, null, 1, null, null, false, false);
    expect(calls.map((call) => call[3])).toEqual([null, 'ministry', null]);
  });
});
