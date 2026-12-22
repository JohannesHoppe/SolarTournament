import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { MASS } from '../world/bodies';
import { CAMPAIGN, RASK } from '../music/lines';
import { destroyedLog, recordingCabin, shipFor, testField, type Call } from '../test/round';
import { CUTTER_HEAT, CUTTER_REACH, freshCampaign, HABIT_NEAR, MISSIONS, PROLOGUE, type Campaign, type Mission } from './campaign';
import { ALLY_TEAM, DrillActors, Finds, JUMPER_TEAM, lendActors, SAW_DISTANCE, type ActorContext } from './drillhost';
import { CHIPS, FAMILIES_PAY, tagId } from './finds';
import { chipId, type Find } from './hunt';
import { coinText } from './texts';

/** A round in Node as the drill's people read it: its clock, the own clone, the ships and bots they add, the deaths and the gunner's shots. */
function drill(type: 'human' | 'alien' = 'human') {
  const me = shipFor('me', type, true);
  me.spawn(new THREE.Vector3(), new THREE.Quaternion(), 0);
  const ships: Ship[] = [me];
  const bots: Bot[] = [];
  const shots: Call[] = [];
  const log = destroyedLog();
  const world = {
    time: 5,
    me,
    addShip: (id: string, name: string, kind: 'human' | 'alien') => {
      const ship = shipFor(id, kind);
      ship.name = name;
      ships.push(ship);
      return ship;
    },
    removeShip: (ship: Ship) => {
      ships.splice(ships.indexOf(ship), 1);
      const bot = bots.findIndex((b) => b.ship === ship);
      if (bot >= 0) bots.splice(bot, 1);
    },
    enlist: (bot: Bot) => void bots.push(bot),
    destroyed: log.destroyed,
  };
  const actors = new DrillActors(world, { gunnerShot: (from, to, hit) => void shots.push(['shot', from.toArray(), to.toArray(), hit?.toArray() ?? null]) });
  return { me, ships, bots, shots, deaths: log.deaths, world, actors };
}

const rig = new THREE.Vector3(1000, 0, -2000);

describe('a mission\'s raiders', () => {
  it('hold their distance round the target, on one side, each with an id of its own, the waves never reusing one', () => {
    const { actors, ships, bots } = drill();
    actors.spawnJumpers('rock', rig, 3, 0.5, ['Saw', 'Buzz']);
    const raid = actors.jumpers!;
    expect(raid.bots).toHaveLength(3);
    expect(bots).toEqual(raid.bots);
    expect(raid.bots.map((bot) => bot.ship.name)).toEqual(['Saw', 'Buzz', 'Saw']);
    for (const bot of raid.bots) {
      expect(bot.ship.team).toBe(JUMPER_TEAM);
      // round the rig at the hold, half of it above
      expect(bot.ship.flight.position.distanceTo(rig)).toBeCloseTo(SAW_DISTANCE * Math.sqrt(1.25), 3);
      expect(bot.ship.flight.position.y - rig.y).toBeCloseTo(SAW_DISTANCE / 2, 6);
      expect(bot.ship.protectedUntil).toBe(5);
    }
    expect(raid).toMatchObject({ rock: 'rock', hold: SAW_DISTANCE, hits: 0, guard: false, hooks: false, spares: false, blanks: false });
    // the rig is the drill's own point, copied
    expect(raid.rig).not.toBe(rig);
    const first = raid.bots.map((bot) => bot.ship.id);
    actors.spawnJumpers(null, rig, 2, [0.2, 0.9], ['Ledger'], 1000, true, true);
    // the first wave gone with the second's coming
    expect(ships.filter((ship) => first.includes(ship.id))).toEqual([]);
    expect(actors.jumpers!.bots.map((bot) => bot.ship.id)).toEqual(['jumper3', 'jumper4']);
    expect(actors.jumpers).toMatchObject({ rock: null, guard: true, hooks: true, hold: 1000 });
  });

  it('are counted, worn, turned on each other, fire blanks, spare clones and stand down as a drill asks', () => {
    const { actors, me } = drill();
    expect([actors.jumpersDown, actors.rigWear, actors.leaderHull, actors.leaderDown, actors.jumperNear(rig, 1e9)]).toEqual([0, 0, 0, false, false]);
    expect(actors.jumperKills).toEqual([]);
    actors.brawl();
    actors.blanks();
    actors.spareClones();
    actors.standDown(rig);
    actors.moveJumpers(rig);
    actors.armLeader();
    actors.spawnJumpers(null, rig, 2, 0.5);
    const raid = actors.jumpers!;
    raid.hits = 4;
    raid.bots[0].ship.kills = 2;
    expect([actors.rigWear, actors.jumperKills, actors.leaderHull > 0]).toEqual([4, [2, 0], true]);
    expect(actors.jumperNear(raid.bots[1].ship.flight.position, 1)).toBe(true);
    raid.bots[0].ship.alive = false;
    expect([actors.jumpersDown, actors.leaderDown, actors.isRaider(raid.bots[1].ship), actors.isRaider(me)]).toEqual([1, true, true, false]);
    expect(actors.jumperNear(raid.bots[0].ship.flight.position, 1)).toBe(false);
    actors.brawl();
    expect(raid.bots.map((bot) => bot.ship.team)).toEqual([-1, -1]);
    expect(raid.bots.every((bot) => bot.ship.torpedoes > 0)).toBe(true);
    actors.blanks();
    actors.spareClones();
    expect([raid.blanks, raid.spares]).toEqual([true, true]);
    // actors fire no torpedo: a homing one cannot fly wide
    expect(raid.bots.map((bot) => bot.ship.torpedoes)).toEqual([0, 0]);
    const to = new THREE.Vector3(7, 8, 9);
    actors.moveJumpers(to);
    expect(raid.rig.toArray()).toEqual([7, 8, 9]);
    raid.guard = true;
    actors.standDown(new THREE.Vector3(1, 2, 3));
    expect([raid.guard, raid.hold, raid.rig.toArray()]).toEqual([false, 0, [1, 2, 3]]);
    // the leader with a bot's gear of the Games: the hook
    actors.armLeader();
    expect(raid.bots[0].ship.perks.hook).toBe(true);
    expect(raid.bots[1].ship.perks.hook).toBe(false);
  });

  it('fly the Rockborn’s claim cutters and no torpedoes where a drill asks, raiders and rivals alike', () => {
    const { actors } = drill();
    actors.cutterGear();
    actors.spawnJumpers('rock', rig, 2, 0.5);
    actors.spawnRacers([rig.clone()], [new THREE.Vector3(0, 0, 1)], 100, 1, 2, 0.5, new THREE.Vector3());
    const ships = [...actors.jumpers!.bots, ...actors.racers!.bots].map((bot) => bot.ship);
    expect(ships.every((ship) => ship.torpedoes > 0 && ship.perks.laserReach === 1)).toBe(true);
    actors.cutterGear();
    expect(ships.map((ship) => [ship.torpedoes, ship.perks.laserReach, ship.perks.laserHeat])).toEqual(ships.map(() => [0, CUTTER_REACH, CUTTER_HEAT]));
  });

  it('press the fight two at a time and stay down once shot down', () => {
    const { actors, me } = drill();
    actors.press(me);
    actors.spawnJumpers(null, rig, 4, 0.5);
    actors.press(me);
    expect(actors.jumpers!.bots.filter((bot) => bot.pressing)).toHaveLength(2);
    expect(actors.staysDown(actors.jumpers!.bots[3].ship)).toBe(true);
    expect(actors.staysDown(me)).toBe(false);
    actors.removeJumpers();
    expect(actors.jumpers).toBeNull();
  });

  it('in an ambush shoot the actors down and take their place round the same target', () => {
    const { actors, ships, deaths } = drill();
    actors.ambush(2, 0.5, ['Real'], 500);
    expect(actors.jumpers!.rig.toArray()).toEqual([0, 0, 0]);
    actors.spawnJumpers(null, rig, 3, 0.5, ['Actor']);
    const cast = actors.jumpers!.bots.map((bot) => bot.ship);
    cast[2].alive = false;
    actors.ambush(2, 0.5, ['Real'], 500);
    const raiders = actors.jumpers!.bots.map((bot) => bot.ship);
    expect(raiders.map((ship) => ship.id)).toEqual(['raider5', 'raider6']);
    expect(actors.jumpers!.rig.toArray()).toEqual(rig.toArray());
    // the living actors go down to the new raiders, the dead one only leaves
    expect(deaths.map((death) => [death.victim, death.killer, death.cause, death.what])).toEqual([
      [cast[0], raiders[0], null, 'laser'],
      [cast[1], raiders[1], null, 'laser'],
    ]);
    expect(cast.some((ship) => ships.includes(ship))).toBe(false);
  });
});

describe('a mission\'s race rivals', () => {
  it('line up beside the start to either side in turn, facing the first ring, each counting from its first ring', () => {
    const { actors, bots } = drill();
    const rings = [new THREE.Vector3(0, 0, -10000), new THREE.Vector3(10000, 0, -20000)];
    const normals = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)];
    const start = new THREE.Vector3(0, 0, 0);
    actors.spawnRacers(rings, normals, 400, 2, 3, 0.5, start, undefined, [0.2, 0.9]);
    const race = actors.racers!;
    expect(bots).toEqual(race.bots);
    expect(race.bots.map((bot) => bot.ship.name)).toEqual(['Nix', 'Bean', 'Spark']);
    expect(race.bots.map((bot) => Math.round(bot.ship.flight.position.x))).toEqual([-1200, 2400, -3600]);
    expect(race.bots.map((bot) => bot.skills.aim)).toEqual([0.2, 0.9, 0.5]);
    for (const bot of race.bots) expect(bot.ship.flight.forward(new THREE.Vector3()).dot(new THREE.Vector3().subVectors(rings[0], bot.ship.flight.position).normalize())).toBeGreaterThan(0.9999);
    expect(race).toMatchObject({ radius: 400, laps: 2, passed: [0, 0, 0], finished: 0 });
    expect(race.sides.every(Number.isNaN)).toBe(true);
    expect(race.openings.map((opening) => opening.center)).toEqual([rings[0], rings[0], rings[0]]);
    race.finished = 2;
    expect(actors.racersFinished).toBe(2);
    expect(actors.staysDown(race.bots[0].ship)).toBe(true);
    actors.removeRacers();
    expect([actors.racers, actors.racersFinished, bots.length]).toEqual([null, 0, 0]);
  });
});

describe('the target drone, the sparring bot, the wingman and a flock', () => {
  it('sets the drone out of the other kind, its drive to the pilot, named and weighed as the drill says, once', () => {
    const { actors, me, ships } = drill('alien');
    const at = new THREE.Vector3(0, 0, -5000);
    actors.spawnDrone(at, new THREE.Vector3(1, 2, 3));
    const drone = actors.drone!;
    expect([drone.type, drone.name, drone.body.mass, drone.protectedUntil]).toEqual(['human', 'Target drone', MASS.ship, 5]);
    expect(drone.flight.velocity.toArray()).toEqual([1, 2, 3]);
    // looking away from the pilot: its drive turned to it
    expect(drone.flight.forward(new THREE.Vector3()).z).toBeLessThan(-0.99);
    actors.spawnDrone(at, new THREE.Vector3(), 'Scout One', 9);
    expect(actors.drone).toBe(drone);
    expect([drone.name, drone.body.mass]).toEqual(['Scout One', 9]);
    // it keeps its drive turned to the pilot wherever the pilot flies
    me.flight.position.set(0, 0, -10000);
    actors.turnDrone(drone, me);
    expect(drone.flight.forward(new THREE.Vector3()).z).toBeGreaterThan(0.99);
    actors.turnDrone(me, me);
    expect(actors.staysDown(drone)).toBe(true);
    actors.removeDrone();
    actors.removeDrone();
    expect([actors.drone, ships.includes(drone)]).toEqual([null, false]);
  });

  it('sets one sparring bot out facing the pilot, armed or holding its fire', () => {
    const { actors, me, bots, ships } = drill();
    actors.spawnSparring(new THREE.Vector3(0, 0, -3000), false, 0.4);
    const first = actors.sparring!.bot;
    expect([first.armed, actors.sparring!.armed, first.ship.type, first.ship.name, bots.includes(first)]).toEqual([false, false, 'alien', 'Sparring bot', true]);
    expect(first.ship.flight.forward(new THREE.Vector3()).dot(new THREE.Vector3().subVectors(me.flight.position, first.ship.flight.position).normalize())).toBeGreaterThan(0.99);
    actors.spawnSparring(new THREE.Vector3(0, 0, 3000), true, 0.8);
    expect([actors.sparring!.armed, actors.sparring!.bot.armed, ships.includes(first.ship)]).toEqual([true, true, false]);
    expect(actors.staysDown(actors.sparring!.bot.ship)).toBe(true);
    actors.removeSparring();
    actors.removeSparring();
    expect(actors.sparring).toBeNull();
  });

  it('puts a wingman on the Host\'s side and the Host on none once it is gone', () => {
    const { actors, me, world } = drill();
    actors.wingman('Spare', 0.7, new THREE.Vector3(0, 0, 2000));
    const ally = actors.ally!;
    expect([ally.ship.team, me.team, ally.ship.name, ally.skills.aim]).toEqual([ALLY_TEAM, ALLY_TEAM, 'Spare', 0.7]);
    expect(actors.staysDown(ally.ship)).toBe(true);
    actors.wingman('Spare', 0.7, new THREE.Vector3(0, 0, 2000));
    actors.removeWingman();
    expect([actors.ally, me.team]).toEqual([null, -1]);
    // no clone to put on no side
    Object.assign(world, { me: null });
    actors.removeWingman();
  });

  it('holds a flock where the drill puts it, never a target, its nose turned into its way, and lets go of those it no longer names', () => {
    const { actors, ships, world } = drill();
    const velocity = new THREE.Vector3(0, 0, -100);
    const at = [new THREE.Vector3(100, 0, 0), new THREE.Vector3(-100, 0, 0), new THREE.Vector3(0, 100, 0)];
    actors.flock(at, ['Ana', 'Bo'], velocity);
    const flock = [...actors.flockShips];
    expect(flock.map((ship) => [ship.name, ship.type, ship.protectedUntil])).toEqual([
      ['Ana', 'human', Infinity],
      ['Bo', 'alien', Infinity],
      ['Ana', 'human', Infinity],
    ]);
    expect(flock[0].flight.forward(new THREE.Vector3()).z).toBeLessThan(-0.99);
    at[0].set(500, 0, 0);
    expect(flock[0].silent(10)).toBe(true);
    actors.flock(at.slice(0, 2), ['Ana', 'Bo'], velocity, true);
    // its drives lit, the sensors find it from afar
    expect(flock[0].silent(flock[0].loudAt)).toBe(false);
    expect(actors.flockShips).toEqual(flock.slice(0, 2));
    expect(flock[0].flight.position.x).toBe(500);
    expect(flock[0].flight.velocity.z).toBe(-100);
    expect(ships.includes(flock[2])).toBe(false);
    // held along another way, it turns its nose into it, no faster than FLOCK_TURN; held still, it keeps it
    const nose = new THREE.Vector3();
    for (let k = 0; k < 5; k++) {
      Object.assign(world, { time: world.time + 0.1 });
      at[0].x += 100;
      actors.flock(at.slice(0, 1), ['Ana'], velocity);
    }
    expect(flock[0].flight.forward(nose).x).toBeGreaterThan(0.5);
    expect(nose.x).toBeLessThan(0.95);
    const kept = flock[0].flight.orientation.clone();
    Object.assign(world, { time: world.time + 0.1 });
    actors.flock(at.slice(0, 1), ['Ana'], velocity);
    expect(flock[0].flight.orientation.equals(kept)).toBe(true);
    actors.clear();
    expect([actors.flockShips.length, actors.drone, actors.sparring, actors.ally, actors.jumpers, actors.racers]).toEqual([0, null, null, null, null, null]);
  });
});

describe('a gunner\'s shot', () => {
  it('runs on past its mark to twice the distance, and sparks where it passes the own hull', () => {
    const { actors, me, shots } = drill();
    expect(actors.drillShot(new THREE.Vector3(0, 0, -1000), new THREE.Vector3(0, 0, -500))).toBe(true);
    expect(actors.drillShot(new THREE.Vector3(5000, 0, -1000), new THREE.Vector3(5000, 0, -500))).toBe(false);
    expect(shots).toEqual([
      ['shot', [0, 0, -1000], [0, 0, 0], [0, 0, -me.radius]],
      ['shot', [5000, 0, -1000], [5000, 0, 0], null],
    ]);
  });
});

describe('the flight school\'s context', () => {
  it('answers the drill\'s people through the actors, read as they are now', () => {
    const { actors, me } = drill();
    const context = lendActors({ own: 1 }, actors) as { own: number } & ActorContext;
    expect(context.own).toBe(1);
    expect([context.drone, context.bot, context.jumpersDown, context.rigWear, context.leaderHull, context.leaderDown, context.racersFinished, context.jumperKills]).toEqual([null, null, 0, 0, 0, false, 0, []]);
    context.spawnDrone(new THREE.Vector3(0, 0, -100), new THREE.Vector3());
    context.spawnBot(new THREE.Vector3(0, 0, 100), true, 0.5);
    expect([context.drone, context.bot]).toEqual([actors.drone, actors.sparring!.bot.ship]);
    expect(context.fireAt(new THREE.Vector3(0, 0, -1000), new THREE.Vector3(0, 0, -500))).toBe(true);
    context.spawnJumpers('rock', rig, 2, 0.5, ['Saw'], 100, false, false);
    context.moveJumpers(new THREE.Vector3(1, 1, 1));
    context.brawl();
    context.blanks();
    context.cutterGear();
    context.armLeader();
    context.spareClones();
    context.standDown(new THREE.Vector3(2, 2, 2));
    expect(context.jumperNear(actors.jumpers!.bots[0].ship.flight.position, 1)).toBe(true);
    actors.jumpers!.hits = 3;
    actors.jumpers!.bots[0].ship.alive = false;
    expect([context.jumpersDown, context.rigWear, context.leaderDown, context.leaderHull > 0, context.jumperKills]).toEqual([1, 3, true, true, [0, 0]]);
    context.ambush(1, 0.5, ['Real'], 100);
    context.removeJumpers();
    context.spawnRacers([new THREE.Vector3(0, 0, -1000)], [new THREE.Vector3(0, 0, -1)], 300, 1, 1, 0.5, new THREE.Vector3());
    actors.racers!.finished = 1;
    expect(context.racersFinished).toBe(1);
    context.removeRacers();
    context.wingman('Spare', 0.5, new THREE.Vector3(0, 0, 50));
    expect(me.team).toBe(ALLY_TEAM);
    context.removeWingman();
    context.flock([new THREE.Vector3()], ['Ana'], new THREE.Vector3());
    expect(actors.flockShips).toHaveLength(1);
    actors.flockShips[0].loudAt = -Infinity;
    context.flock([new THREE.Vector3()], ['Ana'], new THREE.Vector3(), true);
    expect(actors.flockShips[0].loudAt).toBeGreaterThan(-Infinity);
    context.removeBot();
    context.removeDrone();
    expect([context.drone, context.bot, actors.jumpers, actors.racers, actors.ally]).toEqual([null, null, null, null, null]);
  });
});

describe('the Host\'s habits', () => {
  it('are counted only in a mission\'s fight against raiders who fire in earnest, until Blackout is done', () => {
    const { actors, me } = drill();
    const campaign = freshCampaign();
    actors.countShot(campaign, true, null);
    actors.watchHabits(campaign, true, me, 1);
    expect(actors.learning(campaign, true)).toBe(false);
    actors.spawnJumpers(null, new THREE.Vector3(0, 0, -HABIT_NEAR / 2), 1, 0.5, ['Saw'], 0);
    const raider = actors.jumpers!.bots[0].ship;
    expect([actors.learning(campaign, true), actors.learning(campaign, false)]).toEqual([true, false]);
    actors.countShot(campaign, true, raider);
    actors.countShot(campaign, true, me);
    actors.countShot(campaign, false, raider);
    actors.watchHabits(campaign, true, me, 2);
    raider.flight.position.set(0, 0, -HABIT_NEAR * 2);
    actors.watchHabits(campaign, true, me, 3);
    actors.watchHabits(campaign, true, null, 5);
    raider.alive = false;
    actors.watchHabits(campaign, true, me, 7);
    expect(campaign.habits).toMatchObject({ shots: 2, hits: 1, fight: 5, near: 2 });
    actors.blanks();
    expect(actors.learning(campaign, true)).toBe(false);
    actors.jumpers!.blanks = false;
    campaign.done.push('blackout');
    expect(actors.learning(campaign, true)).toBe(false);
  });
});

describe('the campaign\'s finds', () => {
  /** A place's finds as the hunt hands them, the campaign kept, and what the cabin and screen were told. */
  function seeking() {
    const me = shipFor('me', 'human', true);
    me.spawn(new THREE.Vector3(), new THREE.Quaternion(), 0);
    const campaign = freshCampaign();
    // the first job after the prologue, whose HUD hides nothing (see PROLOGUE)
    const world = { mission: MISSIONS[1] as Mission | null, inPerson: false, venue: { id: 'boneyard' }, field: testField(), time: 3, campaign, kept: 0, keepCampaign: (change: (c: Campaign) => void) => (change(campaign), world.kept++) };
    const hunt = { places: [] as (string | null)[], hand: { near: null as Find | null, take: null as Find | null }, seen: [] as boolean[] };
    const cabin = recordingCabin();
    const shown: Call[] = [];
    const finds = new Finds(
      world,
      {
        update: (place, _field, found, at) => {
          hunt.places.push(place);
          hunt.seen.push(found(tagId('boneyard', 0)), found(chipId('boneyard')), at !== null);
          return hunt.hand;
        },
      },
      cabin,
      { recorded: (speaker, words, seconds) => void shown.push(['recorded', speaker, words, seconds]), playChip: (title) => void shown.push(['chip', title]) },
    );
    const find = (id: string, kind: 'tag' | 'chip'): Find => ({ id, kind, position: new THREE.Vector3() });
    return { me, campaign, world, hunt, cabin, shown, finds, find };
  }

  it('names the nearest once a visit and only at a hunt place in the cockpit of a job', () => {
    const { me, world, hunt, cabin, finds, find } = seeking();
    hunt.hand.near = find(tagId('boneyard', 0), 'tag');
    finds.seek(me);
    finds.seek(me);
    expect(cabin.calls.filter((call) => call[0] === 'say')).toEqual([['say', CAMPAIGN.blackBoxPing, 'chatter']]);
    // a scene in person on the way keeps what was named; the next visit names it again
    world.inPerson = true;
    finds.seek(me);
    world.inPerson = false;
    finds.seek(me);
    finds.leave();
    hunt.hand.near = find(chipId('boneyard'), 'chip');
    me.alive = false;
    finds.seek(me);
    world.venue = { id: 'nowhere' };
    finds.seek(me);
    world.mission = null;
    finds.seek(me);
    // the prologue hides nothing: Nicole's HUD boots with the bare few there
    world.venue = { id: 'boneyard' };
    world.mission = MISSIONS.find((mission) => mission.id === PROLOGUE)!;
    finds.seek(me);
    expect(hunt.places).toEqual(['boneyard', 'boneyard', null, 'boneyard', 'boneyard', null, null, null]);
    expect(cabin.calls.filter((call) => call[0] === 'say').map((call) => call[1])).toEqual([CAMPAIGN.blackBoxPing, CAMPAIGN.chipPing]);
    expect(hunt.seen.slice(-3)).toEqual([false, false, false]);
  });

  it('keeps a chip and plays its track, a black box its last words, and a place\'s last pays the families', () => {
    const { me, campaign, world, hunt, cabin, shown, finds, find } = seeking();
    hunt.hand.take = find(chipId('boneyard'), 'chip');
    finds.seek(me);
    expect(campaign.chips).toEqual(['boneyard']);
    expect(shown).toEqual([['recorded', 'Radio 2584', `Found on a data chip: ${CHIPS.boneyard}`, 8], ['chip', CHIPS.boneyard]]);
    expect(cabin.calls).toEqual([['beep', 1320, 0.12, 0.15, undefined], ['say', CAMPAIGN.chipTaken, 'urgent']]);
    // the hunt is told what is found
    finds.seek(me);
    expect(hunt.seen.slice(-3)).toEqual([false, true, true]);
    cabin.calls.length = 0;
    hunt.hand.take = find(tagId('boneyard', 0), 'tag');
    finds.seek(me);
    expect([finds.tagsAt('boneyard'), world.kept]).toEqual([1, 3]);
    expect(cabin.calls.at(-1)).toEqual(['flash', 3, 'Black box 1 of 3 here', 3]);
    expect(shown.at(-1)![0]).toBe('recorded');
    campaign.held = true;
    hunt.hand.take = find(tagId('boneyard', 1), 'tag');
    finds.seek(me);
    hunt.hand.take = find(tagId('boneyard', 2), 'tag');
    finds.seek(me);
    expect(cabin.calls.slice(-2)).toEqual([['say', RASK.families, 'lesson'], ['flash', 3, `The families pay ${coinText(FAMILIES_PAY)} ☉.`, 5]]);
    // under the yard's debt, the yard takes its cut
    const other = seeking();
    other.campaign.tags.push(tagId('boneyard', 0), tagId('boneyard', 1));
    other.hunt.hand.take = other.find(tagId('boneyard', 2), 'tag');
    other.finds.seek(other.me);
    expect(other.cabin.calls.at(-1)![2]).toMatch(/^The families pay .* ☉ for you, .* ☉ for the yard\.$/);
  });
});
