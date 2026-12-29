import * as THREE from 'three';
import type { Module } from '../campaign/campaign';
import type { BroadcastState } from '../game/broadcast';
import type { Helm } from '../game/helm';
import type { Tether } from '../game/hook';
import type { HookPlay } from '../game/hooks';
import type { Attackers } from '../game/laser';
import { AIM_DEPTH, NO_TORPEDO_MARKS, type RoundMarks } from '../game/marks';
import { GATE_RADIUS, type Course, type RoundMode } from '../game/race';
import type { RacingLine } from '../game/racingline';
import { wallClock } from '../game/roundclock';
import { carriedKeys, RING_RADIUS, type FlightSchool } from '../game/school';
import { t } from '../i18n/i18n';
import type { Command, Device, Input } from '../input/input';
import { MAX_HEAT, type Ship } from '../ship/ship';
import type { Sound } from '../sound/audio';
import type { Speaker } from '../sound/speaker';
import { airAround, altitudeIn, finHold, FINS, upIn } from '../world/air';
import type { AsteroidField } from '../world/asteroids';
import type { Effects } from './effects';
import type { Graphics } from './graphics';
import type { GuideLine } from './guide';
import { METERS_PER_UNIT, type Hud } from './hud';
import type { ReferencePlane } from './plane';
import type { BenchFeature } from './quality';
import type { Radar } from './radar';
import { viewport } from './screen';
import { STREAKS } from './streaks';

/** The keys of what the own hull fights with besides its laser, filled anew each frame (see carriedKeys). */
const carried: Command[] = [];

/** The motion streaks follow the share of particles drawn, but keep at least this share of STREAKS: they say where the ship moves. */
const STREAKS_LEAST = 0.75;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** An element shown or hidden, written only when that changes. */
const shown = (id: string, on: boolean) => {
  const element = $(id);
  if (element.hidden === on) element.hidden = !on;
};
const scratch = new THREE.Vector3();
/** Where the brake's turn about ends, for the HUD's return mark. */
const returnAt = new THREE.Vector3();
/** A planet's up at the watched ship, for the attitude in its air. */
const skyUp = new THREE.Vector3();
/** The sensors see nothing (a solar storm). */
const blind = () => false;

/** The round as its HUD reads it each frame. */
export interface RoundHudWorld {
  /** The game's clock (s). */
  readonly time: number;
  readonly me: Ship | null;
  readonly state: BroadcastState;
  readonly field: AsteroidField;
  readonly ships: Ship[];
  readonly school: FlightSchool | null;
  readonly roundMode: RoundMode;
  readonly roundEndsAt: number;
  readonly autopilot: boolean;
  readonly brakePhase: 'off' | 'brake' | 'return';
  /** A solar storm blinds the sensors (see game/environment). */
  readonly storming: boolean;
  /** The kill cam replays the own clone's death. */
  readonly replaying: boolean;
  /** The clone stands in a scene in person: the page hides the HUD (see Hud.inPerson). */
  readonly inPerson: boolean;
  /** Cinema mode: the grid steps aside with the HUD (see view/camera). */
  readonly cinema: boolean;
  /** How near the camera's pilot flies to something, 0..1 (see view/camera). */
  readonly near: number;
  /** What the benchmark leaves out (see bench.ts). */
  readonly bench: ReadonlySet<BenchFeature>;
  readonly tethers: ReadonlyMap<Ship, Tether>;
  /** The own clone flies the campaign's hull, in a job or a trial's round. */
  readonly campaignHull: boolean;
  /** Nicole keeps a crackle in the campaign (see Campaign.crackle). */
  readonly crackle: boolean;
  /** Nicole is the campaign's, before the Ministry's variant of her: she never flirts (see Speaker.sober). */
  readonly sober: boolean;
  /** The flight school's marker and the racing line its HUD draws, as the frame's last step left them (see Teacher.teach), and the device its plate names keys for. */
  readonly schoolMark: THREE.Vector3 | null;
  readonly schoolTrack: { readonly line: RacingLine; readonly next: number } | null;
  readonly schoolDevice: Device;
}

/** The parts the HUD writes to and reads. */
export interface RoundHudParts {
  readonly hud: Hud;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly guide: GuideLine;
  readonly plane: ReferencePlane;
  readonly radar: Radar;
  readonly marks: RoundMarks;
  readonly speaker: Speaker;
  readonly sound: Sound;
  readonly effects: Effects;
  readonly input: Input;
  readonly graphics: Graphics;
  readonly hooks: HookPlay;
  readonly helm: Helm;
  readonly attackers: Attackers;
}

/** What only the game answers: the campaign hull's aids. */
export interface RoundHudCues {
  /** The campaign hull carries `module` (see CampaignRun.aid). */
  aid(module: Module): boolean;
  /** The flight computer shows all it knows: anywhere but the campaign's prologue, where Nicole's HUD boots with the bare few (see CampaignRun.booted). */
  booted(): boolean;
}

/**
 * What the round's screen shows once a frame after its steps: a race's and the flight school's
 * plate, waypoint, rings and racing line, the crosshair, the HUD's gauges and markers, the
 * reference plane and the fixed references, the radar, the attitude, the motion streaks and the
 * thrusters' jets. What it marks is worked out in game/marks; this writes it to the DOM, the
 * canvases and the scene.
 */
export class RoundHud {
  /** The heat sink's share last shown beside SILENT RUNNING (%). */
  private sinkShown = -1;
  /** When a link lost in a drill comes back (the game's clock, see loseLink). */
  private linkLostUntil = -Infinity;

  constructor(
    private readonly world: RoundHudWorld,
    private readonly parts: RoundHudParts,
    private readonly cues: RoundHudCues,
  ) {}

  /**
   * The radar and the attitude for the pilot shown `subject`, before anything of the frame is
   * written to the page: a word drawn on a canvas has the browser compute the page's styles
   * first if anything on it changed since the last picture, once more than the picture does.
   */
  canvases(subject: Ship) {
    const { world, cues } = this;
    if (world.inPerson) return;
    const { hud, camera, marks, input } = this.parts;
    const bench = world.bench;
    const radar = cues.aid('radar');
    if (radar && !bench.has('radar')) this.parts.radar.update(wallClock(), subject, world.ships, world.field, marks.sensed, marks.radarMarks(subject), world.storming);
    // in a planet's air the horizon is the planet's, from the ship's place (see world/air)
    const air = airAround(world.field.air, subject.flight.position);
    if (!bench.has('attitude')) hud.updateAttitude(camera, subject.alive, input.touchActive, air ? upIn(air, subject.flight.position, skyUp) : null);
    shown('radar', radar);
  }

  /**
   * The crosshair, the HUD's gauges and markers, the reference plane and the fixed references,
   * the streaks, the gauges of the own clone `me` and its strain, and the
   * jets, for the pilot shown `subject`, after the mode showed where to fly (`waypoint`).
   */
  present(me: Ship, subject: Ship, waypoint: THREE.Vector3 | null) {
    const { world, cues } = this;
    const { hud, camera, marks, helm, input } = this.parts;
    const now = world.time;
    const bench = world.bench;
    // Nicole's own voice only once the campaign gives it back (see Speaker.thin), and only if the Host keeps it clean
    this.parts.speaker.thin = !cues.aid('voice') || (world.campaignHull && world.crackle);
    this.parts.speaker.sober = world.sober;
    shown('link-lost', world.state === 'playing' && now < this.linkLostUntil);
    // in person nothing of the HUD is seen, so none of it is worked out or drawn
    if (world.inPerson) return;
    if (me.alive && world.state === 'playing') hud.setCrosshair(camera, marks.crosshair(waypoint));
    hud.showCrosshair(me.alive);
    // without the targeting module the crosshair never knows a hull under it
    const onTarget = me.alive && cues.aid('targeting') ? helm.onTarget : null;
    // the nose comes onto a hull: a short tick, as the crosshair turns orange; onto a ship of
    // the own side no tick, the crosshair crossed out (see Hud.setOnTarget)
    if (marks.tick(onTarget, hud.onTarget, now)) this.parts.sound.beep(1760, 0.03, 0.07);
    hud.setOnTarget(onTarget);
    // (the benchmark leaves out the HUD, the radar or the attitude to see what each costs)
    if (!bench.has('hud')) {
      hud.update(now, Math.max(0, world.roundEndsAt - now), subject, !world.school);
      // the velocity markers first: the names at the screen's edge keep clear of the Course arrow
      hud.updateVelocityMarkers(camera, subject, subject === me, !world.autopilot);
      hud.updateReturnMark(camera, subject === me && world.brakePhase !== 'off' ? returnAt.set(0, 0, -1).applyQuaternion(helm.brakeHome) : null);
      // a solar storm blinds the sensors, and a flight computer without the targeting module marks no ship
      const marking = !world.storming && cues.aid('targeting');
      hud.updateMarkers(camera, world.ships, subject, marking ? marks.inSight : blind, marking ? marks.cueTarget(subject) : null, subject === me ? this.parts.attackers.attackerOf : undefined);
      hud.updateTorpedoMarks(camera, marking ? marks.markTorpedoes(subject) : NO_TORPEDO_MARKS);
    }
    // the fixed references' labels after the ships' names, keeping clear of them
    this.orient(subject, waypoint);
    // the motion streaks, fewer on a cheaper picture (see view/streaks)
    if (!bench.has('streaks')) hud.updateStreaks(now, camera, subject.flight.velocity, subject.alive, Math.round(STREAKS * Math.max(STREAKS_LEAST, this.parts.graphics.look.particles)), world.near);
    hud.setAutopilot(world.autopilot);
    hud.setOverdrive(Math.max(0, me.overdriveReadyAt - now));
    // a race's boost heats the drive: its gauge, orange where one more shove would burn it out
    hud.setDriveHeat(world.roundMode === 'race' && !world.school && me.perks.overdrive ? me.driveHeat.read(now) : null, me.driveHeat.burns(now));
    const hook = world.tethers.get(me);
    const hooks = this.parts.hooks;
    hud.setHook(hook && hook.flying <= 0 && hook.anchor ? hook.length * METERS_PER_UNIT : null, Math.max(0, hooks.readyAt - now), hooks.carried(me));
    hud.setArsenal(me.torpedoes, me.twin, me.plating, me.nova, me.decoys);
    hud.setKeys(input.device);
    // the own ship runs silent: the sensors find it only up close (see Ship.silent)
    const silent = me.alive && cues.booted() && me.silent(now);
    if ($('hud-silent').hidden === silent) $('hud-silent').hidden = !silent;
    // how full its heat sink is (see SINK_SECONDS)
    const sink = Math.round((me.sink / MAX_HEAT) * 100);
    if (silent && sink !== this.sinkShown) $('hud-sink').textContent = `${(this.sinkShown = sink)} %`;
    // its heat sink ran full: it vents, and every sensor sees it again
    if (marks.vented(me)) hud.flashMessage(now, t('Heat sink full · venting'), 2);
    hud.setStrain(me.alive ? me.strain : 0);
    marks.jets(this.jet);
  }

  /** The hot jets at the firing nozzles, white-hot and rose, short (see RoundMarks.jets), made once. */
  private readonly jet = (mouth: THREE.Vector3, direction: THREE.Vector3, strength: number, ship: Ship) => this.parts.effects.jet(mouth, direction, strength, ship.flameLook.jet, ship.puffScale);

  /**
   * The flight computer's aids to orientation (see world/reference): the reference plane's grid,
   * drop lines to it from the other ships in sight, the course's rings and the waypoint, the
   * height and the climb, the readouts of a world, and the fixed references (see
   * RoundMarks.references). The benchmark's HUD left out leaves them out too.
   */
  private orient(subject: Ship, waypoint: THREE.Vector3 | null) {
    const world = this.world;
    const { camera, plane, hud, marks } = this.parts;
    const shown = !world.bench.has('hud') && subject.alive && world.state === 'playing' && !world.replaying;
    plane.clearDrops();
    if (shown) for (const point of marks.drops(subject, waypoint)) plane.drop(point, camera);
    const aim = world.me?.alive ? marks.aim : camera.getWorldDirection(scratch).multiplyScalar(AIM_DEPTH).add(camera.position);
    // cinema mode shows nothing but the picture, the grid neither
    plane.update(shown && !world.cinema, subject.flight.position, camera, aim, viewport.width, viewport.height, this.parts.renderer.getPixelRatio());
    if (world.bench.has('hud')) return;
    // in the campaign's prologue Nicole's HUD boots with the bare few: speed, the hull, the
    // waypoint and the drill's mark; no height, no readouts of the world, no fixed references
    if (!this.cues.booted()) {
      hud.setAltitude(subject, null, false);
      hud.setWorld(null, null, null, false, null);
      hud.setReferences(camera, subject, []);
      return;
    }
    hud.setAltitude(subject, airAround(world.field.air, subject.flight.position));
    const readout = marks.readout(subject);
    hud.setWorld(readout.gravity, readout.air, readout.hover, readout.scraping, readout.grip);
    hud.setReferences(camera, subject, marks.references());
  }

  /** The next ring of a course in the HUD: its brackets, the ring after it, and where the own flight crosses its plane (see Hud.setGates). */
  private markRings(me: Ship, next: THREE.Vector3 | null, normal: THREE.Vector3 | null, after: THREE.Vector3 | null, radius: number) {
    const crossing = this.parts.marks.crossing(me, next, normal, radius);
    this.parts.hud.setGates(this.parts.camera, next, after, radius, crossing.point, crossing.inside);
  }

  /** The racing line from a ship on to gate `next` of an ideal line: it leaves along the flight, or along the nose of a ship that hardly moves. */
  private showGuide(me: Ship, line: RacingLine, next: number, missed: boolean) {
    const guide = this.parts.guide;
    if (!this.cues.aid('racingLine')) {
      guide.hide();
      return;
    }
    const field = this.world.field;
    const speed = me.flight.velocity.length();
    const heading = speed > 20 ? scratch.copy(me.flight.velocity).divideScalar(speed) : me.flight.forward(scratch);
    // a hull short of a fin: the line glows orange where it runs into air too thick for its speed (the fin alarm's)
    const finless = field.air && me.perks.fins < FINS ? this.guideFinHold : null;
    guide.show(me.flight.position, heading, speed, me.flight, this.world.autopilot, line, field, next, missed, wallClock(), finless);
  }

  /** The fin alarm's speed at a point of the racing line for the own hull (see showGuide, world/air finHold), made once. */
  private readonly guideFinHold = (point: THREE.Vector3) => {
    const air = this.world.field.air;
    const me = this.world.me;
    return air && me ? finHold(altitudeIn(air, point), me.perks.fins, me.flight.thrusterFactor) : Infinity;
  };

  /** The own racer's next gate in the HUD, with lap, gate and place (see RoundMarks.race); returns the gate for the crosshair. */
  race(course: Course, me: Ship): THREE.Vector3 | null {
    const { hud, camera, guide } = this.parts;
    const board = this.parts.marks.race(course, me);
    course.highlight(board.next, this.world.time);
    const point = board.point;
    if (point === null) {
      guide.hide();
      hud.setWaypoint(camera, null);
      hud.setGates(camera, null, null, 0);
      hud.setSchool({ step: board.step, text: board.text, keys: [] });
      return null;
    }
    const next = board.next;
    hud.setWaypoint(camera, point, board.label);
    // a track's finish has no gate after it
    this.markRings(me, point, course.gateNormal(next, me.ways), course.track && next + 1 >= course.count ? null : course.gatePoint((next + 1) % course.count, me.ways), GATE_RADIUS);
    if (me.alive) this.showGuide(me, course.lineOf(me.ways), next, board.missed);
    else guide.hide();
    hud.setSchool({ step: board.step, text: board.text, keys: [] });
    return point;
  }

  /** The black screen when the last clone dies with no printer for the next (see game/shipstep), or gone. */
  noClone(on: boolean) {
    shown('no-clone', on);
  }

  /** The tournament's line on the HUD (see game/tournament, roomLine), written only when it changed. */
  room(text: string) {
    const room = $('hud-room');
    if (room.textContent !== text) room.textContent = text;
  }

  /** The HUD shows only what the ship has: no overdrive's readout on a hull without one, no tubes' without torpedoes. */
  gauges(overdrive: boolean, torpedoes: boolean) {
    $('hud-overdrive').parentElement!.hidden = !overdrive;
    $('hud-torpedo').parentElement!.hidden = !torpedoes;
  }

  /** The touch buttons of the gear a ship carries: the self-destruct, the hook, the decoys; each written only when it changes. */
  gear(selfDestruct: boolean, hook: boolean, decoy: boolean) {
    shown('touch-selfDestruct', selfDestruct);
    shown('touch-hook', hook);
    shown('touch-decoy', decoy);
  }

  /** The mining charges' touch button (see game/charges). */
  charges(on: boolean) {
    shown('touch-charge', on);
  }

  /** The world looks different while the own clone holds a nova core. */
  novaHeld(holding: boolean) {
    if (document.body.classList.contains('nova-held') !== holding) document.body.classList.toggle('nova-held', holding);
  }

  /** No link is lost: a round begins, or the menu opens. */
  linkBack() {
    this.linkLostUntil = -Infinity;
    this.hideLinkLost();
  }

  /** The white of a cut link steps aside for another screen. */
  hideLinkLost() {
    shown('link-lost', false);
  }

  /** The link lost for `seconds` of the round: the white over the picture with its words (see SchoolContext.linkLost), gone after them (see present); a new loss restarts the clock. */
  loseLink(seconds: number, wordless = false) {
    document.getElementById('link-lost')!.classList.toggle('wordless', wordless);
    this.linkLostUntil = this.world.time + seconds;
  }

  /** The flight school in the HUD, as the frame's last step left it (see Teacher.teach): its plate, marker, rings and racing line; returns the marker for the crosshair. */
  school(me: Ship): THREE.Vector3 | null {
    const world = this.world;
    const school = world.school!;
    const { hud, camera, guide } = this.parts;
    hud.setSchool(school.status(world.schoolDevice, carriedKeys(me, carried)));
    // while a line is said, how to skip it; with an easing offered, how to take it
    hud.setSkip(this.parts.speaker.speaking || school.waiting, world.schoolDevice, school.offer);
    hud.setWaypoint(camera, world.schoolMark, school.mark, school.warn);
    this.markRings(me, school.nextRing, school.nextNormal, school.ringAfter, RING_RADIUS);
    const track = world.schoolTrack;
    if (track && me.alive) this.showGuide(me, track.line, track.next, false);
    else guide.hide();
    return world.schoolMark;
  }
}
