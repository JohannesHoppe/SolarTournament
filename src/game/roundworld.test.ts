import { describe, expect, it } from 'vitest';
import { textSeed } from '../music/songs';
import { roundWorld, type RoundHost } from './roundworld';

/** Where a value of the stand-in game was read: `game.helm.aimLock`, `game.standings()`. */
const PATH = Symbol('path');

/** A stand-in game whose every value is a stand-in at the path it was read at; calls and writes are kept. */
function standIn() {
  const calls: [string, unknown[]][] = [];
  const writes: [string, unknown][] = [];
  const at = (path: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, key) => (key === PATH ? path : typeof key === 'symbol' ? undefined : at(`${path}.${key}`)),
      set: (_target, key, value) => (writes.push([`${path}.${String(key)}`, value]), true),
      apply: (_target, _self, args) => (calls.push([path, args]), at(`${path}()`)),
    });
  return { game: at('game') as RoundHost, calls, writes };
}

/** The path a stand-in value was read at. */
const pathOf = (value: unknown) => (value as { [PATH]: string })[PATH];

describe('the round’s world', () => {
  it('reads each value off the game the moment it is read, under the world’s name for it', () => {
    const { game } = standIn();
    const world = roundWorld(game);
    const named: Record<string, string> = {
      storming: 'game.environment.storming',
      flaring: 'game.flare.mesh.visible',
      pocket: 'game.lastStanding.pocket',
      aimLock: 'game.helm.aimLock',
      shotLock: 'game.helm.shotLock',
      finds: 'game.hunt.references',
      raceSeconds: 'game.raceSeconds()',
      cinema: 'game.rig.cinema',
      near: 'game.rig.near',
      riding: 'game.rig.riding',
      bench: 'game.bench',
      crackle: 'game.campaign.crackle',
      schoolMark: 'game.teacher.mark',
      schoolTrack: 'game.teacher.track',
      schoolDevice: 'game.teacher.context.device',
      lastGlide: 'game.shipContacts.lastGlide',
      lastScrape: 'game.shipContacts.lastScrape',
      choosingSolo: 'game.soloPlate.open',
      soloArena: 'game.solo.arena',
      reducedMotion: 'game.reducedMotion',
      ease: 'game.ease.level',
      overWorld: 'game.spawner.overWorld',
      sunDirection: 'game.space.sunDirection',
      trialOf: 'game.run.trialOf',
      roundCut: 'game.tournament.roundCut',
      fieldContacts: 'game.contacts',
      sparring: 'game.actors.sparring.bot',
      comets: 'game.cometPlay.comets',
      shower: 'game.cometPlay.shower',
      roundSeconds: 'game.roundSeconds()',
      eye: 'game.camera.position',
      wideShot: 'game.director.wideShot',
    };
    for (const [key, path] of Object.entries(named)) expect(pathOf(world[key as keyof typeof world]), key).toBe(path);
    // the rest under the game's own name
    const own = ['brakePhase', 'replaying', 'tethers', 'cockpit', 'kick', 'autopilot', 'campaignHull', 'campaign', 'jumpers', 'racers', 'assets', 'room', 'roundEndsAt', 'roundMode', 'state', 'stageName', 'roundEndsAtWall', 'dj', 'outAt', 'laps', 'survival', 'bots', 'stage', 'venue', 'drone', 'spectating', 'charges', 'alarms', 'decoys', 'roundOver', 'rings', 'school', 'flags', 'mission', 'wrecks', 'probes', 'torpedoes', 'field', 'course', 'fleet', 'me', 'ships', 'online', 'roundId', 'time', 'scrapes', 'solids'] as const;
    for (const key of own) expect(pathOf(world[key]), key).toBe(`game.${key}`);
    // what is answered rather than read
    expect([world.sparringArmed, world.inPerson, world.lendsHook, world.introFlying, world.towDrone]).toEqual([true, true, false, false, false]);
  });

  it('hands writes and calls on to the game', () => {
    const { game, calls, writes } = standIn();
    const world = roundWorld(game);
    world.kick = 1.5;
    world.aid('nanobots' as never);
    world.fireBattery({} as never, 2, 3);
    world.ranked();
    world.standings();
    world.botPoint({} as never);
    world.addShip('id', 'name', 'human');
    world.enlist({} as never);
    world.removeShip({} as never);
    world.keepCampaign({} as never);
    world.destroyed({} as never, null, 'rock', 'rock', 3, 'note');
    expect(writes).toEqual([['game.kick', 1.5]]);
    expect(calls.map(([path, args]) => [path, args.length])).toEqual([
      ['game.run.aid', 1],
      ['game.fireBattery', 3],
      ['game.race.rerank', 0],
      ['game.standings', 0],
      ['game.standings', 0],
      ['game.botPoint', 1],
      ['game.addShip', 4],
      ['game.bots.push', 1],
      ['game.removeShip', 1],
      ['game.run.keep', 1],
      ['game.shipDestroyed', 6],
    ]);
    expect(calls.find(([path]) => path === 'game.addShip')![1][3]).toBe(false);
  });

  it('seeds a round by the room online, else by the solo round’s song; the Host’s device until a drill has a context', () => {
    const world = (host: Partial<RoundHost>) => roundWorld(host as RoundHost);
    expect(world({ online: null, soloSeed: 7 }).seed).toBe(7);
    expect(world({ online: { session: { room: 'abcdef' } } as never, soloSeed: 7 }).seed).toBe(textSeed('abcdef'));
    expect(world({ teacher: { context: null } as never, input: { device: 'gamepad' } as never }).schoolDevice).toBe('gamepad');
    expect(world({ school: {} as never, teacher: { context: { towDrone: true } } as never }).towDrone).toBe(true);
    expect(world({ actors: { sparring: null } as never }).sparringArmed).toBe(false);
    expect(world({ watching: () => false, director: { wideShot: true } as never }).wideShot).toBe(false);
  });
});
