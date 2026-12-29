import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { exp } from '../detmath';
import { ANNOUNCER_FLEET, COMPUTER } from '../music/lines';
import { hash, textSeed } from '../music/songs';
import { JINK_MEMORY, SIEGE_DISTANCE, type Bot } from '../ship/bots';
import { RADIATE, SUN_ABSORB, type Ship } from '../ship/ship';
import type { AsteroidField } from '../world/asteroids';
import { battleship, destroyedLog, recordingCabin, recordingSparks, shipFor, type Call } from '../test/round';
import { blastEnergy, blastTime } from './blasts';
import { BATTERY_DAMAGE, BATTERY_RANGE, batteryChance, type Fleet, FLEET_HIT_POINTS, PLUME_BURN, PLUME_HEAT, SINK_BLAST, SINK_POINTS, SINK_SECONDS, ZONE_POINTS } from './fleet';
import { BATTERY_COLOR, FleetPlay, PLUME_MARGIN, SHADE_COOL, SHADE_FAR, SHADE_FIGHT, SHADE_HOT, SHADE_OFF, type FleetCues, type FleetWorld } from './fleetplay';
import { DECIDED_SECONDS } from './roundclock';

/** A rock of the fake field: where it is, how big, whether it is a world's ground. */
interface FakeRock {
  ground: boolean;
  radius: number;
  object: { position: THREE.Vector3 };
}

/** A field that hides nothing, pulls nothing and shades where a test says (`shaded`). */
function fakeField() {
  const field = {
    clock: 1,
    asteroids: new Map<string, FakeRock>(),
    shaded: false,
    raycast: () => null,
    clearAir: () => true,
    gravity: (_at: THREE.Vector3, out: THREE.Vector3) => out.set(0, 0, 0),
    lineOfSight: () => true,
    blocked: () => field.shaded,
  };
  return field;
}

/** The zones of the battleship of one kind. */
const zonesOf = (fleet: Fleet, kind: string) => fleet.zones.flatMap((zone, i) => (zone.kind === kind ? [i] : []));

/** A bot flying `ship`, as the President's Fleet sets it. */
const botOf = (ship: Ship) => ({ ship, siegeHold: new THREE.Vector3(), siegeClear: false }) as unknown as Bot;

/** The President's Fleet over a round the test sets, its battleship at the field's middle, and the cues it gave in order. */
function fleetPlay() {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  rival.owner = 'other';
  const field = fakeField();
  const fleet = battleship();
  const points = new Map<Bot, THREE.Vector3>();
  const fired: Call[] = [];
  const { destroyed, deaths } = destroyedLog();
  const world = {
    time: 10,
    me: me as Ship | null,
    ships: [me, rival] as Ship[],
    drone: null as Ship | null,
    roundOver: false as boolean,
    roundId: 3,
    online: null as { isLead: boolean; sendFleetHit: (...args: unknown[]) => void } | null,
    field: field as unknown as AsteroidField,
    fleet: fleet as Fleet | null,
    comets: [],
    eye: new THREE.Vector3(0, 0, 100000),
    sunDirection: new THREE.Vector3(0, 0, -1),
    botPoint: (bot: Bot) => points.get(bot) ?? points.set(bot, new THREE.Vector3()).get(bot)!,
    fireBattery: (on: Fleet, zone: number, shot: number) => void fired.push(['fireBattery', on === fleet, zone, shot]),
    destroyed,
  } satisfies FleetWorld;
  const calls: Call[] = [];
  const runs: (() => void)[] = [];
  const at = (v: THREE.Vector3) => v.toArray();
  const cues: FleetCues = {
    rams: (on) => void calls.push(['rams', on === fleet]),
    beam: (origin, end, color) => void calls.push(['beam', at(origin), at(end), color.getHex()]),
    laserHit: (ship, origin, direction, distance) => void calls.push(['laserHit', ship.id, at(origin), at(direction), distance]),
    burn: (ship, strength, heat, hull, dt, now) => void calls.push(['burn', ship.id, strength, heat, hull, dt, now]),
    plumeAlarm: (strength, text, drive) => void calls.push(['plumeAlarm', strength, text, at(drive)]),
    announce: (lines) => void calls.push(['announce', lines]),
    popup: (point, text) => void calls.push(['popup', at(point), text]),
    hit: () => void calls.push(['hit']),
    landed: (point, word) => void calls.push(['landed', at(point), word]),
    hearDebris: (position, size) => void calls.push(['hearDebris', at(position), size]),
    cue: (seconds, run) => {
      calls.push(['cue', seconds]);
      runs.push(run);
    },
    shockwave: (position) => void calls.push(['shockwave', at(position)]),
    blastRock: (position, energy, when, cause) => void calls.push(['blastRock', at(position), energy, when, cause]),
    witnessBlast: (position, reach, rate, sound) => void calls.push(['witnessBlast', at(position), reach, rate, sound]),
    moment: (moment) => void calls.push(['moment', moment]),
    distance: (units) => `${units * 0.05} m`,
    plate: (step, text, goal, label) => void calls.push(['plate', step, text, goal ? at(goal) : null, label]),
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const play = new FleetPlay(world, sparks, cabin, cues);
  return { world, field, fleet, play, calls, runs, fired, sparks, cabin, deaths, me, rival };
}

type Round = ReturnType<typeof fleetPlay>;

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

/** A point `distance` off a part, on the side it shows itself (see Fleet.siegeFrom), where its battery sees a ship. */
function inSightOf(round: Round, zone: number, distance: number) {
  const point = round.fleet.siegeFrom(zone, new THREE.Vector3(0, 100000, 0), distance, new THREE.Vector3());
  expect(round.fleet.sees(zone, point, round.world.field)).toBe(true);
  return point;
}

/** The first shot of a battery at `ship` from `distance` that hits (or misses) a ship holding still: by its roll against batteryChance. */
function shotThat(hits: boolean, ship: Ship, zone: number, distance: number) {
  const chance = batteryChance(0, 0, distance);
  for (let shot = 0; ; shot++) if (hash(textSeed(ship.id), shot, zone) / 0x100000000 < chance === hits) return shot;
}

describe('the battleship as the round flies it', () => {
  it('the lead browser (or a solo round) flies it, the others glide after it; every browser puts every ship on one side and sends the rams', () => {
    const round = fleetPlay();
    const lead = vi.spyOn(round.fleet, 'lead');
    const glide = vi.spyOn(round.fleet, 'glide');
    round.rival.team = -1;
    round.play.play(round.fleet, 0.1, 10);
    expect(lead).toHaveBeenCalledTimes(1);
    expect(round.rival.team).toBe(0);
    expect(of(round.calls, 'rams')).toEqual([['rams', true]]);
    round.world.online = { isLead: false, sendFleetHit: () => {} };
    round.play.play(round.fleet, 0.1, 10);
    expect(glide).toHaveBeenCalledTimes(1);
    expect(lead).toHaveBeenCalledTimes(1);
  });

  it('calls its coming once, and each phase once as it comes', () => {
    const round = fleetPlay();
    round.play.play(round.fleet, 0.1, 10);
    round.play.play(round.fleet, 0.1, 11);
    expect(of(round.calls, 'announce')).toEqual([['announce', ANNOUNCER_FLEET.arrives]]);
    expect(of(round.cabin.calls, 'say')).toEqual([['say', COMPUTER.battleship, 'urgent']]);
    expect(of(round.cabin.calls, 'flash')).toEqual([['flash', 10, 'Battleship · take out its batteries', 4]]);
    // half the batteries down: its plume; all of them: the reactor open
    const batteries = zonesOf(round.fleet, 'battery');
    for (const zone of batteries.slice(0, Math.ceil(batteries.length / 2))) round.fleet.hit(zone, round.fleet.hitsOf(zone));
    round.play.play(round.fleet, 0.1, 12);
    for (const zone of batteries) round.fleet.hit(zone, round.fleet.hitsOf(zone));
    round.play.play(round.fleet, 0.1, 13);
    round.play.play(round.fleet, 0.1, 14);
    expect(of(round.calls, 'announce').slice(1)).toEqual([
      ['announce', ANNOUNCER_FLEET.plume],
      ['announce', ANNOUNCER_FLEET.open],
    ]);
    expect(of(round.cabin.calls, 'say').slice(1)).toEqual([
      ['say', COMPUTER.fleetPlume, 'urgent'],
      ['say', COMPUTER.reactorOpen, 'urgent'],
    ]);
    // a new battleship is called again
    round.play.reset();
    round.play.play(round.fleet, 0.1, 15);
    expect(of(round.calls, 'announce').slice(-2)).toEqual([
      ['announce', ANNOUNCER_FLEET.arrives],
      ['announce', ANNOUNCER_FLEET.open],
    ]);
  });

  it('fires every battery whose turn it is through the game, which a browser test replaces', () => {
    const round = fleetPlay();
    round.field.clock = 1;
    round.play.play(round.fleet, 0.1, 10);
    round.fired.length = 0;
    round.field.clock = 60;
    round.play.play(round.fleet, 0.1, 11);
    const fired = round.fired.map(([, same, zone]) => [same, zone]);
    expect(fired.length).toBe(zonesOf(round.fleet, 'battery').length);
    expect(fired).toEqual(zonesOf(round.fleet, 'battery').map((zone) => [true, zone]));
  });

  it("burns the ships this browser runs in its plume, the own pilot's alarm with it; another browser's ship is its own", () => {
    const round = fleetPlay();
    vi.spyOn(round.fleet, 'plumeAt').mockReturnValue(0.5);
    round.play.play(round.fleet, 0.1, 10);
    expect(of(round.calls, 'burn')).toEqual([['burn', 'me', 0.5, PLUME_HEAT, PLUME_BURN, 0.1, 10]]);
    expect(of(round.calls, 'plumeAlarm')).toEqual([['plumeAlarm', 0.5, "BATTLESHIP'S PLUME · GET OUT", round.fleet.root.position.toArray()]]);
  });

  it('counts the hits the sun burnt and its rams broke without a shooter, and empties the lists', () => {
    const round = fleetPlay();
    const [zone] = zonesOf(round.fleet, 'battery');
    round.fleet.burns.push(zone, round.fleet.hitsOf(zone));
    const [other] = zonesOf(round.fleet, 'drive');
    round.fleet.rammed.push(other, 1);
    round.play.play(round.fleet, 0.1, 10);
    expect(round.fleet.burns).toEqual([]);
    expect(round.fleet.rammed).toEqual([]);
    expect(round.fleet.broken(zone)).toBe(true);
    // the part broken: its explosion, its debris on the own hull, the word
    expect(round.sparks.calls).toContainEqual(['explosion', round.fleet.zoneAt(zone).toArray(), 1500, [0, 0, 0]]);
    expect(of(round.calls, 'hearDebris')).toEqual([['hearDebris', round.fleet.zoneAt(zone).toArray(), 1500]]);
    expect(of(round.cabin.calls, 'flash')).toContainEqual(['flash', 10, 'Battery destroyed', 2]);
    // nobody broke it: nobody scores
    expect(round.me.score).toBe(0);
  });
});

describe("the batteries' fire", () => {
  it("tracks how hard each ship jinks across the line to the battleship, smoothed over JINK_MEMORY, gravity's share and its motion along the line taken out", () => {
    const round = fleetPlay();
    const me = round.me;
    me.flight.position.set(20000, 0, 0);
    me.flight.velocity.set(0, 0, 0);
    round.play.play(round.fleet, 0.1, 10);
    expect(round.play.jinkOf(me)).toBe(0);
    // 500 units/s across the line in a tenth of a second, and as much along it, which does not count
    me.flight.velocity.set(500, 500, 0);
    round.play.play(round.fleet, 0.1, 10.1);
    expect(round.play.jinkOf(me)).toBeCloseTo(5000 * (1 - exp(-0.1 / JINK_MEMORY)), 6);
    // a dead clone jinks no more; a step of no time leaves it
    me.alive = false;
    round.play.play(round.fleet, 0, 10.2);
    expect(round.play.jinkOf(me)).toBeGreaterThan(0);
    round.play.play(round.fleet, 0.1, 10.3);
    expect(round.play.jinkOf(me)).toBe(0);
    // a ship gone is forgotten
    round.play.forget(me);
    expect(round.play.jinkOf(me)).toBe(0);
  });

  /** A round with the own ship (or the rival) 200 m before the first battery, in its sight, and the battery's shot that hits it (or misses). */
  function underBattery(hits: boolean, rival = false) {
    const round = fleetPlay();
    const [zone] = zonesOf(round.fleet, 'battery');
    const near = inSightOf(round, zone, 4000);
    const ship = rival ? round.rival : round.me;
    ship.flight.position.copy(near);
    const origin = round.fleet.zoneAt(zone);
    const distance = near.distanceTo(origin);
    return { round, zone, near, origin, distance, hull: ship.hull, shot: shotThat(hits, ship, zone, distance) };
  }

  it('fires at the nearest ship in sight and range; the shot hits by its number against batteryChance, the beam to the hull', () => {
    const { round, zone, near, origin, distance, hull, shot } = underBattery(true);
    round.rival.flight.position.copy(inSightOf(round, zone, 8000));
    round.play.fireBattery(round.fleet, zone, shot);
    expect(of(round.calls, 'beam')).toEqual([['beam', origin.toArray(), near.toArray(), BATTERY_COLOR.getHex()]]);
    expect(of(round.calls, 'laserHit')).toEqual([['laserHit', 'me', origin.toArray(), near.clone().sub(origin).normalize().toArray(), distance]]);
    expect(round.me.hull).toBe(hull - BATTERY_DAMAGE);
  });

  it('a miss goes past the target by four of its radii and hurts nothing', () => {
    const { round, zone, near, hull, shot } = underBattery(false);
    round.play.fireBattery(round.fleet, zone, shot);
    const [[, , end]] = of(round.calls, 'beam') as [string, number[], number[]][];
    expect(new THREE.Vector3(...end).distanceTo(near)).toBeCloseTo(round.me.radius * 4, 3);
    expect(of(round.calls, 'laserHit')).toEqual([]);
    expect(round.me.hull).toBe(hull);
  });

  it("leaves another browser's ship to that browser, spares a fresh clone, and fires at nothing out of range", () => {
    const { round, zone, shot } = underBattery(true, true);
    round.me.flight.position.set(0, 0, BATTERY_RANGE * 3);
    round.play.fireBattery(round.fleet, zone, shot);
    expect(of(round.calls, 'beam').length).toBe(1);
    expect(of(round.calls, 'laserHit')).toEqual([]);
    round.rival.protectedUntil = round.world.time + 1;
    round.play.fireBattery(round.fleet, zone, 0);
    expect(of(round.calls, 'beam').length).toBe(1);
  });

  it('a hit that breaks the hull is a death by the battery', () => {
    const { round, zone, shot } = underBattery(true);
    round.me.hull = BATTERY_DAMAGE / 2;
    round.play.fireBattery(round.fleet, zone, shot);
    expect(round.deaths.map(({ victim, killer, cause }) => [victim.id, killer, cause])).toEqual([['me', null, 'battery']]);
  });
});

describe('hits on the battleship', () => {
  it("an own ship's hit: sparks, word to the others, FLEET_HIT_POINTS a hit the part counts, the own pilot's marker, beep and word", () => {
    const round = fleetPlay();
    const sent: unknown[][] = [];
    round.world.online = { isLead: true, sendFleetHit: (...args) => void sent.push(args) };
    const [zone] = zonesOf(round.fleet, 'battery');
    const point = round.fleet.zoneAt(zone);
    round.play.hit(round.fleet, zone, round.me, point, 3, 'nova');
    expect(round.sparks.calls).toEqual([['sparks', point.toArray(), round.me.color.getHex(), 60]]);
    expect(sent).toEqual([[zone, 3, round.me, 3, true]]);
    expect(round.me.score).toBe(FLEET_HIT_POINTS * 3);
    expect(of(round.calls, 'hit')).toEqual([['hit']]);
    expect(of(round.cabin.calls, 'beep')).toEqual([['beep', 1320, 0.06, undefined, undefined]]);
    expect(of(round.calls, 'landed')).toEqual([['landed', point.toArray(), 'BATTERY']]);
    // a bot's laser: no marker for the own pilot
    round.play.hit(round.fleet, zone, round.rival, point);
    expect(sent.at(-1)).toEqual([zone, 3, round.rival, 1, false]);
    expect(of(round.calls, 'hit').length).toBe(1);
  });

  it('breaking a part pays ZONE_POINTS to the ship this browser runs that the lead names its breaker, with its popup', () => {
    const round = fleetPlay();
    const [zone] = zonesOf(round.fleet, 'battery');
    round.play.hit(round.fleet, zone, round.me, round.fleet.zoneAt(zone), round.fleet.hitsOf(zone));
    const hits = round.me.score;
    round.play.play(round.fleet, 0.1, 10);
    expect(round.me.score).toBe(hits + ZONE_POINTS.battery);
    expect(of(round.calls, 'popup')).toEqual([['popup', round.fleet.zoneAt(zone).toArray(), `+${ZONE_POINTS.battery}`]]);
  });

  it('after the round, a hit only shows its sparks', () => {
    const round = fleetPlay();
    round.world.roundOver = true;
    const [zone] = zonesOf(round.fleet, 'battery');
    round.play.hit(round.fleet, zone, round.me, round.fleet.zoneAt(zone), 5);
    expect(round.me.score).toBe(0);
    expect(round.sparks.calls.length).toBe(1);
    expect(round.calls).toEqual([]);
  });

  it("another browser's hit counts on the battleship of its round only", () => {
    const round = fleetPlay();
    const [zone] = zonesOf(round.fleet, 'battery');
    round.play.remoteHit(zone, 2, round.rival, round.fleet.hitsOf(zone));
    expect(round.fleet.broken(zone)).toBe(false);
    round.play.remoteHit(zone, 3, round.rival, round.fleet.hitsOf(zone));
    expect(round.fleet.broken(zone)).toBe(true);
    round.world.fleet = null;
    round.play.remoteHit(zone, 3, round.rival, 1);
  });

  it('names its parts where they are for another browser, and the hits its nova core deals them; nothing while it is away', () => {
    const round = fleetPlay();
    const [zone] = zonesOf(round.fleet, 'battery');
    expect(round.play.zoneAt(zone)?.toArray()).toEqual(round.fleet.zoneAt(zone).toArray());
    expect(round.play.zoneAt(round.fleet.zones.length)).toBeNull();
    expect(round.play.novaHit(zone, 0)).toBe(round.fleet.novaHit(zone, 0));
    expect(round.play.novaHit(round.fleet.zones.length, 0)).toBe(0);
    round.world.fleet = null;
    expect(round.play.zoneAt(zone)).toBeNull();
    expect(round.play.novaHit(zone, 0)).toBe(0);
  });
});

describe('the sinking', () => {
  it('the reactor going critical: Nicole, the warning with the blast reach, and SINK_SECONDS later the battleship goes up where the lead says', () => {
    const round = fleetPlay();
    round.field.clock = 30;
    round.world.drone = shipFor('drone');
    round.world.ships.push(round.world.drone);
    round.play.events(round.fleet.sink(), round.me);
    // paid as the reactor breaks: a round that ends before the blast still pays it
    expect(round.me.score).toBe(SINK_POINTS);
    expect(of(round.cabin.calls, 'say')).toEqual([['say', COMPUTER.reactorCritical, 'urgent']]);
    expect(of(round.cabin.calls, 'flash')).toEqual([['flash', 10, `Reactor critical · get clear · ${SINK_BLAST * 0.05} m`, SINK_SECONDS]]);
    expect(of(round.calls, 'cue')).toEqual([['cue', SINK_SECONDS]]);
    const blast = round.fleet.goesUp();
    // the own ship close by, in sight; the rival another browser runs; a drone of a drill
    round.me.flight.position.set(SINK_BLAST / 2, 0, 0);
    round.runs[0]();
    expect(round.sparks.calls).toContainEqual(['explosion', blast.position.toArray(), 12000, [0, 0, 0]]);
    expect(of(round.calls, 'shockwave')).toEqual([['shockwave', blast.position.toArray()]]);
    expect(of(round.calls, 'announce')).toEqual([['announce', ANNOUNCER_FLEET.sunk]]);
    expect(of(round.calls, 'blastRock')).toEqual([['blastRock', blast.position.toArray(), blastEnergy(SINK_BLAST), blastTime(blast.at), 'sink']]);
    expect(round.deaths.map(({ victim, cause }) => [victim.id, cause])).toEqual([['me', 'blast']]);
    expect(round.me.score).toBe(SINK_POINTS);
    expect(round.rival.score).toBe(0);
    expect(round.world.drone.score).toBe(0);
    expect(of(round.cabin.calls, 'flash').at(-1)).toEqual(['flash', 10, `Battleship down · the round is yours · +${SINK_POINTS}`, DECIDED_SECONDS]);
    expect(of(round.calls, 'witnessBlast')).toEqual([['witnessBlast', blast.position.toArray(), SINK_BLAST * 3, 0.85, 'nova']]);
    expect(of(round.calls, 'moment')).toEqual([['moment', 'sunk']]);
  });

  it('strayed out of the arena without drives: paid as a sinking and called, once, with no blast; nothing to a browser that saw no fight', () => {
    const round = fleetPlay();
    round.field.clock = 30;
    vi.spyOn(round.fleet, 'lead').mockImplementation(() => {});
    round.play.play(round.fleet, 0.1, 10);
    round.fleet.down = round.fleet.strayed = true;
    for (let k = 0; k < 3; k++) round.play.play(round.fleet, 0.1, 11);
    expect(round.me.score).toBe(SINK_POINTS);
    expect(round.rival.score).toBe(0);
    expect(of(round.calls, 'announce').at(-1)).toEqual(['announce', ANNOUNCER_FLEET.strayed]);
    expect(of(round.cabin.calls, 'flash').at(-1)).toEqual(['flash', 10, `Battleship adrift · the round is yours · +${SINK_POINTS}`, DECIDED_SECONDS]);
    expect(of(round.calls, 'witnessBlast')).toEqual([]);
    round.play.show(round.fleet, round.me);
    expect(of(round.calls, 'plate').at(-1)?.[2]).toBe('Battleship adrift · the Hosts win');
    const late = fleetPlay();
    late.field.clock = 30;
    late.fleet.down = late.fleet.strayed = true;
    late.play.play(late.fleet, 0.1, 10);
    expect(late.me.score).toBe(0);
  });

  it('spares a ship out of the blast or behind rock, scores nothing after the round, and goes up where it sank once the battleship is gone', () => {
    const round = fleetPlay();
    round.world.roundOver = true;
    round.play.events(round.fleet.sink(), null);
    const where = round.fleet.position.clone();
    round.world.fleet = null;
    round.me.flight.position.set(SINK_BLAST * 2, 0, 0);
    round.runs[0]();
    expect(of(round.calls, 'shockwave')).toEqual([['shockwave', where.toArray()]]);
    expect(round.deaths).toEqual([]);
    expect(round.me.score).toBe(0);
    const hidden = fleetPlay();
    hidden.field.lineOfSight = () => false;
    hidden.play.events(hidden.fleet.sink(), null);
    hidden.runs[0]();
    expect(hidden.deaths).toEqual([]);
  });
});

describe('the bots against the battleship', () => {
  it('flee it going up close by, and its plume', () => {
    const round = fleetPlay();
    expect(round.play.danger(round.me, round.fleet)).toBeNull();
    const plume = vi.spyOn(round.fleet, 'plumeNear');
    round.play.danger(round.me, round.fleet);
    expect(plume).toHaveBeenCalledWith(round.me.flight.position, round.me.radius + PLUME_MARGIN, expect.any(THREE.Vector3));
    round.field.clock = 1;
    round.fleet.sink();
    round.me.flight.position.set(SINK_BLAST, 0, 0);
    expect(round.play.danger(round.me, round.fleet)).toBe(round.fleet.position);
    round.me.flight.position.set(SINK_BLAST * 2, 0, 0);
    expect(round.play.danger(round.me, round.fleet)).toBeNull();
  });

  it('besiege the nearest part they can hurt, from where it shows itself; none while the battleship is away', () => {
    const round = fleetPlay();
    const bot = botOf(round.me);
    round.me.flight.position.set(0, 60000, 0);
    const zone = round.fleet.nearestZone(round.me.flight.position);
    const aim = round.play.siege(bot, round.fleet)!;
    expect(aim.toArray()).toEqual(round.fleet.zoneAt(zone).toArray());
    expect(aim).toBe(round.world.botPoint(bot));
    expect(bot.siegeHold.toArray()).toEqual(round.fleet.siegeFrom(zone, round.me.flight.position, SIEGE_DISTANCE, new THREE.Vector3()).toArray());
    expect(bot.siegeClear).toBe(round.fleet.inSight(zone, round.me.flight.position, round.world.field));
    round.field.clock = round.fleet.arrivesAt - 1;
    round.fleet.arrivesAt = 5;
    expect(round.play.siege(bot, round.fleet)).toBeNull();
  });

  it('under a burning sun, hold off a part in shade, from the shadow side or the sun side; once the reactor is open, it alone', () => {
    const round = fleetPlay();
    const bot = botOf(round.me);
    round.me.sunlight = (RADIATE / SUN_ABSORB) * 2;
    round.me.flight.position.set(0, 60000, 0);
    // nowhere shaded: the nearest part all the same
    round.play.siege(bot, round.fleet);
    const plain = round.fleet.siegeFrom(round.fleet.nearestZone(round.me.flight.position), round.me.flight.position, SIEGE_DISTANCE, new THREE.Vector3());
    expect(bot.siegeHold.toArray()).toEqual(plain.toArray());
    // shade everywhere: it comes at the part from far along the sun's line
    round.field.shaded = true;
    const aim = round.play.siege(bot, round.fleet);
    expect(aim).not.toBeNull();
    const sides = [-1, 1].map((side) => round.fleet.position.clone().addScaledVector(round.world.sunDirection, side * SHADE_FAR));
    const holds = round.fleet.zones.flatMap((_, zone) => sides.map((from) => round.fleet.siegeFrom(zone, from, SIEGE_DISTANCE, new THREE.Vector3()).toArray()));
    expect(holds).toContainEqual(bot.siegeHold.toArray());
    for (const zone of zonesOf(round.fleet, 'battery')) round.fleet.hit(zone, round.fleet.hitsOf(zone));
    round.play.siege(bot, round.fleet);
    const [reactor] = zonesOf(round.fleet, 'reactor');
    expect(sides.map((from) => round.fleet.siegeFrom(reactor, from, SIEGE_DISTANCE, new THREE.Vector3()).toArray())).toContainEqual(bot.siegeHold.toArray());
  });

  it("seek a rock's shadow once the sun has heated them past SHADE_HOT, keep it until cooled to SHADE_COOL, and fight on from cover by the part they besiege", () => {
    const round = fleetPlay();
    const ship = round.me;
    ship.flight.position.set(0, 0, 0);
    const near: FakeRock = { ground: false, radius: 1000, object: { position: new THREE.Vector3(10000, 0, 0) } };
    const far: FakeRock = { ground: false, radius: 1000, object: { position: new THREE.Vector3(-50000, 0, 0) } };
    round.field.asteroids.set('ground', { ground: true, radius: 100, object: { position: new THREE.Vector3() } });
    round.field.asteroids.set('near', near);
    round.field.asteroids.set('far', far);
    // a sun the radiators shed: no shade sought
    ship.heat = 90;
    expect(round.play.shade(ship, null)).toBeNull();
    ship.sunlight = (RADIATE / SUN_ABSORB) * 2;
    ship.heat = SHADE_HOT - 1;
    expect(round.play.shade(ship, null)).toBeNull();
    ship.heat = SHADE_HOT + 1;
    // the shadow spot beyond the nearest rock's far side from the sun
    const spot = round.play.shade(ship, null)!;
    expect(spot.toArray()).toEqual(near.object.position.clone().addScaledVector(round.world.sunDirection, -(near.radius + SHADE_OFF)).toArray());
    // kept into its own point until cooled
    ship.heat = SHADE_COOL + 1;
    expect(round.play.shade(ship, spot)).toBe(spot);
    ship.heat = SHADE_COOL - 1;
    expect(round.play.shade(ship, spot)).toBeNull();
    // in shadow, it seeks none
    ship.heat = SHADE_HOT + 1;
    ship.inShadow = true;
    expect(round.play.shade(ship, null)).toBeNull();
    ship.inShadow = false;
    // a rock whose shadow reaches the part attacked counts first, and is cover while the part is seen from it
    const part = far.object.position.clone().addScaledVector(round.world.sunDirection, -(far.radius + SHADE_OFF)).add(new THREE.Vector3(SHADE_FIGHT / 2, 0, 0));
    const cover = round.play.shade(ship, null, part)!;
    expect(cover.toArray()).toEqual(far.object.position.clone().addScaledVector(round.world.sunDirection, -(far.radius + SHADE_OFF)).toArray());
    ship.heat = 0;
    expect(round.play.shade(ship, cover, part, true)).toBe(cover);
    expect(round.play.shade(ship, cover, part, false)).toBeNull();
    // no rock: no shade
    round.field.asteroids.clear();
    ship.heat = SHADE_HOT + 1;
    expect(round.play.shade(ship, null)).toBeNull();
  });
});

describe("the President's Fleet in the HUD", () => {
  it('counts down to its coming, then names what is left and marks the nearest part; reactor critical, then down', () => {
    const round = fleetPlay();
    round.fleet.arrivesAt = 13.2;
    round.field.clock = 1;
    expect(round.play.show(round.fleet, round.me)).toBeNull();
    expect(round.calls.at(-1)).toEqual(['plate', "The President's Fleet", 'The battleship comes in 13 s', null, undefined]);
    round.fleet.arrivesAt = 0;
    const batteries = zonesOf(round.fleet, 'battery');
    const drives = zonesOf(round.fleet, 'drive');
    const goal = round.play.show(round.fleet, round.me)!;
    const zone = round.fleet.nearestZone(round.me.flight.position);
    expect(goal.toArray()).toEqual(round.fleet.zoneAt(zone).toArray());
    expect(round.calls.at(-1)).toEqual(['plate', "The President's Fleet", `Sink it before the time runs out · batteries ${batteries.length}/${batteries.length} · drives ${drives.length}/${drives.length} · reactor sealed`, goal.toArray(), 'Battery']);
    for (const battery of batteries) round.fleet.hit(battery, round.fleet.hitsOf(battery));
    round.play.show(round.fleet, round.me);
    expect(round.calls.at(-1)?.[2]).toBe(`Sink it before the time runs out · batteries 0/${batteries.length} · drives ${drives.length}/${drives.length} · reactor open`);
    // nothing left to go for: the battleship itself
    vi.spyOn(round.fleet, 'nearestZone').mockReturnValue(-1);
    expect(round.play.show(round.fleet, round.me)).toBe(round.fleet.position);
    expect(round.calls.at(-1)?.[4]).toBe('Battleship');
    round.fleet.sink();
    round.play.show(round.fleet, round.me);
    expect(round.calls.at(-1)?.[2]).toBe('Reactor critical · get clear');
    round.field.clock = 1 + SINK_SECONDS + 1;
    round.play.show(round.fleet, round.me);
    expect(round.calls.at(-1)?.[2]).toBe('Battleship down · the Hosts win');
  });
});
