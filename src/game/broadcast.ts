import { SCENE_MUSIC, type SceneName } from '../campaign/scenes';
import { PLACE_MUSIC, type Mission } from '../campaign/campaign';
import { t } from '../i18n/i18n';
import { DJ_IDLE, djSong, djStep, djTitle, djTune, type DjState } from '../music/dj';
import { ANNOUNCER_ALIEN, ANNOUNCER_ARENA, ANNOUNCER_COMET_KILL, ANNOUNCER_KILL, ANNOUNCER_LAST_LAP, ANNOUNCER_LEAD, ANNOUNCER_MINISTRY, ANNOUNCER_NAMES, ANNOUNCER_OPEN, ANNOUNCER_ROCK, ANNOUNCER_TEAM_KILL, ANNOUNCER_WIN } from '../music/lines';
import type { Crowd } from '../music/crowd';
import { moodCue, type Mood, type MusicCue, type Radio } from '../music/radio';
import { hash, ROUND_SECONDS, textSeed, titleFor } from '../music/songs';
import type { Ship } from '../ship/ship';
import type { ChatterMoment } from '../sound/chatter';
import { RACE_WORLDS, type ArenaId } from '../world/arenas';
import type { CampaignRun } from '../campaign/run';
import type { Coach } from './coach';
import type { DeathCause } from './deaths';
import { MOMENTS, type Moment } from './moments';
import { CROWD_MURMUR } from './opening';
import type { Cabin } from './ports';
import { lapOf, LAPS, type Course, type RoundMode } from './race';
import { wallClock, type RoundClock } from './roundclock';
import type { Tournament } from './tournament';

/** The announcer comments on a death at most this often (s). */
export const ANNOUNCER_COOLDOWN = 7;
/** Nicole names the own passes and the lead at most this often (s of game time). */
export const PLACE_CALL_COOLDOWN = 4;
/** A smaller moment's cheer lasts this long (s), then the stadium settles back to its murmur (see CROWD_MURMUR). */
export const CHEER_SECONDS = 1.5;

/** The page's states the broadcast tells apart. */
export type BroadcastState = 'menu' | 'playing' | 'paused' | 'results';

/** The round as the broadcast reads it each time: the round replaces its ships, course, school, mission and venue. */
export interface BroadcastWorld {
  readonly me: Ship | null;
  /** The game's clock (s). */
  readonly time: number;
  readonly state: BroadcastState;
  /** The flight school or a job of the campaign: its drill's music (undefined: the mission's). */
  readonly school: { readonly music?: Mood | null } | null;
  readonly mission: Mission | null;
  /** The scene in person the clone stands in (see campaign/scenes). */
  readonly stageName: SceneName | null;
  readonly course: Course | null;
  readonly venue: { readonly id: ArenaId };
  readonly online: object | null;
  /** The radio's seed: the room's code online, the solo seed alone. */
  readonly seed: number;
  readonly spectating: boolean;
  readonly roundMode: RoundMode;
  /** When the running round ends on its real-time clock (Infinity: no round runs). */
  readonly roundEndsAtWall: number;
  /** The round as it stands, ranked (see RacePlay.standings). */
  standings(): readonly Ship[];
}

/** The parts of the game the broadcast plays through. */
export interface BroadcastParts {
  readonly clock: Pick<RoundClock, 'elapsed'>;
  readonly tournament: Pick<Tournament, 'gameMaster' | 'programmeRound'>;
  readonly radio: Pick<Radio, 'announce' | 'push'>;
  readonly crowd: Pick<Crowd, 'swell' | 'erupt'>;
  readonly coach: Pick<Coach, 'newRound' | 'give'>;
  readonly run: Pick<CampaignRun, 'style'>;
}

/** What only the game shows and says of the broadcast: Nicole's chatter, the banner over the crosshair, the DJ's plate. */
export interface BroadcastCues {
  /** Nicole's line for a moment that comes again and again (see sound/chatter). */
  chatter(moment: ChatterMoment, urgency: 'urgent' | 'chatter'): void;
  /** A big moment's banner above the crosshair, with a note beneath it (see Hud.banner). */
  banner(text: string, rank: number, note: string): void;
  /** The DJ's plate says what is on air. */
  renderDj(): void;
}

/**
 * The round's broadcast: the announcer's lines (deaths, a race's leader, last lap and winner,
 * the big moments, the opening), Nicole's places in a race, the crowd, what the radio plays (the
 * round's song, the game master's as DJ, the campaign's moods, the menu's lounge), the radio
 * opened up for the own last lap, a mode's briefing, and the cues that run on the round's clock.
 */
export class Broadcast {
  /** Real time before which the announcer stays quiet (s). */
  private nextAnnouncement = 0;
  /** The name the announcer's current line is about, for the subtitle. */
  announcedName: string | null = null;
  /** The announcer has opened the broadcast of this round (the intro does; else a cue does, see Game.startRound). */
  opened = false;
  /** What the race calls have said (see callRace): the leader, the last lap and the winner, the own place, when Nicole may name a pass again. */
  private leader: Ship | null = null;
  private lastLapCalled = false;
  private winCalled = false;
  private place = -1;
  private nextPlaceCall = 0;
  /** The radio is opened up for the own last lap. */
  private pushed = false;
  /** The game master as the round's DJ (see music/dj). */
  dj: DjState = { ...DJ_IDLE };
  /** The data chip's track the campaign plays once found, and since when (real time, s). */
  chipTrack: { title: string; since: number } | null = null;
  /** The campaign's situation and since when its music plays (see musicCue). */
  private mood = { key: '', since: 0 };
  /** Song of the menu, a new one each time the page opens (this browser's own, never shared), and its clock (s). The flight school plays no music, so Nicole is heard clearly. */
  private readonly loungeSeed: number;
  private readonly loungeEpoch: number;
  /** What runs later on the round's clock (see cue). */
  private readonly cues: { at: number; run: () => void }[] = [];

  constructor(
    private readonly world: BroadcastWorld,
    private readonly parts: BroadcastParts,
    private readonly cabin: Pick<Cabin, 'say' | 'flash'>,
    private readonly on: BroadcastCues,
    private readonly dice: () => number = Math.random,
    private readonly wall: () => number = wallClock,
  ) {
    this.loungeSeed = 1 + Math.floor(dice() * 2147483000);
    this.loungeEpoch = wall();
  }

  /** One of `list` by chance: the announcer's and the crowd's variety, never shared. */
  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.dice() * list.length)];
  }

  /** A new round: nothing of a race called yet. */
  newRace() {
    this.leader = null;
    this.lastLapCalled = this.winCalled = false;
    this.place = -1;
  }

  /**
   * The announcer revels in every death: a line about the victim, the president's joy or
   * the dead "alien". Not every death, and never two comments on top of each other.
   */
  commentOnDeath(victim: Ship, killer: Ship | null, cause: DeathCause) {
    // the flight school is on no broadcast; a death the announcer has no line for goes uncommented
    if (this.world.school || (!killer && cause !== 'rock' && cause !== 'comet' && cause !== 'ministry')) return;
    if (this.wall() < this.nextAnnouncement) return;
    const roll = hash(textSeed(victim.id), victim.deaths, 7);
    // a kill of the own side he never lets pass: he scolds the killer
    if (killer && killer !== victim && killer.allyOf(victim)) {
      this.announce(ANNOUNCER_TEAM_KILL[(roll >>> 4) % ANNOUNCER_TEAM_KILL.length], killer);
      return;
    }
    if (roll % 10 >= 7) return;
    const lines = cause === 'comet' ? ANNOUNCER_COMET_KILL : cause === 'ministry' ? ANNOUNCER_MINISTRY : victim.type === 'alien' && roll % 2 === 0 ? ANNOUNCER_ALIEN : killer ? ANNOUNCER_KILL : ANNOUNCER_ROCK;
    this.announce(lines[(roll >>> 4) % lines.length], victim);
  }

  /**
   * The announcer says a line about a pilot, unless it spoke a moment ago; `always` lines (the
   * last lap, the winner) are said anyway. Bots have rendered names; the clone of a human Host
   * is spoken as "pilot" and shown in the subtitle.
   */
  announce(line: string, about: Ship, always = false) {
    const now = this.wall();
    if (!always && now < this.nextAnnouncement) return;
    this.nextAnnouncement = now + ANNOUNCER_COOLDOWN;
    const spoken = about.name.toLowerCase();
    this.announcedName = about.name;
    this.parts.radio.announce(line, ANNOUNCER_NAMES.includes(spoken) ? spoken : null);
  }

  /**
   * What a race is worth saying while it runs: the announcer calls a new leader and the
   * leader's last lap, Nicole tells the own pilot its passes and the lead, and the own last
   * lap opens up the radio.
   */
  callRace(me: Ship) {
    const standings = this.world.standings();
    const leader = standings[0] ?? null;
    if (leader && leader !== this.leader && leader.gates > 0 && leader.finish < 0) {
      if (this.leader) this.announce(this.pick(ANNOUNCER_LEAD), leader);
      this.leader = leader;
    }
    // a track over a world is one run: no last lap to call
    const course = this.world.course;
    if (leader && !this.lastLapCalled && leader.finish < 0 && course && !course.track && lapOf(leader.gates) === LAPS) {
      this.lastLapCalled = true;
      this.announce(this.pick(ANNOUNCER_LAST_LAP), leader, true);
    }
    if (leader && !this.winCalled && leader.finish >= 0) {
      this.winCalled = true;
      this.announce(this.pick(ANNOUNCER_WIN), leader, true);
    }
    const racing = me.alive && me.finish < 0 && me.gates > 0 && !this.world.spectating;
    const place = standings.indexOf(me);
    const now = this.world.time;
    if (racing && this.place >= 0 && place !== this.place && now >= this.nextPlaceCall) {
      const moment: ChatterMoment = place === 0 ? 'lead' : this.place === 0 ? 'lostLead' : place < this.place ? 'passed' : 'passedBy';
      this.on.chatter(moment, 'chatter');
      this.nextPlaceCall = now + PLACE_CALL_COOLDOWN;
      if (place < this.place) this.moment(place === 0 ? 'lead' : 'pass');
    }
    this.place = racing ? place : -1;
  }

  /** The own last lap of a race opens up the radio (see Radio.push); anything else leaves it as it is. */
  pushRadio(on: boolean) {
    if (on === this.pushed) return;
    this.pushed = on;
    this.parts.radio.push(on);
  }

  /**
   * What the radio plays now. A tournament round has its own song on the round clock: online,
   * the room and round number pick it, so every pilot hears the same song at the same beat; the
   * game master as DJ steps it through the programme or tunes it to a title (see music/dj).
   * The menu plays a calm song on a local clock; the flight school plays nothing (null), so
   * Nicole has the cockpit to herself; the campaign plays its music by situation (campaignMood),
   * each track from its start when the situation turns.
   */
  musicCue(): MusicCue | null {
    const { mission, stageName, state } = this.world;
    if (this.world.school) {
      const mood = this.campaignMood();
      if (!mood || !mission) return null;
      // a data chip's track, once found, from its start to its end, unless a scene has music of its own
      const chip = this.chipTrack;
      if (chip && !stageName && this.wall() - chip.since < ROUND_SECONDS) return { title: chip.title, energy: 'round', elapsed: this.wall() - chip.since, roundLength: ROUND_SECONDS, voiceless: true };
      const title = stageName ? `${mission.name} · ${stageName}` : mission.name;
      const key = `${title}:${mood}`;
      if (key !== this.mood.key) this.mood = { key, since: this.wall() };
      const sound = PLACE_MUSIC[this.world.venue.id];
      return moodCue(mood, title, this.wall() - this.mood.since, ROUND_SECONDS, sound && (mood === 'fight' ? sound.fight : sound.calm));
    }
    const inRound = state === 'playing' || state === 'results' || (state === 'paused' && !!this.world.online);
    if (inRound && Number.isFinite(this.world.roundEndsAtWall)) {
      // the programme's song of the round, or what the game master as DJ put on air, from when it began
      const { seed, round } = this.radioProgramme();
      return { title: djSong(this.dj, seed, round, !!this.world.online), energy: 'round', elapsed: Math.max(0, this.parts.clock.elapsed() - this.dj.from), roundLength: ROUND_SECONDS };
    }
    return { title: titleFor(this.loungeSeed), energy: 'lounge', elapsed: this.wall() - this.loungeEpoch, roundLength: ROUND_SECONDS };
  }

  /** The campaign's music now: a scene's, else the drill's, else its mission's (calm without); none in the flight school. */
  campaignMood(): Mood | null {
    const { mission, school, stageName } = this.world;
    if (!mission || !school) return null;
    if (stageName) return SCENE_MUSIC[stageName];
    const drill = school.music;
    return drill === undefined ? (mission.music ?? 'calm') : drill;
  }

  /** When the DJ's song begins: now into the round, never before its start (a lead whose eased clock runs a little ahead would send a negative start the others refuse). */
  private djNow() {
    return Math.max(0, this.parts.clock.elapsed());
  }

  /** The radio's seed and round: the room's code online, the solo seed alone; a browser that started over plays on the round it was in until it hears the round again. */
  radioProgramme() {
    return {
      seed: this.world.seed,
      round: this.parts.tournament.programmeRound,
    };
  }

  /** The game master may play DJ now: in a round of its own deciding (not the flight school or the campaign), while it runs or its scoreboard shows. */
  get djReady() {
    const state = this.world.state;
    const inRound = state === 'playing' || state === 'results' || state === 'paused';
    return this.parts.tournament.gameMaster && inRound && Number.isFinite(this.world.roundEndsAtWall);
  }

  /** The DJ steps the programme one song forward or back; online the others follow from the lead's round state. */
  djSkip(by: 1 | -1) {
    if (!this.djReady) return;
    this.dj = djStep(this.dj, by, this.djNow());
    this.on.renderDj();
  }

  /** A key or button for the DJ's songs: the game master steps the programme; online, another Host is told who picks the music. */
  djKey(by: 1 | -1) {
    if (this.djReady) this.djSkip(by);
    else if (this.world.online && !this.parts.tournament.gameMaster && this.world.state !== 'menu') this.cabin.flash(this.world.time, t('Only the game master picks the music'), 3);
  }

  /** The DJ tunes the radio to the title its words make (see djTitle): the same words always the same song. Returns whether the words were taken. */
  djPlay(words: string): boolean {
    const title = djTitle(words);
    if (!this.djReady || title === null) return false;
    this.dj = djTune(this.dj, title, this.djNow());
    this.on.renderDj();
    return true;
  }

  /** A round of a known mode begins: every tip may come once more, and the first round of a mode opens with its briefing, after whatever Nicole is saying. */
  briefRound() {
    this.parts.coach.newRound();
    this.parts.coach.give(this.world.roundMode === 'race' && RACE_WORLDS.some((world) => world.id === this.world.venue.id) ? 'track' : this.world.roundMode, (line) => this.cabin.say(line, 'lesson'));
  }

  /**
   * A big moment of the own pilot (see game/moments.ts): its banner above the crosshair, the
   * crowd (on its feet for the biggest, a cheer that settles again for the rest) and, for the
   * biggest, the announcer; a streak's `bonus` (points, see game/streaks) beneath the banner.
   * Not in the flight school, which is on no broadcast.
   */
  moment(moment: Moment, bonus = 0) {
    const me = this.world.me;
    if (!me) return;
    const { banner, crowd, lines, rank } = MOMENTS[moment];
    // in a job of the campaign a moment earns ratings from style (see campaign/campaign, styleRatings), once
    if (this.world.school) {
      const ratings = this.parts.run.style(rank);
      if (ratings === null) return;
      this.on.banner(t(banner), rank, t('+{ratings} ratings', { ratings }));
      return;
    }
    this.on.banner(t(banner), rank, bonus > 0 ? t('Streak bonus +{points}', { points: bonus }) : '');
    if (crowd >= 1) this.parts.crowd.erupt();
    else {
      this.parts.crowd.swell(crowd, 0.2, CHEER_SECONDS);
      this.cue(CHEER_SECONDS, () => this.parts.crowd.swell(CROWD_MURMUR, 2));
    }
    if (lines) this.announce(this.pick(lines), me);
  }

  /** Runs `run` this many seconds of round time from now. */
  cue(seconds: number, run: () => void) {
    this.cues.push({ at: this.world.time + seconds, run });
  }

  /** The cues that are due (see cue). */
  runCues() {
    for (let i = this.cues.length - 1; i >= 0; i--) {
      if (this.world.time < this.cues[i].at) continue;
      const { run } = this.cues[i];
      this.cues.splice(i, 1);
      run();
    }
  }

  /** Every cue dropped: the round they ran in is cleared. */
  clearCues() {
    this.cues.length = 0;
  }

  /** The announcer opens the broadcast from the arena of the round. */
  openBroadcast() {
    // a place of the campaign has no line of its own: no broadcast greets it
    const arena = (ANNOUNCER_ARENA as Partial<Record<ArenaId, string>>)[this.world.venue.id];
    this.parts.radio.announce(this.pick(arena ? [arena, ...ANNOUNCER_OPEN] : [...ANNOUNCER_OPEN]), null);
  }
}
