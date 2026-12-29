import * as THREE from 'three';
import { hypot } from '../detmath';
import { applyAxisAngle, setFromAxisAngle } from '../detthree';
import { describe, expect, it } from 'vitest';
import { ONLINE_LOAD, TORPEDO_LIFETIME, TORPEDOES_PER_PROBE } from '../game/torpedoes';
import { HOOK_RANGE } from '../game/hook';
import { NOVA_RADIUS } from '../game/items';
import { killScore } from '../game/friendly';
import { BOT_RESPAWN_SECONDS } from '../game/sponsors';
import { streakBonus, Streaks } from '../game/streaks';
import { TOURNAMENT_SIZE } from './session';
import { Accusations, accusersNeeded, AIM_SLACK, beamShare, Evidence, hookShare, Plausibility, ramShare, SenderClock, Standings, Strikes, strikeShare, TORPEDO_SLACK, type Margins, type Seen, type Standing } from './plausible';
import { debrisSet } from '../world/shapes';
import { junkMass, type JunkBuild } from '../world/junk';
import { MASS, share } from '../world/bodies';
import { strikeJunk } from '../ship/impact';

/** Torpedoes a clone online may launch without a probe before the check calls it a cheat. */
const ALLOWED = ONLINE_LOAD + TORPEDO_SLACK;
import { Fleet, FLEET_SPEED, type FleetState } from '../game/fleet';
import { arenaById } from '../world/arenas';
import type { ShovedState } from '../world/asteroids';
import { testField } from '../test/field';
import { honestFlight, type Roughness } from '../test/honest';
import { Course, GATE_POINTS } from '../game/race';
import { MAX_SPEED, OVERDRIVE_PUSH } from '../ship/flight';

const alive = (x: number, more = {}) => ({ p: [x, 0, 0], alive: true, ...more });
const dead = { p: [0, 0, 0], alive: false };
const v = (x: number, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A ship seen for the first time, past the grace of its first sight. */
function flying(check: Plausibility, id = 's') {
  check.state(id, alive(0), 0);
  check.state(id, alive(0), 20);
  return check;
}

/** An orientation as a state sends it: the nose turned `angle` (rad) to the left of straight ahead (-z). */
const facing = (angle: number) => setFromAxisAngle(new THREE.Quaternion(), v(0, 1, 0), angle).toArray();
/** A state at rest at the origin, its nose turned `angle`, spinning `w` (ship space). */
const posed = (angle: number, w = [0, 0, 0]): Seen => ({ p: [0, 0, 0], alive: true, q: facing(angle), w });
/** The ship's states 15 times a second, past the grace of its first sight, ending at t = 20. */
function steady(check: Plausibility, angle = 0) {
  check.state('s', posed(angle), 0);
  for (let t = 19; t <= 20; t += 1 / 15) check.state('s', posed(angle), t);
  return 20;
}

describe('plausibility of what other browsers report', () => {
  it('forgive flying and lag, but not a jump across the arena', () => {
    const check = flying(new Plausibility());
    // 250 m/s for a tenth of a second, then three seconds of silence at full speed
    expect(check.state('s', alive(500), 20.1)).toEqual([]);
    expect(check.state('s', alive(15500), 23.1)).toEqual([]);
    // across the arena in a tenth of a second
    expect(check.state('s', alive(100000), 23.2)).toEqual(['teleport']);
  });

  it('let a ship be printed elsewhere after a death it saw, a new round or its nova', () => {
    const check = flying(new Plausibility());
    check.died('s', 21);
    check.state('s', dead, 21);
    check.state('s', alive(90000), 24);
    expect(check.state('s', alive(90000), 34)).toEqual([]);
    check.newRound(35);
    expect(check.state('s', alive(0), 35.1)).toEqual([]);
    expect(check.state('s', alive(90000), 35.2)).toEqual([]);
  });

  it('take no new clone from a state alone: dying and living again in its own states does not let a ship jump', () => {
    const check = flying(new Plausibility());
    check.state('s', dead, 21);
    expect(check.state('s', alive(100000), 21.1)).toEqual(['teleport']);
  });

  it('take a nova only from a ship that took a core, where it is', () => {
    const check = flying(new Plausibility());
    expect(check.nova('s', [0, 0, 0], 21)).toBe('nova');
    check.probe('s', '1.0', 'nova', 21);
    expect(check.nova('s', [200000, 0, 0], 21.1)).toBe('nova');
    expect(check.nova('s', [100, 0, 0], 21.1)).toBeNull();
    // the core is spent
    expect(check.nova('s', [100, 0, 0], 21.2)).toBe('nova');
  });

  it("take no core on a ship's own word, unless it holds one when first seen or just took a probe of unknown contents", () => {
    const check = flying(new Plausibility());
    check.state('s', alive(0, { nova: true }), 40);
    expect(check.nova('s', [0, 0, 0], 40.1)).toBe('nova');
    // a ship first seen with a core took it before this browser came
    check.state('t', alive(0, { nova: true }), 41);
    expect(check.nova('t', [0, 0, 0], 41.1)).toBeNull();
    // a probe this browser did not have: it may have held a core
    check.probe('s', '1.1', null, 50);
    check.state('s', alive(0, { nova: true }), 51);
    expect(check.nova('s', [0, 0, 0], 51.1)).toBeNull();
  });

  it('let a clone drop no more decoys than its probes gave it, and none from where its ship is not', () => {
    const check = flying(new Plausibility());
    // no probe of decoys: only the slack for messages of a round change that cross
    for (let i = 0; i < 2; i++) expect(check.decoy('s', [0, 0, 0], 21)).toBeNull();
    expect(check.decoy('s', [0, 0, 0], 21.1)).toBe('decoys');
    // a probe of decoys gives two more
    const taken = flying(new Plausibility());
    taken.probe('s', '7.0', 'decoys', 22);
    for (let i = 0; i < 4; i++) expect(taken.decoy('s', [0, 0, 0], 22.5)).toBeNull();
    expect(taken.decoy('s', [0, 0, 0], 22.6)).toBe('decoys');
    // and a drop far from the ship is one too many
    const far = flying(new Plausibility());
    far.probe('s', '8.0', 'decoys', 21);
    expect(far.decoy('s', [400000, 0, 0], 21.5)).toBe('decoys');
  });

  it('count a probe once: a take said again and again, refused or of a probe already gone, adds no torpedoes and opens no window for a core', () => {
    const check = flying(new Plausibility());
    // a take refused here (the taker too far, as lag may have it) may have held a core or torpedoes, once
    check.probe('s', '3.0', null, 21);
    for (let t = 21.1; t < 30; t += 0.1) check.probe('s', '3.0', null, t);
    for (let i = 0; i < ALLOWED + TORPEDOES_PER_PROBE; i++) expect(check.torpedo('s', 30)).toBeNull();
    expect(check.torpedo('s', 30)).toBe('torpedoes');
    check.state('s', alive(0, { nova: true }), 30);
    expect(check.nova('s', [0, 0, 0], 30.1)).toBe('nova');
    // another ship naming the same probe whose contents nobody here saw gains nothing either
    const other = flying(new Plausibility(), 't');
    other.probe('s', '4.0', null, 21);
    other.probe('t', '4.0', null, 21.5);
    for (let i = 0; i < ALLOWED; i++) expect(other.torpedo('t', 22)).toBeNull();
    expect(other.torpedo('t', 22)).toBe('torpedoes');
    other.state('t', alive(0, { nova: true }), 22);
    expect(other.nova('t', [0, 0, 0], 22.1)).toBe('nova');
    // a new round brings new probes
    check.newRound(40);
    check.probe('s', '3.0', null, 41);
    check.state('s', alive(0, { nova: true }), 42);
    expect(check.nova('s', [0, 0, 0], 42.1)).toBeNull();
  });

  it('count a take refused for distance only for what the probe held, and a probe taken here only for its taker', () => {
    const check = flying(flying(new Plausibility(), 't'));
    // refused here, the taker too far: a probe of twin lasers holds no core, nor torpedoes
    check.probe('s', '5.0', 'twin', 21, false);
    check.state('s', alive(0, { nova: true }), 21.5);
    expect(check.nova('s', [0, 0, 0], 21.6)).toBe('nova');
    for (let i = 0; i < ALLOWED; i++) expect(check.torpedo('s', 22)).toBeNull();
    expect(check.torpedo('s', 22)).toBe('torpedoes');
    // a probe 't' took here holds nothing for another ship that names it later
    check.probe('t', '6.0', 'nova', 23);
    check.probe('s', '6.0', null, 23.5);
    check.probe('s', '6.0', 'nova', 23.6, false);
    check.state('s', alive(0, { nova: true }), 24);
    expect(check.nova('s', [0, 0, 0], 24.1)).toBe('nova');
    expect(check.nova('t', [0, 0, 0], 24.1)).toBeNull();
    // an honest taker refused for lag, the first to name the probe, keeps its core
    check.probe('t', '7.0', 'nova', 25, false);
    expect(check.nova('t', [0, 0, 0], 25.1)).toBeNull();
  });

  it('take no nova from a clone that died with it', () => {
    const check = flying(new Plausibility());
    check.probe('s', '1.0', 'nova', 21);
    check.died('s', 22);
    expect(check.nova('s', [0, 0, 0], 22.1)).toBe('nova');
  });

  it('count torpedoes per clone, with the tubes allowed online, probes and some slack; a clone is new only after a death it saw', () => {
    const check = flying(new Plausibility());
    for (let i = 0; i < ALLOWED; i++) expect(check.torpedo('s', 21)).toBeNull();
    expect(check.torpedo('s', 21)).toBe('torpedoes');
    // dying and living again in its own states gives no fresh load
    check.state('s', dead, 21.5);
    check.state('s', alive(0), 21.6);
    expect(check.torpedo('s', 21.7)).toBe('torpedoes');
    check.died('s', 22);
    check.state('s', dead, 22);
    check.state('s', alive(0), 25);
    check.probe('s', '1.0', 'torpedoes', 26);
    for (let i = 0; i < ALLOWED + TORPEDOES_PER_PROBE; i++) expect(check.torpedo('s', 27)).toBeNull();
    expect(check.torpedo('s', 27)).toBe('torpedoes');
  });

  it("give a fresh load only to a clone seen after the respawn's delay, even when lag brings its first state together with the death", () => {
    const check = flying(new Plausibility());
    for (let i = 0; i < 3; i++) check.torpedo('s', 21);
    // the death and the next clone's first states arrive bunched, a moment apart
    check.died('s', 30);
    check.state('s', dead, 30.01);
    check.state('s', alive(50000), 30.02);
    // its states go on: the first one past the delay brings the fresh load
    check.state('s', alive(50000), 32.1);
    for (let i = 0; i < 3; i++) expect(check.torpedo('s', 33 + i)).toBeNull();
  });

  it("keep a nova core held through a start over, of the ship's browser or this one, until a new round", () => {
    const check = new Plausibility();
    check.state('s', alive(0, { nova: true }), 0);
    check.state('s', alive(0, { nova: true }), 20);
    check.reprint('s', 21);
    check.state('s', alive(0, { nova: true }), 22);
    check.lostSight(23);
    check.state('s', alive(0, { nova: true }), 24);
    expect(check.nova('s', [0, 0, 0], 25)).toBeNull();
    const next = new Plausibility();
    next.state('t', alive(0, { nova: true }), 0);
    next.newRound(1);
    next.state('t', alive(0, { nova: true }), 2);
    expect(next.nova('t', [0, 0, 0], 3)).toBe('nova');
  });

  it('leave a browser that started over the torpedoes of its probes', () => {
    const check = flying(new Plausibility());
    for (let i = 0; i < 2; i++) check.probe('s', `p${i}.0`, 'torpedoes', 21 + i);
    check.reprint('s', 24);
    for (let i = 0; i < ONLINE_LOAD + 2 * TORPEDOES_PER_PROBE; i++) expect(check.torpedo('s', 25 + i * 2)).toBeNull();
  });

  it('give a browser that started over a new clone, without forgetting its kills', () => {
    const check = flying(new Plausibility());
    for (let i = 0; i < ALLOWED; i++) check.torpedo('s', 21);
    check.reprint('s', 22);
    expect(check.state('s', alive(100000), 22.1)).toEqual([]);
    expect(check.torpedo('s', 22.2)).toBeNull();
  });

  it('let kills grow only with the deaths everyone saw, double for a nova, and forgive kills told of a moment late', () => {
    const check = new Plausibility();
    check.state('s', alive(0, { kills: 3 }), 0);
    check.credit('s', 2, 1);
    expect(check.state('s', alive(0, { kills: 7 }), 2)).toEqual([]);
    // a nova takes four ships: its state shows eight kills before the victims' browsers tell of them
    expect(check.state('s', alive(0, { kills: 15 }), 3)).toEqual([]);
    check.credit('s', 8, 4);
    expect(check.state('s', alive(0, { kills: 15 }), 7)).toEqual([]);
    // kills nobody died for, for longer than the reports take
    expect(check.state('s', alive(0, { kills: 18 }), 8)).toEqual([]);
    expect(check.state('s', alive(0, { kills: 18 }), 11.5)).toEqual(['kills']);
    // a new round starts over from zero
    check.newRound(12);
    expect(check.state('s', alive(0, { kills: 0 }), 13)).toEqual([]);
    expect(check.state('s', alive(0, { kills: 2 }), 14)).toEqual([]);
  });

  it('remember who came close lately, for the kills of a shove', () => {
    const check = new Plausibility();
    for (let t = 0; t <= 2; t += 0.1) {
      check.state('a', alive(t * 5000), t);
      check.state('b', alive(t * 5000 + 400), t);
    }
    // three seconds later the shoved ship crashes 2 km away from its shover
    for (let t = 2; t <= 5; t += 0.1) {
      check.state('a', alive(10000 - (t - 2) * 5000), t);
      check.state('b', alive(10400 + (t - 2) * 10000), t);
    }
    expect(check.met('a', 'b', 30000)).toBe(true);
    expect(check.met('a', 'c', 30000)).toBe(false);
    for (let t = 5; t <= 11; t += 0.1) {
      check.state('a', alive(-200000), t);
      check.state('b', alive(200000), t);
    }
    expect(check.met('a', 'b', 30000)).toBe(false);
  });
});

describe("a ship's nose", () => {
  it('turns no faster than its spin says: a nose that swings round between two states is a cheat', () => {
    const check = new Plausibility();
    const t = steady(check);
    // half a turn in a fifteenth of a second, and a quarter, both said to be still
    expect(check.state('s', posed(Math.PI), t + 1 / 15)).toEqual(['spin']);
    expect(check.state('s', posed(Math.PI / 2), t + 2 / 15)).toEqual(['spin']);
  });

  it('turns as fast as its spin says, when the spin grows no faster than thrusters and blows make it', () => {
    const check = new Plausibility();
    let t = steady(check);
    // the stick slammed over: 4.5 rad/s, reached in an eighth of a second
    let angle = 0;
    for (let i = 1; i <= 15; i++) {
      t += 1 / 15;
      const rate = Math.min(4.5, i * 2.5);
      angle += rate / 15;
      expect(check.state('s', posed(angle, [0, rate, 0]), t)).toEqual([]);
    }
    // a spin of 40 rad/s out of nowhere, with the nose turned as it says
    t += 1 / 15;
    expect(check.state('s', posed(angle + 40 / 15, [0, 40, 0]), t)).toEqual(['spin']);
  });

  it('forgives a shove that spins the hull between two states', () => {
    const check = new Plausibility();
    let t = steady(check);
    // a shove sets it spinning at 6 rad/s, the flight computer catches it again within a quarter of a second
    let angle = 0;
    for (const rate of [6, 4.4, 2.8, 1.2, 0]) {
      t += 1 / 15;
      angle += rate / 15;
      expect(check.state('s', posed(angle, [0, rate, 0]), t)).toEqual([]);
    }
  });

  it('allows for the time a jammed link held the states back, as their sender counts it', () => {
    const check = new Plausibility();
    const clock = new SenderClock();
    check.state('s', posed(0), 0, clock.sent('p', 100, 0.05));
    for (let t = 19; t <= 20; t += 1 / 15) check.state('s', posed(0, [0, 4, 0]), t + 0.05, clock.sent('p', 100 + t, t + 0.05));
    // two seconds of turning at 4 rad/s arrive at once
    let cheats: string[] = [];
    let angle = 0;
    for (let i = 1; i <= 30; i++) {
      angle += 4 / 15;
      cheats = cheats.concat(check.state('s', posed(angle, [0, 4, 0]), 22.05 + i * 0.001, clock.sent('p', 120 + i / 15, 22.05 + i * 0.001)));
    }
    expect(cheats).toEqual([]);
  });

  it('takes a beam only along a nose the ship could have had, from where it was', () => {
    const check = new Plausibility();
    const t = steady(check);
    // straight ahead, short and long, from a muzzle beside the nose
    check.beam('s', v(120, -34, -200), v(0, 0, -400));
    check.beam('s', v(-120, -34, -200), v(0, 0, -60000));
    expect(check.state('s', posed(0), t + 1 / 15)).toEqual([]);
    // square to the nose, which was still before and after
    check.beam('s', v(0, 0, -200), v(20000, 0, -200));
    expect(check.state('s', posed(0), t + 2 / 15)).toEqual(['aim']);
    // from 5 km away
    check.beam('s', v(100000, 0, 0), v(100000, 0, -20000));
    expect(check.state('s', posed(0), t + 3 / 15)).toEqual(['aim']);
  });

  it('takes a beam fired while the nose swung round with its spin', () => {
    const check = new Plausibility();
    let t = steady(check);
    let angle = 0;
    for (let i = 1; i <= 10; i++) {
      t += 1 / 15;
      const before = angle;
      angle += 4.2 / 15;
      // fired halfway through the turn between two states
      const nose = applyAxisAngle(v(0, 0, -1), v(0, 1, 0), (before + angle) / 2);
      check.beam('s', v(0, 0, 0), nose.multiplyScalar(30000));
      expect(check.state('s', posed(angle, [0, 4.2, 0]), t)).toEqual([]);
    }
  });

  it('judges no nose across a new clone, a new round or a start over', () => {
    const check = new Plausibility();
    const t = steady(check);
    check.died('s', t);
    check.state('s', { ...posed(0), alive: false }, t + 0.05);
    expect(check.state('s', posed(Math.PI), t + 3)).toEqual([]);
    check.newRound(t + 4);
    expect(check.state('s', posed(0), t + 4.1)).toEqual([]);
  });
});

describe('the standing of another browser\'s ship', () => {
  const at = (s: number, g = 0, fi = -1): Standing => ({ s, g, fi });

  it('lets the score fall at once and rise no faster than a ship makes points, in a burst of a nova or a win', () => {
    const standings = new Standings();
    expect(standings.take('s', at(0), 0, 0, 0)).toEqual(at(0));
    // a nova core that takes seven ships at once, then a death
    expect(standings.take('s', at(7000), 1, 1, 1).s).toBe(7000);
    expect(standings.take('s', at(6500), 2, 2, 2).s).toBe(6500);
    // a million in a second shows as what a second more allows
    expect(standings.take('s', at(1000000), 3, 3, 3).s).toBeLessThan(6500 + 10000);
    let s = 0;
    for (let t = 4; t <= 14; t++) s = standings.take('s', at(1000000), t, t, t).s;
    expect(s).toBeLessThan(6500 + 10000 + 200 * 12);
  });

  it('takes in full the streaks of a Host who kills everyone, again and again', () => {
    // the game's scoring of a ship's kills (see Combat.shipDestroyed)
    const streaks = new Streaks();
    let score = 0;
    const kill = (at: number, nova = false) => {
      score += killScore(false, 500, nova ? 2 : 1) + streakBonus(streaks.kill('s', at), 500, nova);
    };
    const standings = new Standings();
    standings.take('s', at(0), 0, 0, 0);
    // a nova core takes every other ship of a full tournament at once
    for (let i = 1; i < TOURNAMENT_SIZE; i++) kill(1, true);
    expect(standings.take('s', at(score), 1, 1, 1).s).toBe(score);
    // as soon as their next clones are printed, it shoots them down one after another, a kill
    // every second and a half, each one of the streak
    for (let i = 1; i < TOURNAMENT_SIZE; i++) {
      const t = 1 + BOT_RESPAWN_SECONDS + 1.5 * (i - 1);
      kill(t);
      expect(standings.take('s', at(score), t, t, t).s).toBe(score);
    }
    // the nova's kills earn no bonus; the streak after it pays 250 for the second, 500 for each after
    expect(score).toBe(7 * 1000 + 7 * 500 + 250 + 5 * 500);
  });

  it('takes a score that falls below zero by friendly fire, a nova among its own side at once', () => {
    const standings = new Standings();
    standings.take('s', at(300), 0, 0, 0);
    // a nova that took three ships of its own side: three double kills taken away
    const fallen = 300 + killScore(true, 500, 2) * 3;
    expect(standings.take('s', at(fallen), 1, 1, 1).s).toBe(fallen);
    expect(fallen).toBeLessThan(0);
  });

  it('takes what a ship first seen could have made since the round started', () => {
    const standings = new Standings();
    expect(standings.take('s', at(25000), 100, 100, 85).s).toBe(25000);
    expect(standings.take('t', at(-1500), 100, 100, 85).s).toBe(-1500);
    expect(standings.take('u', at(500000), 100, 100, 85).s).toBe(10000 + 200 * 100);
  });

  it('counts gates no faster than a ship flies from one to the next, and a finish only after the last at a time it fits', () => {
    const standings = new Standings();
    standings.take('s', at(0), 0, 0, 0);
    // all the gates at once: two, no finish
    expect(standings.take('s', at(0, 25, 1), 0.1, 10.1, 0.1)).toEqual(at(0, 2, -1));
    // an honest race: a gate every five seconds, the finish two minutes in
    let seen = at(0);
    for (let gate = 1; gate <= 25; gate++) seen = standings.take('s', at(0, gate, -1), 5 * gate, 10 + 5 * gate, 5 * gate);
    expect(seen.g).toBe(25);
    expect(standings.take('s', at(0, 25, 125.4), 125.5, 135.5, 125.5).fi).toBe(125.4);
    // a finish earlier than the ship was seen racing never counts
    const liar = new Standings();
    for (let gate = 1; gate <= 25; gate++) liar.take('l', at(0, gate, -1), 5 * gate, 10 + 5 * gate, 5 * gate);
    expect(liar.take('l', at(0, 25, 30), 125.5, 135.5, 125.5).fi).toBe(-1);
    // nor one later than the race clock when it was sent
    expect(liar.take('l', at(0, 25, 200), 126, 136, 126).fi).toBe(-1);
  });

  it("takes every gate of either way through a track's branches, flown at the boost's top speed", () => {
    const crack = arenaById('crack')!;
    const field = testField();
    field.generate(crack.layout);
    const course = new Course(field, crack.layout.seed);
    expect(course.branches).toBeGreaterThan(0);
    // the limit plus an overdrive's shove, the fastest a race's boost takes a ship (see Helm.shove in game/helm)
    const fastest = MAX_SPEED + OVERDRIVE_PUSH;
    for (let ways = 0; ways < 1 << course.branches; ways++) {
      const line = course.lineOf(ways);
      const standings = new Standings();
      standings.take('s', at(0), 0, 0, 0);
      let seen = at(0);
      for (let gate = 0; gate < course.count; gate++) {
        const t = (line.gateArc(gate) - line.gateArc(0)) / fastest + 0.1;
        const finish = gate === course.count - 1 ? +t.toFixed(2) : -1;
        seen = standings.take('s', at(GATE_POINTS * (gate + 1), gate + 1, finish), t + 0.05, 10 + t, t + 0.05, course.finishGates);
      }
      expect(seen.g, `ways ${ways}`).toBe(course.count);
      expect(seen.fi, `ways ${ways}`).toBeGreaterThan(0);
    }
  });

  it('takes the finish of a ship first seen after it finished, no faster than its gates allow', () => {
    const standings = new Standings();
    expect(standings.take('s', at(1000, 25, 131.2), 200, 210, 200)).toEqual(at(1000, 25, 131.2));
    expect(standings.take('t', at(1000, 25, 5), 200, 210, 200).fi).toBe(-1);
  });

  it('starts every ship over in a new round, and forgets those of a browser that left', () => {
    const standings = new Standings();
    standings.take('s', at(0), 0, 0, 0);
    expect(standings.take('s', at(90000), 1, 1, 1).s).toBe(10000);
    standings.newRound();
    expect(standings.take('s', at(0), 2, 0, 0).s).toBe(0);
    standings.take('b:x:1', at(0), 2, 0, 0);
    standings.forget((id) => id.startsWith('b:x:'));
    expect(standings.take('b:x:1', at(20000), 3, 50, 35).s).toBe(20000);
  });
});

describe("a sender's clock", () => {
  it('tells how long a state waited beyond the least delay of its peer\'s states', () => {
    const clock = new SenderClock();
    clock.sent('p', 10, 100.05);
    const sent = clock.sent('p', 12, 104.05);
    expect(clock.age('p', sent, 104.05)).toBeCloseTo(2);
    expect(clock.age('q', 5, 104.05)).toBe(0);
  });

  it("tells the time on a peer's clock by its least delay, and its own reckoning for a peer it forgot", () => {
    const clock = new SenderClock();
    expect(clock.now('p', 100)).toBe(100);
    clock.sent('p', 10, 100.05);
    // now on its clock: at the latest its least delay back, and a little slack
    expect(clock.now('p', 101.05)).toBeGreaterThanOrEqual(11);
    expect(clock.now('p', 101.05)).toBeLessThan(12);
    clock.forget('p');
    expect(clock.now('p', 101.05)).toBe(101.05);
    expect(clock.sent('p', 50, 101.05)).toBe(50);
  });

  it('counts the time between states as they were sent, not as they arrived', () => {
    const clock = new SenderClock();
    expect(clock.sent('p', 10, 100.05)).toBe(10);
    expect(clock.sent('p', 11, 101.05)).toBeCloseTo(11);
    // a stall: the states of three seconds arrive at once
    expect(clock.sent('p', 12, 104.05)).toBeCloseTo(12);
    expect(clock.sent('p', 14, 104.06)).toBeCloseTo(14);
  });

  it('gives a peer that says its states are newer than they are no time to fly', () => {
    const check = new Plausibility();
    const clock = new SenderClock();
    for (let t = 0; t <= 20; t += 0.5) check.state('s', alive(0), t, clock.sent('p', t, t + 0.05));
    // a state that claims ten seconds passed when a tenth did, five kilometers off
    expect(check.state('s', alive(100000), 20.15, clock.sent('p', 30, 20.15))).toEqual(['teleport']);
  });

  it('lets an honest ship whose states were held up by the link arrive where it flew meanwhile', () => {
    const check = new Plausibility();
    const clock = new SenderClock();
    const at = (t: number) => alive(t * 8000);
    for (let t = 0; t <= 20; t += 0.1) check.state('s', at(t), t + 0.05, clock.sent('p', t, t + 0.05));
    // at 400 m/s, the states of three seconds wait in the link and arrive at once
    let cheats: string[] = [];
    for (let t = 20.1; t <= 23; t += 0.1) cheats = cheats.concat(check.state('s', at(t), 23.05, clock.sent('p', t, 23.05)));
    expect(cheats).toEqual([]);
    // on the arrival clock alone, the same burst would look like a jump
    const naive = new Plausibility();
    for (let t = 0; t <= 20; t += 0.1) naive.state('s', at(t), t);
    naive.state('s', at(20), 20.05);
    expect(naive.state('s', at(23), 20.06)).toEqual(['teleport']);
  });
});

describe('honest flights', () => {
  /** Flies honest ships through rough rounds and links: what the checks find, and how close they came. */
  function fly(rough: Roughness, seeds: number, seconds: number) {
    const cheats: string[] = [];
    const margins: Margins = {};
    for (let seed = 1; seed <= seeds; seed++) {
      const check = new Plausibility();
      const clock = new SenderClock();
      for (const message of honestFlight(seed, seconds, rough)) {
        if (message.kind === 'beam') check.beam('s', message.from, message.to);
        else cheats.push(...check.state('s', message.seen, message.at, clock.sent('p', message.clock, message.at)));
      }
      for (const [cheat, share] of Object.entries(check.margins)) margins[cheat as keyof Margins] = Math.max(margins[cheat as keyof Margins] ?? 0, share);
    }
    return { cheats, margins };
  }

  it('never look like cheats: slammed sticks, flips, the autopilot, beams, blows, stutters and stalls, in vacuum and carving in dense air', () => {
    for (const rough of [
      { blows: 1000, stutter: 1000, stalls: 1000, wrecked: false },
      { blows: 2, stutter: 3, stalls: 10, wrecked: false },
      { blows: 1, stutter: 1, stalls: 4, wrecked: true },
      // a kilometre under Jupiter's deck, where the lift is trimmed to its most
      { blows: 2, stutter: 3, stalls: 10, wrecked: false, air: 3.2 },
      { blows: 1, stutter: 1, stalls: 4, wrecked: true, air: 1 },
      // a racer boosting as often as a race's overdrive recharges, blows and all
      { blows: 2, stutter: 3, stalls: 10, wrecked: false, boost: true },
    ]) {
      const { cheats, margins } = fly(rough, 6, 60);
      expect(cheats).toEqual([]);
      // with room to spare
      for (const share of Object.values(margins)) expect(share).toBeLessThan(0.8);
    }
  });
});

describe("the lead's battleship ramming the field", () => {
  it('never looks like a lie to a browser that glides after it, its states and rams arriving late, and leaves both fields alike', () => {
    const rings = arenaById('rings')!;
    const lead = testField();
    const seen = testField();
    for (const field of [lead, seen]) field.generate(rings.layout);
    const fleet = new Fleet(rings.layout.seed, lead, rings.sheet);
    const follower = new Fleet(rings.layout.seed);
    fleet.arrivesAt = follower.arrivesAt = 0;
    // through the thick of the ring's ice, which it climbs out of only slowly
    fleet.position.set(25000, 0, 0);
    fleet.velocity.set(0, 0, -FLEET_SPEED);
    fleet.root.updateMatrixWorld();
    const STEP = 1 / 60;
    /** What the lead sends, and when it arrives here (s): its state 15 times a second, its rams as they happen, all of it 0.3 s late. */
    const late: { at: number; state: FleetState | null; rams: ShovedState[] }[] = [];
    let rams = 0;
    let worst = 0;
    for (let k = 0, time = 1; time < 60; k++, time += STEP) {
      for (const field of [lead, seen]) field.setClock(time);
      fleet.lead(STEP, time, []);
      fleet.update(time, time);
      late.push({ at: time + 0.3, state: k % 4 === 0 ? JSON.parse(JSON.stringify(fleet.toState())) : null, rams: JSON.parse(JSON.stringify(fleet.rams)) });
      fleet.rams.length = 0;
      while (late.length && late[0].at <= time) {
        const { state, rams: told } = late.shift()!;
        if (state) follower.follow(state);
        for (const ram of told) {
          const piece = seen.asteroids.get(ram.id)!;
          worst = Math.max(worst, ramShare(seen.positionOf(piece, ram.b, new THREE.Vector3()), new THREE.Vector3().fromArray(ram.p), hypot(ram.v[0], ram.v[1], ram.v[2]), follower.position, follower.reach + piece.radius, ram.b - seen.clock));
          seen.move(ram);
          rams++;
        }
      }
      follower.glide(STEP);
      follower.update(time, time);
    }
    expect(rams).toBeGreaterThan(0);
    expect(worst).toBeLessThan(0.8);
    for (const [id, piece] of lead.asteroids) expect(seen.asteroids.get(id)!.object.position.distanceTo(piece.object.position), id).toBeLessThan(1e-6);
    // two fields and a battleship flown for a while: a few seconds on a busy machine
  });
});

describe('strikes', () => {
  it('report a ship only for what it does again and again, not for a burst of one moment', () => {
    const strikes = new Strikes();
    // a lag spike: ten bad beams within half a second count once
    for (let i = 0; i < 10; i++) expect(strikes.add('s', 'aim', 10 + i * 0.05)).toBe(false);
    expect(strikes.count('s', 'aim')).toBe(1);
    expect(strikes.add('s', 'aim', 11)).toBe(false);
    expect(strikes.add('s', 'teleport', 11.5)).toBe(false);
    expect(strikes.add('s', 'aim', 12)).toBe(true);
  });

  it('forget what lies too far back, and start over with a new round', () => {
    const strikes = new Strikes();
    strikes.add('s', 'spin', 0);
    strikes.add('s', 'spin', 20);
    expect(strikes.add('s', 'spin', 40)).toBe(false);
    strikes.add('s', 'hit', 50);
    strikes.add('s', 'hit', 51);
    strikes.newRound();
    expect(strikes.add('s', 'hit', 52)).toBe(false);
  });
});

describe('evidence of what a ship did', () => {
  it('counts a beam where it ended and along its way, for a few seconds', () => {
    const evidence = new Evidence();
    evidence.beam('s', v(0), v(100000), 10);
    expect(evidence.beamEnded('s', v(100000, 5000), 20000, 11)).toBe(true);
    expect(evidence.beamEnded('s', v(50000), 20000, 11)).toBe(false);
    expect(evidence.beamPassed('s', v(50000, 10000), 11)).toBe(true);
    expect(evidence.beamPassed('s', v(50000, 30000), 11)).toBe(false);
    expect(evidence.beamEnded('s', v(100000), 20000, 16)).toBe(false);
    expect(evidence.beamEnded('t', v(100000), 20000, 11)).toBe(false);
  });

  it('counts where a torpedo went off, and a launch while the torpedo may fly', () => {
    const evidence = new Evidence();
    evidence.blast('s', 's.1', v(0), 10);
    evidence.launch('s', 10);
    expect(evidence.blasted('s', v(500), 20000, 11)).toBe(true);
    expect(evidence.launched('s', 10 + TORPEDO_LIFETIME + 2)).toBe(true);
    expect(evidence.launched('s', 10 + TORPEDO_LIFETIME + 4)).toBe(false);
    evidence.forget((ship) => ship === 's');
    expect(evidence.blasted('s', v(500), 20000, 11)).toBe(false);
  });

  it('forgets everything of the ships of a browser that left, also of ids no ship of it ever had', () => {
    const evidence = new Evidence();
    const strikes = new Strikes();
    const check = new Plausibility();
    for (const ship of ['p:gone', 'b:gone:7', 'b:gone:123456', 'p:stays']) {
      evidence.beam(ship, v(0), v(1000), 10);
      strikes.add(ship, 'aim', 10);
      check.died(ship, 10);
      check.probe(ship, '1.0', 'torpedoes', 10);
    }
    const gone = (ship: string) => ship === 'p:gone' || ship.startsWith('b:gone:');
    evidence.forget(gone);
    strikes.forget(gone);
    check.forget(gone);
    expect(evidence.beamEnded('b:gone:123456', v(1000), 100, 11)).toBe(false);
    expect(evidence.beamEnded('p:stays', v(1000), 100, 11)).toBe(true);
    expect(strikes.count('b:gone:7', 'aim')).toBe(0);
    expect(strikes.count('p:stays', 'aim')).toBe(1);
    // a forgotten ship starts with a fresh load: the probe's torpedoes went with it
    for (let i = 0; i < ALLOWED; i++) check.torpedo('p:gone', 11);
    expect(check.torpedo('p:gone', 11)).toBe('torpedoes');
    for (let i = 0; i < ALLOWED + TORPEDOES_PER_PROBE; i++) expect(check.torpedo('p:stays', 11)).toBeNull();
  });

  it('is asked of no hit on the battleship by a browser that has only just come: it saw nothing of what went before', () => {
    const evidence = new Evidence();
    const part = v(0, 0, 80000);
    expect(evidence.fleetHit('s', true, 0, part, 1, 20000, true, 11)).toBe(true);
    expect(evidence.fleetHit('s', false, 0, part, 10, 20000, true, 11)).toBe(true);
    // a dead clone fires no laser, whoever asks
    expect(evidence.fleetHit('s', false, 0, part, 1, 20000, true, 11)).toBe(false);
  });

  it("keeps a ship's latest 32 beams, and nothing of a made-up ship once its time is over", () => {
    const evidence = new Evidence();
    for (let i = 0; i <= 32; i++) evidence.beam('s', v(0), v(i * 1000), 10);
    // the 33rd pushed out the first
    expect(evidence.beamEnded('s', v(0), 100, 11)).toBe(false);
    expect(evidence.beamEnded('s', v(1000), 100, 11)).toBe(true);
    expect(evidence.beamEnded('s', v(32_000), 100, 11)).toBe(true);
    const { beams } = evidence as unknown as { beams: Map<string, unknown> };
    for (let i = 0; i < 100; i++) evidence.beam(`b:x:${i}`, v(0), v(1000), 12);
    expect(beams.size).toBe(101);
    evidence.beam('t', v(0), v(1000), 12 + TORPEDO_LIFETIME + 3);
    expect([...beams.keys()]).toEqual(['t']);
  });

  it("counts a torpedo's hit on the battleship after its shooter died, a laser's only from a living one", () => {
    const evidence = new Evidence();
    const part = v(0, 0, 80000);
    evidence.blast('s', 's.1', v(0, 0, 81000), 10);
    evidence.blast('s', 's.2', v(0, 0, 81000), 10);
    evidence.beam('s', v(0), v(0, 0, 80500), 10);
    // each torpedo went off on the part: its hits count, its clone alive or dead
    expect(evidence.fleetHit('s', true, 0, part, 10, 20000, false, 11)).toBe(true);
    expect(evidence.fleetHit('s', false, 0, part, 10, 20000, false, 11)).toBe(true);
    // a beam is fired by a living clone and hits at once
    expect(evidence.fleetHit('s', true, 0, part, 1, 20000, false, 11)).toBe(true);
    expect(evidence.fleetHit('s', false, 0, part, 1, 20000, false, 11)).toBe(false);
    // no blast there, no hits, alive or dead
    expect(evidence.fleetHit('s', false, 1, v(0, 0, -80000), 10, 20000, false, 11)).toBe(false);
    expect(evidence.fleetHit('t', false, 0, part, 10, 20000, false, 11)).toBe(false);
  });

  it("counts a torpedo's blast once on each part it reached, however often its hits are told, and a torpedo's word of where it went off once", () => {
    const evidence = new Evidence();
    evidence.blast('s', 's.1', v(0, 0, 81000), 10);
    // the same torpedo said to have gone off again, elsewhere: nothing new
    evidence.blast('s', 's.1', v(0, 0, -80000), 10.5);
    expect(evidence.fleetHit('s', true, 0, v(0, 0, 80000), 10, 20000, false, 11)).toBe(true);
    expect(evidence.fleetHit('s', true, 1, v(0, 0, 82000), 10, 20000, false, 11)).toBe(true);
    for (let t = 11.1; t < 15; t += 0.1) {
      expect(evidence.fleetHit('s', true, 0, v(0, 0, 80000), 10, 20000, false, t)).toBe(false);
      expect(evidence.fleetHit('s', true, 2, v(0, 0, -80000), 10, 20000, false, t)).toBe(false);
    }
  });

  it("counts an honest nova core's hits on the battleship's parts, as its holder's browser counted them, with the battleship a moment elsewhere here", () => {
    // the holder's browser and this one, the battleship half a second further along here
    const there = new Fleet(7);
    const here = new Fleet(7);
    for (const [fleet, z] of [[there, 0], [here, -FLEET_SPEED * 0.5]] as const) {
      fleet.arrivesAt = 0;
      fleet.position.set(0, 0, z);
      fleet.root.updateMatrixWorld();
    }
    const battery = there.zones.findIndex((zone) => zone.kind === 'battery');
    const drive = there.zones.findIndex((zone) => zone.kind === 'drive');
    const evidence = new Evidence();
    // set off 300 m above the first battery
    const core = there.zoneAt(battery).add(v(0, 6000, 0));
    evidence.nova('s', core, 10);
    const hits = there.novaHits(core);
    expect(hits.length).toBeGreaterThan(0);
    for (const { zone, count } of hits) expect(evidence.fleetHit('s', true, zone, here.zoneAt(zone), count, AIM_SLACK, false, 11, (d) => here.novaHit(zone, d))).toBe(true);
    // each part once: the same hits told again find the core used up
    for (const { zone, count } of hits) expect(evidence.fleetHit('s', true, zone, here.zoneAt(zone), count, AIM_SLACK, false, 11.5, (d) => here.novaHit(zone, d))).toBe(false);
    // all the hits a part takes from afar, another ship's word, an old core: no
    expect(there.zoneAt(drive).distanceTo(core)).toBeGreaterThan(NOVA_RADIUS);
    expect(evidence.fleetHit('s', true, drive, here.zoneAt(drive), here.hitsOf(drive), AIM_SLACK, false, 11, (d) => here.novaHit(drive, d))).toBe(false);
    evidence.nova('s', core, 12);
    expect(evidence.fleetHit('t', true, battery, here.zoneAt(battery), hits[0].count, AIM_SLACK, false, 11, (d) => here.novaHit(battery, d))).toBe(false);
    expect(evidence.fleetHit('s', true, battery, here.zoneAt(battery), 10, AIM_SLACK, false, 30, (d) => here.novaHit(battery, d))).toBe(false);
  });

  it('takes a hit on the own ship from a beam that starts near its shooter and passes near the ship', () => {
    const ahead = v(1, 0, 0);
    expect(beamShare(v(0), ahead, v(10000), v(50000, 5000))).toBeLessThan(1);
    // from 2 km beside its shooter, or past the ship by 2 km, or from behind the ship
    expect(beamShare(v(0, 40000), ahead, v(0), v(50000, 40000))).toBeGreaterThan(1);
    expect(beamShare(v(0), ahead, v(0), v(50000, 40000))).toBeGreaterThan(1);
    expect(beamShare(v(0), ahead, v(0), v(-50000))).toBeGreaterThan(1);
  });

  it('takes a beam that ended on the hull it hit, whichever side that ship is on, as the hit and the kill it made', () => {
    // the beam ends at the first hull on its line (friendly fire): 17 m short of the ship's center
    const ship = v(50000, 300);
    const end = v(50000 - 340);
    const ahead = v(1, 0, 0);
    expect(beamShare(v(0), ahead, v(0), ship)).toBeLessThan(1);
    const evidence = new Evidence();
    evidence.beam('s', v(0), end, 10);
    expect(evidence.beamPassed('s', ship, 11)).toBe(true);
    // a ship beyond the beam's end and its slack for lag it did not hit
    expect(evidence.beamPassed('s', v(50000 + AIM_SLACK + 6000), 11)).toBe(false);
  });

  it("takes a torpedo or probe on a ship's hook only within the hook's reach, give or take lag", () => {
    // a probe 1 km off, the hook's reach, or 750 m beyond it for lag: fine; 2.5 km off, out of reach
    expect(hookShare(v(0), v(HOOK_RANGE))).toBeLessThan(1);
    expect(hookShare(v(0), v(HOOK_RANGE + 15000))).toBeLessThan(1);
    expect(hookShare(v(0), v(HOOK_RANGE * 2.5))).toBeGreaterThan(1);
  });
});

describe('accusations', () => {
  const all = () => true;

  it('forget what was said in the last round, so single false reports never add up over rounds', () => {
    const accusations = new Accusations();
    expect(accusations.add('c', 'a', all, 3)).toBe(false);
    accusations.newRound();
    expect(accusations.add('c', 'b', all, 3)).toBe(false);
    expect(accusations.add('c', 'a', all, 3)).toBe(true);
  });

  it('name a cheater once two Hosts who fly say so, never on its own word', () => {
    const accusations = new Accusations();
    expect(accusations.add('c', 'c', all, 3)).toBe(false);
    expect(accusations.add('c', 'a', all, 3)).toBe(false);
    expect(accusations.add('c', 'a', all, 3)).toBe(false);
    expect(accusations.add('c', 'b', all, 3)).toBe(true);
    expect(accusations.add('c', 'd', all, 3)).toBe(false);
    accusations.forget('b');
    expect(accusations.add('c', 'e', all, 3)).toBe(false);
  });

  it('take a majority of the others in a fuller round, so two tabs cannot vote a Host out', () => {
    expect(accusersNeeded(3)).toBe(2);
    expect(accusersNeeded(5)).toBe(3);
    expect(accusersNeeded(8)).toBe(4);
    const accusations = new Accusations();
    expect(accusations.add('v', 'x1', all, 6)).toBe(false);
    expect(accusations.add('v', 'x2', all, 6)).toBe(false);
    expect(accusations.add('v', 'h', all, 6)).toBe(true);
  });

  it('give watching Hosts no vote: a cheater coming in to watch with many tabs cannot take the majority', () => {
    const accusations = new Accusations();
    // three pilots fly; the accused is one of them, four tabs of a cheater only watch
    const flies = (peer: string) => peer.startsWith('p');
    for (const tab of ['w1', 'w2', 'w3', 'w4']) expect(accusations.add('h', tab, flies, 3)).toBe(false);
    expect(accusations.add('h', 'p1', flies, 3)).toBe(false);
    expect(accusations.add('h', 'p2', flies, 3)).toBe(true);
  });

  it('count an accuser only while it still has a vote, held again at every count', () => {
    // five live Hosts; three peers accuse while they send, each falling silent after it accused
    const silent = new Set<string>();
    const votes = (peer: string) => !silent.has(peer);
    const accusations = new Accusations();
    for (const sybil of ['x1', 'x2', 'x3']) {
      expect(accusations.add('h', sybil, votes, 5)).toBe(false);
      silent.add(sybil);
    }
    // a silent peer's word counts for nothing at all
    expect(accusations.add('h', 'x1', votes, 5)).toBe(false);
    // the honest majority still names a real cheater
    expect(accusations.add('c', 'p1', votes, 5)).toBe(false);
    expect(accusations.add('c', 'p2', votes, 5)).toBe(false);
    expect(accusations.add('c', 'p3', votes, 5)).toBe(true);
  });
});

describe('a strike of the Satellite Junkyard’s junk another browser tells of', () => {
  const builds = debrisSet().near.map((template) => template.userData.junk as JunkBuild);
  /** Units per meter. */
  const M = 20;
  const at = new THREE.Vector3(1000, 0, 0);

  it('is taken from an honest ship at any speed it reaches, on a sheet or a core, late as a slow link brings it', () => {
    let worst = 0;
    for (const build of builds) {
      for (const scale of [1, 2, 3]) {
        // up to the speed limit and an overdrive's shove on top, into a piece crossing at its fastest
        for (const closing of [50, 250, (MAX_SPEED + OVERDRIVE_PUSH) / M + 25]) {
          for (const local of [new THREE.Vector3(99999, 0, 0), new THREE.Vector3(0, 0, 0)]) {
            const ship = { position: at.clone(), velocity: new THREE.Vector3(closing * M, 0, 0), mass: MASS.ship };
            const piece = { position: at.clone(), velocity: new THREE.Vector3(), mass: junkMass(build, scale) };
            if (!strikeJunk(build, local, ship, piece, new THREE.Vector3(-1, 0, 0), false)) continue;
            // a second late, the ship as this browser has it half a kilometer off
            worst = Math.max(worst, strikeShare(at, at, piece.velocity.length(), share(piece.mass, MASS.ship), 10000, -1));
          }
        }
      }
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(1);
  });

  it('is refused for a piece flung faster than a ship could, struck far from the ship, pushed off, or dated long ago', () => {
    const most = share(junkMass(builds[0], 1), MASS.ship);
    const honest = 300 * M * 1.3 * most;
    expect(strikeShare(at, at, honest, most, 0, 0)).toBeLessThanOrEqual(1);
    expect(strikeShare(at, at, honest * 3, most, 0, 0)).toBeGreaterThan(1);
    expect(strikeShare(at, at, honest, most, AIM_SLACK * 2, 0)).toBeGreaterThan(1);
    expect(strikeShare(at, at.clone().add(new THREE.Vector3(3000, 0, 0)), honest, most, 0, 0)).toBeGreaterThan(1);
    expect(strikeShare(at, at, honest, most, 0, 10)).toBeGreaterThan(1);
  });
});
