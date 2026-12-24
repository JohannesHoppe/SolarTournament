import type * as THREE from 'three';
import type { Assets, ShipType } from '../assets';
import type { DrillActors, DrillWorld, FindWorld } from '../campaign/drillhost';
import type { Reference } from '../world/arenas';
import type { CampaignRun, RunWorld } from '../campaign/run';
import type { Input } from '../input/input';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { textSeed } from '../music/songs';
import type { CameraRig, CameraWorld } from '../view/camera';
import type { HangarPlateWorld } from '../view/hangarplate';
import type { MenuWorld } from '../view/menu';
import type { BoardWorld } from '../view/board';
import type { PlateWorld, RoundPlateWorld, SoloPlate } from '../view/plates';
import type { RenderWorld } from '../view/render';
import type { RoundFxWorld } from '../view/roundfx';
import type { RoundHudWorld } from '../view/roundhud';
import type { ScoreboardWorld } from '../view/scoreboard';
import type { TournamentsWorld } from '../view/tournaments';
import type { Space } from '../world/space';
import type { ArsenalWorld, ChargeWorld } from './arsenal';
import type { BriefWorld } from './botbrief';
import type { BroadcastWorld } from './broadcast';
import type { CombatWorld } from './combat';
import type { CometPlay, CometWorld } from './cometplay';
import type { ContactWorld, ShipContacts } from './contacts';
import type { DeathCause } from './deaths';
import type { Director, DirectorWorld } from './director';
import type { Environment, EnvironmentWorld } from './environment';
import type { FieldLinkWorld } from './fieldlink';
import type { Fleet } from './fleet';
import type { FlagWorld } from './flagplay';
import type { FleetWorld } from './fleetplay';
import type { Helm, HelmWorld } from './helm';
import type { HookWorld } from './hooks';
import type { Ease } from './kills';
import type { AttackWorld } from './laser';
import type { MarkWorld } from './marks';
import type { OpeningWorld, RoundOpening } from './opening';
import type { RacePlay, RaceWorld } from './raceplay';
import type { RosterWorld } from './roster';
import type { RoundClockWorld } from './roundclock';
import type { SolidsWorld } from './roundsolids';
import type { StepWorld } from './shipstep';
import type { SpawnWorld, Spawner } from './spawn';
import type { SurvivalPlay, SurvivalWorld } from './survivalplay';
import type { Teacher, TeachWorld } from './teacher';
import type { Tournament, TournamentWorld } from './tournament';
import type { WarningWorld } from './warnings';
import type { WeaponWorld } from './weapons';

/**
 * The round as every part of it reads it (`RoundWorld`, each part's world in one): read through
 * getters, since the round replaces its ships, field, course, school and battleship, built once
 * for each part from the game it is read off (`RoundHost`).
 */

/** Everything the round's parts read of the round. */
export type RoundWorld = SolidsWorld &
  ContactWorld &
  CombatWorld &
  TeachWorld &
  StepWorld &
  AttackWorld &
  WeaponWorld &
  ArsenalWorld &
  ChargeWorld &
  FieldLinkWorld &
  HookWorld &
  RoundClockWorld &
  OpeningWorld &
  RaceWorld &
  SpawnWorld &
  TournamentWorld &
  RosterWorld &
  SurvivalWorld &
  FlagWorld &
  FleetWorld &
  CometWorld &
  EnvironmentWorld &
  BriefWorld &
  WarningWorld &
  HelmWorld &
  DrillWorld &
  FindWorld &
  RunWorld &
  DirectorWorld &
  BroadcastWorld &
  CameraWorld &
  MarkWorld &
  RoundHudWorld &
  TournamentsWorld &
  HangarPlateWorld &
  ScoreboardWorld &
  BoardWorld &
  PlateWorld &
  RoundPlateWorld &
  MenuWorld &
  RenderWorld &
  RoundFxWorld;

/** What of the game the round's world reads: its state and its parts, as the game keeps them now. */
export interface RoundHost {
  readonly environment: Pick<Environment, 'storming'>;
  readonly flare: { readonly mesh: { readonly visible: boolean } };
  readonly lastStanding: Pick<SurvivalPlay, 'pocket'>;
  readonly helm: Pick<Helm, 'aimLock' | 'shotLock'>;
  /** The campaign's marks of the place flown at: its finds within their ping (see campaign/hunt) and the own clone's last body and its drone (see campaign/remains). */
  readonly findMarks: readonly Reference[];
  raceSeconds(): number;
  readonly brakePhase: RoundWorld['brakePhase'];
  readonly replaying: boolean;
  readonly rig: Pick<CameraRig, 'cinema' | 'near' | 'riding'>;
  readonly bench: RoundWorld['bench'];
  readonly tethers: RoundWorld['tethers'];
  readonly campaign: RoundWorld['campaign'];
  readonly teacher: Pick<Teacher, 'mark' | 'track' | 'context'>;
  readonly input: Pick<Input, 'device'>;
  readonly cockpit: boolean;
  readonly opening: Pick<RoundOpening, 'introOpen' | 'introSkipped'>;
  watching(): boolean;
  readonly director: Pick<Director, 'wideShot'>;
  readonly shipContacts: Pick<ShipContacts, 'lastGlide' | 'lastScrape'>;
  readonly soloPlate: Pick<SoloPlate, 'open'>;
  readonly solo: { readonly arena: RoundWorld['soloArena'] };
  readonly reducedMotion: boolean;
  kick: number;
  readonly autopilot: boolean;
  readonly campaignHull: boolean;
  readonly run: Pick<CampaignRun, 'aid' | 'mission' | 'trialOf' | 'keep'>;
  readonly actors: Pick<DrillActors, 'sparring'>;
  readonly ease: Pick<Ease, 'level'>;
  readonly jumpers: RoundWorld['jumpers'];
  readonly racers: RoundWorld['racers'];
  readonly spawner: Pick<Spawner, 'overWorld'>;
  readonly space: Pick<Space, 'sunDirection'>;
  fireBattery(fleet: Fleet, zone: number, shot: number): void;
  readonly assets: Assets;
  readonly room: RoundWorld['room'];
  readonly roundEndsAt: number;
  readonly tournament: Pick<Tournament, 'roundCut'>;
  readonly race: Pick<RacePlay, 'rerank'>;
  standings(): readonly Ship[];
  readonly roundMode: RoundWorld['roundMode'];
  readonly state: RoundWorld['state'];
  readonly stageName: RoundWorld['stageName'];
  readonly roundEndsAtWall: number;
  readonly dj: RoundWorld['dj'];
  readonly contacts: RoundWorld['fieldContacts'];
  readonly outAt: RoundWorld['outAt'];
  readonly laps: RoundWorld['laps'];
  readonly survival: boolean;
  readonly bots: Bot[];
  botPoint(bot: Bot): ReturnType<RoundWorld['botPoint']>;
  readonly school: RoundWorld['school'];
  readonly flags: RoundWorld['flags'];
  addShip(id: string, name: string, type: ShipType, isLocal: boolean): Ship;
  removeShip(ship: Ship): void;
  readonly stage: RoundWorld['stage'];
  readonly mission: RoundWorld['mission'];
  readonly cometPlay: Pick<CometPlay, 'comets' | 'shower'>;
  readonly venue: RoundWorld['venue'];
  readonly drone: Ship | null;
  readonly spectating: boolean;
  readonly online: RoundWorld['online'];
  readonly soloSeed: number;
  roundSeconds(): number;
  readonly camera: THREE.Camera;
  readonly charges: RoundWorld['charges'];
  readonly alarms: RoundWorld['alarms'];
  readonly decoys: RoundWorld['decoys'];
  readonly roundOver: boolean;
  readonly rings: RoundWorld['rings'];
  readonly wrecks: RoundWorld['wrecks'];
  readonly probes: RoundWorld['probes'];
  readonly torpedoes: RoundWorld['torpedoes'];
  readonly field: RoundWorld['field'];
  readonly course: RoundWorld['course'];
  readonly fleet: RoundWorld['fleet'];
  readonly me: Ship | null;
  readonly ships: RoundWorld['ships'];
  readonly roundId: number;
  readonly time: number;
  readonly scrapes: RoundWorld['scrapes'];
  readonly solids: RoundWorld['solids'];
  shipDestroyed(victim: Ship, killer: Ship | null, cause?: DeathCause, what?: string, impact?: number, note?: string): void;
}

/**
 * The round's world read off `game`: each value as the game keeps it at the moment it is read.
 * The game's bench, contacts, out times, charges, alarms and scrape marks are taken as they are
 * when the world is built.
 */
export function roundWorld(game: RoundHost): RoundWorld {
  return {
    get storming() {
      return game.environment.storming;
    },
    get flaring() {
      return game.flare.mesh.visible;
    },
    get pocket() {
      return game.lastStanding.pocket;
    },
    get aimLock() {
      return game.helm.aimLock;
    },
    get shotLock() {
      return game.helm.shotLock;
    },
    get finds() {
      return game.findMarks;
    },
    get raceSeconds() {
      return game.raceSeconds();
    },
    get brakePhase() {
      return game.brakePhase;
    },
    get replaying() {
      return game.replaying;
    },
    get cinema() {
      return game.rig.cinema;
    },
    get near() {
      return game.rig.near;
    },
    bench: game.bench,
    get riding() {
      return game.rig.riding;
    },
    get tethers() {
      return game.tethers;
    },
    get sober() {
      return !!(game.run.mission ?? game.run.trialOf) && !game.campaign.done.includes('parade');
    },
    get crackle() {
      return game.campaign.crackle;
    },
    get schoolMark() {
      return game.teacher.mark;
    },
    get schoolTrack() {
      return game.teacher.track;
    },
    // a mission that just ran on into the next has no context yet: the Host's device as it is
    get schoolDevice() {
      return game.teacher.context?.device ?? game.input.device;
    },
    get cockpit() {
      return game.cockpit;
    },
    get introFlying() {
      return game.opening.introOpen && !game.opening.introSkipped;
    },
    get wideShot() {
      return game.watching() && game.director.wideShot;
    },
    get lastGlide() {
      return game.shipContacts.lastGlide;
    },
    get choosingSolo() {
      return game.soloPlate.open;
    },
    get soloArena() {
      return game.solo.arena;
    },
    get reducedMotion() {
      return game.reducedMotion;
    },
    get kick() {
      return game.kick;
    },
    set kick(kick) {
      game.kick = kick;
    },
    get autopilot() {
      return game.autopilot;
    },
    get campaignHull() {
      return game.campaignHull;
    },
    get campaign() {
      return game.campaign;
    },
    aid: (module) => game.run.aid(module),
    get sparringArmed() {
      return !!game.actors.sparring?.armed;
    },
    get ease() {
      return game.ease.level;
    },
    get jumpers() {
      return game.jumpers;
    },
    get racers() {
      return game.racers;
    },
    get overWorld() {
      return game.spawner.overWorld;
    },
    get sunDirection() {
      return game.space.sunDirection;
    },
    fireBattery: (fleet, zone, shot) => game.fireBattery(fleet, zone, shot),
    get assets() {
      return game.assets;
    },
    get room() {
      return game.room;
    },
    get trialOf() {
      return game.run.trialOf;
    },
    get roundEndsAt() {
      return game.roundEndsAt;
    },
    get roundCut() {
      return game.tournament.roundCut;
    },
    ranked: () => {
      game.race.rerank();
      return game.standings();
    },
    get roundMode() {
      return game.roundMode;
    },
    get state() {
      return game.state;
    },
    get stageName() {
      return game.stageName;
    },
    get roundEndsAtWall() {
      return game.roundEndsAtWall;
    },
    get dj() {
      return game.dj;
    },
    fieldContacts: game.contacts,
    outAt: game.outAt,
    get laps() {
      return game.laps;
    },
    get lastScrape() {
      return game.shipContacts.lastScrape;
    },
    get survival() {
      return game.survival;
    },
    get bots() {
      return game.bots;
    },
    standings: () => game.standings(),
    botPoint: (bot) => game.botPoint(bot),
    get towDrone() {
      return game.school !== null && game.teacher.context?.towDrone === true;
    },
    get sparring() {
      return game.actors.sparring?.bot ?? null;
    },
    addShip: (id, name, type) => game.addShip(id, name, type, false),
    enlist: (bot) => void game.bots.push(bot),
    removeShip: (ship) => game.removeShip(ship),
    get inPerson() {
      return !!game.stage;
    },
    get stage() {
      return game.stage;
    },
    keepCampaign: (change) => game.run.keep(change),
    get lendsHook() {
      return !!game.school && !game.mission;
    },
    get comets() {
      return game.cometPlay.comets;
    },
    get venue() {
      return game.venue;
    },
    get drone() {
      return game.drone;
    },
    get spectating() {
      return game.spectating;
    },
    get seed() {
      return game.online ? textSeed(game.online.session.room) : game.soloSeed;
    },
    get roundSeconds() {
      return game.roundSeconds();
    },
    get eye() {
      return game.camera.position;
    },
    charges: game.charges,
    alarms: game.alarms,
    get decoys() {
      return game.decoys;
    },
    get roundOver() {
      return game.roundOver;
    },
    get rings() {
      return game.rings;
    },
    get school() {
      return game.school;
    },
    get flags() {
      return game.flags;
    },
    get mission() {
      return game.mission;
    },
    get wrecks() {
      return game.wrecks;
    },
    get probes() {
      return game.probes;
    },
    get torpedoes() {
      return game.torpedoes;
    },
    get shower() {
      return game.cometPlay.shower;
    },
    get field() {
      return game.field;
    },
    get course() {
      return game.course;
    },
    get fleet() {
      return game.fleet;
    },
    get me() {
      return game.me;
    },
    get ships() {
      return game.ships;
    },
    get online() {
      return game.online;
    },
    get roundId() {
      return game.roundId;
    },
    get time() {
      return game.time;
    },
    scrapes: game.scrapes,
    get solids() {
      return game.solids;
    },
    destroyed: (victim, killer, cause, what, impact, note) => game.shipDestroyed(victim, killer, cause, what, impact, note),
  };
}
