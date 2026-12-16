import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ANNOUNCER_COMET, COMPUTER } from '../music/lines';
import type { Ring } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { ARENAS, RACE_WORLDS } from '../world/arenas';
import { boxLayout } from '../test/field';
import { battleship, destroyedLog, recordingCabin, recordingSparks, shipFor, testField, type Call } from '../test/round';
import { breakHead, COMET_SPEED, COMET_WARNING, cometEnd, cometStart, courseAt, headAt, HEAD_RADIUS, knotWeight, PIECE_RADIUS, roundComets, SHOWER_LENGTH, SHOWER_WIDE, type Comet } from './comet';
import { COMET_DANGER, CometPlay, GRIT_LOUDEST, RUMBLE_REACH, SHOWER_COVER, TAIL_GLITCH, type CometCues, type CometWorld } from './cometplay';
import type { Fleet } from './fleet';

/** A room's seed whose first round brings a comet, and that comet as every browser lays it out. */
const SEED = (() => {
  for (let seed = 1; ; seed++) if (roundComets(seed, 0, null, false).length) return seed;
})();
const firstComet = () => roundComets(SEED, 0, null, false)[0];

/** The comets of a round over an empty field (or one the test lays out), the cues they gave in order; the dice as the test sets them (`roll`). */
function cometPlay() {
  const me = shipFor('me', 'human', true);
  const rival = shipFor('rival');
  const field = testField();
  const { destroyed, deaths } = destroyedLog();
  const raised: { id: string; level: string; text: string; direction: number[]; seconds?: number | null }[] = [];
  const near: Call[] = [];
  const world = {
    time: 20,
    me: me as Ship | null,
    online: null as { isLead: boolean } | null,
    seed: SEED,
    roundId: 0,
    venue: ARENAS[0],
    school: null as { eachRing: (visit: (center: THREE.Vector3, facing: THREE.Vector3, radius: number) => void) => void } | null,
    overWorld: false,
    spectating: false,
    field,
    rings: [] as Ring[],
    wrecks: { list: [] as { mesh: { position: THREE.Vector3 }; radius: number }[] },
    flags: null as { cores: { position: THREE.Vector3 }[]; runDown: (head: THREE.Vector3, radius: number) => void } | null,
    solids: {
      showerBursts: (_to: THREE.Vector3, _radius: number, _at: THREE.Vector3, _skip: unknown, flags?: Record<string, boolean>) => {
        near.push(['near', { ...flags }]);
        return false;
      },
    },
    fleet: null as Fleet | null,
    alarms: { raise: (report: { id: string; level: string; text: string; direction?: THREE.Vector3; seconds?: number | null }) => void raised.push({ ...report, direction: report.direction!.toArray() }) },
    destroyed,
  };
  const calls: Call[] = [];
  const dice = { roll: 0.99 };
  const depth = { value: 0 };
  const cues: CometCues = {
    announce: (lines) => void calls.push(['announce', lines]),
    show: (shower, clock) => void calls.push(['show', shower?.comet ?? null, clock]),
    feel: (point) => (calls.push(['feel', point?.toArray() ?? null]), depth.value),
    drum: (strength) => void calls.push(['drum', strength]),
    patter: (strength) => void calls.push(['patter', strength]),
    grit: (strength) => void calls.push(['grit', strength]),
    glitch: (strength, seconds) => void calls.push(['glitch', strength, seconds]),
    burstRock: (rock) => void calls.push(['burstRock', rock.id]),
    fleetEvents: (events) => void calls.push(['fleetEvents', events.map((event) => event.kind)]),
    hearDebris: (position, size) => void calls.push(['hearDebris', position.toArray(), size]),
    witnessBlast: (position, reach, rate) => void calls.push(['witnessBlast', position.toArray(), reach, rate]),
    laserHit: (ship, from, direction, weight) => void calls.push(['laserHit', ship.id, from.toArray(), direction.toArray(), weight]),
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const play = new CometPlay(world as unknown as CometWorld, sparks, cabin, cues, () => dice.roll);
  return { world, field, play, calls, sparks, cabin, deaths, raised, near, dice, depth, me, rival };
}

type Round = ReturnType<typeof cometPlay>;

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

/** The round's comet flying at field time `clock` (its shower laid out), the own ship far from it. */
function flying(round: Round, clock: number): Comet {
  round.field.clock = clock;
  round.me.flight.position.set(0, 1e6, 0);
  round.play.play(0.1, round.me);
  return round.play.shower!.comet;
}

/** A field time the swarm of `comet` passes `point`, its middle there. */
function swarmAt(comet: Comet, point: THREE.Vector3): number {
  return comet.at + (point.clone().sub(comet.nearest).dot(comet.direction) + SHOWER_LENGTH / 2) / COMET_SPEED;
}

describe('the comets of a round', () => {
  it('come as roundComets lays them out for the room, round and venue; none in the flight school, over a world fought over or raced', () => {
    const round = cometPlay();
    round.play.play(0.1, round.me);
    expect(round.play.comets).toEqual(roundComets(SEED, 0, null, false));
    for (const calm of [
      (r: Round) => (r.world.school = { eachRing: () => {} }),
      (r: Round) => (r.world.overWorld = true),
      (r: Round) => (r.world.venue = RACE_WORLDS[0]),
    ]) {
      const other = cometPlay();
      calm(other);
      other.play.play(0.1, other.me);
      expect(other.play.comets).toEqual([]);
    }
  });

  it('warn once as the head nears the edge, then show the shower while it flies, struck anew for each', () => {
    const round = cometPlay();
    const comet = firstComet();
    round.field.clock = comet.edge - COMET_WARNING + 0.1;
    round.play.play(0.1, round.me);
    round.play.play(0.1, round.me);
    expect(of(round.cabin.calls, 'say')).toEqual([['say', COMPUTER.comet, 'urgent']]);
    expect(of(round.calls, 'announce')).toEqual([['announce', ANNOUNCER_COMET]]);
    expect(of(round.cabin.calls, 'flash')).toEqual([['flash', 20, 'Comet inbound · take cover behind a rock, or turn your nose into its shower', 5]]);
    expect(of(round.cabin.calls, 'beep')).toEqual([['beep', 980, 0.3, 0.2, undefined]]);
    // its warning stands as an alarm, counting down to the edge
    round.play.alarm(round.me);
    expect(round.raised.map(({ level, text, seconds }) => [level, text, seconds])).toEqual([['warning', 'COMET INBOUND', comet.edge - round.field.clock]]);
    // the shower flies from its start to its end
    round.field.clock = cometStart(comet);
    round.play.play(0.1, round.me);
    expect(round.play.shower?.comet.seed).toBe(comet.seed);
    expect(of(round.calls, 'show').at(-1)).toEqual(['show', round.play.shower!.comet, cometStart(comet)]);
    round.field.clock = cometEnd(comet) + 1;
    round.play.play(0.1, round.me);
    expect(round.play.shower).toBeNull();
    // the round ends: the next comet is called again
    round.play.endRound();
    round.play.alarm(round.me);
    expect(round.raised.length).toBe(1);
  });
});

describe("the comet's head", () => {
  it('runs down a ship in its way, whatever protects it', () => {
    const round = cometPlay();
    const comet = flying(round, firstComet().at);
    headAt(comet, comet.at, round.me.flight.position);
    round.me.protectedUntil = 1e9;
    round.play.strike(round.me, 30);
    expect(round.deaths.map(({ victim, killer, cause }) => [victim.id, killer, cause])).toEqual([['me', null, 'comet']]);
  });

  it('broken by a nova, its blocks run a ship down as the head would', () => {
    const round = cometPlay();
    const comet = flying(round, firstComet().at);
    expect(breakHead(comet, comet.at, headAt(comet, comet.at, new THREE.Vector3()))).toBe(true);
    round.field.clock = comet.at + 0.5;
    round.play.shower!.blockAt(0, round.field.clock, round.me.flight.position);
    round.play.strike(round.me, 30);
    expect(round.deaths.map(({ cause }) => cause)).toEqual(['comet']);
  });

  it('breaks up on a solid hull in its way and shoves it: a flash, sparks and debris, heard and seen', () => {
    const round = cometPlay();
    const comet = firstComet();
    const layout = boxLayout();
    layout.placements![0].position.copy(comet.nearest);
    round.field.generate(layout);
    round.field.clock = comet.at;
    round.play.play(0.1, round.me);
    expect(round.play.shower!.comet.broken).toBeLessThanOrEqual(comet.at);
    expect(round.sparks.calls.filter(([kind]) => kind === 'explosion').length).toBe(2);
    expect(of(round.calls, 'witnessBlast').map(([, , reach, rate]) => [reach, rate])).toEqual([
      [HEAD_RADIUS * 20, 0.6],
      [HEAD_RADIUS * 30, 1],
    ]);
  });

  it('breaks up on the battleship in its way, which goes down, the lead deciding', () => {
    const round = cometPlay();
    const comet = firstComet();
    const fleet = battleship();
    fleet.position.copy(comet.nearest);
    fleet.root.updateMatrixWorld();
    round.world.fleet = fleet;
    round.field.clock = comet.at;
    fleet.update(comet.at, 0);
    round.play.play(0.1, round.me);
    expect(fleet.rammedAt).toBe(comet.at);
    expect(of(round.cabin.calls, 'flash').at(-1)).toEqual(['flash', 20, 'The comet rams the battleship', 3]);
    expect(of(round.calls, 'fleetEvents')).toEqual([['fleetEvents', ['sunk']]]);
    expect(of(round.calls, 'hearDebris').at(-1)?.[2]).toBe(HEAD_RADIUS * 4);
  });

  it('a core adrift in its way is lost to it, the lead deciding', () => {
    const round = cometPlay();
    const lost: Call[] = [];
    round.world.flags = { cores: [], runDown: (head, radius) => void lost.push(['runDown', head.toArray(), radius]) };
    const comet = flying(round, firstComet().at);
    expect(lost).toEqual([['runDown', headAt(comet, comet.at, new THREE.Vector3()).toArray(), HEAD_RADIUS]]);
    round.world.online = { isLead: false };
    round.play.play(0.1, round.me);
    expect(lost.length).toBe(1);
  });
});

describe("the comet's shower", () => {
  it('strikes a ship this browser runs once with each knot that reaches it, by knotWeight, its grit heard in the own cockpit', () => {
    const round = cometPlay();
    const comet = firstComet();
    const clock = swarmAt(comet, comet.nearest);
    flying(round, clock);
    const shower = round.play.shower!;
    shower.pieceAt(0, clock, round.me.flight.position);
    round.me.flight.velocity.set(0, 0, 0);
    round.play.strike(round.me, 30);
    const hits = of(round.calls, 'laserHit');
    expect(hits.length).toBeGreaterThan(0);
    const speed = COMET_SPEED;
    for (const [, id, , direction, weight] of hits) {
      expect(id).toBe('me');
      expect(weight).toBeCloseTo(knotWeight(speed), 1);
      expect(new THREE.Vector3(...(direction as number[])).dot(comet.direction)).toBeGreaterThan(0.99);
    }
    expect(of(round.calls, 'grit')).toEqual(hits.map(([, , , , weight]) => ['grit', Math.min(1, (weight as number) / GRIT_LOUDEST)]));
    // a knot strikes once
    round.play.strike(round.me, 30);
    expect(of(round.calls, 'laserHit').length).toBe(hits.length);
    // another browser's ship: no grit heard here
    shower.pieceAt(1, clock, round.rival.flight.position);
    round.play.strike(round.rival, 30);
    expect(of(round.calls, 'grit').length).toBe(hits.length);
  });

  it('spares a ship behind rock within SHOWER_COVER upstream, and one beside the swarm', () => {
    const round = cometPlay();
    const comet = firstComet();
    const clock = swarmAt(comet, comet.nearest);
    flying(round, clock);
    round.play.shower!.pieceAt(0, clock, round.me.flight.position);
    const sight = vi.spyOn(round.field, 'lineOfSight').mockReturnValue(false);
    round.play.strike(round.me, 30);
    expect(of(round.calls, 'laserHit')).toEqual([]);
    const [from, to] = sight.mock.calls[0];
    expect(from.distanceTo(to)).toBeCloseTo(SHOWER_COVER, 3);
    round.rival.flight.position.copy(comet.nearest).addScaledVector(new THREE.Vector3(0, 1, 0).cross(comet.direction).normalize(), SHOWER_WIDE * 3);
    round.play.strike(round.rival, 30);
    expect(sight.mock.calls.length).toBe(1);
  });

  it('bursts on rock in its way, sparks flying off a share of the pieces', () => {
    const round = cometPlay();
    const comet = firstComet();
    const layout = boxLayout();
    // the hull box beside the head's way, in the swarm's middle
    const beside = comet.nearest.clone().addScaledVector(new THREE.Vector3(0, 1, 0).cross(comet.direction).normalize(), SHOWER_WIDE / 2);
    const clock = swarmAt(comet, beside);
    layout.placements![0].position.copy(beside);
    round.field.generate(layout);
    round.dice.roll = 0;
    // the whole swarm passes it, half a second a step
    const passing = SHOWER_LENGTH / COMET_SPEED / 2;
    for (let at = clock - passing; at <= clock + passing; at += 0.5) {
      round.field.clock = at;
      round.play.play(0.5, round.me);
    }
    expect(round.sparks.calls.filter(([kind]) => kind === 'sparks').length).toBeGreaterThan(0);
  });

  it('looks at the rings, wreckage and cores only near the swarm', () => {
    const round = cometPlay();
    const comet = firstComet();
    const clock = swarmAt(comet, comet.nearest);
    const far = new THREE.Vector3(0, 1e6, 0);
    round.world.rings = [
      { center: far, facing: new THREE.Vector3(0, 0, 1), radius: 1000 },
      { center: comet.nearest.clone(), facing: new THREE.Vector3(0, 0, 1), radius: 1000 },
    ];
    round.world.wrecks.list = [{ mesh: { position: comet.nearest.clone() }, radius: 100 }];
    round.world.flags = { cores: [{ position: far }], runDown: () => {} };
    flying(round, clock);
    expect(round.near.at(-1)).toEqual(['near', { ring: true, wreck: true, core: false }]);
  });
});

describe("the comet's tail", () => {
  it('tells the own clone once a comet that it is harmless, crackles the link as it enters, patters and glitches by its depth', () => {
    const round = cometPlay();
    const comet = firstComet();
    round.depth.value = 0.5;
    round.dice.roll = 0;
    flying(round, cometStart(comet) + 1);
    flying(round, cometStart(comet) + 1.1);
    expect(of(round.cabin.calls, 'linkHit')).toEqual([['linkHit', TAIL_GLITCH, 0.25]]);
    expect(of(round.cabin.calls, 'flash').filter(([, , text]) => text === 'Comet tail · only dust and gas, harmless').length).toBe(1);
    expect(of(round.calls, 'patter')).toEqual([
      ['patter', 0.5],
      ['patter', 0.5],
    ]);
    expect(of(round.calls, 'glitch')[0]).toEqual(['glitch', TAIL_GLITCH * 0.5, 0.05]);
    // a dead clone or a spectator feels nothing
    round.me.alive = false;
    round.play.play(0.1, round.me);
    expect(of(round.calls, 'feel').at(-1)).toEqual(['feel', null]);
  });

  it('drums on the hull as the head passes within RUMBLE_REACH', () => {
    const round = cometPlay();
    const comet = flying(round, firstComet().at);
    round.dice.roll = 0;
    headAt(comet, comet.at, round.me.flight.position).add(new THREE.Vector3(RUMBLE_REACH / 2, 0, 0));
    round.play.play(0.1, round.me);
    const [[, strength]] = of(round.calls, 'drum');
    expect(strength).toBeCloseTo(1 - round.me.flight.position.distanceTo(headAt(comet, comet.at, new THREE.Vector3())) / RUMBLE_REACH, 6);
  });
});

describe('what a bot and the own pilot heed of it', () => {
  it('a bot flies away from the nearest point of the route within COMET_DANGER of the swarm; none without a shower', () => {
    const round = cometPlay();
    expect(round.play.danger(round.me)).toBeNull();
    const comet = flying(round, firstComet().at);
    round.me.flight.position.copy(comet.nearest);
    expect(round.play.danger(round.me)?.distanceTo(comet.nearest)).toBeLessThan(1);
    round.me.flight.position.copy(comet.nearest).addScaledVector(courseAt(comet, comet.at, new THREE.Vector3()).cross(new THREE.Vector3(0, 1, 0)).normalize(), SHOWER_WIDE + COMET_DANGER + PIECE_RADIUS * 10);
    expect(round.play.danger(round.me)).toBeNull();
  });

  it('the own pilot in its way: CRITICAL towards the head', () => {
    const round = cometPlay();
    const comet = firstComet();
    round.field.clock = comet.edge - COMET_WARNING + 0.1;
    round.play.play(0.1, round.me);
    round.field.clock = comet.at;
    round.play.play(0.1, round.me);
    round.me.flight.position.copy(comet.nearest);
    round.play.alarm(round.me);
    expect(round.raised.at(-1)?.level).toBe('critical');
    expect(round.raised.at(-1)?.text).toBe('COMET SHOWER · NOSE INTO IT OR TAKE COVER');
    round.play.forget(round.me);
  });
});
