import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../test/storage';
import { coursesFrom, DRILL, EASE_AFTER, FlightSchool, judge, keepSchoolSteps, ringCourse, SCHOOL_COURSES, SCHOOL_STEP_KEY, schoolSteps, schoolStepsFrom, schoolStepsText } from './school';
import { ARENA_LIMIT } from '../world/arena';
import { CAMPAIGN, SCHOOL } from '../music/lines';

describe('judging a drill', () => {
  // what the judge reads of the flight school's context and the attempt, nothing more
  const judged = (drill: (typeof DRILL)[keyof typeof DRILL], ctx: object, attempt: object) => judge(drill as never, ctx as never, attempt as never, null as never);

  it('counts a hit with the last torpedo as done, not as a failure', () => {
    const lastHit = { torpedoesHit: 1, torpedoes: 0, me: { torpedoes: 0 } };
    expect(judged(DRILL.torpedo, lastHit, { count: 0 })).toBe(true);
    // both gone without a hit: once more
    expect(judged(DRILL.torpedo, { ...lastHit, torpedoesHit: 0 }, { count: 0 })).toBeTypeOf('string');
  });

  it('asks the bot that shoots back gone, its drive hit at least once, and says why when it was not', () => {
    const me = { overheated: false, kills: 0 };
    expect(judged(DRILL.bursts, { bot: { alive: false, drive: 0.8 }, me }, { count: 0 })).toBe(true);
    expect(judged(DRILL.bursts, { bot: { alive: false, drive: 0.8 }, me: { ...me, kills: 1 } }, { count: 0 })).toBe(true);
    // a hit alone is not the kill
    expect(judged(DRILL.bursts, { bot: { alive: true, drive: 0.8 }, me }, { count: 0 })).toBeNull();
    // gone with its drive whole, even by the pilot's kill: once more, and why
    expect(judged(DRILL.bursts, { bot: { alive: false, drive: 1 }, me }, { count: 0 })).toBe(SCHOOL.burstsNoDrive);
    expect(judged(DRILL.bursts, { bot: { alive: false, drive: 1 }, me: { ...me, kills: 1 } }, { count: 0 })).toBe(SCHOOL.burstsNoDrive);
    expect(judged(DRILL.bursts, { bot: { alive: true, drive: 1 }, me }, { count: 0 })).toBeNull();
    // an overheated laser only locks: the attempt goes on
    expect(judged(DRILL.bursts, { bot: { alive: true, drive: 1 }, me: { ...me, overheated: true } }, { count: 0 })).toBeNull();
  });

  it('counts a sparring bot crashed with the drive the pilot shot up, not one crashed on its own', () => {
    const me = { overheated: false, kills: 0 };
    for (const drill of [DRILL.chase, DRILL.evade, DRILL.duel]) {
      expect(judged(drill, { bot: { alive: false, drive: 0.6 }, me }, { count: 0 })).toBe(true);
      expect(judged(drill, { bot: { alive: false, drive: 1 }, me }, { count: 0 })).toBeTypeOf('string');
    }
  });

  it('teaches dodging before the bots, and firing in bursts only at one the pilot has learned to get behind', () => {
    const order = ['dodge', 'chase', 'evade', 'bursts', 'duel'].map((name) => FlightSchool.reached('gladiator', name as never));
    expect(order).toEqual([...order].sort((a, b) => Number(a) - Number(b)));
  });

  it('teaches free drift in basic training, before the brake and the curve, and the autopilot only last', () => {
    const order = ['drift', 'lookBack', 'brake', 'flipBurn', 'curve', 'autopilot'].map((name) => FlightSchool.reached('basic', name as never));
    expect(order).toEqual([...order].sort((a, b) => Number(a) - Number(b)));
  });

  it('names the drive where a bot has to be shot from behind', () => {
    expect(DRILL.bursts.line).toMatch(/drive/);
    expect(DRILL.chase.line).toMatch(/drive/);
  });

  it('counts a turn drill done for a pilot who burns to the marker, however the nose points there', () => {
    const marker = new THREE.Vector3(0, 0, -3000);
    const at = (position: THREE.Vector3) => ({ dt: 0.016, me: { flight: { position, noseAngleTo: () => Math.PI / 2 } } });
    expect(judged(DRILL.turn, at(new THREE.Vector3(0, 0, -2600)), { points: [marker], held: 0 })).toBe(true);
    // short of it, with the nose off it: not yet
    expect(judged(DRILL.turn, at(new THREE.Vector3(0, 0, -1000)), { points: [marker], held: 0 })).toBeNull();
  });

  it('counts the fine aim drill done for a pilot who burns to its marker too', () => {
    const marker = new THREE.Vector3(0, 0, -8000);
    const at = (z: number) => ({ dt: 0.016, device: 'keyboard', me: { flight: { position: new THREE.Vector3(0, 0, z), noseAngleTo: () => Math.PI / 2 } } });
    expect(judged(DRILL.fineAim, at(-7500), { points: [marker], held: 0 })).toBe(true);
    expect(judged(DRILL.fineAim, at(-3000), { points: [marker], held: 0 })).toBeNull();
  });

  describe('hiding from a torpedo behind a rock', () => {
    // the drone's torpedo already flies (lit); the Host started with full hull, nothing shot down yet
    const attempt = () => ({ points: [new THREE.Vector3(), new THREE.Vector3()], lit: true, reach: 100, count: 0 });
    const at = (torpedoes: number, tracked: boolean, hull = 100, torpedoesDown = 0) => ({ torpedoes, tracked, torpedoesDown, me: { hull } });

    it('passes once the torpedo loses its lock, or breaks on the rock', () => {
      expect(judged(DRILL.torpedoCover, at(1, false), attempt())).toBe(true);
      expect(judged(DRILL.torpedoCover, at(0, false), attempt())).toBe(true);
      expect(judged(DRILL.torpedoCover, at(1, true), attempt())).toBeNull();
    });

    it('starts over when the torpedo hits the hull or is shot down', () => {
      expect(judged(DRILL.torpedoCover, at(0, false, 40), attempt())).toBe(SCHOOL.torpedoCoverHit);
      expect(judged(DRILL.torpedoCover, at(0, false, 100, 1), attempt())).toBe(SCHOOL.hideInstead);
    });
  });

  it('says a torpedo got past when it is gone without a hit, and that it hit when it hit', () => {
    const attempt = { lit: true, reach: 100, count: 0 };
    expect(judged(DRILL.torpedoDown, { torpedoes: 0, torpedoesDown: 0, me: { hull: 100 } }, attempt)).toBe(SCHOOL.torpedoPast);
    expect(judged(DRILL.torpedoDown, { torpedoes: 0, torpedoesDown: 0, me: { hull: 40 } }, attempt)).toBe(SCHOOL.torpedoHit);
  });

  it('starts the flip and burn over the moment the S brake is pressed, not once the ship is at rest', () => {
    const moving = { braking: true, me: { flight: { velocity: new THREE.Vector3(0, 0, -1500) } } };
    expect(judged(DRILL.flipBurn, moving, { forward: new THREE.Vector3(0, 0, -1), usedBrake: false, brakeLetGo: true })).toBe(SCHOOL.byHand);
  });

  it('does not count a flip and burn whose first frame of the S brake already took the speed down', () => {
    const slow = { braking: true, me: { flight: { velocity: new THREE.Vector3(0, 0, -50) } } };
    const attempt = () => ({ forward: new THREE.Vector3(0, 0, -1), usedBrake: false, brakeLetGo: true });
    expect(judged(DRILL.flipBurn, slow, attempt())).toBe(SCHOOL.byHand);
    // the same speed without the brake is the drill done
    expect(judged(DRILL.flipBurn, { ...slow, braking: false }, attempt())).toBe(true);
  });

  it('fails the start drill for a drive first lit after the window, however soon the drill would count it', () => {
    const lit = { controls: { thrust: 1 }, countdown: () => {}, stall: () => {}, perfectStart: () => {}, me: {} };
    const late = { seconds: 3.5, lit: false, litAt: -Infinity, count: 0, early: false };
    expect(judged(DRILL.start, lit, late)).toBe(SCHOOL.tooLate);
    const inTime = { seconds: 3.1, lit: false, litAt: -Infinity, count: 0, early: false };
    expect(judged(DRILL.start, lit, inTime)).toBe(true);
  });

  describe('the nova drill', () => {
    const ctx = (nova: boolean, alive: boolean) => ({ me: { nova }, drone: { alive } });
    it('starts over when the core is spent and the drone lives', () => {
      expect(judged(DRILL.nova, ctx(false, true), {})).toBe(SCHOOL.again);
      expect(judged(DRILL.nova, ctx(true, true), {})).toBeNull();
    });
    it('counts the drone gone with the core', () => {
      expect(judged(DRILL.nova, ctx(false, false), {})).toBe(true);
    });
  });

  it('lays a course straight ahead, not tilted, where every tilt leaves the arena', () => {
    const position = new THREE.Vector3(0, 0, ARENA_LIMIT * 0.5);
    const orientation = new THREE.Quaternion();
    const course = [[0, 0, -ARENA_LIMIT * 3]] as const;
    const field = { overlap: () => ({}) } as never;
    const without = ringCourse(position, orientation, course);
    const stuck = ringCourse(position, orientation, course, field);
    expect(stuck[0].distanceTo(without[0])).toBeLessThan(1e-6);
  });

  describe('progress kept by the name of a drill the course no longer has', () => {
    it('goes on where the drill went on', () => {
      expect(FlightSchool.reached('tactician', 'bursts')).toBe(FlightSchool.reached('tactician', 'slideShot'));
      expect(FlightSchool.reached('tactician', 'comet')).toBe(FlightSchool.reached('tactician', 'orbit'));
      expect(FlightSchool.reached('tactician', 'orbit')).toBeTypeOf('number');
      expect(FlightSchool.reached('tactician', 'nonsense')).toBeUndefined();
    });
  });

  it('counts a sparring bot only when the pilot downed it; one that crashed on its own means once more', () => {
    const dead = (kills: number) => ({ bot: { alive: false }, me: { kills, overheated: false } });
    for (const drill of [DRILL.chase, DRILL.duel, DRILL.exam]) {
      expect(judged(drill, dead(1), { count: 0 })).toBe(true);
      expect(judged(drill, dead(0), { count: 0 })).toBe(SCHOOL.again);
    }
  });

  it('starts the hook drill on a ship over once the runner is out of the hook’s reach', () => {
    const me = { flight: { position: new THREE.Vector3() } };
    const runner = (distance: number) => ({ hooked: false, me, bot: { alive: true, flight: { position: new THREE.Vector3(0, 0, -distance) } } });
    expect(judged(DRILL.hookShip, runner(20000), {})).toBeNull();
    expect(judged(DRILL.hookShip, runner(40000), {})).toBe(SCHOOL.again);
  });

  it('walks the hook drill through the toggle: press, swing, the call to press again once, let go fast', () => {
    const said: string[][] = [];
    const flight = (speed: number) => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3(speed, 0, 0) });
    const ctx = (hooked: boolean, speed: number) => ({ hooked, me: { flight: flight(speed) }, say: (lines: string[]) => (said.push(lines), true) });
    const attempt = { points: [new THREE.Vector3()], warned: false, told: false };
    expect(DRILL.hook.mark(ctx(false, 1000) as never)).toBe('Hook it: press the hook');
    // bitten, still too slow: the swing's speed against the goal, nothing said
    expect(judged(DRILL.hook, ctx(true, 1000), attempt)).toBeNull();
    expect(DRILL.hook.mark(ctx(true, 1000) as never)).toBe('Swing: 50 of 65 m/s');
    expect(said).toEqual([]);
    // fast enough: the call to press again, said once
    for (let i = 0; i < 3; i++) expect(judged(DRILL.hook, ctx(true, 1400), attempt)).toBeNull();
    expect(said).toEqual([[SCHOOL.hookLetGo]]);
    expect(DRILL.hook.mark(ctx(true, 1400) as never)).toBe('Let go: press the hook again');
    // let go fast: done; let go slow: once more, and why
    expect(judged(DRILL.hook, ctx(false, 1400), attempt)).toBe(true);
    expect(judged(DRILL.hook, ctx(false, 1000), { ...attempt })).toBe(SCHOOL.hookSlow);
  });

  it('counts the impact drill done for a pilot who steered past the rock before any warning', () => {
    const rock = new THREE.Vector3(0, 0, -5000);
    const past = { dt: 1, impactAhead: false, me: { flight: { position: new THREE.Vector3(3000, 0, -6000), velocity: new THREE.Vector3(0, 0, -2000) } } };
    expect(judged(DRILL.impact, past, { points: [rock], held: 0, warned: false })).toBe(true);
  });

  it('judges the shove drill along the drift, however the nose is turned', () => {
    const rock = new THREE.Vector3(0, 0, -4000);
    const along = new THREE.Vector3(0, 0, -1);
    const at = (z: number) => ({ drone: null, me: { flight: { position: new THREE.Vector3(1500, 0, z) } } });
    expect(judged(DRILL.shove, at(-3000), { points: [rock, along], reach: 1000 })).toBeNull();
    expect(judged(DRILL.shove, at(-8000), { points: [rock, along], reach: 1000 })).toBe(SCHOOL.again);
  });

  it('flies every drill in free drift, as every round is, and leaves the hook’s drift alone until it bites', () => {
    for (const drill of Object.values(DRILL)) if ('autopilot' in drill && drill.autopilot !== undefined) expect(drill.autopilot).toBe(false);
    // the autopilot drill: on, then off again
    expect(judged(DRILL.autopilot, { autopilot: true }, { next: 0 })).not.toBe(true);
    expect(judged(DRILL.autopilot, { autopilot: false }, { next: 1 })).toBe(true);
    expect(DRILL.hook.keepsDrift(null as never, { warned: false } as never)).toBe(true);
    expect(DRILL.hook.keepsDrift(null as never, { warned: true } as never)).toBe(false);
  });

  it('shows the stick wherever a drill wants the nose turned, and the drive wherever it wants the ship flown', () => {
    for (const drill of [DRILL.fineAim, DRILL.impact, DRILL.shootMoving, DRILL.shadow, DRILL.bursts, DRILL.chase, DRILL.evade, DRILL.duel, DRILL.hookShip, DRILL.nova, DRILL.cover, DRILL.torpedoCover, DRILL.exam]) {
      expect(drill.keys).toContain('turn');
    }
    for (const drill of [DRILL.hook, DRILL.hookShip, DRILL.nova, DRILL.bursts, DRILL.evade]) expect(drill.keys).toContain('drive');
    expect(DRILL.stopAt.keys).not.toContain('flip');
  });

  describe('the orbit drill', () => {
    // the pilot on a circle about the hole, a little more than a degree a frame, the readout as given
    const well = { position: new THREE.Vector3(), radius: 7000, surfaceGravity: 1 };
    const fly = (states: string[]) => {
      const attempt = { points: [new THREE.Vector3(0, 24000, 0)], swept: 0 };
      return states.map((orbit, i) => {
        const angle = ((i + 1) * 1.01 * Math.PI) / 180;
        const position = new THREE.Vector3(24000 * sin(angle), 24000 * cos(angle), 0);
        return judged(DRILL.orbit, { orbit, field: { well }, me: { flight: { position } } }, attempt);
      });
    };

    it('is flown at the Event Horizon, in free drift', () => {
      expect(DRILL.orbit.arena).toBe('hole');
      expect(DRILL.orbit.autopilot).toBe(false);
      expect(DRILL.orbit.keys).toEqual(expect.arrayContaining(['drive', 'turn']));
    });

    it('counts half a turn about the hole in a stable orbit', () => {
      const verdicts = fly(Array(181).fill('stable'));
      expect(verdicts.indexOf(true)).toBe(178);
    });

    it('counts only while the orbit is flown: the autopilot on, or a path that falls, starts the count again', () => {
      const states = [...Array(120).fill('stable'), 'ready', ...Array(180).fill('stable')];
      expect(fly(states).indexOf(true)).toBe(120 + 1 + 178);
      expect(fly([...Array(120).fill('stable'), 'falls', ...Array(60).fill('stable')])).not.toContain(true);
    });

    it('starts over when the pilot leaves the arena', () => {
      const out = { orbit: 'leaves', field: { well }, me: { flight: { position: new THREE.Vector3(0, 70000, 0) } } };
      expect(judged(DRILL.orbit, out, { points: [new THREE.Vector3(0, 69000, 0)], swept: 0 })).toBe(SCHOOL.again);
    });
  });
});

describe('the drills reached as the browser keeps them', () => {
  it('keeps each course at its drill by name and reads it back there, a course without one from its start', () => {
    const steps = { basic: 3, tactician: FlightSchool.drillsOf('tactician') - 1 };
    const text = schoolStepsText(steps);
    expect(JSON.parse(text)).toEqual({ basic: FlightSchool.keep('basic', 3), tactician: 'closing' });
    expect(schoolStepsFrom(text)).toEqual(steps);
    expect(schoolStepsText({})).toBe('{}');
  });

  it('keeps them in the browser under SCHOOL_STEP_KEY, a course started over or complete with none', () => {
    const storage = memoryStorage();
    expect(schoolSteps()).toEqual({});
    keepSchoolSteps({ racer: 2, basic: undefined });
    expect([JSON.parse(storage.get(SCHOOL_STEP_KEY)!), schoolSteps()]).toEqual([{ racer: FlightSchool.keep('racer', 2) }, { racer: 2 }]);
    vi.unstubAllGlobals();
  });

  it('reads a drill kept by its old number or a name a course no longer has where it goes on, and nothing it cannot read', () => {
    expect(schoolStepsFrom(JSON.stringify({ tactician: 3, gladiator: 'freeDrift' }))).toEqual({ tactician: FlightSchool.reached('tactician', 'slideShot'), gladiator: FlightSchool.reached('gladiator', 'slide') });
    expect(schoolStepsFrom(JSON.stringify({ basic: 'nonsense', racer: -1, arsenal: 999, astronomer: 2 }))).toEqual({});
    for (const text of [null, '{', 'null', '7']) expect(schoolStepsFrom(text)).toEqual({});
  });
});

describe('the completed courses as the browser keeps them', () => {
  it('reads back the list, nothing kept as none, and passes over a course this game does not know', () => {
    expect(coursesFrom(JSON.stringify(SCHOOL_COURSES))).toEqual(new Set(SCHOOL_COURSES));
    expect(coursesFrom(null)).toEqual(new Set());
    expect(coursesFrom(JSON.stringify(['racer', 'astronomer']))).toEqual(new Set(['racer']));
  });

  it('says when it cannot read the entry (the game takes it as no course)', () => {
    for (const text of ['nonsense', '{}', '"basic"', '[1, 2]', '["basic", null]']) expect(coursesFrom(text)).toBeNull();
  });
});

/** A stand-in context for the flight school's steps: a clone alive or not, a voice busy while `speaking`, the lines it was asked to say, the wreckage cleared through `clearWreckage`. */
function context(clearWreckage = () => {}) {
  const said: string[] = [];
  const ctx = {
    me: { alive: true, flight: { forward: (out = new THREE.Vector3()) => out.set(0, 0, -1) } },
    field: {},
    now: 0,
    dt: 0.1,
    speaking: false,
    autopilot: false,
    say: (lines: string[]) => {
      said.push(...lines);
      return true;
    },
    setAutopilot: () => {},
    removeDrone: () => {},
    clearWreckage,
  };
  return { ctx, said, run: ctx as unknown as Parameters<FlightSchool['update']>[0] };
}

describe('a drill leaving wreckage', () => {
  it('clears it as every attempt begins and as a drill ends, so a drone shot down never strikes the clone after', () => {
    let wrecks = 0;
    const ctx = context(() => {
      wrecks = 0;
    }).run;
    // the first drill shoots a drone down (a wreck each step) and fails once before it is done; the second waits
    let failed = false;
    const shooting = {
      line: 'shoot',
      keys: ['fire' as const],
      done: () => {
        wrecks++;
        return failed;
      },
      fail: () => {
        if (failed) return null;
        failed = true;
        return 'again';
      },
    };
    const waiting = { line: 'wait', keys: [], done: () => false };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [shooting, waiting] });
    const cleared: number[] = [];
    for (let step = 0; step < 100 && school.stepIndex === 0; step++) {
      const before = wrecks;
      school.update(ctx);
      if (wrecks < before) cleared.push(before);
    }
    expect(school.stepIndex).toBe(1);
    // the failed attempt's wreck went as the next attempt began, the done one's as the drill ended
    expect(cleared.length).toBe(2);
    expect(wrecks).toBe(0);
  });
});

describe('a drill eased after it failed often enough', () => {
  /** A drill that fails each attempt at once until `pass`, and reads whether it is eased. */
  function failing(ease?: string) {
    const seen = { eased: false, pass: false };
    const drill = { line: 'fight', keys: ['fire' as const], ease, done: (c: { eased: boolean }) => ((seen.eased = c.eased), seen.pass), fail: () => (seen.pass ? null : 'lost') };
    return { drill, seen };
  }
  const run = (eases: string[]) => {
    const { ctx, said, run: step } = context();
    Object.assign(ctx, { eased: false, ease: () => eases.push('eased') });
    return { ctx, said, step };
  };

  it('offers its easing once it failed EASE_AFTER times in a row, and the skip’s key takes it: the attempt starts over eased, Nicole says so, the mission hears of it once', () => {
    const eases: string[] = [];
    const { said, step } = run(eases);
    const { drill, seen } = failing('take it easy?');
    const school = new FlightSchool(null, 0, { name: 'test', drills: [drill, { line: 'next', keys: [], done: () => false }] });
    for (let i = 0; i < 200 && !school.offer; i++) school.update(step);
    expect(school.offer).toBe(true);
    // the offer is said after the last failure's line, once
    for (let i = 0; i < 5; i++) school.update(step);
    expect(said.filter((line) => line === 'lost').length).toBeGreaterThanOrEqual(EASE_AFTER);
    expect(said.filter((line) => line === 'take it easy?')).toHaveLength(1);
    expect(said.indexOf('take it easy?')).toBeGreaterThan(said.indexOf('lost'));
    expect(seen.eased).toBe(false);
    expect(school.accept()).toBe(true);
    expect(school.offer).toBe(false);
    // taken once: a second press finds nothing offered
    expect(school.accept()).toBe(false);
    for (let i = 0; i < 5; i++) school.update(step);
    expect(seen.eased).toBe(true);
    expect(eases).toEqual(['eased']);
    expect(said).toContain(CAMPAIGN.eased);
    // eased, it fails on without another offer; done, the next drill is not eased
    for (let i = 0; i < 100; i++) school.update(step);
    expect(said.filter((line) => line === 'take it easy?')).toHaveLength(1);
    seen.pass = true;
    for (let i = 0; i < 40 && school.stepIndex === 0; i++) school.update(step);
    expect(school.stepIndex).toBe(1);
    school.update(step);
    expect((step as unknown as { eased: boolean }).eased).toBe(false);
  });

  it('hands the eased attempt what a lost clone would keep of the one before', () => {
    const { step } = run([]);
    const { drill } = failing('take it easy?');
    const kept: (readonly number[])[] = [];
    const escort = { ...drill, enter: (_: unknown, a: { kept: readonly number[] }) => void kept.push(a.kept), keep: () => [7] };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [escort] });
    for (let i = 0; i < 200 && !school.offer; i++) school.update(step);
    school.accept();
    for (let i = 0; i < 5; i++) school.update(step);
    expect(kept).toContainEqual([7]);
  });

  it('never offers one a drill does not have, and counts a lost clone as a failure', () => {
    const eases: string[] = [];
    const { ctx, step } = run(eases);
    const { drill } = failing();
    const school = new FlightSchool(null, 0, { name: 'test', drills: [drill] });
    for (let i = 0; i < 200; i++) school.update(step);
    expect(school.offer).toBe(false);
    expect(school.accept()).toBe(false);
    // the clone lost three times in a drill with an easing: offered
    const eased = failing('easier?');
    eased.drill.fail = () => null;
    const lost = new FlightSchool(null, 0, { name: 'test', drills: [eased.drill] });
    for (let death = 0; death < EASE_AFTER; death++) {
      for (let i = 0; i < 10; i++) lost.update(step);
      ctx.me.alive = false;
      lost.update(step);
      lost.update(step);
      ctx.me.alive = true;
    }
    expect(lost.offer).toBe(true);
    expect(eases).toEqual([]);
  });
});

describe('the machinery a mission runs on', () => {
  const talk = (line: string) => ({ line, keys: [], talk: true, done: (c: { speaking: boolean }) => !c.speaking });
  const steps = (school: FlightSchool, run: Parameters<FlightSchool['update']>[0], n: number) => {
    for (let i = 0; i < n; i++) school.update(run);
  };

  it('ends a drill of words alone the moment its voice is silent, and one that asks for keys only after the clone lived through it', () => {
    const { run } = context();
    let done = false;
    const action = { line: 'act', keys: ['drive' as const], done: () => done };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [talk('hello'), action, talk('bye')] });
    steps(school, run, 3);
    expect(school.stepIndex).toBe(1);
    done = true;
    steps(school, run, 10);
    // the action drill still lives through its 1.5 s
    expect(school.stepIndex).toBe(1);
    steps(school, run, 20);
    // on, and the closing words said and over at once
    expect(school.finished).toBe(true);
  });

  it('skips what is being said: the lines waiting dropped, kept in the transcript', () => {
    const { ctx, run } = context();
    const school = new FlightSchool(null, 0, { name: 'test', drills: [talk('first'), talk('second')] });
    ctx.speaking = true;
    steps(school, run, 2);
    expect(school.stepIndex).toBe(0);
    // the Host skips: the caller stops the voice
    school.skip();
    ctx.speaking = false;
    steps(school, run, 3);
    expect(school.stepIndex).toBeGreaterThanOrEqual(1);
    expect(school.heard).toEqual(['first', 'second']);
    // all said: nothing left to skip
    steps(school, run, 3);
    expect(school.skip()).toBe(false);
  });

  it('flies a job again without its words: drills of words alone passed over, the others only shown', () => {
    const { run, said } = context();
    const action = { line: 'act', keys: ['drive' as const], done: () => false };
    const back = { ...talk('back in the cockpit'), sceneAfter: null };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [talk('brief'), action, talk('lore'), back] }, true);
    steps(school, run, 3);
    expect(school.stepIndex).toBe(1);
    // the instruction is shown, never said
    expect(said).toEqual([]);
    expect(school.status('keyboard').text).toBe('act');
  });

  it('goes back to the first drill of a group when the clone dies in it, and says why', () => {
    const { ctx, run, said } = context();
    const first = { line: 'out of the rack', keys: ['drive' as const], done: () => true };
    const second = { line: 'brake', keys: ['brake' as const], done: () => false, rewind: { to: first, line: 'again' } };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [talk('wake'), first, second] });
    steps(school, run, 40);
    expect(school.stepIndex).toBe(2);
    ctx.me.alive = false;
    school.update(run);
    ctx.me.alive = true;
    steps(school, run, 3);
    expect(school.stepIndex).toBe(1);
    expect(said.slice(-2)).toEqual(['again', 'out of the rack']);
  });

  it('keeps a drill’s progress across a death, and counts a drill begun after one only once its condition was false', () => {
    const { ctx, run } = context();
    const entered: number[][] = [];
    let resting = false;
    const lamps = {
      line: 'lamps',
      keys: ['drive' as const],
      enter: (_: unknown, a: { kept: number[]; next: number }) => {
        entered.push(a.kept);
        a.next = a.kept[0] ?? 0;
      },
      keep: (_: unknown, a: { next: number }) => [a.next + 2],
      done: () => resting,
    };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [lamps, talk('done')] });
    steps(school, run, 3);
    ctx.me.alive = false;
    school.update(run);
    ctx.me.alive = true;
    // the new clone at rest: done at once, but not counted until it was not
    resting = true;
    steps(school, run, 40);
    expect(entered).toEqual([[], [2]]);
    expect(school.stepIndex).toBe(0);
    resting = false;
    steps(school, run, 2);
    resting = true;
    steps(school, run, 40);
    expect(school.stepIndex).toBeGreaterThanOrEqual(1);
  });

  it('flies a job while its brief is said: the drill counts at once, the lead and the line said in flight one by one, the panel showing what is spoken', () => {
    const { ctx, run, said } = context();
    let counting = 0;
    const brief = { line: 'how', lead: 'Rask: why', keys: ['drive' as const], flying: true, done: () => (counting++, false) };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [brief] });
    // the voice busy with something before: the drill begins and counts all the same
    ctx.speaking = true;
    steps(school, run, 3);
    expect(counting).toBeGreaterThan(0);
    expect(said).toEqual([]);
    ctx.speaking = false;
    school.update(run);
    expect(said).toEqual(['Rask: why']);
    expect(school.status('keyboard').text).toBe('Rask: why');
    ctx.speaking = true;
    steps(school, run, 2);
    ctx.speaking = false;
    school.update(run);
    expect(said).toEqual(['Rask: why', 'how']);
    expect(school.heard).toEqual(['Rask: why', 'how']);
    // once the voice is silent, the panel shows the drill's own line again
    school.update(run);
    expect(school.status('keyboard').text).toBe('how');
  });

  it('tells a drill’s asides in flight, each once a run and only once it may, and those left at its end while the next drill is flown', () => {
    const { ctx, run, said } = context();
    let lit = 0;
    let done = false;
    let failing = false;
    const lamps = {
      line: 'lamps',
      keys: ['drive' as const],
      flying: true,
      asides: [{ line: 'lore', when: () => lit >= 2 }, { line: 'more' }],
      done: () => done,
      fail: () => {
        if (!failing) return null;
        failing = false;
        return 'again';
      },
    };
    const next = { line: 'next', keys: ['drive' as const], flying: true, done: () => false };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [lamps, next] });
    steps(school, run, 3);
    // the line first, then the aside that may be told; the one waiting for its beat is not
    expect(said).toEqual(['lamps', 'more']);
    // a fail and a new attempt tell nothing twice, nor the line again
    failing = true;
    steps(school, run, 5);
    lit = 2;
    steps(school, run, 3);
    expect(said).toEqual(['lamps', 'more', 'again', 'lore']);
    done = true;
    steps(school, run, 30);
    expect(school.stepIndex).toBe(1);
    expect(said.filter((line) => line === 'lore')).toHaveLength(1);
    // an aside not told by the drill's end is told while the next one is flown, after its line; a
    // brief the busy voice never came to is only shown, its drill being over
    const tale = { line: 'fly', keys: ['drive' as const], flying: true, asides: [{ line: 'tale' }], done: () => true };
    const second = new FlightSchool(null, 0, { name: 'test', drills: [tale, next] });
    const voice = context();
    voice.ctx.speaking = true;
    steps(second, voice.run, 30);
    expect(second.stepIndex).toBe(1);
    voice.ctx.speaking = false;
    steps(second, voice.run, 3);
    expect(voice.said).toEqual(['next', 'tale']);
    expect(second.heard).toEqual(['fly', 'next', 'tale']);
    // a job flown again tells none of them
    const again = new FlightSchool(null, 0, { name: 'test', drills: [tale, next] }, true);
    const quiet = context();
    steps(again, quiet.run, 30);
    expect(quiet.said).toEqual([]);
    void ctx;
  });

  it('ends a drill that talks only once its words are said, and a mission only once what it had left to tell is told', () => {
    const { ctx, run, said } = context();
    const approach = { line: 'shown', silent: true, lead: 'place', keys: ['drive' as const], flying: true, talks: true, asides: [{ line: 'part' }], done: () => true };
    const school = new FlightSchool(null, 0, { name: 'test', drills: [approach] });
    ctx.speaking = true;
    steps(school, run, 30);
    expect(school.stepIndex).toBe(0);
    for (let i = 0; i < 4; i++) {
      ctx.speaking = false;
      school.update(run);
      ctx.speaking = true;
      steps(school, run, 2);
    }
    ctx.speaking = false;
    steps(school, run, 30);
    // the line only shown, the lead and the aside said, then over
    expect(said).toEqual(['place', 'part']);
    expect(school.finished).toBe(true);
  });

  it('runs a mission’s watch every step, whatever drill it is at', () => {
    const { run } = context();
    let watched = 0;
    const school = new FlightSchool(null, 0, { name: 'test', drills: [talk('a'), { line: 'b', keys: ['drive' as const], done: () => false }], watch: () => watched++ });
    steps(school, run, 5);
    expect(watched).toBe(5);
  });
});
