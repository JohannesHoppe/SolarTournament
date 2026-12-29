import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import type { DrillActors } from '../campaign/drillhost';
import { IDLE } from '../input/input';
import type { Ship } from '../ship/ship';
import { memoryStorage } from '../test/storage';
import { callLog, recordingCabin, shipFor, testField, type Writable } from '../test/round';
import { arenaById, DEFAULT_ARENA } from '../world/arenas';
import type { Asteroid } from '../world/asteroids';
import { SCHOOL_DONE_KEY } from './hangar';
import type { Probe } from './items';
import { SCHOOL_STEP_KEY, schoolStepsFrom, type SchoolContext } from './school';
import { AGONY_GLITCH, FEEL_GLITCH, FEEL_SECONDS, PELT_WEIGHT, SCHOOL_LINE_MIN, SCHOOL_LINE_MOVE, STATIC_GLITCH, STATIC_SECONDS, Teacher, type TeachWorld } from './teacher';
import { DRILL_TORPEDOES } from './torpedoes';

afterEach(() => vi.unstubAllGlobals());

const field = testField();


/** A drill as the flight school runs it: what its step returns, and the step it moves on to. */
function fakeSchool() {
  const school = {
    arena: null as string | null,
    stepIndex: 0,
    course: 'basic' as 'basic' | null,
    finished: false,
    caller: null,
    track: null,
    waypoint: null as THREE.Vector3 | null,
    next: 0,
    seen: null as SchoolContext | null,
    waiting: false,
    skipped: 0,
    offer: false,
    accepted: 0,
    accept() {
      if (!school.offer) return false;
      school.offer = false;
      school.accepted++;
      return true;
    },
    skip() {
      school.skipped++;
      const waiting = school.waiting;
      school.waiting = false;
      return waiting;
    },
    update(context: SchoolContext) {
      school.seen = context;
      school.stepIndex = school.next;
      return school.waypoint;
    },
  };
  return school;
}

/** A round with the own clone `me` at the origin, the flight school `school` running; every part's, cue's and port's call kept in order. */
function round() {
  const me = shipFor('me', 'human', true);
  const { calls, log, named } = callLog();
  const school = fakeSchool();
  const probes: Probe[] = [];
  const world: Writable<TeachWorld> = {
    time: 12,
    me,
    school: school as unknown as TeachWorld['school'],
    venue: DEFAULT_ARENA,
    mission: null,
    field,
    autopilot: false,
    cockpit: true,
    brakePhase: 'brake',
    tethers: new Map(),
    stage: null,
    campaign: { gullet: true, habits: { shots: 0, hits: 0, crashes: 0, flips: 0, seconds: 0 } } as unknown as TeachWorld['campaign'],
    torpedoes: { list: [] },
    probes: {
      list: probes,
      drop: (id, deaths, kinds, position) => void probes.push({ id: `${id}.${deaths}`, kind: kinds[0], position: position.clone(), until: 0 } as unknown as Probe),
      park: (probe, position) => void probe.position.copy(position),
    },
    wrecks: { clear: log('clearWreckage') },
  };
  const owned = { coursesDone: new Set<'basic'>(), keep: log('keep') };
  const combat = { rigBeams: 3, applyLaserHit: log('laserHit') };
  const charges = { carried: 2, arm: log('arm') };
  const voice = { speaking: true, stop: log('stop') };
  const board = { gulletLeft: true, showGullet: log('showGullet'), talkOver: true, showTalk: log('showTalk'), showCaller: log('showCaller') };
  const run = { finished: false, fine: log('fine'), owe: log('owe'), shakedown: log('shakedown'),visitGullet: log('visitGullet'), goldTime: log('goldTime'), ease: log('ease'), choose: log('choose'), reached: log('reached'), endPit: log('endPit'), finish: () => run.finished, watch: log('watch'), dim: log('dim') };
  const helm = { dodges: 4, toggleAutopilot: log('toggleAutopilot') };
  const warnings = { impactAhead: true, orbitState: null };
  const cabin = recordingCabin();
  const teacher = new Teacher(
    world,
    {
      run,
      helm,
      warnings,
      actors: {} as DrillActors,
      weapons: { torpedoesDown: 5, torpedoesHit: 6, drillTorpedo: log('drillTorpedo') },
      race: { coilPush: log('coilPush') },
      finds: { seek: log('seek') },
      owned: owned as unknown as ConstructorParameters<typeof Teacher>[1]['owned'],
      charges: charges as unknown as ConstructorParameters<typeof Teacher>[1]['charges'],
      mining: { claims: () => [] },
      alarms: { raise: log('alarm') },
      combat,
      voice,
      input: { device: 'gamepad', selfDestructing: true },
      board,
    },
    cabin,
    {
      glitch: log('glitch'),
      crackle: log('crackle'),
      loseLink: log('loseLink'),
      enterArena: log('enterArena'),
      respawn: log('respawn'),
      schoolPlate: log('schoolPlate'),
      stage: log('stage'),
    blast: log('blast'),
      announce: log('announce'),
      countdown: log('countdown'),
      perfectStart: log('perfectStart'),
      stall: log('stall'),
    },
  );
  return { me, world, school, owned, run, cabin, teacher, calls, named, probes };
}

describe('the flight school as the round runs it', () => {
  it('fills the drill’s context each step: the Host’s hands, the brake, the hook, the flight computer and the clock', () => {
    const r = round();
    const controls = { ...IDLE, fire: true };
    const rock = { id: 'rock' } as unknown as Asteroid;
    const target = shipFor('bot1');
    r.world.tethers = new Map([[r.me, { anchor: { ship: target, rock } as never, flying: 0 }]]);
    r.teacher.teach(0.1, controls);
    const ctx = r.school.seen!;
    expect(ctx).toBe(r.teacher.context);
    expect(ctx).toMatchObject({ controls, braking: true, hooked: true, hookedShip: target, hookedRock: rock, autopilot: false, cockpit: true, impactAhead: true, device: 'gamepad', now: 12, dt: 0.1, orbit: null });
    // a harpoon still flying holds nothing
    r.world.tethers = new Map([[r.me, { anchor: { ship: null } as never, flying: 1 }]]);
    r.world.brakePhase = 'return';
    r.teacher.teach(0.1, IDLE);
    expect(ctx).toMatchObject({ braking: false, hooked: false, hookedShip: null, hookedRock: null });
    r.world.tethers = new Map([[r.me, { anchor: {} as never, flying: 0 }]]);
    r.teacher.teach(0.1, IDLE);
    expect(ctx).toMatchObject({ hooked: true, hookedShip: null, hookedRock: null });
    // built once; forgotten with its course
    expect(r.school.seen).toBe(ctx);
    r.teacher.forget();
    r.teacher.teach(0.1, IDLE);
    expect(r.school.seen).not.toBe(ctx);
  });

  it('skips what is being said: the lines waiting dropped and the voice stopped; whether anything was said or waiting', () => {
    const r = round();
    const stopped = () => r.calls.filter((call) => call[0] === 'stop').length;
    // the voice speaks (see round): something to skip
    expect(r.teacher.skip()).toBe(true);
    expect(r.school.skipped).toBe(1);
    expect(stopped()).toBe(1);
    // silent, but a line waiting to be said
    (r.teacher as unknown as { parts: { voice: { speaking: boolean } } }).parts.voice.speaking = false;
    r.school.waiting = true;
    expect(r.teacher.skip()).toBe(true);
    // nothing said, nothing waiting: nothing skipped
    expect(r.teacher.skip()).toBe(false);
    // nothing said, an easing offered: the key takes it, and only once
    r.school.offer = true;
    expect(r.teacher.skip()).toBe(true);
    expect(r.school.accepted).toBe(1);
    expect(r.teacher.skip()).toBe(false);
    // a line said while it is offered: the key skips the line first
    r.school.offer = true;
    r.school.waiting = true;
    expect(r.teacher.skip()).toBe(true);
    expect(r.school.accepted).toBe(1);
    // a gamepad's A fires too: it takes no easing, the D-pad left does, whatever is being said
    r.school.waiting = false;
    r.school.offer = true;
    expect(r.teacher.skip(false)).toBe(false);
    expect(r.school.accepted).toBe(1);
    expect(r.teacher.ease()).toBe(true);
    expect(r.school.accepted).toBe(2);
    expect(r.teacher.ease()).toBe(false);
    // no school: nothing to skip
    r.world.school = null;
    expect(r.teacher.ease()).toBe(false);
    expect(r.teacher.skip()).toBe(false);
  });

  it('prints the clone in the drill’s own arena, and back home after it', () => {
    const r = round();
    r.school.arena = 'hole';
    r.teacher.teach(0.1, IDLE);
    expect(r.named('enterArena')).toEqual([['enterArena', arenaById('hole')]]);
    expect(r.named('respawn')).toEqual([['respawn', r.me]]);
    // a dead clone is printed by its own wait
    r.me.alive = false;
    r.school.arena = null;
    r.world.venue = arenaById('hole')!;
    r.teacher.teach(0.1, IDLE);
    expect(r.named('enterArena')[1]).toEqual(['enterArena', DEFAULT_ARENA]);
    expect(r.named('respawn')).toHaveLength(1);
  });

  it('ends a night in the Pit with its clone', () => {
    const r = round();
    r.world.mission = { pit: true };
    r.teacher.teach(0.1, IDLE);
    expect(r.named('endPit')).toEqual([]);
    r.me.alive = false;
    r.teacher.teach(0.1, IDLE);
    expect(r.named('endPit')).toHaveLength(1);
    expect(r.school.seen!.now).toBe(12);
    expect(r.named('seek')).toHaveLength(1);
  });

  it('keeps a course’s step reached in the browser, a mission’s in the campaign, with a beep', () => {
    const kept = memoryStorage();
    const r = round();
    r.school.next = 3;
    r.teacher.teach(0.1, IDLE);
    expect(schoolStepsFrom(kept.get(SCHOOL_STEP_KEY)!)).toEqual({ basic: 3 });
    expect(r.cabin.calls).toEqual([['beep', 880, 0.1, 0.15, undefined]]);
    r.teacher.teach(0.1, IDLE);
    expect(r.cabin.calls).toHaveLength(1);
    r.school.course = null;
    r.school.next = 4;
    r.teacher.teach(0.1, IDLE);
    expect(r.named('reached')).toEqual([['reached', 4]]);
  });

  it('a mission’s drills done go on as the campaign says; a course done is kept and its plate opened', () => {
    const kept = memoryStorage();
    const r = round();
    r.school.finished = true;
    r.run.finished = true;
    r.teacher.teach(0.1, IDLE);
    expect(r.named('keep')).toEqual([]);
    r.run.finished = false;
    r.teacher.mark = new THREE.Vector3();
    r.teacher.teach(0.1, IDLE);
    expect([...r.owned.coursesDone]).toEqual(['basic']);
    expect(r.named('keep')).toEqual([['keep', SCHOOL_DONE_KEY]]);
    expect(schoolStepsFrom(kept.get(SCHOOL_STEP_KEY)!)).toEqual({});
    expect(r.named('schoolPlate')).toHaveLength(1);
    expect(r.teacher.mark).toBe(null);
    expect(r.named('seek')).toEqual([]);
    // a mission's drills done without the campaign going on: nothing more of the school
    r.school.course = null;
    r.teacher.teach(0.1, IDLE);
    expect(r.named('seek')).toHaveLength(1);
  });

  it('leaves the marker and its line for the HUD: the drill’s racing line, else a line laid from the pilot, anew once the marker moved', () => {
    const r = round();
    r.teacher.teach(0.1, IDLE);
    expect(r.teacher.mark).toBe(null);
    expect(r.teacher.track).toBe(null);
    expect(r.named('showCaller')).toEqual([['showCaller', null]]);
    // near: no line
    r.school.waypoint = new THREE.Vector3(0, 0, -SCHOOL_LINE_MIN / 2);
    r.teacher.teach(0.1, IDLE);
    expect(r.teacher.mark).toBe(r.school.waypoint);
    expect(r.teacher.track).toBe(null);
    const far = (r.school.waypoint = new THREE.Vector3(0, 0, -SCHOOL_LINE_MIN * 3));
    r.teacher.teach(0.1, IDLE);
    const line = r.teacher.track!;
    expect(line.next).toBe(0);
    r.school.waypoint = far.clone().setX(SCHOOL_LINE_MOVE / 2);
    r.teacher.teach(0.1, IDLE);
    expect(r.teacher.track).toBe(line);
    r.school.waypoint = far.clone().setX(SCHOOL_LINE_MOVE * 2);
    r.teacher.teach(0.1, IDLE);
    expect(r.teacher.track).not.toBe(line);
    // a ring course's own line
    const rings = { line: line.line, next: 2 };
    (r.school as { track: unknown }).track = rings;
    r.teacher.teach(0.1, IDLE);
    expect(r.teacher.track).toBe(rings);
    // no marker: the line is dropped, laid anew for the next
    (r.school as { track: unknown }).track = null;
    r.school.waypoint = null;
    r.teacher.teach(0.1, IDLE);
    r.school.waypoint = far;
    r.teacher.teach(0.1, IDLE);
    expect(r.teacher.track).not.toBe(line);
    r.teacher.clear();
    expect([r.teacher.mark, r.teacher.track]).toEqual([null, null]);
  });

  it('calls the drill’s caller in as a hologram, never in person nor for a dead clone', () => {
    const r = round();
    (r.school as { caller: unknown }).caller = 'rask';
    r.teacher.teach(0.1, IDLE);
    r.world.stage = {};
    r.teacher.teach(0.1, IDLE);
    r.world.stage = null;
    r.me.alive = false;
    r.teacher.teach(0.1, IDLE);
    expect(r.named('showCaller').map((call) => call[1])).toEqual(['rask', null, null]);
  });

  it('counts the rock the own clone’s charges broke, and where', () => {
    const r = round();
    r.teacher.broke({ id: 'r7', radius: 300, object: { position: new THREE.Vector3(1, 2, 3) } } as unknown as Asteroid);
    r.teacher.teach(0.1, IDLE);
    const ctx = r.school.seen!;
    expect([ctx.rocksBroken, ctx.brokenId, ctx.brokenReach, ctx.brokenAt.toArray()]).toEqual([1, 'r7', 300, [1, 2, 3]]);
  });
});

describe('the drill’s context', () => {
  /** The context of a round's school, after one step. */
  function context() {
    const r = round();
    r.teacher.teach(0.1, IDLE);
    return { ...r, ctx: r.school.seen! };
  }

  it('reads the round as it is now', () => {
    const { ctx, me, world } = context();
    expect([ctx.me, ctx.chargesLeft, ctx.field, ctx.speaking, ctx.selfDestructing, ctx.gulletLeft, ctx.gulletRegular, ctx.rigBeams, ctx.torpedoesDown, ctx.torpedoesHit, ctx.dodges, ctx.torpedoes, ctx.incoming, ctx.tracked]).toEqual([me, 2, field, true, true, true, true, 3, 5, 6, 4, 0, null, false]);
    const torpedo = { position: new THREE.Vector3(1, 0, 0), target: me };
    world.torpedoes = { list: [torpedo] } as unknown as TeachWorld['torpedoes'];
    expect([ctx.torpedoes, ctx.incoming, ctx.tracked]).toEqual([1, torpedo.position, true]);
    expect(ctx.spare).toEqual(expect.any(Object));
    expect(ctx.claims()).toEqual([]);
  });

  it('hands the drill’s wishes on to the round’s parts', () => {
    const { ctx, named, me } = context();
    ctx.mining(3);
    ctx.clearWreckage();
    ctx.fine(10);
    ctx.owe(20);
    ctx.alarm({ id: 'x' } as never);
    ctx.stage('office');
    const bore = new THREE.Vector3(1, 2, 3);
    ctx.blast(bore);
    expect(named('blast')).toEqual([['blast', bore]]);
    ctx.gulletPlate(true);
    ctx.talk('quill');
    expect(ctx.talkOver).toBe(true);
    ctx.visitGullet();
    const through = new THREE.Vector3(0, 0, 1);
    ctx.boost(through);
    ctx.torpedoAt(me);
    ctx.announce('line');
    ctx.goldTime();
    ctx.ease();
    ctx.choose('spared' as never);
    ctx.countdown('3', false);
    ctx.perfectStart();
    ctx.stall();
    expect(named('arm')).toEqual([['arm', 3]]);
    expect(named('clearWreckage')).toHaveLength(1);
    expect([named('fine'), named('owe')]).toEqual([[['fine', 10]], [['owe', 20]]]);
    expect(named('alarm')).toHaveLength(1);
    expect(named('stage')).toEqual([['stage', 'office']]);
    expect(named('showGullet')).toEqual([['showGullet', true]]);
    expect(named('showTalk')).toEqual([['showTalk', 'quill']]);
    expect(named('visitGullet')).toHaveLength(1);
    expect(named('coilPush')).toEqual([['coilPush', me, through]]);
    expect(named('drillTorpedo')).toEqual([['drillTorpedo', me]]);
    expect(named('announce')).toEqual([['announce', 'line']]);
    expect(named('goldTime')).toHaveLength(1);
    expect(named('ease')).toHaveLength(1);
    expect(named('choose')).toEqual([['choose', 'spared']]);
    expect(named('countdown')).toEqual([['countdown', '3', false]]);
    expect(named('perfectStart')).toEqual([['perfectStart', me]]);
    expect(named('stall')).toEqual([['stall', me]]);
  });

  it('switches the autopilot only to what the drill asks, readies the overdrive and arms the clone', () => {
    const { ctx, named, me, world } = context();
    ctx.setAutopilot(false);
    expect(named('toggleAutopilot')).toEqual([]);
    ctx.setAutopilot(true);
    expect(named('toggleAutopilot')).toHaveLength(1);
    me.overdriveReadyAt = 99;
    ctx.readyOverdrive();
    expect(me.overdriveReadyAt).toBe(0);
    ctx.arm('torpedo');
    expect(me.torpedoes).toBeGreaterThanOrEqual(DRILL_TORPEDOES);
    ctx.arm('nova');
    expect(me.nova).toBe(true);
    world.me = null;
    ctx.readyOverdrive();
  });

  it('streams what the clone lives through into the Host: the voice, the link’s picture, its sound', () => {
    const { ctx, named, cabin, calls } = context();
    cabin.calls.length = 0;
    expect(ctx.say(['a'])).toBe(true);
    expect(cabin.calls).toEqual([['say', ['a'], 'lesson']]);
    calls.length = 0;
    ctx.crash();
    expect(calls).toEqual([
      ['stop'],
      ['glitch', 1, 2.2],
      ['crackle', 1],
    ]);
    ctx.linkLost(4);
    expect(named('loseLink')).toEqual([['loseLink', 4, false]]);
    expect(named('stop')).toHaveLength(2);
    ctx.linkStatic(0);
    ctx.linkStatic(2);
    ctx.agony(3);
    ctx.feel();
    expect(named('glitch').slice(1)).toEqual([
      ['glitch', STATIC_GLITCH, STATIC_SECONDS],
      ['glitch', AGONY_GLITCH, 3],
      ['glitch', FEEL_GLITCH, FEEL_SECONDS],
    ]);
    expect(cabin.calls.slice(1)).toEqual([
      ['beep', 660, 0.12, 0.2, undefined],
      ['beep', 330, 0.3, 0.2, 0.14],
      ['linkHit', 1, 3],
      ['beep', 70, 3, 0.3, undefined],
      ['beep', 90, 0.18, 0.25, undefined],
    ]);
  });

  it('pelts a hull with grit as hard as a comet’s shower, only one alive', () => {
    const { ctx, named, me } = context();
    const at = new THREE.Vector3();
    const direction = new THREE.Vector3(0, 0, -1);
    ctx.pelt(at, direction);
    const other = shipFor('bot1') as Ship;
    ctx.pelt(at, direction, other);
    other.alive = false;
    ctx.pelt(at, direction, other);
    expect(named('laserHit')).toEqual([
      ['laserHit', me, at, direction, null, undefined, 'shower', PELT_WEIGHT],
      ['laserHit', other, at, direction, null, undefined, 'shower', PELT_WEIGHT],
    ]);
  });

  it('sets out a probe of its own that waits where it is put', () => {
    const { ctx, probes } = context();
    const at = new THREE.Vector3(5, 6, 7);
    const position = ctx.spawnProbe(at, 'nova');
    expect(probes).toHaveLength(1);
    expect(probes[0]).toMatchObject({ id: 'school.12000', kind: 'nova', until: Infinity });
    expect(position.toArray()).toEqual([5, 6, 7]);
  });
});
