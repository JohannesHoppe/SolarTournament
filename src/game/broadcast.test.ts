import { describe, expect, it } from 'vitest';
import type { Mission } from '../campaign/campaign';
import { PLACE_MUSIC } from '../campaign/campaign';
import { SCENE_MUSIC } from '../campaign/scenes';
import { DJ_IDLE } from '../music/dj';
import { ANNOUNCER_ARENA, ANNOUNCER_LAST_LAP, ANNOUNCER_LEAD, ANNOUNCER_NAMES, ANNOUNCER_OPEN, ANNOUNCER_TEAM_KILL, ANNOUNCER_WIN } from '../music/lines';
import type { Mood } from '../music/radio';
import { hash, ROUND_SECONDS, textSeed, titleFor } from '../music/songs';
import type { Ship } from '../ship/ship';
import { recordingCabin, shipFor, type Call } from '../test/round';
import type { ArenaId } from '../world/arenas';
import { ANNOUNCER_COOLDOWN, Broadcast, CHEER_SECONDS, PLACE_CALL_COOLDOWN, type BroadcastState, type BroadcastWorld } from './broadcast';
import { MOMENTS } from './moments';
import { CROWD_MURMUR } from './opening';
import { lapOf, LAPS, type Course } from './race';

/** The broadcast over a round the test sets, on a wall clock the test moves; every part's calls in order. */
function broadcast(dice = 0) {
  const me = shipFor('me', 'human', true);
  const bot = shipFor('Kessler');
  const world = {
    me: me as Ship | null,
    time: 0,
    state: 'playing' as BroadcastState,
    school: null as { music?: Mood | null } | null,
    mission: null as Mission | null,
    stageName: null as BroadcastWorld['stageName'],
    course: null as Course | null,
    venue: { id: 'belt' as ArenaId },
    online: null as object | null,
    seed: 42,
    spectating: false as boolean,
    roundMode: 'race' as BroadcastWorld['roundMode'],
    roundEndsAtWall: Infinity,
    ranked: [me, bot] as Ship[],
    standings: (): readonly Ship[] => world.ranked,
  } satisfies BroadcastWorld & { ranked: Ship[] };
  const calls: Call[] = [];
  const clock = { elapsed: 0, wall: 100 };
  const tournament = { gameMaster: true, programmeRound: 3 };
  const style: { ratings: number | null } = { ratings: 5 };
  const parts = {
    clock: { elapsed: () => clock.elapsed },
    tournament,
    radio: { announce: (text: string, name: string | null) => void calls.push(['announce', text, name]), push: (on: boolean) => void calls.push(['push', on]) },
    crowd: { swell: (level: number, seconds: number, excited?: number) => void calls.push(['swell', level, seconds, excited]), erupt: () => void calls.push(['erupt']) },
    coach: { newRound: () => void calls.push(['newRound']), give: (tip: string, say: (line: string) => boolean) => (calls.push(['give', tip]), say(`tip ${tip}`)) },
    run: { style: (rank: number) => (calls.push(['style', rank]), style.ratings) },
  };
  const cabin = recordingCabin();
  const cues = {
    chatter: (moment: string, urgency: string) => void calls.push(['chatter', moment, urgency]),
    banner: (text: string, rank: number, note: string) => void calls.push(['banner', text, rank, note]),
    renderDj: () => void calls.push(['renderDj']),
  };
  const cast = new Broadcast(world, parts as never, cabin, cues, () => dice, () => clock.wall);
  return { cast, world, calls, clock, tournament, style, cabin, me, bot };
}

/** The calls of one kind, in order. */
const of = (calls: readonly Call[], kind: string) => calls.filter((call) => call[0] === kind);

/** The first number of deaths from `from` on whose roll (see Broadcast.commentOnDeath) passes `test`. */
function deathsWhere(ship: Ship, test: (roll: number) => boolean, from = 0) {
  let deaths = from;
  while (!test(hash(textSeed(ship.id), deaths, 7))) deaths++;
  return deaths;
}

describe('the announcer', () => {
  it('speaks at most every ANNOUNCER_COOLDOWN seconds, but always of the last lap and the winner; a bot by name, a Host as the pilot', () => {
    const { cast, calls, clock, me, bot } = broadcast();
    cast.announce('one', bot);
    cast.announce('two', bot);
    clock.wall += ANNOUNCER_COOLDOWN - 0.01;
    cast.announce('three', me);
    cast.announce('four', me, true);
    expect(cast.announcedName).toBe('me');
    clock.wall += ANNOUNCER_COOLDOWN;
    cast.announce('five', bot);
    expect(ANNOUNCER_NAMES).toContain('kessler');
    expect(of(calls, 'announce')).toEqual([
      ['announce', 'one', 'kessler'],
      ['announce', 'four', null],
      ['announce', 'five', 'kessler'],
    ]);
  });

  it('comments on deaths it has a line for, never in the flight school, and scolds a kill of the own side', () => {
    const { cast, world, calls, clock, me, bot } = broadcast();
    world.school = {};
    cast.commentOnDeath(bot, me, null);
    world.school = null;
    // a death by the battleship's batteries without a killer: no line for it
    cast.commentOnDeath(bot, null, 'battery');
    expect(of(calls, 'announce')).toEqual([]);
    me.team = bot.team = 1;
    cast.commentOnDeath(bot, me, null);
    const scold = of(calls, 'announce');
    expect(scold).toHaveLength(1);
    expect(ANNOUNCER_TEAM_KILL).toContain(scold[0][1]);
    expect(scold[0][2]).toBeNull();
    // within the cooldown nothing more
    me.team = bot.team = -1;
    cast.commentOnDeath(bot, me, null);
    expect(of(calls, 'announce')).toHaveLength(1);
    // three rolls in ten go uncommented
    clock.wall += ANNOUNCER_COOLDOWN;
    bot.deaths = deathsWhere(bot, (roll) => roll % 10 >= 7);
    cast.commentOnDeath(bot, null, 'rock');
    expect(of(calls, 'announce')).toHaveLength(1);
    for (const cause of ['rock', 'comet', 'ministry', null] as const) {
      clock.wall += ANNOUNCER_COOLDOWN;
      bot.deaths = deathsWhere(bot, (roll) => roll % 10 < 7, bot.deaths + 1);
      cast.commentOnDeath(bot, cause === null ? me : null, cause);
    }
    const alien = shipFor('alien', 'alien');
    clock.wall += ANNOUNCER_COOLDOWN;
    alien.deaths = deathsWhere(alien, (roll) => roll % 10 < 7 && roll % 2 === 0);
    cast.commentOnDeath(alien, null, 'rock');
    expect(of(calls, 'announce')).toHaveLength(6);
  });

  it('opens the broadcast with the arena’s line or a general one, a place of the campaign with a general one', () => {
    const { cast, world, calls } = broadcast(0);
    const arena = (ANNOUNCER_ARENA as Partial<Record<ArenaId, string>>).belt!;
    cast.openBroadcast();
    world.venue = { id: 'boneyard' as ArenaId };
    cast.openBroadcast();
    expect(of(calls, 'announce')).toEqual([
      ['announce', arena, null],
      ['announce', ANNOUNCER_OPEN[0], null],
    ]);
  });
});

describe('a race called', () => {
  it('calls a new leader, the leader’s last lap and the winner once each', () => {
    const { cast, world, calls, clock, me, bot } = broadcast();
    world.course = { track: false } as Course;
    world.ranked = [bot, me];
    bot.gates = 1;
    cast.callRace(me);
    // the first leader is taken without a call
    expect(of(calls, 'announce')).toEqual([]);
    world.ranked = [me, bot];
    me.gates = 2;
    cast.callRace(me);
    expect(ANNOUNCER_LEAD).toContain(of(calls, 'announce')[0][1]);
    let last = 0;
    while (lapOf(last) !== LAPS) last++;
    me.gates = last;
    clock.wall += 0.1;
    cast.callRace(me);
    cast.callRace(me);
    expect(ANNOUNCER_LAST_LAP).toContain(of(calls, 'announce')[1][1]);
    me.finish = 100;
    cast.callRace(me);
    cast.callRace(me);
    expect(ANNOUNCER_WIN).toContain(of(calls, 'announce')[2][1]);
    expect(of(calls, 'announce')).toHaveLength(3);
    // a new round calls all of it again
    cast.newRace();
    me.finish = -1;
    cast.callRace(me);
    expect(ANNOUNCER_LAST_LAP).toContain(of(calls, 'announce')[3][1]);
    me.finish = 100;
    cast.callRace(me);
    expect(of(calls, 'announce')).toHaveLength(5);
  });

  it('no last lap on a track flown once', () => {
    const { cast, world, calls, me } = broadcast();
    world.course = { track: true } as Course;
    let last = 0;
    while (lapOf(last) !== LAPS) last++;
    me.gates = last;
    cast.callRace(me);
    expect(of(calls, 'announce')).toEqual([]);
  });

  it('Nicole names the own passes and the lead at most every PLACE_CALL_COOLDOWN seconds, and a pass is a moment', () => {
    const { cast, world, calls, me, bot } = broadcast();
    const third = shipFor('third');
    me.gates = bot.gates = third.gates = 1;
    world.ranked = [bot, third, me];
    cast.callRace(me);
    world.ranked = [bot, me, third];
    cast.callRace(me);
    world.ranked = [me, bot, third];
    world.time = PLACE_CALL_COOLDOWN - 0.1;
    cast.callRace(me);
    world.time = PLACE_CALL_COOLDOWN;
    cast.callRace(me);
    world.ranked = [bot, me, third];
    world.time = 2 * PLACE_CALL_COOLDOWN;
    cast.callRace(me);
    world.ranked = [bot, third, me];
    world.time = 3 * PLACE_CALL_COOLDOWN;
    cast.callRace(me);
    expect(of(calls, 'chatter')).toEqual([
      ['chatter', 'passed', 'chatter'],
      ['chatter', 'lostLead', 'chatter'],
      ['chatter', 'passedBy', 'chatter'],
    ]);
    expect(of(calls, 'banner').map((call) => call[2])).toEqual([MOMENTS.pass.rank]);
    // a watching Host races nothing
    world.spectating = true;
    world.ranked = [me, bot, third];
    world.time = 4 * PLACE_CALL_COOLDOWN;
    cast.callRace(me);
    expect(of(calls, 'chatter')).toHaveLength(3);
  });

  it('the own last lap opens up the radio, once each way', () => {
    const { cast, calls } = broadcast();
    cast.pushRadio(false);
    cast.pushRadio(true);
    cast.pushRadio(true);
    cast.pushRadio(false);
    expect(of(calls, 'push')).toEqual([
      ['push', true],
      ['push', false],
    ]);
  });
});

describe('what the radio plays', () => {
  it('the menu’s lounge song on its own clock, a new one each time the page opens', () => {
    const { cast, world, clock } = broadcast(0.5);
    world.state = 'menu';
    clock.wall += 30;
    expect(cast.musicCue()).toEqual({ title: titleFor(1 + Math.floor(0.5 * 2147483000)), energy: 'lounge', elapsed: 30, roundLength: ROUND_SECONDS });
  });

  it('a round’s song from the programme by its seed and round, as long as it runs, the DJ’s from when it began', () => {
    const { cast, world, clock } = broadcast();
    world.roundEndsAtWall = 500;
    clock.elapsed = 20;
    const playing = cast.musicCue()!;
    expect(playing).toMatchObject({ energy: 'round', elapsed: 20, roundLength: ROUND_SECONDS });
    expect(cast.radioProgramme()).toEqual({ seed: 42, round: 3 });
    cast.djSkip(1);
    expect(cast.dj.from).toBe(20);
    expect(cast.musicCue()!.title).not.toBe(playing.title);
    expect(cast.musicCue()!.elapsed).toBe(0);
    // paused alone, the lounge plays; online the round plays on
    world.state = 'paused';
    expect(cast.musicCue()!.energy).toBe('lounge');
    world.online = {};
    expect(cast.musicCue()!.energy).toBe('round');
  });

  it('the flight school plays nothing; the campaign its moods, a scene’s, a drill’s and a chip’s track', () => {
    const { cast, world, clock } = broadcast();
    world.school = {};
    expect(cast.campaignMood()).toBeNull();
    expect(cast.musicCue()).toBeNull();
    const id = Object.keys(PLACE_MUSIC)[0] as ArenaId;
    world.venue = { id };
    world.mission = { name: 'Job' } as Mission;
    expect(cast.campaignMood()).toBe('calm');
    const calm = cast.musicCue()!;
    expect(calm).toMatchObject({ title: 'Job', energy: 'calm', elapsed: 0, flavor: PLACE_MUSIC[id]!.calm, voiceless: true });
    clock.wall += 10;
    expect(cast.musicCue()!.elapsed).toBe(10);
    world.school = { music: 'fight' };
    expect(cast.musicCue()).toMatchObject({ energy: 'round', elapsed: 0, flavor: PLACE_MUSIC[id]!.fight });
    world.school = { music: null };
    expect(cast.musicCue()).toBeNull();
    world.school = {};
    world.mission = { name: 'Job', music: 'bright' } as Mission;
    expect(cast.campaignMood()).toBe('bright');
    world.stageName = 'sponsor';
    expect(cast.campaignMood()).toBe(SCENE_MUSIC.sponsor);
    expect(cast.musicCue()!.title).toBe('Job · sponsor');
    // a chip's track plays from its start to its end, unless a scene has music of its own
    cast.chipTrack = { title: 'Found', since: clock.wall };
    expect(cast.musicCue()!.title).toBe('Job · sponsor');
    world.stageName = null;
    clock.wall += 5;
    expect(cast.musicCue()).toEqual({ title: 'Found', energy: 'round', elapsed: 5, roundLength: ROUND_SECONDS, voiceless: true });
    clock.wall += ROUND_SECONDS;
    expect(cast.musicCue()!.title).toBe('Job');
    world.venue = { id: 'boneyard-none' as ArenaId };
    expect(cast.musicCue()!.flavor).toBeUndefined();
  });
});

describe('the game master as DJ', () => {
  it('steps and tunes the programme only in a round of its own deciding, never before the round’s start', () => {
    const { cast, world, calls, clock, tournament } = broadcast();
    world.state = 'menu';
    expect(cast.djReady).toBe(false);
    cast.djSkip(1);
    expect(cast.djPlay('orbit terror')).toBe(false);
    expect(cast.dj).toEqual(DJ_IDLE);
    world.state = 'results';
    expect(cast.djReady).toBe(false);
    world.roundEndsAtWall = 500;
    expect(cast.djReady).toBe(true);
    clock.elapsed = -2;
    cast.djKey(-1);
    expect(cast.dj).toMatchObject({ offset: -1, from: 0 });
    expect(cast.djPlay('!!')).toBe(false);
    expect(cast.djPlay('orbit terror')).toBe(true);
    expect(cast.dj.title).toBe('Orbit Terror');
    expect(of(calls, 'renderDj')).toHaveLength(2);
    tournament.gameMaster = false;
    expect(cast.djReady).toBe(false);
  });

  it('another Host online is told who picks the music', () => {
    const { cast, world, cabin, tournament } = broadcast();
    tournament.gameMaster = false;
    cast.djKey(1);
    world.online = {};
    world.time = 7;
    cast.djKey(1);
    world.state = 'menu';
    cast.djKey(1);
    expect(of(cabin.calls, 'flash')).toEqual([['flash', 7, 'Only the game master picks the music', 3]]);
  });
});

describe('the big moments', () => {
  it('a banner with its streak bonus, the crowd on its feet or a cheer that settles after CHEER_SECONDS, the announcer for the biggest', () => {
    const { cast, world, calls, clock } = broadcast();
    cast.moment('multi', 1.5);
    expect(calls.slice(0, 3)).toEqual([['banner', 'MULTI KILL', MOMENTS.multi.rank, 'Streak bonus +1.5'], ['erupt'], ['announce', MOMENTS.multi.lines![0], null]]);
    clock.wall += ANNOUNCER_COOLDOWN;
    calls.length = 0;
    cast.moment('pass');
    expect(calls).toEqual([
      ['banner', 'OVERTAKEN', MOMENTS.pass.rank, ''],
      ['swell', MOMENTS.pass.crowd, 0.2, CHEER_SECONDS],
    ]);
    world.time = CHEER_SECONDS - 0.01;
    cast.runCues();
    expect(calls).toHaveLength(2);
    world.time = CHEER_SECONDS;
    cast.runCues();
    expect(calls[2]).toEqual(['swell', CROWD_MURMUR, 2, undefined]);
    cast.runCues();
    expect(calls).toHaveLength(3);
  });

  it('in a job of the campaign a moment earns ratings from style, once; without a clone nothing', () => {
    const { cast, world, calls, style } = broadcast();
    world.school = {};
    cast.moment('torpedo');
    style.ratings = null;
    cast.moment('torpedo');
    world.me = null;
    cast.moment('torpedo');
    expect(calls).toEqual([
      ['style', MOMENTS.torpedo.rank],
      ['banner', 'TORPEDO KILL', MOMENTS.torpedo.rank, '+5 ratings'],
      ['style', MOMENTS.torpedo.rank],
    ]);
  });

  it('cues run on the round’s clock, in any order they come due, and are dropped with the round', () => {
    const { cast, world } = broadcast();
    const ran: string[] = [];
    cast.cue(2, () => ran.push('two'));
    cast.cue(1, () => ran.push('one'));
    cast.cue(3, () => ran.push('three'));
    world.time = 2;
    cast.runCues();
    expect(ran).toEqual(['one', 'two']);
    cast.clearCues();
    world.time = 9;
    cast.runCues();
    expect(ran).toEqual(['one', 'two']);
  });

  it('a round of a known mode begins with its briefing, in Nicole’s lesson voice', () => {
    const { cast, calls, cabin } = broadcast();
    cast.briefRound();
    expect(calls).toEqual([['newRound'], ['give', 'race']]);
    expect(cabin.calls).toEqual([['say', 'tip race', 'lesson']]);
  });
});
