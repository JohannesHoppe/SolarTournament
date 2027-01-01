import * as THREE from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Bloom } from '../view/bloom';
import { Graphics } from '../view/graphics';
import type { BenchFeature, Look } from '../view/quality';
import type { Assets, ShipType } from '../assets';
import { AsteroidField } from '../world/asteroids';
import { Sound } from '../sound/audio';
import { Bot, BOT_NAMES, skillsOf, Turns, type Ring, type Skills } from '../ship/bots';
import { BlastLights, novaLight } from '../view/blastlight';
import { Effects } from '../view/effects';
import { Glitch } from '../view/glitch';
import { GradedOutputPass } from '../view/grade';
import { Datamosh } from '../view/datamosh';
import { GuideLine } from '../view/guide';
import { ReferencePlane } from '../view/plane';
import { OrbitPath } from '../view/orbitpath';
import { LapTimer, parseLaps } from './laps';
import type { Tether } from './hook';
import { HookPlay } from './hooks';
import { Hud, meters } from '../view/hud';
import { Radio, type MusicCue } from '../music/radio';
import { DJ_IDLE, type DjState } from '../music/dj';
import { Crowd } from '../music/crowd';
import type { Spoken } from '../music/band';
import { COMPUTER, ANNOUNCER_CAPTURE, ANNOUNCER_FLARE, ANNOUNCER_FLEET, ANNOUNCER_OUT, ANNOUNCER_PERFECT, ANNOUNCER_START, ANNOUNCER_SURVIVOR, type Cast, CAST_NAMES, UNSEEN } from '../music/lines';
import { loadBust } from '../view/products';
import type { SceneName } from '../campaign/scenes';
import type { Stage } from '../view/stage';
import { Speaker } from '../sound/speaker';
import { showRecorded, showTransmission } from '../music/transmission';
import { IDLE, Input, type Action, type Command, type Controls, type Device } from '../input/input';
import { labelKeys, watchKeyboardLayout } from '../input/keys';
import { Decoys } from './decoys';
import { Joining } from './joining';
import { ShipContacts } from './contacts';
import type { Cabin, Sparks } from './ports';
import { BLACK_GLITCH, cloneLabel, cloneNumber, hullOf, PROLOGUE, startsAtOnce } from '../campaign/campaign';
import { Hunt } from '../campaign/hunt';
import { Ship, type ShipState } from '../ship/ship';
import { Director } from './director';
import { Broadcast } from './broadcast';
import { CloneHands } from './hands';
import type { Ground } from '../ship/flight';
import { Session, TOURNAMENT_SIZE, type RoundState } from '../net/session';
import { shownTint, TINTS } from '../ship/tints';
import { Online, type OnlineGame } from '../net/online';
import { roomFragment, roomLink, type Room } from '../net/room';
import { Space } from '../world/space';
import { Haze, installHaze } from '../view/haze';
import { installSkylight } from '../view/skylight';
import { installShipMirror } from '../view/shipmirror';
import { Reentry } from '../view/reentry';
import { Arena, type Bounds } from '../world/arena';
import { Belt } from '../world/belt';
import { FlightSchool, schoolSteps, type SchoolCourse } from './school';
import { defaultRivals, houseRivals, type SoloChoice } from './solo';
import { SponsorBreak } from './sponsorbreak';
import { Wrecks, type Wreck, type WreckState } from '../world/wrecks';
import { ScrapeMarks } from '../world/traces';
import { arenaById, arenasFor, ARENAS, DEFAULT_ARENA, FIGHT_WORLDS, TOURNAMENT_ARENAS, type ArenaId, type ArenaProfile, type Reference } from '../world/arenas';
import { lightHer } from '../world/occator';
import { Landmarks } from '../world/landmarks';
import { Mining } from '../world/mining';
import { Lensing } from '../view/lensing';
import { Radar } from '../view/radar';
import { KillCam } from '../view/killcam';
import { TITLE_WIDE } from '../view/showcase';
import { storageGet, storageSet } from '../storage';
import { CAMPAIGN_KEY } from '../campaign/finds';
import { Earned, HANGAR_KEY, perksOf, SCHOOL_DONE_KEY } from './hangar';
import { TORPEDOES, Torpedoes, type Homing, type Torpedo } from './torpedoes';
import { Probes, type ItemKind, type ProbeState } from './items';
import type { Asteroid, FieldState, ShovedState } from '../world/asteroids';
import { RacingLine } from './racingline';
import { feltBlow } from '../ship/impact';
import { Charges } from './charges';
import { Course, FINISH_GATES, GATE_RADIUS, GATES, LAPS, type RoundMode } from './race';
import { Fleet } from './fleet';
import { FieldContacts, ringFixture } from '../world/contacts';
import type { FieldSlice } from '../world/fieldsync';
import { CometView } from './cometview';
import { CometPlay } from './cometplay';
import { Environment, outside as outsideOn } from './environment';
import { Warnings } from './warnings';
import { BASE_RADIUS, Flags } from './flags';
import { clonesLeft } from './survival';
import { FlareView } from '../world/flare';
import { strayPixels } from '../world/groundlod';
import { RoundSolids } from './roundsolids';
import { Attackers, onDrive, sparesClones, sparesDrives } from './laser';
import { Weapons } from './weapons';
import { Combat } from './combat';
import { BotBrief, shipAhead, type Raiders, type Rivals } from './botbrief';
import { Arsenal, Charging } from './arsenal';
import { FieldLink, takeMotion } from './fieldlink';
import { START_BACK, START_RING, START_SILENCE, startLight } from '../sound/epic';
import { CROWD_COUNT, CROWD_INTRO, RoundOpening, START_AT, START_KICK } from './opening';
import { LAPS_KEY, RacePlay } from './raceplay';
import { clonesLeftText, SurvivalPlay } from './survivalplay';
import { fanfare, FlagPlay } from './flagplay';
import { FleetPlay } from './fleetplay';
import { Spawner } from './spawn';
import { ALLY_TEAM, DrillActors, Finds, JUMPER_TEAM } from '../campaign/drillhost';
import { skillScales } from '../campaign/texts';
import { CampaignRun, lacking } from '../campaign/run';
import { Remains } from '../campaign/remains';
import { ParlorView } from '../view/parlor';
import { ReclaimView } from '../view/reclaim';
import { RoundClock, steps, wallClock } from './roundclock';
import { Helm, type HelmCues } from './helm';
import { markedName } from '../view/marks';
import { Coach } from './coach';
import { Chatter, type ChatterMoment } from '../sound/chatter';
import { Alarms } from './alarms';
import { Moments, type Moment } from './moments';
import { Streaks } from './streaks';
import { Ease } from './kills';
import { devlog } from '../devlog';
import { recorder, shipState, type InputFrame } from '../recorder';
import { CAMERA_FOV } from '../view/chase';
import { viewport } from '../view/screen';
import { CameraRig } from '../view/camera';
import { RoundMarks } from './marks';
import { RoundHud } from '../view/roundhud';
import { t } from '../i18n/i18n';
import type { DeathCause } from './deaths';
import { ShareButton, type ShareWhere } from '../share';
import { MODE_NAMES, roomLine, Tournament } from './tournament';
import { HangarPlate } from '../view/hangarplate';
import { Scoreboard } from '../view/scoreboard';
import { TournamentsPlate } from '../view/tournaments';
import { Board } from '../view/board';
import { MoneyReadout, type MoneySounds } from '../view/money';
import { linking } from '../view/linking';
import { MemoryCard } from '../view/memories';
import { PaydayCard } from '../view/payday';
import { RoundPlate, SchoolPlate, SoloPlate } from '../view/plates';
import { invitedRoom, Menu, type State } from '../view/menu';
import { Render } from '../view/render';
import { RoundFx } from '../view/roundfx';
import { Roster } from './roster';
import { Teacher } from './teacher';
import { ShipStep } from './shipstep';
import { roundWorld, type RoundWorld } from './roundworld';

/** A solo round's arena by chance: a deathmatch half the time over a world, as a tournament's (see arenaOfRound), every other mode one of its arenas. */
const chanceArena = (mode: RoundMode): ArenaProfile => (mode === 'deathmatch' ? pick(Math.random() < 0.5 ? FIGHT_WORLDS : ARENAS) : pick(arenasFor(mode)));
/** The idle link to the clone hangar glitches now and then, every 5 to 14 s. */
const IDLE_GLITCH_MIN = 5;
const IDLE_GLITCH_RANGE = 9;
/** Drive lights in the scene: one for every place of a tournament, and one more for a watching Host's clone. */
const ENGINE_LIGHTS = TOURNAMENT_SIZE + 1;
/**
 * A Host who comes in after a round's opening (online) hears the announcer open the broadcast
 * this long after the launch (s), once the flight computer is through, and sees the arena's name
 * ARENA_TITLE_DELAY after it; the opening's intro does both for everyone else.
 */
const ANNOUNCER_OPEN_DELAY = 7;
const ARENA_TITLE_DELAY = 4.5;
/**
 * The camera sees this far (units, 35 km): the horizon of Jupiter's cloud deck, 40 km in
 * radius, lies up to 17 km off for a ship at the arena's edge (see arenas.ts), and its auroras
 * and moons are drawn on the sky within it (see world/jupiter).
 */
const CAMERA_FAR = 700000;
/** Whether the Host asks for less motion (see Game.reducedMotion). */
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
/** How often the hangar's and the completed courses' entries are looked at for a change made in the own tab, which raises no storage event (ms). */
const EARNED_WATCH_MS = 2000;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** One of several lines, at random; only the local voice says it. */
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const scratch = new THREE.Vector3();
const gravity = new THREE.Vector3();
const normal = new THREE.Vector3();
const relative = new THREE.Vector3();
/** The beams of the flight school's gunner: red, the color of danger. */
const DRILL_GUNNER_COLOR = new THREE.Color(1, 0.2, 0.25);
/**
 * A gunner's hit is a twitch of the link: a weak glitch for a frame or two (strength, seconds).
 * Live Target's tourists fire 2.5 shots a second, so anything longer would keep the picture
 * broken up the whole job and the Host blind to where it flies.
 */
const DRILL_HIT_GLITCH = 0.12;
const DRILL_HIT_SECONDS = 0.06;

export class Game implements OnlineGame {
  /** The picture: the renderer, the composer's passes, the scene drawn once a frame (see view/render). */
  private readonly render: Render;
  /** The round's looks and the air's sounds besides the HUD: novas, charges' lamps, the flare, exhaust, dust, patter, a planet's air (see view/roundfx). */
  private readonly fx: RoundFx;
  readonly renderer: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  private readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 10, CAMERA_FAR);
  readonly space = new Space();
  private readonly arena = new Arena();
  private readonly belt: Belt;
  readonly field: AsteroidField;
  /** The field's pieces meeting each other and the rings, decided by the lead browser or a solo round (see world/contacts). */
  readonly contacts = new FieldContacts();
  private readonly effects: Effects;
  /** Ships flying hot through a planet's air: their plasma, glowing hulls and fireballs (see view/reentry). */
  private readonly reentry: Reentry;
  private readonly replayEffects: Effects;
  private readonly killcam: KillCam;
  readonly torpedoes: Torpedoes;
  /** The decoys in flight (see game/decoys). */
  readonly decoys: Decoys;
  /** The item probes of the round (see game/items). */
  readonly probes = new Probes();
  /** The last picture was the kill cam's. */
  replaying = false;
  readonly wrecks = new Wrecks();
  /** The marks hulls leave where they glide on a world's ground (see world/traces). */
  readonly scrapes = new ScrapeMarks();
  /** The arena the round is played in (see enterArena), and its scenery. */
  venue: ArenaProfile = DEFAULT_ARENA;
  private readonly landmarks: Landmarks;
  /** The Rockborn's mining on the Belt's rocks (see world/mining). */
  readonly mining = new Mining();
  /** The haze of an arena's air in the picture (see view/haze). */
  readonly haze = new Haze();
  /** Tone mapping, the arena's color grade and the screen's encoding, in one pass (see view/grade). */
  private readonly output = new GradedOutputPass();
  private readonly lensing = new Lensing();
  private readonly sponsors = new SponsorBreak();
  private readonly hud = new Hud();
  readonly input: Input;
  private readonly timer = new THREE.Timer();

  state: State = 'menu';
  time = 0;
  /** When the running round ends (game time; see game/roundclock). */
  get roundEndsAt() {
    return this.clock.endsAt;
  }
  set roundEndsAt(at: number) {
    this.clock.endsAt = at;
  }
  /** The same moment on the round's real-time clock. */
  get roundEndsAtWall() {
    return this.clock.endsAtWall;
  }
  /** Online tournament this browser takes part in, or null offline. */
  online: Online | null = null;
  /** The tournament this browser is in: its code, name and rules (see net/room). */
  room: Room | null = null;
  /** The plate of a solo round's choices (see view/plates). */
  readonly soloPlate = new SoloPlate(this.roundWorld(), () => this.launchSolo());
  /** The solo round chosen (see SoloPlate). */
  get solo() {
    return this.soloPlate.solo;
  }
  set solo(choice: SoloChoice) {
    this.soloPlate.solo = choice;
  }
  /** The list of tournaments, the form that starts one, and the lobby (see view/tournaments). */
  private readonly tournaments = new TournamentsPlate(this.roundWorld(), {
    goOnline: (room, created) => void this.goOnline(room, created),
  });
  /** From the click on a tournament to its first round (see game/joining). */
  private readonly joining = new Joining<Session>({
    connecting: (on) => {
      this.menu.connecting(on);
      // the list hides the menu, whose button says it otherwise
      if (on) this.tournaments.notice(t('Connecting…'));
    },
    address: (room) => history.replaceState(null, '', `${location.pathname}${location.search}${room ? roomFragment(room) : ''}`),
    // the worlds a round may lead to
    prepare: async () => {
      await this.landmarks.prepare(TOURNAMENT_ARENAS);
      await this.field.prepare(TOURNAMENT_ARENAS.map((arena) => arena.layout));
    },
    // ?local=1 connects tabs of this browser instead of going over the internet
    connect: (code) => Session.join(code, new URLSearchParams(location.search).has('local')),
    enter: (session, room) => {
      this.room = room;
      this.online = new Online(session, this, room.bots);
      this.tournaments.show(false);
      this.startRound('online');
    },
    invite: async () => {
      if (await this.share.copy()) this.hud.flashMessage(this.time, t('Invite link copied. Send it to your friends.'), 3);
    },
    failed: (session) => {
      // a session that never got going is left at once, so no relay stays connected
      if (this.online) this.showMenu();
      else session?.leave();
      const lost = t('Could not connect to the tournament. Try again in a moment.');
      this.menu.notice(lost);
      this.tournaments.notice(lost);
      this.speaker.say(COMPUTER.noLink, 'urgent');
    },
  });
  /** What the game master as the round's DJ put on air (see music/dj): online the lead browser's, followed by the others from its round state. */
  get dj(): DjState {
    return this.broadcast.dj;
  }
  /** What the running round is, its course when it is a race, its bases and cores in Capture the Flag. */
  roundMode: RoundMode = 'deathmatch';
  course: Course | null = null;
  flags: Flags | null = null;
  /** The President's battleship in his Fleet. */
  fleet: Fleet | null = null;
  /** The tournament was full: the own Host watches a pilot (see game/director) instead of flying. */
  get spectating() {
    return this.director.spectating;
  }
  /** Number of the running online round; a new number resets the scores (see game/tournament). */
  get roundId() {
    return this.tournament.roundId;
  }
  /** The round's ships (see game/roster). */
  get ships() {
    return this.roster.ships;
  }
  /** The bots this browser runs (see game/roster). */
  get bots() {
    return this.roster.bots;
  }
  /** Whose turn it is among the bots to look and decide (see bots, Turns). */
  private readonly turns = new Turns();
  me: Ship | null = null;
  cockpit = false;
  /**
   * What the Host owns and the courses of the flight school it completed, the ship it flies and
   * the ship on show above the logo, as the browser keeps them (see game/hangar, Earned).
   */
  private readonly owned = new Earned({
    magpieDone: () => this.campaign.done.includes('firstRound'),
    read: (cheated) => {
      this.menu.tampered(cheated);
      if (cheated || !this.showcase) return;
      this.hangarPlate.render();
      this.schoolPlate.showProgress();
    },
  });
  /** What the Host owns (see Earned). */
  get hangar() {
    return this.owned.hangar;
  }
  /** The campaign as the browser keeps it (see campaign/run). */
  get campaign() {
    return this.run.campaign;
  }
  /** The mission of the campaign flown now (null: none). */
  get mission() {
    return this.run.mission;
  }
  /** What the running mission's pay is cut by, and the ratings its moments earned from style (see campaign/run). */
  get missionFine() {
    return this.run.missionFine;
  }
  get missionStyle() {
    return this.run.missionStyle;
  }
  /** The black boxes and data chips of the place flown at in the campaign (see campaign/hunt), and those Nicole has named on this visit to it. */
  readonly hunt = new Hunt();
  /** The ship on show above the logo, the Host's tint and the hangar's plate (see view/hangarplate). */
  private readonly hangarPlate = new HangarPlate(this.owned, this.roundWorld());
  /** The flight school's plate (see view/plates). */
  private readonly schoolPlate = new SchoolPlate(this.roundWorld(), this.owned, (course) => this.startSchool(course));
  /** The campaign's star map, the Gullet's plate and a caller's hologram (see view/board); built in the constructor, with the speaker and the input. */
  private readonly board: Board;
  /** The bar's talk and the things to touch in it (see view/parlor); built in the constructor, with the page. */
  private readonly parlor: ParlorView;
  /** The sounds of the campaign's money on screen: the debt growing, a sum counting (see view/money). */
  private readonly moneySounds: MoneySounds = {
    rise: () => {
      this.sound.beep(196, 0.14, 0.22);
      this.sound.beep(147, 0.24, 0.22, 0.12);
    },
    tick: () => this.sound.beep(1320, 0.02, 0.05),
  };
  /** The wallet and the debt on the HUD while a job of the campaign is flown (see view/money). */
  private readonly hudMoney = new MoneyReadout($('hud-money'), this.moneySounds);
  /** The payday card after a job is paid (see view/payday). */
  /** A good memory just won, large on the screen (see campaign/memories). */
  private readonly memoryCard = new MemoryCard({ beep: (...tone) => this.sound.beep(...tone) });
  private readonly paydayCard = new PaydayCard({
    tick: () => this.sound.beep(1568, 0.02, 0.05),
    burn: () => {
      this.sound.beep(110, 0.6, 0.25);
      this.sound.beep(880, 0.3, 0.12, 0.5);
    },
    next: (board) => this.run.afterPayday(board),
  });
  /** The plates over the pause menu: a new round and the DJ's (see view/plates); built in the constructor, with the broadcast. */
  private readonly roundPlate: RoundPlate;
  /** The menu, the radio's box, the controls sheet and the screens (see view/menu); built in the constructor, with the plates. */
  private readonly menu: Menu;
  /** The ship on show above the logo (see view/showcase), once the menu is built. */
  private get showcase() {
    return this.hangarPlate.showcase;
  }
  /** The standings, the scoreboard and the coins a round paid (see view/scoreboard). */
  private readonly scoreboard = new Scoreboard(this.roundWorld(), this.owned, {
    escaped: () => this.radio.announce(ANNOUNCER_FLEET.escaped, null),
    paid: () => this.hangarPlate.render(),
    finale: () => this.crowd.finale(),
    roundOver: () => this.sayChatter('roundOver'),
  });
  /**
   * The share button at the end of the radio box, on every screen: the game's link, or in a
   * running tournament the tournament's. While its menu is open the mouse does not steer, so the
   * Host can reach it; the round runs on.
   */
  private readonly share = new ShareButton(
    $('now-playing'),
    () => this.shareWhere(),
    (open) => this.input.steerWithMouse(this.state === 'playing' && !open && !this.pointing),
  );
  /** What explosions and hits throw on rock and hulls near them. */
  private readonly blastLights = new BlastLights(() => motionQuery.matches, this.camera.position);
  /** The drive lights, always in the scene; ships borrow them (see Roster.lend). */
  private readonly engineLights: THREE.PointLight[] = [];
  /** The autopilot flies the own ship where its nose points; free drift without it (see game/helm). */
  get autopilot() {
    return this.helm.autopilot;
  }
  set autopilot(on: boolean) {
    this.helm.autopilot = on;
  }
  /** The brake as a switch: off, braking, or turning back to the attitude it began in (see game/helm). */
  get brakePhase() {
    return this.helm.brakePhase;
  }
  set brakePhase(phase: 'off' | 'brake' | 'return') {
    this.helm.brakePhase = phase;
  }
  /** How much the bots go easy on the Host in a solo round (see game/kills, Ease). */
  readonly ease = new Ease();
  /** Who calls the ship as a hologram right now (see Board.showCaller). */
  get caller() {
    return this.board.caller;
  }
  /** Strength of the camera jolt after the own laser hit something, 0..2. */
  kick = 0;
  /** The number of a race's countdown last shown (0 once the race runs; see game/opening). */
  get countdown() {
    return this.opening.countdown;
  }
  /** The clamps of a round's opening hold every ship (see game/opening). */
  private clamped = false;
  /** The solar flare's plasma as the screen shows it. */
  readonly flare = new FlareView();
  /** When each ship lost its last clone (game time, s): who held out longer places higher. */
  readonly outAt = new Map<Ship, number>();
  /**
   * The own clone's alarms, raised anew every frame (see game/alarms.ts); any part of the game
   * raises its own danger here, and the HUD and the headset show the worst.
   */
  readonly alarms = new Alarms();
  private readonly radar = new Radar($<HTMLCanvasElement>('radar'));
  /** What the round's screen marks: the ships in sight, the radar's marks, the crosshair, the references, the readouts (see game/marks). */
  private readonly marks = new RoundMarks(this.roundWorld(), {
    subject: () => this.subject(),
    torpedoTarget: (ship) => this.weapons.torpedoTarget(ship),
    itemName: (kind) => this.arsenal.itemName(kind),
  });
  /** What the round's screen shows of it once a frame (see view/roundhud); built in the constructor, with the renderer and the input. */
  private readonly roundHud: RoundHud;
  /** The comet of the round as the scene shows it. */
  private readonly cometView = new CometView();
  /** The running flight school, or null in a tournament round. */
  school: FlightSchool | null = null;
  /** The flight school as the round runs it: the drills' context, its marker and line, the rock the own clone broke (see game/teacher); built in the constructor, with the speaker, the input and the board. */
  readonly teacher: Teacher;
  /** Rocks the own clone broke so far, and where it broke the last (see game/teacher). */
  get rocksBroken() {
    return this.teacher.rocksBroken;
  }
  set rocksBroken(rocks: number) {
    this.teacher.rocksBroken = rocks;
  }
  get brokenAt() {
    return this.teacher.brokenAt;
  }
  /** The own clone's mining charges (see game/charges, mineOwn). */
  readonly charges = new Charges();
  /** The own clone's beams that struck what stands on a rock, a rig or a buoy, so far (see game/combat). */
  get rigBeams() {
    return this.combat.rigBeams;
  }
  set rigBeams(beams: number) {
    this.combat.rigBeams = beams;
  }
  /** The own ship flies the campaign's hull this round (a mission's drills or a trial's round): its clones lost count as scars and cost their print (see CampaignRun.cloneLost). */
  campaignHull = false;
  /** The scene in person the clone stands in (see campaign/scenes), or null in the cockpit. */
  stage: Stage | null = null;
  /** The scene in person the clone stands in, if any (its music, see SCENE_MUSIC). */
  stageName: SceneName | null = null;
  /** Speed of game time; 0 freezes the simulation while rendering continues. */
  timeScale = 1;
  /** The picture has to be drawn again even in a still pause (see frame). */
  private redraw = true;
  private glitched = false;
  private readonly glitch = new Glitch();
  private readonly datamosh = new Datamosh(this.camera);
  private readonly bloom = new Bloom(this.output);
  /** The picture's quality: the rung of the ladder, the governor, the Host's choice (see view/graphics). */
  readonly graphics: Graphics;
  /**
   * What the benchmark (bench.ts) switches off, or for the occasional effects on, one at a
   * time, to see what each costs; empty while the game is played.
   */
  readonly bench = new Set<BenchFeature>();
  /** The benchmark's camera: it flies a fixed path instead of following a ship (see bench.ts). */
  benchCamera: ((camera: THREE.PerspectiveCamera) => void) | null = null;
  /** The frame's own work (ms): script, simulation and the draw calls' submission. */
  lastFrameMs = 0;
  /** The racing line to the next gate. */
  private readonly guide = new GuideLine();
  /** The reference plane's grid and the drop lines to it (see RoundHud.orient). */
  private readonly plane = new ReferencePlane();
  /** The flight computer's lines in space (the reference plane, the orbit), drawn after the lens (see the composer). */
  private readonly hudScene = new THREE.Scene();
  /** The orbit the readout sees, drawn into space (see view/orbitpath). */
  private readonly orbitPath = new OrbitPath();
  /** The own laps in a race, against the best lap of the arena. */
  laps: LapTimer | null = null;
  private readonly radio: Radio;
  /** The stadium on Earth, heard through the broadcast (see Crowd). */
  private readonly crowd: Crowd;
  /** The flight computer's voice: reads out what the screen shows. */
  private readonly speaker: Speaker;
  /** The round's broadcast: the announcer, the crowd, what the radio plays, the cues on the round's clock (see game/broadcast). */
  private readonly broadcast: Broadcast;
  /** Nicole's briefings and tips in real rounds. */
  private readonly coach = new Coach();
  /** Nicole's chatter at the moments that come again and again: varied, seldom praise, often silent (see sound/chatter). */
  private readonly chatter = new Chatter();
  /** The own pilot's grudges, for its big moments. */
  private readonly moments = new Moments();
  /** The kill streaks of the ships this browser runs, for their bonus and the own pilot's moments. */
  private readonly streaks = new Streaks();
  /** The development log (see devlog.ts): `game.log` in the console; null in production. */
  readonly log = devlog;
  /** The input recorder (see recorder.ts): `game.recorder` in the console; null in production. */
  readonly recorder = recorder;
  /** The recorder's step under way (see record), null between steps. */
  private recording: InputFrame | null = null;
  /** The rings of the round (see Bot.rings). */
  rings: Ring[] = [];
  /** The people a drill sets out: the target drone, the sparring bot, a mission's raiders, race rivals, wingman and flock (see campaign/drillhost). */
  readonly actors = new DrillActors(this.roundWorld(), {
    gunnerShot: (from, to, hit) => {
      this.effects.beam(from, to, DRILL_GUNNER_COLOR);
      if (!hit) return;
      this.effects.sparks(hit, DRILL_GUNNER_COLOR, 40);
      this.glitch.trigger(DRILL_HIT_GLITCH, DRILL_HIT_SECONDS);
      this.sound.beep(220, 0.1, 0.2);
    },
  });
  /** The flight school's target drone (see DrillActors). */
  get drone(): Ship | null {
    return this.actors.drone;
  }
  /** A drill's flock (see DrillActors.flockShips). */
  get flockShips(): readonly Ship[] {
    return this.actors.flockShips;
  }
  /** A mission's raiders at a target (see DrillActors.jumpers). */
  get jumpers(): Raiders | null {
    return this.actors.jumpers;
  }
  /** A mission's race rivals (see DrillActors.racers). */
  get racers(): Rivals | null {
    return this.actors.racers;
  }
  /** Song of the running solo round. */
  soloSeed = 1;
  private nextIdleGlitch = 0;

  constructor(
    container: HTMLElement,
    readonly assets: Assets,
    private readonly sound: Sound,
  ) {
    // the parts built further down are read when drawn
    const game = this;
    this.render = new Render(container, this.roundWorld(), {
      scene: this.scene,
      camera: this.camera,
      hudScene: this.hudScene,
      lensing: this.lensing,
      bloom: this.bloom,
      output: this.output,
      datamosh: this.datamosh,
      glitch: this.glitch,
      space: this.space,
      arena: this.arena,
      mining: this.mining,
      hud: this.hud,
      guide: this.guide,
      cometView: this.cometView,
      wrecks: this.wrecks,
      probes: this.probes,
      haze: this.haze,
      sound,
      get landmarks() {
        return game.landmarks;
      },
      get graphics() {
        return game.graphics;
      },
      get effects() {
        return game.effects;
      },
      get belt() {
        return game.belt;
      },
      get torpedoes() {
        return game.torpedoes;
      },
    });
    this.renderer = this.render.renderer;
    this.composer = this.render.composer;
    this.glitch.onStatic = (strength) => this.sound.crackle(strength);
    this.radio = new Radio(sound.context, sound.headset, (song) => this.menu.announceSong(song), (spoken, delay) => this.subtitle(spoken, delay));
    sound.onBlow = (share, seconds) => this.radio.standBack(share, seconds);
    this.crowd = new Crowd(sound.context, this.radio.input);
    this.speaker = new Speaker(sound.context, sound.headset);
    this.broadcast = new Broadcast(
      this.roundWorld(),
      { clock: this.clock, tournament: this.tournament, radio: this.radio, crowd: this.crowd, coach: this.coach, run: this.run },
      this.cabin,
      {
        chatter: (moment, urgency) => this.sayChatter(moment, urgency),
        banner: (text, rank, note) => this.hud.banner(this.time, text, rank, note),
        renderDj: () => this.roundPlate.renderDj(),
      },
    );
    this.speaker.prepare();

    this.fx = new RoundFx(this.roundWorld(), {
      scene: this.scene,
      camera: this.camera,
      space: this.space,
      mining: this.mining,
      haze: this.haze,
      flare: this.flare,
      sound,
      charges: this.charges,
      get landmarks() {
        return game.landmarks;
      },
      get effects() {
        return game.effects;
      },
      get reentry() {
        return game.reentry;
      },
    });
    this.scene.background = this.fx.background;
    // the haze of an arena's air goes into the shaders before any compiles (see view/haze)
    installHaze();
    installSkylight();
    installShipMirror();
    this.field = new AsteroidField(assets.fieldSets);
    this.belt = new Belt(assets.belt.near, assets.belt.impostor);
    this.landmarks = new Landmarks(assets.planets);
    this.space.setStarmap(assets.sky);
    this.graphics = new Graphics(this.renderer, this.bloom, this.space, this.field, this.belt, this.plane, this.landmarks, this.mining, this.lensing, () => this.resize());
    this.effects = new Effects(assets.textures, this.blastLights);
    this.reentry = new Reentry(this.effects);
    // the kill cam fires the beams of its replay in effects of their own
    this.replayEffects = new Effects(assets.textures, this.blastLights);
    this.replayEffects.group.visible = false;
    this.scene.add(this.replayEffects.group);
    this.killcam = new KillCam(this.replayEffects);
    this.torpedoes = new Torpedoes(this.effects);
    this.decoys = new Decoys(assets.textures.glow);
    // the comet hangs in the scene only while one flies, the belt and the Belt's mining only in their arenas (see Render.hang)
    this.scene.add(this.torpedoes.group, this.decoys.group, this.probes.group, this.guide.ribbon, this.hooks.cables.group, this.hunt.group, this.reclaim.group);
    this.hudScene.add(this.plane.group, this.orbitPath.line);
    this.scene.add(this.space.sky, this.space.dust, this.space.streaks, this.arena.mesh, this.landmarks.group, this.flare.mesh, this.space.lights, this.field.group, this.wrecks.group, this.scrapes.mesh, this.effects.group, this.blastLights.group, this.reentry.group);
    for (let i = 0; i < ENGINE_LIGHTS; i++) {
      const light = new THREE.PointLight(0x88bbff, 0, 2500, 2);
      this.engineLights.push(light);
      this.scene.add(light);
    }

    this.input = new Input(this.renderer.domElement);
    this.input.onAction((action) => this.onAction(action));
    this.parlor = new ParlorView({ camera: this.camera, run: this.run, speaker: this.speaker, sound: this.sound });
    this.board = new Board(this.roundWorld(), { run: this.run, finds: this.finds, speaker: this.speaker, input: this.input, hangar: this.hangarPlate, sounds: this.moneySounds, parlor: this.parlor });
    this.roundPlate = new RoundPlate(this.roundWorld(), this.broadcast, {
      solo: (arena, mode) => {
        this.scoreboard.render();
        this.solo.arena = arena;
        this.solo.mode = mode === 'mixed' ? this.solo.mode : mode;
        this.startRound('solo');
      },
      choose: (next) => {
        this.tournament.choose(next);
        this.resume();
      },
      flash: (text, seconds) => this.hud.flashMessage(this.time, text, seconds),
    });
    this.menu = new Menu(
      this.roundWorld(),
      { input: this.input, radio: this.radio, broadcast: this.broadcast, graphics: this.graphics, owned: this.owned, tournaments: this.tournaments, solo: this.soloPlate, school: this.schoolPlate, hangar: this.hangarPlate, board: this.board, round: this.roundPlate },
      {
        openOnline: () => this.openOnline(),
        launchSolo: () => this.launchSolo(),
        startSchool: (course) => this.startSchool(course),
        leftFullscreen: () => {
          if (this.state === 'playing') this.pause();
        },
        resume: () => this.resume(),
        endRound: () => this.endRound(),
        showMenu: () => this.showMenu(),
        retryTrial: () => this.run.again(),
        pause: () => this.pause(),
        lacking: () => this.lacking(),
      },
    );
    this.roundHud = new RoundHud(
      this.roundWorld(),
      { hud: this.hud, camera: this.camera, renderer: this.renderer, guide: this.guide, plane: this.plane, radar: this.radar, marks: this.marks, speaker: this.speaker, sound: this.sound, effects: this.effects, input: this.input, graphics: this.graphics, hooks: this.hooks, helm: this.helm, attackers: this.attackers },
      { aid: (module) => this.run.aid(module), booted: () => this.run.booted() },
    );
    this.teacher = new Teacher(
      this.roundWorld(),
      { run: this.run, helm: this.helm, warnings: this.warnings, actors: this.actors, weapons: this.weapons, race: this.race, finds: this.finds, owned: this.owned, charges: this.charges, mining: this.mining, alarms: this.alarms, combat: this.combat, voice: this.speaker, input: this.input, board: this.board },
      this.cabin,
      {
        glitch: (strength, seconds) => this.glitch.trigger(strength, seconds),
        crackle: (strength) => this.sound.crackle(strength),
        loseLink: (seconds, wordless) => this.roundHud.loseLink(seconds, wordless),
        enterArena: (arena) => this.enterArena(arena),
        respawn: (ship) => this.respawn(ship),
        schoolPlate: () => {
          this.showMenu();
          this.schoolPlate.show(true);
        },
        stage: (name) => this.setStage(name),
        blast: (at) => this.charging.blast(at, this.me, this.time),
        announce: (line) => this.radio.announce(line, null),
        countdown: (text, start) => this.count(text, false, start),
        perfectStart: (ship) => this.opening.perfect(ship),
        stall: (ship) => this.opening.stall(ship),
      },
    );
    this.owned.read();
    // another tab changed what is kept, or the Host did by hand (no event in the own tab: looked at every two seconds)
    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === HANGAR_KEY || event.key === SCHOOL_DONE_KEY) this.owned.read();
      if (event.key === null || event.key === CAMPAIGN_KEY) this.run.reread();
    });
    setInterval(() => this.owned.watch(), EARNED_WATCH_MS);
    this.bindMenu();
    // the page's keys (the pause menu's) and an open controls sheet name the keys as the Host's
    // keyboard prints them, again whenever that becomes known or changes; the HUD and the flight
    // school draw theirs again by themselves
    labelKeys();
    watchKeyboardLayout(() => {
      labelKeys();
      this.menu.relabelSheet();
    });

    window.addEventListener('resize', () => this.resize());
    // a hidden tab runs no frames: a solo round pauses instead of running out unseen
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      // a hidden tab draws no frames, so nothing would turn the drive's roar, the air's wind and
      // plasma or the stadium down: an online round runs on without the picture, and they fall
      // silent until the tab is back (the next frame sounds them again)
      this.sound.setEngine(0, 0);
      this.sound.setGround(0, 0, 0);
      this.fx.quietAir();
      this.crowd.air(false);
      if (this.state === 'playing' && !this.online) this.pause();
    });
    this.resize();
    this.showMenu();
    this.timer.connect(document);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** The menu and its plates, bound in the page's order. */
  private bindMenu() {
    this.menu.bindSettings();
    // the Host's tint, the ship on show above the logo, and the hangar
    this.hangarPlate.bind(this.assets, this.graphics);
    this.menu.bindModes(this.tournaments.roomMode);
    this.soloPlate.bind();
    this.schoolPlate.bind();
    this.menu.bindOnline();
    this.board.bind();
    this.paydayCard.bind();
    this.tournaments.bind();
    this.menu.bindPause();
    this.hangarPlate.placePadControls();
    window.matchMedia(TITLE_WIDE).addEventListener('change', () => this.hangarPlate.placePadControls());
    this.roundPlate.bind();
    this.menu.bindRadio(() => void this.share.share());
  }

  /** A course of the flight school starts. */
  private startSchool(course: SchoolCourse) {
    this.schoolPlate.course = course;
    this.run.mission = null;
    this.startRound('school');
  }

  /** What the controls sheet shows struck through (see campaign/run, lacking): the ship flown now, or in the menu the ship picked as the hangar fits it. */
  private lacking(): Set<Command> {
    const me = this.state !== 'menu' ? this.me : null;
    const perks = me?.perks ?? perksOf(this.hangar, this.owned.selectedShip, false);
    return lacking(perks, me ? this.hookCarried(me) : perks.hook, this.charges);
  }

  /** A ship has the hook: gear bought in the hangar, or lent by the flight school for its drills (never in a mission of the campaign, whose ship has what it was fitted with). */
  private hookCarried(ship: Ship): boolean {
    return this.hooks.carried(ship);
  }

  /** The campaign's star map, opened or closed (see view/board); the browser tests open it. */
  private showBoard(open: boolean) {
    this.board.show(open);
  }

  /** The own clone's hands between the Host's stick and the flight computer (see game/hands); a hiccup jolts the link. */
  private readonly hands = new CloneHands(this.roundWorld(), () => {
    this.glitch.trigger(0.25, 0.2);
    this.cabin.jolt(0.4);
  });

  /** The menu's online button: straight into the invited tournament, else the list of tournaments. */
  private openOnline() {
    const invited = invitedRoom();
    if (invited) void this.goOnline(invited, false);
    else this.tournaments.show(true);
  }

  /** Joins a tournament room, then starts playing in it; `created` invites friends at once. */
  private goOnline(room: Room, created: boolean) {
    // still inside the click: later, after connecting, the browser would refuse
    if (this.input.touchActive) this.menu.enterFullscreen();
    return this.joining.join(room, created);
  }

  /**
   * A solo round of `mode` in `arena` (null: by chance) against the rivals chosen, started at
   * once, without the menu: what the browser tests and the balance runs start their rounds with,
   * so no click on a button decides which scenario runs.
   */
  playSolo(mode: RoundMode, arena: ArenaId | null) {
    this.solo = { ...this.solo, mode, arena };
    this.startRound('solo');
  }

  /** The solo plate's button: the round chosen, the link's screen first where its arena is entered for the first time (or drawn by chance). */
  private launchSolo() {
    linking(this.solo.arena, () => this.startRound('solo'));
  }

  /** The arena the benchmark's round is starting in, whatever a solo round may be played in. */
  private benchArena: ArenaProfile | undefined;

  /**
   * The benchmark's round (see bench.ts): a solo round of `mode` in `arena` against the default
   * rivals, the Host's clone watching, so the bots fight and nothing ends the round early; in one
   * of the campaign's places too, where no Host plays a solo round; with a `room`, that scene in
   * person over it, seen through the clone's eyes.
   */
  benchRound(arena: ArenaId, mode: RoundMode, room: SceneName | null = null) {
    this.solo = { mode, arena, rivals: defaultRivals() };
    this.benchArena = arenaById(arena);
    this.startRound('solo');
    this.benchArena = undefined;
    this.spectate(true);
    this.setStage(room);
  }

  /** What the benchmark's camera rides along over a world (see bench.ts): the race's racing line, else the arena's edge. */
  benchRide(): { line: RacingLine | null; bounds: Bounds | null } {
    return { line: this.course?.line ?? null, bounds: this.venue.bounds ?? null };
  }

  /** Back to the menu, as the benchmark measures the title screen. */
  benchMenu() {
    this.showMenu();
  }

  /** The benchmark switches a feature off (or an occasional effect on, see BENCH_ON); `active` false restores it. */
  setBench(feature: BenchFeature, active: boolean) {
    if (active) this.bench.add(feature);
    else this.bench.delete(feature);
    const knobs: Partial<Record<BenchFeature, Partial<Look>>> = {
      bloom: { bloom: 0 },
      shadows: { shadows: 0 },
      lacquer: { lacquer: false },
      mirrors: { mirrors: false },
      detail: { rocks: 0 },
      resolution: { pixelRatio: this.graphics.pixelRatio / 2 },
      traces: { traces: false },
    };
    const knob = knobs[feature];
    if (knob) {
      const override = { ...this.graphics.override };
      for (const key of Object.keys(knob) as (keyof Look)[]) delete override[key];
      this.graphics.override = active ? { ...override, ...knob } : override;
      this.graphics.apply(true, true);
    }
    if (feature === 'audio') void (active ? this.sound.context.suspend() : this.sound.context.resume());
  }

  /**
   * All places are taken by Hosts who came first: the own clone watches a pilot of the
   * tournament (Tab switches) until a place comes free, then it is printed and flies.
   */
  spectate(watching: boolean) {
    this.director.spectate(watching);
  }

  /** The mouse is a pointer for buttons over the round: the campaign's plates', the payday card's. */
  private get pointing(): boolean {
    return this.board.pointing || this.run.paydayShown;
  }

  /** A sponsor break in progress ends without booting a clone; HUD and mouse come back. */
  private endSponsorBreak() {
    if (!this.sponsors.visible) return;
    this.sponsors.hide();
    this.killcam.stop();
    if (this.state === 'playing') {
      this.hud.show(true);
      this.input.steerWithMouse(true);
    }
  }

  /** The ship the screen shows: the pilot a watching Host follows, else the own one (see game/director). */
  private subject(): Ship {
    return this.director.subject();
  }

  /**
   * Where the share button shares from: a running tournament shares its own link (on the page
   * the game runs on, with the room in the fragment), everything else the game.
   */
  private shareWhere(): ShareWhere {
    if (this.online && this.room) return { name: this.room.name, public: this.room.public, link: roomLink(this.room, `${location.origin}${location.pathname}${location.search}`) };
    if (this.state === 'menu') return this.schoolPlate.open ? 'school' : this.soloPlate.open ? 'solo' : 'menu';
    return this.school ? 'school' : 'solo';
  }

  /** Leaves the tournament, and forgets its code, so the menu leads with the own choice again. */
  private leaveOnline() {
    this.joining.abandon();
    // the own clone watches only in a tournament (or the benchmark's round): it flies the next
    this.director.spectating = false;
    if (!this.online) return;
    this.online.leave();
    this.online = null;
    this.room = null;
    this.tournaments.update();
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    this.menu.leftOnline();
  }

  /** Whatever the radio says also runs across the screen, in neon, while it is spoken. */
  private subtitle(spoken: Spoken, delay: number) {
    showTransmission(spoken, delay, this.radio.song?.title ?? null, this.broadcast.announcedName);
  }

  /** What the radio plays now (see Broadcast.musicCue). */
  private musicCue(): MusicCue | null {
    return this.broadcast.musicCue();
  }

  /** A blow to the clone shakes the link to it: the picture breaks up, the radio drops out. */
  private linkHit(strength: number, seconds: number) {
    this.glitch.trigger(strength, seconds);
    this.radio.dropout(0.05 + 0.2 * strength);
  }

  /** Shows the controls sheet at a device's tab, or hides it (see view/menu); the browser tests open it. */
  showControlsSheet(open: boolean, device?: Device) {
    this.menu.showControlsSheet(open, device);
  }

  /** A gamepad's button starts the sound; where the browser wants a key or a click for it all the same, the screen says so, once. */
  private wakeSound() {
    this.sound.unlock();
    if (this.soundAsked) return;
    this.soundAsked = true;
    setTimeout(() => {
      if (!this.sound.locked) return;
      const text = t('Press a key or click for sound');
      if (this.state === 'menu') this.menu.notice(text);
      else this.hud.flashMessage(this.time, text, 5);
    }, 1000);
  }
  private soundAsked = false;

  /** What a key or button does: the menu's screens through view/menu, a round flown here. */
  private onAction(action: Action) {
    if (this.input.device === 'gamepad' && this.sound.locked) this.wakeSound();
    // a talk in person takes Enter, and a gamepad's A and d-pad, for its answers
    if (this.state === 'playing' && this.parlor.act(action, this.input.device)) return;
    if (this.menu.act(action)) return;
    // in the Gullet Escape leaves by its plate, as its button does; nothing else is asked of a key there
    if (this.board.gulletOpen) {
      if (action === 'pause' || action === 'back') this.board.leaveGullet();
      return;
    }
    if (action === 'pause') this.pause();
    // the payday card hears Enter itself (see view/payday); a gamepad's A comes this way, and does not also fire
    if (action === 'confirm' && this.state === 'playing' && this.run.paydayShown) {
      this.input.holdFire();
      this.paydayCard.confirm();
      return;
    }
    // in the sponsor break the kill cam runs behind the ad: Enter boots the clone
    if (this.sponsors.visible) {
      if (action === 'confirm') this.sponsors.confirm();
      return;
    }
    if (this.killcam.active) {
      if (action === 'confirm') this.killcam.stop();
      return;
    }
    // a watching Host has no cockpit of its own
    if (action === 'camera' && !this.watching()) this.cockpit = !this.cockpit;
    if (action === 'autopilot' && this.me?.alive && !this.stage) this.helm.toggleAutopilot();
    // Enter skips a round's intro
    if (action === 'confirm' && this.opening.introOpen) this.opening.skipIntro();
    // Enter (the gamepad's A, a tap on the panel) skips what the flight school or a job says; the A
    // that skipped it does not also fire
    if ((action === 'skip' || action === 'confirm') && this.school && this.teacher.skip()) this.input.holdFire();
    // the clamps of the opening hold the overdrive and the torpedoes too, and so does a scene
    // in person: the clone is out of the cockpit (see stage)
    if (action === 'overdrive' && !this.clamped && !this.stage) this.helm.overdrive();
    if (action === 'torpedo' && !this.spectating && this.me && !this.clamped && !this.stage) this.fireTorpedo(this.me);
    if (action === 'decoy' && !this.spectating && this.me && !this.clamped && !this.stage) this.dropDecoy(this.me);
    if (action === 'watch' && this.watching()) this.director.watchNext();
  }

  private setScreen(state: State) {
    this.menu.screen(state, this.state);
    this.redraw = true;
    this.state = state;
    this.graphics.behindMenu(state === 'menu');
    // the solo plate's view beside it (see CameraRig.updateMenuCamera) ends with the menu
    if (state !== 'menu') this.rig.endPreview();
    this.share.close();
    // the A button that changed the screen does not also fire
    this.input.holdFire();
    if (state !== 'playing') this.sponsors.hide();
    this.hud.show(state === 'playing');
    this.parlor.show(state === 'playing');
    this.input.steerWithMouse(state === 'playing' && !this.pointing);
    if (state !== 'playing') {
      this.roundHud.hideLinkLost();
      this.sound.setEngine(0, 0);
      this.sound.setGround(0, 0, 0);
      // the look of a nova core belongs to the round; the next frame of play brings it back
      document.body.classList.remove('nova-held', 'alarm-critical');
    }
    if (state === 'menu' || state === 'results') {
      this.datamosh.stop();
      this.guide.hide();
      this.broadcast.pushRadio(false);
    }
  }

  /**
   * Builds an arena: its field, its sun and scenery. A field restored from a snapshot is
   * built by the snapshot (see restoreField) and only takes the rest here; `keepWreckage`
   * keeps the wreckage and torpedoes in flight, for the same arena rebuilt with another course.
   */
  private enterArena(arena: ArenaProfile, state?: FieldState, keepWreckage = false) {
    // the rocks a hook held are gone with the field, and a body with its place
    this.hooks.clearHooks();
    this.remains.clear();
    this.venue = arena;
    this.marks.enterArena(arena);
    devlog?.begin(this.roundMode, arena.id);
    recorder?.clear();
    this.field.generate(arena.layout);
    lightHer(this.campaign.done.includes('goodNightMa'));
    // the Belt's rigs and buoys stand on their rocks before a course or a lane is laid out around them
    this.mining.dress(arena.id === 'belt' || arena.id === 'rheasilvia' ? this.field : null);
    this.render.hang(this.mining.group, this.mining.group.visible);
    // a race's course is laid out in the field as generated, the same on every browser
    if (this.course) {
      this.scene.remove(this.course.root);
      this.course.dispose();
    }
    this.course = this.roundMode === 'race' ? new Course(this.field, arena.layout.seed) : null;
    if (this.course) this.scene.add(this.course.root);
    // so are the bases of Capture the Flag; the sides are the lead browser's to give
    if (this.flags) {
      this.scene.remove(this.flags.root);
      this.flags.dispose();
    }
    this.flags = this.roundMode === 'flag' ? new Flags(this.field, arena.layout.seed) : null;
    if (this.flags) {
      this.scene.add(this.flags.root);
      // a core bumped hurts the ship as any body of its mass (see feltBlow)
      this.flags.struck = (flier, closing, mass) => {
        const ship = this.ships.find((s) => s.id === flier.id);
        if (!ship) return;
        normal.copy(ship.flight.velocity).normalize().negate();
        this.shipContacts.bounceHurts(ship, feltBlow(closing, ship.body.mass, mass), this.time, 'core', normal);
      };
    }
    // the rings the bots steer clear of: the race's gates on every way, the bases
    const course = this.course;
    this.rings = course ? course.allRings().map((ring) => ({ ...ring, radius: GATE_RADIUS })) : (this.flags?.bases.map((center) => ({ center, facing: center.clone().normalize(), radius: BASE_RADIUS })) ?? []);
    // and the President's battleship, which comes in from a side that follows from the arena
    if (this.fleet) {
      this.scene.remove(this.fleet.root);
      this.fleet.dispose();
    }
    // flying clear of the field's pieces, its lane laid out from the field as generated, before a snapshot breaks any, and clear of the ring's sheet
    this.fleet = this.roundMode === 'fleet' ? new Fleet(arena.layout.seed, this.field, arena.sheet, arena.lane) : null;
    if (this.fleet) this.scene.add(this.fleet.root);
    // its parts heat in the arena's sunlight as a fighter does
    this.fleet?.setSun(arena.sunlight, this.space.sunDirection);
    // its hull hides what is behind it and stops torpedoes
    this.field.obstacle = this.fleet;
    this.fleetPlay.reset();
    // against the President every ship is on one side; a mission's raiders and wingman keep theirs
    // through a drill's change of arena; a snapshot of the lead's field leaves the sides of Capture the Flag as they were
    if (!(state && this.flags)) for (const ship of this.ships) if (!this.mission || (ship.team !== JUMPER_TEAM && ship.team !== ALLY_TEAM)) ship.team = this.fleet ? 0 : -1;
    // the course of an arena is always the same: its best lap races along; the browser keeps only
    // what parseLaps reads back of the kept laps
    const kept = this.course ? parseLaps(storageGet(LAPS_KEY)) : null;
    if (kept) storageSet(LAPS_KEY, JSON.stringify(kept));
    this.laps = kept && this.course ? new LapTimer(kept[arena.id] ?? null, this.course.count, this.course.track) : null;
    this.broadcast.newRace();
    this.lastStanding.reset();
    this.outAt.clear();
    this.flare.hide();
    if (state) this.field.restore(state, arena.layout, takeMotion);
    // the field's pieces bounce off the rings as they do off each other
    this.contacts.fixtures = this.rings.map((ring) => ringFixture(ring.center, ring.facing, ring.radius));
    this.contacts.reset();
    this.render.scenery(arena);
    // hulls leave their scrape marks on airless ground only, as the traces people left lie there alone (see world/traces)
    this.scrapes.enabled = !arena.layout.air;
    // a snapshot of the lead's field brings the wreckage with it
    if (state || !keepWreckage) this.wrecks.clear();
    if (!keepWreckage) {
      this.scrapes.clear();
      this.torpedoes.clear();
      this.decoys.clear();
    }
    this.environment.storming = false;
  }

  fieldOfRound(state: FieldState): boolean {
    return this.tournament.fieldOfRound(state.k);
  }

  /** The lead browser's field (see game/fieldlink). */
  restoreField(state: FieldState) {
    this.fieldLink.restoreField(state);
  }

  /** Shows where the round is played and what it is: the arena's name, a race's laps, what makes the arena special; the opening's intro card says it while it runs. */
  private announceArena() {
    if (this.opening.introOpen || (!this.school && Number.isFinite(this.roundEndsAt) && this.roundSeconds() < START_AT)) return;
    const course = this.course;
    const venue = { arena: t(this.venue.name), tagline: t(this.venue.tagline), laps: course?.laps ?? LAPS, gates: course?.count ?? GATES };
    const race = course?.track ? t('{arena} · Race: {gates} gates from the start to the finish · {tagline}', venue) : t('{arena} · Race: {laps} laps through {gates} gates · {tagline}', venue);
    this.hud.flashMessage(this.time, this.roundMode === 'race' ? race : `${venue.arena} · ${venue.tagline}`, 5);
  }

  /**
   * The round's time is up: online the scoreboard shows over the running game until the next
   * round, and meanwhile nothing scores and no mode's rule moves on (no gate, core or part of
   * the battleship counts), so the scoreboard stays what was paid out.
   */
  get roundOver() {
    return this.clock.over;
  }

  /** The running round is Last Clone Standing (see survival.ts). */
  get survival() {
    return this.roundMode === 'survival';
  }

  /** The own Host watches the others instead of flying: the tournament is full, or its last clone is dead (see SurvivalPlay.watching). */
  watching() {
    return this.lastStanding.watching();
  }

  /**
   * The clone climbs out of the cockpit into a scene in person (see campaign/scenes): the set and
   * the people put into the world, the camera its eyes, the HUD but its panel of what is said off
   * (nothing is projected on a clone's eyes), the people's lines said in the room; null climbs back in.
   */
  private setStage(name: SceneName | null) {
    // thrown out of Rask's cellar into the hull: the link to the clone is made here, not as the round began
    const thrown = this.stageName === 'cellar' && !name && this.me;
    this.stage = this.render.stage(this.stage, name, this.campaign);
    // in a film the people wear their helmets: they are heard over the comm
    this.speaker.inPerson = !!name && !this.stage?.film;
    this.stageName = name;
    // the sponsors' probes are the round's: none drifts through a scene's sky
    this.probes.group.visible = !name;
    // a hull in a film stands there, it does not blink as one freshly printed
    if (this.stage?.film) this.me!.protectedUntil = this.time;
    void this.sound.room.enter(name);
    this.parlor.enter(this.stage, name === 'gullet', name === 'cellar');
    this.hud.inPerson(!!this.stage);
    if (thrown) this.linkUp();
  }

  /** The Host's mind locks onto the freshly printed clone, whose stamp counts the Host's deaths in the campaign (see campaign/campaign, cloneNumber): the HUD boots with the link. */
  private linkUp() {
    this.hud.flashMessage(this.time, this.campaignHull ? t('Establishing live link to clone {n}…', { n: cloneLabel(cloneNumber(this.campaign)) }) : t('Establishing live link to your clone…'), 2);
    this.hud.boot(this.time);
    this.glitch.trigger(0.9, 1.1);
  }

  private showMenu() {
    // a mission or a trial's round left for the menu ends there (see endRound, CampaignRun.judgeTrial),
    // so no round after it spawns at its start
    this.run.leave();
    // the finds of a place stay out there, and a chip's track ends with the job; the last body is the drone's
    this.hunt.leave();
    this.finds.leave();
    this.remains.clear();
    this.broadcast.chipTrack = null;
    this.board.showCaller(null);
    this.menu.showQuality();
    this.leaveOnline();
    this.clearShips();
    // the hangar is no race: no gates behind the menu
    this.roundMode = 'deathmatch';
    this.enterArena(DEFAULT_ARENA);
    this.menu.showBest(this.owned.best);
    this.schoolPlate.showProgress();
    this.board.showCampaign();
    this.menu.markLeadMode();
    // a clone that died last leaves no muffled radio behind in the hangar
    this.radio.setMuffled(false);
    // the broadcast has left the stadium, a cheer of the round's end included
    this.crowd.hush();
    this.menu.silent(false);
    this.setScreen('menu');
  }

  private clearShips() {
    this.killcam.stop();
    this.fx.clearShockwaves();
    this.blastLights.clear();
    this.broadcast.clearCues();
    this.torpedoes.clear();
    this.decoys.clear();
    this.charges.arm(0);
    this.probes.reset();
    this.wrecks.clear();
    this.hooks.clearHooks();
    this.roster.clear();
    this.botBrief.clear();
    // the ships' ids come again in the next round (a solo round's 'me' and bots): nothing they
    // did is avenged or carries a streak there
    this.moments.reset();
    this.streaks.reset();
    this.me = null;
    this.actors.clear();
    this.director.forget();
    // the clone climbs back in: no scene outlives its round, nor the Gullet's plate
    this.setStage(null);
    if (this.board.gulletOpen) this.board.showGullet(false);
    if (this.board.talkOpen) this.board.showTalk(null);
    if (this.school) {
      this.speaker.stop();
      this.scene.remove(this.school.root);
      this.school.dispose();
      this.school = null;
      this.teacher.forget();
    }
    // the comet called belongs to the round that ends: the next venue's field time starts over
    this.cometPlay.endRound();
    // nor does what it showed hang behind the menu: the last body with its drone, a charge's lamp
    this.remains.clear();
    this.reclaim.update(this.remains, 0);
    this.fx.drawCharges(this.time);
  }

  /**
   * Starts a round: solo against bots, the flight school without opponents, or an online
   * tournament (where the lead browser adds bots for free places).
   */
  private startRound(mode: 'solo' | 'school' | 'online') {
    if (this.input.touchActive) this.menu.enterFullscreen();
    // every round starts with its HUD: cinema mode is the round's, never carried into the next
    if (this.rig.cinema) this.setCinema(false);
    this.roundHud.linkBack();
    this.shipStep.reset();
    this.hands.reset();
    const callsign = this.menu.callsign();
    if (mode !== 'online') this.leaveOnline();
    if (this.soloPlate.open) this.soloPlate.show(false);
    if (this.schoolPlate.open) this.schoolPlate.show(false);
    // a tournament joined meanwhile starts under whatever plate was opened
    if (this.board.open) this.board.show(false);
    if (this.hangarPlate.open) this.hangarPlate.show(false);

    this.clearShips();
    // the flight school trains in the default arena; a solo round is in the arena chosen; online the
    // room and round decide, so a first round starts in the room's first arena (see Tournament.sync)
    this.tournament.reset(mode === 'online');
    this.roundPlate.forgetGameMaster();
    // a solo round plays what the Host chose, in the arena chosen or one by chance
    this.roundMode = mode === 'online' ? this.tournament.mode() : mode === 'solo' ? this.solo.mode : 'deathmatch';
    if (mode === 'online') this.enterArena(this.tournament.rotation(0));
    // a mission of the campaign starts at the place of the drill it goes on from
    else if (mode === 'school' && this.mission) this.enterArena(arenaById(this.mission.drills[Math.min(this.run.missionStep(), this.mission.drills.length - 1)].arena ?? '') ?? DEFAULT_ARENA);
    else this.enterArena(mode === 'school' ? DEFAULT_ARENA : (this.benchArena ?? arenasFor(this.solo.mode).find((a) => a.id === this.solo.arena) ?? chanceArena(this.solo.mode)));
    this.hud.reset();
    this.opening.reset();
    this.roundHud.room('');

    // the campaign flies its own hull (Lot 7731), never one of the Games
    const campaignHull = (this.campaignHull = !!this.mission && (mode === 'school' || !!this.run.trialOf));
    this.me = this.addShip(this.online ? `p:${this.online.selfId}` : 'me', callsign, campaignHull ? 'magpie' : this.owned.selectedShip, true);
    this.me.wish = this.hangarPlate.tint;
    this.me.setTint(TINTS[this.hangarPlate.tint].hex);
    // the own ship flies with its upgrades, online only up to their cap
    // in the campaign the hull it has come to (see campaign/campaign), never the tournament's hangar
    this.me.outfit(campaignHull ? hullOf(this.campaign) : perksOf(this.hangar, this.owned.selectedShip, !!this.online));
    // the HUD shows only what the ship has: no overdrive's readout on a hull without one, no tubes' without torpedoes
    this.roundHud.gauges(this.me.perks.overdrive, TORPEDOES + this.me.perks.torpedoes > 0);
    this.school =
      mode !== 'school' ? null : this.mission ? new FlightSchool(null, this.run.missionStep(), this.mission, this.run.flyingAgain) : new FlightSchool(this.schoolPlate.course, schoolSteps()[this.schoolPlate.course] ?? 0);
    if (this.school) this.scene.add(this.school.root);
    // the flight school has no radio (the campaign has, its music by situation, and its volume); the share button stays in its corner
    this.menu.silent(mode === 'school' && !this.mission);
    if (mode === 'solo') this.setBotCount(this.solo.rivals.length, [], this.solo.rivals, (name) => this.run.rivalSkills(name));
    this.respawn(this.me);

    // online the round is unknown until the lead browser tells it (see Tournament.sync)
    this.tournament.rejoinedFrom = null;
    this.scoreboard.shownFor = null;
    this.soloSeed = 1 + Math.floor(Math.random() * 2147483000);
    // a round starts on the programme; online the lead browser's DJ is followed from its round state
    this.broadcast.dj = { ...DJ_IDLE };
    // online, the lead browser's clock decides (see Tournament.lead and Tournament.sync)
    this.clock.start(mode === 'solo');
    this.cockpit = false;
    this.helm.reset();
    this.kick = 0;
    for (const ship of this.ships) ship.overdriveReadyAt = 0;
    this.hooks.readyAt = 0;
    // taps from the menu ask for nothing
    this.input.takeDodge();
    this.race.reset();
    this.ease.level = 0;
    // a resumed flight school starts with the autopilot as the drills before left it
    if (this.school) this.autopilot = this.school.startsWithAutopilot;
    // and a mission resumed in a scene in person starts in its room, the clone out of the cockpit
    const staged = this.school?.startsStaged ?? null;
    if (staged) {
      this.me!.flight.velocity.set(0, 0, 0);
      this.me!.flight.angularVelocity.set(0, 0, 0);
      this.setStage(staged);
    }
    this.me!.strain = 0;
    this.setScreen('playing');
    // the link to the clone comes first, then the hint for the mouse (not for touch or gamepad):
    // every time in the flight school's basic training, where steering is taught, and in the
    // campaign until Cold Boot is done (where Nicole says it too, see campaign/missions); in real
    // rounds it is one of Nicole's tips (see Coach), given only in a Host's first rounds with the mouse
    const mouse = !this.input.touchActive && !this.input.gamepadActive;
    let hint = mouse && staged !== 'cellar' && (this.school?.course === 'basic' || (!!this.mission && !this.campaign.done.includes(PROLOGUE)));
    // the flight school starts with its briefing; a tournament clone just reports in, and
    // once Nicole is through, the announcer opens the broadcast
    if (mode !== 'school') {
      this.coach.newRound();
      // the hint counts as given once it is on screen, whether the voice could say it or not
      const launch = this.chatter.line('launch', wallClock());
      hint =
        mouse &&
        this.coach.give('mouse', (line) => {
          this.speaker.say(launch ? [launch, line] : line, 'urgent');
          return true;
        });
      if (!hint && launch) this.speaker.say(launch, 'urgent');
      // online the round's mode is known once the lead tells it (see Tournament.sync)
      if (mode === 'solo') this.broadcast.briefRound();
      this.broadcast.opened = false;
      this.broadcast.cue(ARENA_TITLE_DELAY, () => this.announceArena());
      this.broadcast.cue(ANNOUNCER_OPEN_DELAY, () => !this.broadcast.opened && this.broadcast.openBroadcast());
    }
    // cues of this round run on its own clock: a pause holds them, clearShips drops them
    if (hint) this.broadcast.cue(2.2, () => this.hud.flashMessage(this.time, t('The ship turns towards the mouse pointer'), 4));
  }

  /** A big moment of the own pilot (see Broadcast.moment). */
  private moment(moment: Moment, bonus = 0) {
    this.broadcast.moment(moment, bonus);
  }

  addShip(id: string, name: string, type: ShipType, isLocal: boolean): Ship {
    return this.roster.add(id, name, type, isLocal);
  }

  // ---- OnlineGame: what the online layer uses ----

  allShips() {
    return this.ships;
  }

  ownedShips() {
    return this.roster.owned();
  }

  addRemoteShip(state: ShipState, owner: string): Ship {
    return this.roster.addRemote(state, owner);
  }

  removeShip(ship: Ship) {
    this.roster.remove(ship);
  }

  /** What the round keeps of a ship by the ship itself goes with it, so a ship gone is not held. */
  private forgetShip(ship: Ship) {
    this.fleetPlay.forget(ship);
    this.hooks.forget(ship);
    this.shipContacts.forget(ship);
    this.outAt.delete(ship);
    this.attackers.forget(ship);
    this.cometPlay.forget(ship);
  }

  setBotCount(count: number, heirs: readonly Ship[] = [], wanted: readonly string[] = BOT_NAMES, skills: (name: string) => Skills = skillsOf) {
    this.roster.setBotCount(count, heirs, wanted, skills);
  }

  showBeam(shooter: Ship, from: THREE.Vector3, to: THREE.Vector3) {
    // a shot is loud: the shooter shows up on the sensors again (see Ship.silent)
    shooter.loudAt = this.time;
    if (shooter.owner !== null) shooter.warm();
    this.effects.beam(from, to, shooter.color);
    this.killcam.recordBeam(this.time, from, to, shooter.color);
  }

  remoteDestroyed(victim: Ship, killer: Ship | null, deaths: number, position: THREE.Vector3 | null, velocity: THREE.Vector3 | null, nova: boolean, blast = false, held = 0) {
    this.roster.remoteDestroyed(victim, killer, deaths, position, velocity, nova, blast, held);
  }

  remoteWreck(id: string) {
    const wreck = this.wrecks.find(id);
    if (wreck) this.shatterWreck(wreck);
  }

  wreckSnapshot() {
    return this.wrecks.snapshot(this.time);
  }

  restoreWrecks(wrecks: WreckState[]) {
    this.wrecks.restore(wrecks, this.me!.radius, this.time);
  }

  /** A piece of wreckage bursts: shot or rammed, here or on another browser. */
  private shatterWreck(wreck: Wreck) {
    this.effects.explosion(wreck.mesh.position, wreck.radius, wreck.velocity);
    this.wrecks.remove(wreck);
  }

  /** The own clone's mining charges (see game/arsenal, Charging), carried only in the campaign's mining jobs; their touch button and lamps. */
  private mineOwn(now: number, dt: number) {
    const me = this.me;
    if (!me || !this.school) {
      this.roundHud.charges(false);
      return;
    }
    this.roundHud.charges(this.charges.carried !== 0);
    const holding = this.state === 'playing' && me.alive && !this.stage && !this.clamped && this.input.charging;
    this.charging.update(me, now, dt, holding);
    this.fx.drawCharges(now);
  }

  /** A charge broke a rock: counted for the campaign's mining jobs, and it bursts (see SchoolContext.rocksBroken). */
  private chargeBroke(rock: Asteroid) {
    this.teacher.broke(rock);
    this.arsenal.burstRock(rock);
  }

  rejoin() {
    this.tournament.rejoin();
  }

  /** No link to the browser that leads this tournament (see Session.heed): without it no round ever starts here, so back to the menu, and the Host is told why. */
  unreachable() {
    this.showMenu();
    this.menu.notice(t('No connection to the browser that leads this tournament. Try again, or play from another network.'));
  }

  syncRound(round: RoundState) {
    this.tournament.sync(round);
  }

  leadRound(): RoundState {
    return this.tournament.lead();
  }

  /** Sets the end of the round on both clocks (see RoundClock.setEnd); the browser tests cut a round short with it. */
  setRoundEnd(left: number) {
    this.clock.setEnd(left);
  }

  /** What every round starts with on screen and in the cockpit: no replay, no old marks, free drift. */
  private freshRound() {
    this.killcam.stop();
    this.hud.reset();
    this.opening.reset();
    this.autopilot = false;
    this.helm.reset();
    if (this.me) this.me.overdriveReadyAt = 0;
    this.attackers.clear();
  }

  /** Spawns a ship on the edge of the field, facing the center, away from asteroids (see game/spawn); no cable comes along. */
  private respawn(ship: Ship) {
    this.dropCables(ship);
    if (ship === this.me) this.race.endPass();
    // a back-room print boots ragged: its link glitching, its hands trembling (see campaign/campaign, BLACK_GLITCH)
    if (ship === this.me && this.run.blackPrinted && this.campaignHull) {
      this.run.blackPrinted = false;
      this.glitch.trigger(1, BLACK_GLITCH);
      this.hands.printedInBackRoom();
    }
    this.spawner.place(ship);
    if (ship === this.me) {
      // from here on we are the clone (but in Rask's cellar, where the link is yet to hold, see setStage)
      if (this.school?.startsStaged !== 'cellar') this.linkUp();
      if (this.survival && clonesLeft(ship) === 1) this.speaker.say(COMPUTER.lastClone, 'urgent');
      this.radio.setMuffled(false);
      // a clone printed after a death in a job: its misprint named, its last words now and then, its body's kit out there (see CampaignRun.linked)
      if (this.campaignHull) {
        this.run.linked(!!this.remains.body?.kit.length);
        this.hands.printed();
      }
    }
  }

  /** Nicole's line at a moment that comes again and again, if she says one (see sound/chatter). */
  private sayChatter(moment: ChatterMoment, urgency: 'urgent' | 'chatter' = 'urgent') {
    const line = this.chatter.line(moment, wallClock());
    if (line) this.speaker.say(line, urgency);
  }

  /** The next clone only boots after the Host has watched an ad. */
  private sponsorBreak() {
    const me = this.me!;
    this.input.steerWithMouse(false);
    this.hud.show(false);
    this.sayChatter('death');
    // the kill again and again behind the ad, until the next clone boots
    this.killcam.again();
    const n = me.kills;
    const kills = n === 1 ? t('{n} kill', { n }) : t('{n} kills', { n });
    const lost = me.deaths === 1 ? t('{n} clone lost', { n: me.deaths }) : t('{n} clones lost', { n: me.deaths });
    const clones = this.survival ? `${lost} · ${clonesLeftText(clonesLeft(me))}` : lost;
    this.sponsors.show(this.combat.deathCause,t('This round: {kills} · {points} pts · {clones}', { kills, points: me.score, clones }), () => {
      this.sayChatter('reprint');
      this.killcam.stop();
      this.hud.show(true);
      this.respawn(this.me!);
      this.input.steerWithMouse(true);
      this.input.holdFire();
    });
  }

  private pause() {
    // the handbook opens at the section of what is being flown
    this.menu.handbookAt(this.school ? 'flying' : this.roundMode);
    // what the flight school or the job has said so far, skipped or not
    this.menu.transcript(this.school?.heard ?? []);
    this.roundPlate.offer(this.tournament.gameMaster, this.broadcast.djReady);
    this.setScreen('paused');
    this.menu.focusResume();
  }

  /** A phone held upright (the touch controls on); see holdUpright. */
  private readonly upright = window.matchMedia('(orientation: portrait)');
  /** The solo round stands still because the phone is upright, and goes on by itself once it turns. */
  private pausedUpright = false;

  /**
   * A round is flown with the phone held sideways (see #turn-phone): a solo round held upright
   * stands still behind the plate and goes on as soon as the phone turns; an online tournament
   * does not wait for one pilot.
   */
  private holdUpright() {
    const up = this.upright.matches && this.input.touchActive;
    if (up && this.state === 'playing' && !this.online) {
      this.pausedUpright = true;
      this.pause();
    } else if (!up && this.pausedUpright) {
      this.pausedUpright = false;
      if (this.state === 'paused') this.resume();
    }
    const held = this.pausedUpright && this.state === 'paused';
    if (document.body.classList.contains('upright-paused') !== held) document.body.classList.toggle('upright-paused', held);
  }

  private resume() {
    // a solo round stood still during the pause; its real-time end moves on accordingly
    this.clock.resume();
    // a thruster tapped twice on the pause screen was no dodge
    this.input.takeDodge();
    this.setScreen('playing');
  }

  /** Ends a solo round with the scoreboard; leaving an online tournament goes to the menu. */
  private endRound() {
    if (this.online) {
      this.showMenu();
      return;
    }
    // the lessons of a flight school that is left end with it
    if (this.school) this.speaker.stop();
    // a flight with no end of its own (a free flight, the galley) is left for the star map
    // a night in the Pit left: Kesh pays the waves cleared, as when its clone falls
    if (this.school && this.mission?.pit) {
      this.run.endPit();
      return;
    }
    if (this.school && this.mission?.open) {
      this.run.toBoard();
      return;
    }
    // a round flown to its end is cheered; one left from the pause menu is not
    if (this.time >= this.roundEndsAt) this.crowd.finale();
    this.radio.setMuffled(false);
    this.scoreboard.render();
    this.menu.results(this.run.trialOf ? this.run.judgeTrial() : '', this.run.canRetry);
    this.sayChatter('roundOver');
    this.setScreen('results');
  }

  /** The picture sized to the window (see view/render), drawn again even in a still pause. */
  private resize() {
    this.render.resize();
    this.redraw = true;
  }

  private frame() {
    const began = performance.now();
    // another screen's pixels: Safari and Firefox send no resize for a window moved there
    if (this.renderer.getPixelRatio() !== this.graphics.pixelRatio) {
      this.graphics.sizeShowcase();
      this.resize();
    }
    this.timer.update();
    const drawn = this.draw();
    this.lastFrameMs = performance.now() - began;
    // the governor watches the frame rate where the picture moves: the menu and a running round, each on a rung of its own
    if (drawn && (this.state === 'menu' || this.state === 'playing')) {
      const safe = this.state !== 'playing' || !this.me?.alive || this.sponsors.visible;
      this.graphics.frame(this.timer.getDelta(), this.lastFrameMs / 1000, safe, this.state === 'playing' ? 'round' : 'menu');
    } else {
      this.graphics.pause();
    }
  }

  /**
   * The broadcast shows the stadium while a round of the tournament is flown and seen: not in
   * the flight school, under a pause menu or a sponsor break (the broadcast cuts to the ads), nor
   * once the round is over (see Crowd.finale) or in the menu.
   */
  private stadiumOnAir() {
    return this.state === 'playing' && !this.school && !this.sponsors.visible && this.time < this.roundEndsAt;
  }

  /** A film's crowd is on the loudspeakers (see campaign/scenes, ScenePlan.roars). */
  private roared = false;
  /** The round holds its breath before the start's hit (see openingShow). */
  private breath = false;
  /** The radio stands back for the start's pull and hit. */
  private pulled = false;

  /** The sound and the light of a round's start follow its clock (see sound/epic): the pull, a breath of black silence, the hit. */
  private openingShow() {
    const t = this.state === 'playing' && !this.school && Number.isFinite(this.clock.endsAt) ? this.clock.seconds() : Infinity;
    const over = t > START_AT + START_RING;
    if (over && this.state !== 'playing') this.sound.stopStart();
    // in a time-lapse the round's clock and the sound's do not run alike
    const heard = !over && this.timeScale === 1 && this.sound.followStart(t);
    const silent = heard && t >= START_SILENCE[0] && t < START_SILENCE[1];
    if (silent && !this.breath) this.radio.dropout(START_SILENCE[1] - t);
    this.breath = silent;
    const pulled = heard && t >= START_BACK.from && t < START_BACK.until;
    if (pulled && !this.pulled) this.radio.standBack(START_BACK.share, START_BACK.until - t);
    this.pulled = pulled;
    this.renderer.toneMappingExposure = motionQuery.matches ? 1 : (over ? 1 : startLight(t)) * novaLight(this.time - this.fx.novaAt);
  }

  /** One frame of the game: input, simulation, sound and the picture; false when a still pause draws nothing. */
  private draw(): boolean {
    this.input.poll();
    this.holdUpright();
    const real = this.timer.getDelta();
    const dt = Math.min(real, 0.05) * this.timeScale;
    this.clock.lapsed(dt, real, this.timeScale);
    // a long frame (a slow device, a time-lapse) runs as several steps of at most MAX_STEP, so
    // shots, collisions and bots play the same game at any frame rate
    const count = steps(dt);
    const roars = !!this.stage?.roars;
    this.crowd.air(roars || this.stadiumOnAir());
    if (roars && !this.roared) this.crowd.erupt();
    this.roared = roars;
    let stepped = false;
    for (let i = 0; i < count; i++) {
      // an online tournament does not stop for one pilot's pause menu
      const running = this.state === 'playing' || (this.state === 'paused' && !!this.online);
      if (this.state === 'paused' && !running) break;
      this.time += dt / count;
      if (running) this.updateRound(dt / count);
      stepped ||= running;
      this.field.update(dt / count);
      if (running) this.fieldLink.knock();
      // after the contacts of the step, which still meet a piece up to the field time it crumbles
      for (const piece of this.field.crumble()) this.effects.crumble(piece.object.position, piece.meanRadius, piece.velocity);
    }
    // the screen shows the round as the last step left it, once a frame
    if (stepped && this.me && (this.state === 'playing' || (this.state === 'paused' && !!this.online))) this.presentRound();
    if (this.state !== 'paused' || this.online) {
      this.reentry.update(dt, this.ships, this.field.air, this.me ? this.subject() : null, this.camera);
      // the camera rides behind the ship it follows, in that ship's own plume: it is not drawn
      const followed = this.me ? this.subject() : null;
      const sharp = strayPixels(1, 1, this.camera.projectionMatrix.elements[5]);
      for (const ship of this.ships) {
        ship.plumeHidden = ship === followed;
        // the ship on screen is always drawn whole, the others as finely as the picture shows them
        ship.seenFrom(this.camera.position, ship === followed ? Infinity : sharp);
      }
      // in an arena's air an explosion billows, in vacuum it flashes (see Effects.inAir)
      this.effects.inAir = !!this.field.air;
      this.effects.update(dt);
      this.blastLights.among = this.venue.layout.kind;
      this.blastLights.update(dt);
    }
    if (this.state === 'menu' || this.state === 'results') this.rig.updateMenuCamera();
    this.fx.airWeather(dt);
    // the ship on show, while the menu or the hangar shows it
    if (this.state === 'menu' && !this.soloPlate.open && !this.schoolPlate.open && !this.tournaments.browsing && this.board.padShown && !this.bench.has('showcase')) this.showcase?.render(wallClock());

    this.openingShow();
    const cue = this.musicCue();
    if (cue) this.radio.setCue(cue);
    else if (this.radio.playing) this.radio.stop();
    // the game master's buttons on the radio: back and forward through the programme
    this.roundPlate.deck(this.broadcast.djReady);
    if (this.state === 'menu' || this.state === 'paused' || this.sponsors.visible) {
      // the idle link flickers now and then
      const now = performance.now() / 1000;
      if (now >= this.nextIdleGlitch) {
        if (this.nextIdleGlitch > 0) this.glitch.trigger(0.25 + Math.random() * 0.4, 0.1 + Math.random() * 0.4);
        this.nextIdleGlitch = now + IDLE_GLITCH_MIN + Math.random() * IDLE_GLITCH_RANGE;
      }
    }
    // the benchmark keeps the occasional effects running to see what they cost
    if (this.bench.has('glitch') && !this.glitch.pass.enabled) this.glitch.trigger(1, 30);
    if (this.bench.has('datamosh') && !this.datamosh.enabled) this.datamosh.trigger();
    this.glitch.update();
    this.datamosh.update();
    // Tab held in a round: the standings over the running game
    if (this.state !== 'menu' && this.roundOver) this.endSponsorBreak();
    this.scoreboard.showStandings(wallClock(), this.state === 'playing' && this.input.standings && !this.menu.resultsShown);
    // the campaign's money: on the HUD while one of its jobs is flown (once the prologue has named the debt), on the board, on the payday card
    if (this.state === 'playing' && this.campaignHull && !startsAtOnce(this.campaign)) this.hudMoney.step(this.campaign, real);
    else this.hudMoney.hide();
    this.board.step(real);
    // a long frame (a hitch, a tab come back from the background) never skips the card
    this.paydayCard.tick(Math.min(real, 0.1), this.state === 'playing');

    // a paused solo round stands still: its picture is drawn again only while it glitches or
    // after the window changed, not 60 times a second under the pause plate
    const glitching = this.glitch.pass.enabled;
    // the frame after a glitch shows the clean picture again
    if (this.glitched && !glitching) this.redraw = true;
    this.glitched = glitching;
    const still = this.state === 'paused' && !this.online && !glitching;
    if (still && !this.redraw) return false;
    this.redraw = false;
    this.benchCamera?.(this.camera);
    // in a scene in person the camera is the clone's eyes
    this.stage?.pose(this.camera);
    // the kill cam borrows the ships' pictures and the camera for this one picture, from the
    // second picture after the death on: the first one is the cockpit's last, which rots
    const replaying = this.state === 'playing' && !this.datamosh.freezing && this.killcam.pose(this.camera);
    if (replaying !== this.replaying) {
      this.replaying = replaying;
      this.effects.group.visible = !replaying;
      this.replayEffects.group.visible = replaying;
      this.hud.show(!replaying && this.state === 'playing' && !this.sponsors.visible);
    }
    // the air's scenery follows the kill cam's eye (the next frame lays it out for the cockpit's again)
    if (replaying) {
      this.fx.airScene();
      // and the ships are drawn as finely as they stand before it, a muzzle's flash as large
      const sharp = strayPixels(1, 1, this.camera.projectionMatrix.elements[5]);
      for (const ship of this.ships) ship.seenFrom(this.camera.position, sharp);
      this.replayEffects.setViewport(viewport.height * this.renderer.getPixelRatio(), this.camera.fov);
    }
    this.render.paint();
    if (replaying) this.killcam.restore();
    return true;
  }

  private updateRound(dt: number) {
    const me = this.me!;
    const now = this.time;
    this.broadcast.runCues();

    // solo rounds run on real time too, like the radio, so a slow frame rate does not stretch
    // them and the finale of the music meets the end of the round
    this.clock.tick();

    this.ease.fade(dt);
    this.environment.weather(dt, now);
    this.director.direct(now);
    const read = this.state === 'playing' ? this.input.read() : IDLE;
    // in a scene in person the Host's stick turns the clone's head, the ship waits in its clamps
    if (this.stage) {
      this.stage.turnHead(read.yaw, read.pitch, dt);
      // the people in the room move, whoever speaks talking with hands and jaw
      this.stage.animate(dt, this.speaker.talking());
    }
    // a talk goes on in the cockpit too (see campaign/retorts)
    this.parlor.step(dt);
    // the own clone's last body drifts and the drone comes for it (see campaign/remains)
    if (this.state === 'playing' && this.campaignHull) this.remains.step(dt, me.alive ? me.flight : null);
    this.reclaim.update(this.remains, dt);
    // the clone's hands: trembling, hiccuping, late under extreme g (see game/hands)
    const hand = this.hands.step(read, me, dt);
    if (recorder) this.record(hand, dt);
    const myControls = this.helm.fly(hand);
    if (recorder) this.recorded(myControls);
    this.helm.ignite(myControls);
    const dodge = this.input.takeDodge();
    if (dodge && this.state === 'playing' && !this.spectating && !this.stage && !this.clamped) this.dodge(dodge);
    const clamped = (this.clamped = this.opening.step(myControls));
    // Last Clone Standing: the solar flare, the same on every browser by the field time
    this.fx.showFlare(dt, this.lastStanding.flare(this.subject()));
    this.cometPlay.play(dt, me);
    this.fx.hullPatter(me, dt);
    if (this.state === 'playing') this.actors.watchHabits(this.campaign, !!this.school?.mission, me, dt);
    // a mission's raiders: two press the fight, the rest held back (see bots, pressOn)
    this.actors.press(me);
    // the bots whose turn it is to look and decide this step (see bots, Turns)
    this.turns.deal(this.bots, dt);
    // every ship of the round, in the game's order (see game/shipstep)
    // the ship in a film is held as in the clamps: the camera's way is laid round it
    this.shipStep.fly(dt, now, me, myControls, clamped || !!this.stage?.film);
    this.shipContacts.collideShips(now);
    if (this.flags) this.flagPlay.play(this.flags, dt, now);
    if (this.fleet) this.fleetPlay.play(this.fleet, dt, now);
    this.run.beat();
    this.hookOwn(now);
    this.selfDestructOwn(now);
    this.mineOwn(now, dt);
    this.hooks.updateHooks(dt);
    this.wrecks.update(dt, now, this.field, this.solids.grinds);
    this.scrapes.update(now);
    this.killcam.record(now, this.ships);
    this.replayEffects.update(dt);
    this.decoys.update(dt, now, this.torpedoes.list);
    this.torpedoes.update(dt, now, this.field, this.ships, this.weapons.detonate, this.solids.touchesSolid);
    this.items(dt, now);
    this.race.closeCall(now);
    this.warnings.pilot(dt, now);

    if (me.alive) {
      const rcs = Math.min(1, me.flight.rcs.length() + Math.abs(myControls.yaw) * 0.5 + Math.abs(myControls.pitch) * 0.5 + Math.abs(myControls.roll) * 0.5);
      this.sound.setEngine(me.flight.throttle, rcs * (0.25 + 0.75 * me.thrusters));
    } else {
      this.sound.setEngine(0, 0);
    }

    this.updateCamera(dt);
    this.fx.liftDust(dt);
    me.root.visible = me.alive && !this.cockpit;
    // a watching Host sees the tournament through the pilot it follows
    const subject = this.subject();
    // a core keeps clear of the view on the pilot and its crosshair
    this.flags?.view(this.camera, subject, this.cockpit, dt);
    // the drill judged and the calls of the mode, every step; what the HUD shows of them, once a frame (see presentRound)
    if (this.school) this.teacher.teach(dt, myControls);
    else if (this.survival) this.lastStanding.call(me);
    const racing = !!this.course && !this.school && !this.clamped;
    if (racing) this.broadcast.callRace(subject);
    this.broadcast.pushRadio(racing && !this.spectating && me.finish < 0 && this.course!.finalStretch(me.gates));
    // the trigger pulled with the nose on a ship of the own side: Nicole warns
    if (me.alive && this.helm.onTarget === 'friend' && myControls.fire) this.combat.warnFriend(COMPUTER.friend);

    this.shipStep.status(now, me, subject);

    if (this.online) {
      this.online.update(now);
      this.tournaments.update();
      // the room code is in the invite link; the HUD names the tournament, how many Hosts fly and why the relay is missing, if it is
      this.roundHud.room(roomLine(this.room, this.online.pilots, this.online.session.relayOff, this.online.isLead));
      this.roundPlate.showGameMaster(this.online.isLead);
      if (now >= this.roundEndsAt) this.scoreboard.showOnlineResults(this.state === 'playing');
    } else {
      this.clock.cutDecided();
      if (now >= this.roundEndsAt) this.endRound();
    }
  }

  /**
   * What the screen shows of the round, once a frame after its steps (see draw): the ships'
   * tints, the mode's plate and waypoint, a course's rings and racing line, the crosshair, the
   * HUD's gauges and markers, the reference plane and the fixed references, the radar, the
   * attitude and the g-force strain. A slow frame runs several steps, but the DOM, the canvases
   * and the racing line are written only for the last.
   */
  private presentRound() {
    const me = this.me!;
    const subject = this.subject();
    // its gauges too: the own clone is not printed while the Host watches
    if (wallClock() >= this.roster.tintedAt) this.roster.tint(wallClock());
    this.roundHud.canvases(subject);
    // the mode's plate and where to fly, of the pilot on screen (a watching Host's too); only a
    // course of rings has its rings bracketed and its racing line (see view/roundhud)
    const waypoint = this.school ? this.roundHud.school(me) : this.course ? this.roundHud.race(this.course, subject) : this.flags ? this.flagPlay.show(this.flags, subject) : this.fleet ? this.fleetPlay.show(this.fleet, subject) : this.survival ? this.lastStanding.show(me, subject) : null;
    if (!this.course && !this.school) {
      this.guide.hide();
      this.hud.setGates(this.camera, null, null, 0);
    }
    this.roundHud.present(me, subject, waypoint);
  }

  /** The point of its own a bot steers by (see game/botbrief). */
  botPoint(bot: Bot) {
    return this.botBrief.point(bot);
  }

  /** A battery fires (see game/fleetplay): reached through the object, since a browser test replaces it. */
  fireBattery(fleet: Fleet, zone: number, shot: number) {
    this.fleetPlay.fireBattery(fleet, zone, shot);
  }

  /** Another browser's ship hit a part of the battleship (see game/fleetplay). */
  remoteFleetHit(zone: number, round: number, shooter: Ship, count: number) {
    this.fleetPlay.remoteHit(zone, round, shooter, count);
  }

  /** A slice of the lead's field (see game/fieldlink). */
  syncField(slice: FieldSlice, round: number, heads: (number | null)[]) {
    this.fieldLink.syncField(slice, round, heads);
  }

  /** A piece of the field struck another or a ring as the lead decided (see game/fieldlink). */
  remoteKnock(state: ShovedState, round: number) {
    this.fieldLink.remoteKnock(state, round);
  }

  /** Another browser's `ship` struck a piece of junk (see game/fieldlink). */
  remoteStrike(state: ShovedState, round: number, ship: Ship) {
    this.fieldLink.remoteStrike(state, round, ship);
  }

  /** The lead's battleship rammed a piece of the field (see game/fieldlink). */
  remoteRam(state: ShovedState, round: number) {
    this.fieldLink.remoteRam(state, round);
  }

  /** A part of the battleship as a torpedo of another browser homes on it. */
  beacon(id: string): Homing | null {
    return this.fleet?.beacons.find((beacon) => beacon.id === id) ?? null;
  }

  /**
   * The intro of a round (see game/opening): the camera flies in over the arena (see
   * CameraRig.introCamera), the field is presented on a card, the stadium murmurs and the announcer opens
   * the broadcast. Enter (A, a tap on the card) skips it (see RoundOpening.skipIntro).
   */
  private startIntro() {
    this.crowd.swell(CROWD_INTRO, 1.5);
    this.broadcast.opened = true;
    this.broadcast.openBroadcast();
    const pilots = this.standings().filter((ship) => ship !== this.drone);
    this.hud.showIntro({
      title: t(MODE_NAMES[this.roundMode]),
      arena: t(this.venue.name),
      tagline: t(this.venue.tagline),
      pilots: pilots.map((ship) => ({ name: ship.name, kind: ship.kind, tint: shownTint(ship), glow: ship.trophy?.glow ?? null, skills: ship.kind === 'bot' ? skillScales(this.run.rivalSkills(ship.name)) : '', own: ship === this.me })),
      skip: t('Skip'),
      onSkip: () => this.opening.skipIntro(),
    });
  }

  /**
   * A number of a countdown, or the start word, in big neon, with its beep. The stadium rises
   * with every number and erupts at the start, which also flashes and shakes the camera; the
   * first number brings the announcer's call for the round.
   */
  private count(text: string, first = false, start = false) {
    this.hud.countdown(text, start);
    if (start) {
      if (this.school || !this.sound.epic) this.sound.beep(1320, 0.35, 0.22);
      if (this.school) return;
      this.crowd.erupt();
      this.kick = Math.max(this.kick, START_KICK);
      this.rig.boostKick = 1;
      this.glitch.trigger(0.25, 0.25);
      return;
    }
    this.sound.beep(660, 0.12, 0.2);
    if (this.school) return;
    this.crowd.swell(CROWD_COUNT[Number(text)] ?? 0.5, 0.8, 1);
    if (first) this.radio.announce(pick(ANNOUNCER_START[this.roundMode === 'race' && this.course?.track ? 'track' : this.roundMode]), null);
  }

  /** The own drive stalled in a false start (see RoundOpening): said and beeped. */
  private stall(ship: Ship) {
    if (ship !== this.me) return;
    this.hud.flashMessage(this.time, t('Too early · drive stalled'), 2);
    this.sound.beep(220, 0.3, 0.15);
  }

  /** The own perfect start (see RoundOpening), shown, heard and cheered. */
  private perfectStart(ship: Ship) {
    if (ship !== this.me) return;
    this.rig.boostKick = 1;
    this.sound.play('boost', { volume: 1.1, rate: 0.8 });
    this.hud.flashMessage(this.time, t('Perfect start'), 1.5);
    this.speaker.say(COMPUTER.perfectStart, 'urgent');
    // the stadium saw it: a cheer, and the announcer says so
    if (this.school) return;
    this.crowd.swell(1, 0.2, 3);
    this.radio.announce(pick(ANNOUNCER_PERFECT), null);
  }

  /** Seconds since the round started; 0 while an online round is not known yet. */
  roundSeconds() {
    return this.clock.seconds();
  }

  /** The round as it stands (see RacePlay.standings). */
  standings(): readonly Ship[] {
    return this.race.standings();
  }

  /** Seconds since BURN!: the race time every finish and lap is measured in. */
  raceSeconds() {
    return this.clock.raceSeconds();
  }

  /** The gates a racer passes from its first crossing of the start to the finish in the running round's race (see Course.finishGates); a loop's when no race runs. */
  get finishGates(): number {
    return this.course?.finishGates ?? FINISH_GATES;
  }

  /** V, the right mouse button: the own hook fires or lets go (see game/hooks); not in the clamps of a round's opening. */
  private hookOwn(now: number) {
    const me = this.me!;
    this.hooks.hookOwn(now, this.state === 'playing' && me.alive && !this.spectating && !this.clamped && !this.stage && this.input.hooking);
  }

  /**
   * B (the D-pad left, SELF-DESTRUCT on touch) held for SELF_DESTRUCT_HOLD seconds: the own ship
   * blows itself up (see selfDestruct), every browser told. Only a ship that carries one (gear
   * bought in the hangar), never in a race or the flight school, never in the clamps. The touch
   * buttons of the gear show only for a ship that carries it.
   */
  private selfDestructOwn(now: number) {
    const me = this.me!;
    const allowed = me.perks.selfDestruct && !this.school && this.roundMode !== 'race';
    // on touch the button also stands for a choice made with it (see the drill's keys)
    this.roundHud.gear(allowed || !!this.school?.asks('selfDestruct'), this.hookCarried(me), me.alive && me.decoys > 0);
    const holding = allowed && this.state === 'playing' && me.alive && !this.spectating && !this.clamped && !this.stage && this.input.selfDestructing;
    this.arsenal.holdSelfDestruct(me, now, holding);
  }

  /** A self-destruct goes off where `holder` is (see game/arsenal). */
  selfDestruct(holder: Ship, position: THREE.Vector3, at: number) {
    this.arsenal.selfDestruct(holder, position, at);
  }

  /** A ship's clone is printed afresh where it was not: no cable survives it (see game/hooks). */
  private dropCables(ship: Ship) {
    this.hooks.dropCables(ship);
  }

  /** A ship of another browser hooked a probe (see game/hooks). */
  remoteProbeHook(owner: Ship, id: string, length: number) {
    this.hooks.remoteProbeHook(owner, id, length);
  }

  /** Where a probe is now, as this browser has it, or null. */
  probeAt(id: string): THREE.Vector3 | null {
    return this.hooks.probeAt(id);
  }

  /** A ship of another browser hooked a torpedo (see game/hooks). */
  remoteTorpedoHook(owner: Ship, id: string, length: number) {
    this.hooks.remoteTorpedoHook(owner, id, length);
  }

  /** A ship of another browser says its harpoon bit a core (see game/hooks). */
  remoteCoreHook(owner: Ship, team: number) {
    this.hooks.remoteCoreHook(owner, team);
  }

  /** A ship of another browser hooked a rock or a ship (see game/hooks). */
  remoteHook(owner: Ship, rock: string | null, local: THREE.Vector3 | null, target: Ship | null, length: number) {
    this.hooks.remoteHook(owner, rock, local, target, length);
  }

  /** A ship of another browser let go of its hook. */
  remoteUnhook(owner: Ship) {
    this.hooks.remoteUnhook(owner);
  }

  /** G, D-pad up: a torpedo, at the ship closest to the nose when one is locked (see game/weapons). */
  private fireTorpedo(ship: Ship) {
    this.weapons.fireTorpedo(ship);
  }

  /** Z (the D-pad right, DECOY on touch): a ship this browser runs drops one of its decoys (see game/weapons). */
  dropDecoy(ship: Ship) {
    this.weapons.dropDecoy(ship);
  }

  /** Another browser's ship dropped a decoy (see game/weapons). */
  remoteDecoy(ship: Ship, position: THREE.Vector3, velocity: THREE.Vector3) {
    this.weapons.remoteDecoy(ship, position, velocity);
  }

  /** The round's probes (see game/arsenal), the ships' pulse and the look of a nova core held. */
  private items(dt: number, now: number) {
    this.fx.updateShockwaves();
    for (const ship of this.ships) ship.pulse(now);
    // the world looks different while the own clone holds a nova core
    this.roundHud.novaHeld(!!this.me?.nova && this.me.alive);
    this.arsenal.updateProbes(dt, now);
  }

  /** Another browser's ship took a probe (see game/arsenal). */
  remoteProbe(id: string, ship: Ship | null, bucket: number, take = true): ItemKind | null | undefined {
    return this.arsenal.remoteProbe(id, ship, bucket, take);
  }

  probeWithin(id: string, ship: Ship): boolean {
    return this.arsenal.probeWithin(id, ship);
  }

  fleetZoneAt(zone: number): THREE.Vector3 | null {
    return this.fleetPlay.zoneAt(zone);
  }

  fleetNovaHit(zone: number, distance: number): number {
    return this.fleetPlay.novaHit(zone, distance);
  }

  /** Several browsers found a Host cheating: everyone is told. */
  announceCheater(name: string) {
    this.hud.flashMessage(this.time, t('CHEATER · {name}', { name }), 6);
    this.sound.beep(220, 0.3, 0.15);
    this.sound.beep(165, 0.4, 0.15, 0.3);
  }

  probesTaken() {
    return this.arsenal.probesTaken();
  }

  restoreProbes(taken: string[], probes: ProbeState[]) {
    this.arsenal.restoreProbes(taken, probes);
  }

  probeSnapshot() {
    return this.arsenal.probeSnapshot();
  }

  /** A nova core goes off (see game/arsenal). */
  novaBlast(holder: Ship, position: THREE.Vector3, at: number) {
    this.arsenal.novaBlast(holder, position, at);
  }

  /** A torpedo went off on a ship this browser runs (see game/weapons). */
  applyTorpedoHit(ship: Ship, shooter: Ship | null, torpedo: Torpedo) {
    this.weapons.applyTorpedoHit(ship, shooter, torpedo);
  }

  remoteTorpedo(id: string, shooter: Ship, target: Homing | null, position: THREE.Vector3, velocity: THREE.Vector3) {
    this.weapons.remoteTorpedo(id, shooter, target, position, velocity);
  }

  recentTorpedo(id: string) {
    return this.torpedoes.recent(id);
  }

  remoteTorpedoGone(id: string, position: THREE.Vector3) {
    this.weapons.remoteTorpedoGone(id, position);
  }

  /** A thruster key tapped twice, or LB: the dodge (see game/helm). */
  private dodge(direction: { x: number; y: number }) {
    this.helm.dodge(direction);
  }

  /** The recorder's step (see recorder.ts): the own ship and the Host's hand before the flight computer. */
  private record(hand: Readonly<Controls>, dt: number) {
    const flight = this.me!.flight;
    outsideOn(this.field, this.me!, dt, gravity, this.hoverUnder);
    this.recording = {
      t: this.time,
      dt,
      mode: this.helm.flightMode,
      controls: { ...hand },
      pointer: this.input.pointer,
      out: { ...IDLE },
      gravity: gravity.toArray(),
      ...shipState(flight),
      drive: flight.driveFactor,
      thrusters: flight.thrusterFactor,
    };
  }

  /** The recorder's step, finished with what the flight computer flew. */
  private recorded(out: Readonly<Controls>) {
    const frame = this.recording;
    if (!frame) return;
    frame.mode = this.helm.flightMode;
    frame.out = { ...out };
    recorder?.add(frame);
    this.recording = null;
  }

  /** The ground under a ship while it rides it (see game/environment, outside). */
  private readonly hoverUnder: Ground = { normal: new THREE.Vector3(), gap: 0 };

  /** Whether a ship is a raider who spares clones (see game/laser). */
  sparesClones(ship: Ship): boolean {
    return sparesClones(this.jumpers, ship);
  }

  /** Whether a ship is one of the Loose harpooning a convoy (see game/laser). */
  sparesDrives(ship: Ship): boolean {
    return sparesDrives(this.jumpers, ship);
  }

  /** Whether the first hull on a ship's nose within the laser's reach shows it its drive (see game/laser). */
  onDrive(shooter: Ship): boolean {
    return onDrive(this.ships, shooter);
  }

  /** A ship fires its laser (see game/combat). */
  fireLaser(shooter: Ship) {
    this.combat.fireLaser(shooter);
  }

  /** A laser beam struck a ship this browser simulates (see game/combat). */
  applyLaserHit(ship: Ship, origin: THREE.Vector3, direction: THREE.Vector3, shooter: Ship | null, distance?: number, cause: DeathCause = null, weight = 1) {
    this.combat.applyLaserHit(ship, origin, direction, shooter, distance, cause, weight);
  }

  /** A ship broke up (see game/combat); the browser tests destroy ships with it. */
  shipDestroyed(victim: Ship, killer: Ship | null, cause: DeathCause = null, what?: string, impact = 0, note?: string, blast: boolean | null = null) {
    this.combat.shipDestroyed(victim, killer, cause, what, impact, note, blast);
  }

  /** The round's solids besides the field and the battleship (see game/roundsolids), read where the round keeps them now. */
  readonly solids = new RoundSolids(this.roundWorld());

  /** What a blow or a beam shows in the world (see game/ports): the effects, built in the constructor, reached when shown. */
  private readonly sparks: Sparks = {
    sparks: (point, color, size) => this.effects.sparks(point, color, size),
    explosion: (center, radius, drift) => this.effects.explosion(center, radius, drift),
    debris: (point, normal, size) => this.effects.debris(point, normal, size),
  };

  /** What the own pilot sees, hears and feels of an event (see game/ports). */
  private readonly cabin: Cabin = {
    flash: (now, text, seconds) => this.hud.flashMessage(now, text, seconds),
    damaged: () => this.hud.damaged(),
    say: (lines, urgency) => this.speaker.say(lines, urgency),
    linkHit: (strength, seconds) => this.linkHit(strength, seconds),
    play: (name, options) => this.sound.play(name, options),
    beep: (frequency, duration, volume, delay) => this.sound.beep(frequency, duration, volume, delay),
    jolt: (amount) => {
      this.kick = Math.min(2, this.kick + amount);
    },
  };

  /** The own clone's last body in the campaign and BodyPress's drone that comes for it (see campaign/remains), and how the screen shows them (see view/reclaim). */
  readonly remains = new Remains(this.roundWorld(), this.cabin, () => this.run.refit());
  private readonly reclaim = new ReclaimView();
  /** The campaign's marks of the place flown at: its finds and the last body with its drone, laid anew each frame (see RoundHost.findMarks). */
  private readonly marksOfFinds: Reference[] = [];
  get findMarks(): readonly Reference[] {
    this.marksOfFinds.length = 0;
    this.marksOfFinds.push(...this.hunt.references, ...this.remains.references);
    return this.marksOfFinds;
  }

  /** The campaign as it is flown: as the browser keeps it, the mission flown now and how its run stands (see campaign/run). */
  readonly run = new CampaignRun(this.roundWorld(), this.cabin, {
    fly: () => this.startRound('school'),
    flyTrial: (trial) => {
      // a round of the Games hides no finds: the last place's are taken out of the scene
      this.hunt.leave();
      const chosen = this.solo;
      this.teacher.clear();
      // the first round of the Games: the house pilots' whole roster, and Spare among them, flying the Host's habits until Io
      this.solo = { mode: trial.mode, arena: trial.arena, rivals: trial.rivals ? [...trial.rivals.names] : trial.house ? houseRivals() : defaultRivals() };
      this.startRound('solo');
      this.solo = chosen;
    },
    closeBoard: () => {
      if (this.board.open) this.showBoard(false);
    },
    fetchCast: () => {
      for (const who of Object.keys(CAST_NAMES) as Cast[]) if (!UNSEEN.includes(who)) loadBust(who).catch((error) => console.warn('Bust failed', error));
    },
    clearSchoolHud: () => this.teacher.clear(),
    showMenu: () => this.showMenu(),
    showBoard: (open) => this.showBoard(open),
    notice: (text) => this.menu.notice(text),
    // while the card stands the mouse is a pointer for its buttons
    payday: (card) => {
      this.paydayCard.show(card);
      this.input.steerWithMouse(false);
    },
    hidePayday: () => {
      this.paydayCard.hide();
      this.input.steerWithMouse(this.state === 'playing');
    },
    // the body stays where the clone died; BodyPress's drone comes for it from the place's printer, where its clones are printed
    body: (kit, cause, seed) => {
      const start = this.mission?.start?.at ?? this.venue.start?.at ?? [0, 0, 0];
      if (this.me) this.remains.drop(this.me.flight.position, this.me.flight.velocity, kit, cause, new THREE.Vector3(...start), seed);
    },
    remembered: (memory) => this.memoryCard.won(memory, this.campaign),
    recorded: (speaker, words) => showRecorded(speaker, words, 8),
    glitch: (strength, seconds) => this.glitch.trigger(strength, seconds),
  });

  /** The black boxes and data chips of the place a job is flown at, named and taken (see campaign/drillhost, Finds). */
  private readonly finds = new Finds(this.roundWorld(), this.hunt, this.cabin, {
    recorded: (speaker, words, seconds) => showRecorded(speaker, words, seconds),
    playChip: (title) => {
      this.broadcast.chipTrack = { title, since: wallClock() };
    },
  });

  /** The ships this browser runs against the field, the hulls, the rings, wreckage and each other (see game/contacts). */
  readonly shipContacts = new ShipContacts(this.roundWorld(), this.sparks, this.cabin);
  /** The camera: the chase camera, the cockpit's view, the intro's flight, the menu's drift (see view/camera); its tremble's directions by Math.random, looks only. */
  readonly rig = new CameraRig(this.camera, this.roundWorld(), {
    subject: () => this.subject(),
    ground: (rush, speed, grind) => this.sound.setGround(rush, speed, grind),
    viewport: (fov) => this.effects.setViewport(viewport.height * this.renderer.getPixelRatio(), fov),
    aspect: () => viewport.width / viewport.height,
    canvas: () => this.renderer.domElement,
    enterArena: (arena) => this.enterArena(arena),
    cinema: (on) => void document.body.classList.toggle('cinema', on),
  }, Math.random);

  /** Who is shooting at the Host: marked on the HUD, named by Nicole (see game/laser). */
  private readonly attackers = new Attackers(this.roundWorld(), this.cabin);

  /** Torpedoes and decoys fired, dropped, set off and taken (see game/weapons). */
  private readonly weapons = new Weapons(this.roundWorld(), this.sparks, this.cabin, {
    hitFleet: (fleet, zone, shooter, point, count, weapon) => this.fleetPlay.hit(fleet, zone, shooter, point, count, weapon),
    hearDebris: (position, size) => this.combat.hearDebris(position, size),
    hit: () => this.hud.hit(),
    popup: (point, text, kind) => this.hud.popup(this.camera, point, text, kind),
    landed: (point, word) => this.combat.landed(point, word),
    moment: (moment) => this.moment(moment),
    warnFriend: (line) => this.combat.warnFriend(line),
    attacked: (shooter) => this.attackers.attacked(shooter),
  });

  /** Probes and items, novas, self-destructs, reactors gone critical and the big blasts' rock (see game/arsenal). */
  private readonly arsenal = new Arsenal(this.roundWorld(), this.sparks, this.cabin, {
    hitFleet: (fleet, zone, shooter, point, count, weapon) => this.fleetPlay.hit(fleet, zone, shooter, point, count, weapon),
    hearDebris: (position, size) => this.combat.hearDebris(position, size),
    moment: (moment) => this.moment(moment),
    shockwave: (position) => this.fx.shockwave(position),
    novaFlash: () => this.fx.novaFlash(),
    respawn: (ship) => this.respawn(ship),
    dropCables: (ship) => this.dropCables(ship),
    shatterWreck: (wreck) => this.shatterWreck(wreck),
    blowUp: (torpedo) => this.weapons.caught(torpedo),
    standings: () => this.standings(),
  });

  /** The field between the browsers: knocks, the lead's sync, rams, junk struck and the field time followed (see game/fieldlink). */
  private readonly fieldLink = new FieldLink(this.roundWorld(), this.sparks, {
    hearDebris: (position, size) => this.combat.hearDebris(position, size),
    headBroke: (comet) => this.cometPlay.headBroke(comet),
    // a browser that starts over in the arena it is in keeps what flies there: a torpedo on its way hits it all the same
    enterArena: (arena, state) => this.enterArena(arena, state, arena === this.venue),
  });

  /** The own clone's mining charges in the campaign's mining jobs (see game/arsenal). */
  private readonly charging = new Charging(this.roundWorld(), this.sparks, this.cabin, {
    hearDebris: (position, size) => this.combat.hearDebris(position, size),
    broke: (rock) => this.chargeBroke(rock),
  });

  /** The hooks out, their cables, the own hook's key and the fling off it (see game/hooks). */
  private readonly hooks = new HookPlay(this.roundWorld(), this.sparks, this.cabin, {
    brace: (amount) => {
      this.kick = Math.max(this.kick, amount);
    },
  });

  /** When the running round ends and started, on game time and on the round's real-time clock (see game/roundclock). */
  private readonly clock = new RoundClock(this.roundWorld());

  /** The round's opening: the intro, the countdown, the start lights and the start (see game/opening). */
  readonly opening = new RoundOpening(this.roundWorld(), this.clock, this.cabin, {
    intro: () => this.startIntro(),
    hideIntro: () => this.hud.hideIntro(),
    count: (text, first, start) => this.count(text, first, start),
    lights: (on, of) => this.hud.setStartLights(on, of),
    perfectStart: (ship) => this.perfectStart(ship),
    stall: (ship) => this.stall(ship),
    shipAhead: (ship) => shipAhead(ship, this.ships),
  });

  /** The gates passed, the own laps, the standings and the close calls (see game/raceplay). */
  readonly race = new RacePlay(this.roundWorld(), this.clock, this.sparks, this.cabin, {
    fanfare: () => fanfare(this.cabin),
    boostKick: () => {
      this.rig.boostKick = 1;
    },
    split: (now, text, ahead, seconds) => this.hud.split(now, text, ahead, seconds),
    popup: (point, text) => this.hud.popup(this.camera, point, text, 'points'),
  });

  /** Last Clone Standing: who is out, the calls, the plate, the flare's pocket, glow and alarm (see game/survivalplay). */
  readonly lastStanding = new SurvivalPlay(this.roundWorld(), this.clock, this.cabin, {
    flareCalled: () => this.radio.announce(ANNOUNCER_FLARE, null),
    survivor: (ship) => this.broadcast.announce(pick(ANNOUNCER_SURVIVOR), ship, true),
    plate: (step, text, pocket) => {
      this.hud.setSchool({ step, text, keys: [] });
      this.hud.setWaypoint(this.camera, pocket, t('Safe zone'));
    },
    distance: (units) => meters(units),
  });

  /** Capture the Flag: the lead's rules run, the sides taken, the events scored and told, each bot's role, the plate (see game/flagplay). */
  private readonly flagPlay = new FlagPlay(this.roundWorld(), this.cabin, {
    dropCables: (ship) => this.dropCables(ship),
    respawn: (ship) => this.respawn(ship),
    popup: (point, text) => this.hud.popup(this.camera, point, text, 'points'),
    snapped: () => this.hooks.snapCue(),
    captured: (ship) => this.broadcast.announce(pick(ANNOUNCER_CAPTURE), ship, true),
    cheer: () => this.sayChatter('captured'),
    moment: () => this.moment('capture'),
    plate: (step, text, goal, label) => this.plate(step, text, goal, label),
  });

  /** The President's Fleet: the battleship flown or followed, its batteries, plume, hits, phases and sinking, the bots' siege and shade, the plate (see game/fleetplay). */
  private readonly fleetPlay = new FleetPlay(this.roundWorld(), this.sparks, this.cabin, {
    rams: (fleet) => this.fieldLink.rams(fleet),
    beam: (origin, end, color) => {
      this.effects.beam(origin, end, color);
      this.killcam.recordBeam(this.time, origin, end, color);
    },
    laserHit: (ship, origin, direction, distance) => this.applyLaserHit(ship, origin, direction, null, distance, 'battery'),
    burn: (ship, strength, heat, hull, dt, now) => this.environment.burn(ship, strength, heat, hull, null, null, 'exhaust', dt, now),
    plumeAlarm: (strength, text, drive) => this.environment.plumeAlarm(strength, text, drive),
    announce: (lines) => this.radio.announce(typeof lines === 'string' ? lines : pick(lines), null),
    popup: (point, text) => this.hud.popup(this.camera, point, text, 'points'),
    hit: () => this.hud.hit(),
    landed: (point, word) => this.combat.landed(point, word),
    hearDebris: (position, size) => this.combat.hearDebris(position, size),
    cue: (seconds, run) => this.broadcast.cue(seconds, run),
    shockwave: (position) => this.fx.shockwave(position),
    blastRock: (position, energy, at, cause) => this.arsenal.blastRock(position, energy, at, cause),
    witnessBlast: (...blast) => void this.arsenal.witnessBlast(...blast),
    moment: (moment) => this.moment(moment),
    distance: (units) => meters(units),
    plate: (step, text, goal, label) => this.plate(step, text, goal, label),
  });

  /** The round's comets: the warning, the shower and its head meeting what is solid, the tail felt, what strikes a ship, what a bot flees, the alarm (see game/cometplay). */
  readonly cometPlay = new CometPlay(this.roundWorld(), this.sparks, this.cabin, {
    announce: (lines) => this.radio.announce(pick(lines), null),
    show: (shower, clock) => {
      this.cometView.setDetail(this.graphics.look.rocks);
      this.cometView.update(shower, clock, this.camera.position);
      this.render.hang(this.cometView.root, this.cometView.root.visible);
    },
    feel: (point) => this.cometView.feel(point, this.rig.riding),
    drum: (strength) => this.sound.drum(strength),
    patter: (strength) => this.sound.patter(strength),
    grit: (strength) => this.sound.grit(strength),
    glitch: (strength, seconds) => this.glitch.trigger(strength, seconds),
    burstRock: (rock) => this.arsenal.burstRock(rock),
    fleetEvents: (events) => this.fleetPlay.events(events, null),
    hearDebris: (position, size) => this.combat.hearDebris(position, size),
    witnessBlast: (...blast) => void this.arsenal.witnessBlast(...blast),
    laserHit: (ship, from, direction, weight) => this.applyLaserHit(ship, from, direction, null, undefined, 'shower', weight),
  });

  /** A laser's shot and a ship's death, in their order (see game/combat). */
  private readonly combat = new Combat(
    this.roundWorld(),
    { run: this.run, arsenal: this.arsenal, weapons: this.weapons, fleetPlay: this.fleetPlay, actors: this.actors, attackers: this.attackers, moments: this.moments, streaks: this.streaks, lastStanding: this.lastStanding, ease: this.ease, remains: this.remains },
    this.sparks,
    this.cabin,
    {
      beam: (start, end, color) => {
        this.effects.beam(start, end, color);
        this.killcam.recordBeam(this.time, start, end, color);
      },
      blank: (start, end, color) => this.effects.beam(start, end, color),
      hit: () => this.hud.hit(),
      popup: (point, text, kind) => this.hud.popup(this.camera, point, text, kind),
      shatterWreck: (wreck) => this.shatterWreck(wreck),
      replay: (killer, victim) => this.killcam.start(killer, victim, this.time),
      cloneDied: () => {
        this.glitch.trigger(0.7, 0.5);
        this.datamosh.trigger();
        // a Host whose last clone this was watches on, and hears the round as everyone does
        this.radio.setMuffled(!this.watching());
      },
      named: (kind, name) => markedName(kind, name),
      kill: (killer, victim) => this.hud.kill(this.time, killer, victim),
      moment: (moment, bonus) => this.moment(moment, bonus),
      out: (victim) => this.broadcast.announce(pick(ANNOUNCER_OUT), victim, true),
      commentOnDeath: (victim, killer, cause) => this.broadcast.commentOnDeath(victim, killer, cause),
    },
  );

  /** The sun's and an air's heat, the drive plumes, the Ministry's charge at the arena's edge and the solar storms (see game/environment). */
  readonly environment = new Environment(this.roundWorld(), this.sparks, this.cabin, {
    glitch: (strength, seconds) => this.glitch.trigger(strength, seconds),
  });

  /** The own ship's flight computer, and every ship's shove and thruster kick (see game/helm). */
  readonly helm = new Helm(this.roundWorld(), this.hooks, this.sparks, this.cabin, this.helmCues());

  /** What each bot this browser runs is told, thinks and does besides flying (see game/botbrief). */
  private readonly botBrief = new BotBrief(this.roundWorld(), {
    arsenal: this.arsenal,
    fleetPlay: this.fleetPlay,
    lastStanding: this.lastStanding,
    cometPlay: this.cometPlay,
    flagPlay: this.flagPlay,
    weapons: this.weapons,
    hooks: this.hooks,
    helm: this.helm,
  });

  /** What the flight computer reads of the Host's hands and the round, and what only the game shows of it (see game/helm). */
  private helmCues(): HelmCues {
    const game = this;
    return {
      get playing() {
        return game.state === 'playing';
      },
      get brakeKey() {
        return !game.stage && game.input.braking;
      },
      get flipKey() {
        return !game.stage && game.input.flipping;
      },
      get keepDrift() {
        return game.teacher.context?.keepDrift === true;
      },
      get cruise() {
        return game.teacher.context?.cruise ?? 0;
      },
      flashCourse: () => this.hud.flashCourse(),
      trail: (ship) => this.effects.engineTrail(ship.toWorld(scratch.set(0, 0, ship.radius * 0.9)), ship.toWorld(relative.set(0, 0, ship.radius * 4)), ship.flight.velocity, 1, ship.flameLook.trail),
      aimed: (line) => {
        if (this.recording) this.recording.aim = line.toArray();
      },
    };
  }

  /** The own clone's alarms, heartbeat, orbit readout and Nicole's tips of the fight (see game/warnings). */
  private readonly warnings = new Warnings(
    this.roundWorld(),
    { arsenal: this.arsenal, cometPlay: this.cometPlay, lastStanding: this.lastStanding, environment: this.environment, coach: this.coach },
    this.cabin,
    {
      showAlarms: (list) => this.hud.setAlarms(list, this.camera),
      setLock: (text, shooter) => this.hud.setLock(text, shooter),
      setFlareHeat: (heat) => this.hud.setFlareHeat(heat),
      setEscape: (load, calm) => this.hud.setEscape(load, calm),
      setOrbit: (state, orbit, horizon) => this.hud.setOrbit(state, orbit, horizon),
      showOrbitPath: (well, position, velocity) => this.orbitPath.show(well, position, velocity),
      glitch: (strength, seconds) => this.glitch.trigger(strength, seconds),
      dropout: (seconds) => this.radio.dropout(seconds),
      sayingAny: (lines) => this.speaker.sayingAny(lines),
      distance: (units) => meters(units),
    },
  );

  /** A mode's plate on the HUD and the waypoint where to fly (null: none). */
  private plate(step: string, text: string, goal: THREE.Vector3 | null, label?: string) {
    this.hud.setWaypoint(this.camera, goal, label);
    this.hud.setSchool({ step, text, keys: [] });
  }

  /** Where a new clone is printed (see game/spawn). */
  readonly spawner = new Spawner(this.roundWorld());

  /** The broadcast a watching Host sees: the own clone set aside, the pilot followed (see game/director). */
  readonly director = new Director(this.roundWorld(), {
    watching: () => this.watching(),
    standDown: () => {
      this.cockpit = false;
      this.radio.setMuffled(false);
      this.endSponsorBreak();
    },
    respawn: (ship) => this.respawn(ship),
  });

  /** The round's ships, the bots this browser runs and their drive lights (see game/roster). */
  private readonly roster = new Roster(this.roundWorld(), this.scene, this.engineLights, {
    respawn: (ship) => this.respawn(ship),
    leaving: (ship) => {
      this.director.forget(ship);
      this.dropCables(ship);
    },
    forget: (ship) => this.forgetShip(ship),
    destroyed: (victim, killer, cause, blast) => this.shipDestroyed(victim, killer, cause, 'remote', 0, undefined, blast),
  });

  /** The rounds of a tournament: which runs, its mode and arena, the lead's round state and arriving in it (see game/tournament). */
  readonly tournament = new Tournament(this.roundWorld(), this.clock, this.fieldLink, {
    clearRound: () => {
      this.broadcast.clearCues();
      this.moments.reset();
      this.streaks.reset();
      this.wrecks.clear();
      this.probes.reset();
      this.menu.hideResults();
    },
    freshRound: () => this.freshRound(),
    enter: (arena, mode, state, keepWreckage) => {
      this.roundMode = mode;
      this.enterArena(arena, state, keepWreckage);
    },
    announceArena: () => this.announceArena(),
    briefRound: () => this.broadcast.briefRound(),
    respawn: (ship) => this.respawn(ship),
    endSponsorBreak: () => this.endSponsorBreak(),
    fleetEvents: (events) => this.fleetPlay.events(events, null),
    dj: (dj) => {
      this.broadcast.dj = dj;
    },
  });

  /** Every ship of the round stepped in the game's order, and the own clone's status line (see game/shipstep). */
  private readonly shipStep = new ShipStep(
    this.roundWorld(),
    { actors: this.actors, lastStanding: this.lastStanding, turns: this.turns, botBrief: this.botBrief, environment: this.environment, race: this.race, shipContacts: this.shipContacts, cometPlay: this.cometPlay, director: this.director, helm: this.helm },
    this.cabin,
    {
      exhaust: (ship, dt) => this.fx.exhaust(ship, dt),
      fire: (ship) => this.fireLaser(ship),
      respawn: (ship) => this.respawn(ship),
      sponsorBreak: () => {
        if (!this.sponsors.visible && this.state === 'playing' && !this.roundOver && !this.killcam.active) this.sponsorBreak();
      },
      noClone: (on) => this.roundHud.noClone(on),
    },
  );

  /** The hooks out, by the ship that fired them (see game/hooks). */
  get tethers(): ReadonlyMap<Ship, Tether> {
    return this.hooks.tethers;
  }

  /** Where the round's state and parts are, for every part of it (see game/roundworld): read through getters, since the round replaces them (built once for each). */
  private roundWorld(): RoundWorld {
    return roundWorld(this);
  }

  /** Hosts who ask for less motion get no camera shake. */
  get reducedMotion() {
    return motionQuery.matches;
  }

  /** The camera this frame (see view/camera); called through the object, so a browser test can hold it still. */
  private updateCamera(dt: number) {
    this.rig.updateCamera(dt);
  }

  /** Cinema mode for our own recordings and trailers (see CameraRig.setCinema). */
  setCinema(on: boolean) {
    this.rig.setCinema(on);
  }

}
