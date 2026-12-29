import * as THREE from 'three';
import { cos, exp, sin } from '../detmath';
import { applyAxisAngle, randomDirection, setFromAxisAngle, slerp } from '../detthree';
import type { BroadcastState } from '../game/broadcast';
import { INTRO_HOLD, INTRO_SECONDS, INTRO_SWING } from '../game/opening';
import { CLOSE_CALL_REACH } from '../game/raceplay';
import { HOVER_HEIGHT, HOVER_REACH, MAX_SPEED } from '../ship/flight';
import type { Ship } from '../ship/ship';
import { altitudeIn } from '../world/air';
import { arenaById, DEFAULT_ARENA, PREVIEW_FROM, type ArenaId, type ArenaProfile } from '../world/arenas';
import type { AsteroidField, RayHit } from '../world/asteroids';
import { CAMERA_FOLLOW, CAMERA_FOV, CAMERA_TURN, CHASE_DISTANCE, CHASE_HEIGHT } from './chase';

/** A full burn widens the view by this much (degrees) and shakes the chase camera by this share of the ship radius: the drive is felt. */
export const DRIVE_FOV_KICK = 7;
export const DRIVE_SHAKE = 0.012;
/**
 * Cinema mode (see CameraRig.cinema): the chase camera hangs CINEMA_DISTANCE ship radii farther
 * back, follows and turns at CINEMA_SOFTNESS of its usual speed, and drifts around the ship by a
 * ship radius sideways and a quarter up and down, slowly (CINEMA_DRIFT, rad/s).
 */
export const CINEMA_DISTANCE = 1.4;
export const CINEMA_SOFTNESS = 0.3;
export const CINEMA_DRIFT = 0.25;
/** A landed hit jolts the camera by this share of the ship radius (a kill by twice that), fading at KICK_FADE (1/s). */
export const KICK_SHAKE = 0.06;
export const KICK_FADE = 9;
/** The camera hangs back by this share of the ship radius at a full burn, and the view widens by SPEED_FOV degrees at the speed limit: speed is felt. */
export const DRIVE_LAG = 0.6;
export const SPEED_FOV = 10;
/**
 * Speed felt low over things (see feltNear): the nearness is full within NEAR_FULL of a world's
 * ground (units, 5 m: the ride height) and gone beyond NEAR_REACH (units, 100 m), and full within
 * CLOSE_CALL_REACH ship radii of anything of the field; it eases in and out at NEAR_EASE (1/s).
 * Near, the view widens by NEAR_FOV more degrees at the speed limit and the motion streaks thicken
 * (see view/streaks). Riding the hover field the camera trembles in its buffeting by HOVER_SHAKE
 * of the ship radius at the speed limit, by SCRAPE_SHAKE more while the hull glides on the ground.
 */
export const NEAR_FULL = 100;
export const NEAR_REACH = 2000;
export const NEAR_EASE = 4;
export const NEAR_FOV = 6;
export const HOVER_SHAKE = 0.012;
export const SCRAPE_SHAKE = 0.03;
/**
 * Low over a world's ground (as near as the nearness above: full within 5 m, gone by 100 m) the
 * chase camera looks GROUND_TILT down past the nose (rad, 5°), so the ground and the horizon fill
 * the picture instead of the sky over the nose, and leans with a banked ground by GROUND_LEAN of
 * the ground's tilt across the ship, at most LEAN_MOST (rad, 10°); both ease in and out at
 * GROUND_LOOK_EASE (1/s). In free space the camera looks along the nose.
 */
export const GROUND_TILT = 0.087;
export const GROUND_LEAN = 0.35;
export const LEAN_MOST = 0.17;
export const GROUND_LOOK_EASE = 2;
/**
 * The chase camera stays on the ship's side of what is built or lies fast behind it (the wall of
 * Rask's hall, a world's ground): it hangs WALL_ROOM before it (units, 1.5 m, beyond the camera's
 * near plane), never nearer to the ship than WALL_NEAREST ship radii. The view widens by WALL_FOV
 * degrees times the share of its distance it lost, so a ship seen from close by does not fill the
 * picture (half the distance lost: 17° wider).
 */
export const WALL_ROOM = 30;
export const WALL_NEAREST = 1.3;
export const WALL_FOV = 34;
/** A gate's coil boost (see race.ts) widens the view by BOOST_FOV degrees for a moment, fading at BOOST_FADE (1/s) (the clone feels the coil's throw as a jolt, see Ship.felt). */
export const BOOST_FOV = 9;
export const BOOST_FADE = 2.5;
/** The solo plate's camera drifts around the chosen arena's landmark this fast (rad/s, a turn in about three and a half minutes). */
export const PREVIEW_DRIFT = 0.03;
/** It shows the landmark this share of the screen's width left of the middle, beside the plate. */
export const PREVIEW_SHIFT = 0.3;

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);
const ALONG = new THREE.Vector3(0, 0, 1);
const scratch = new THREE.Vector3();
const forward = new THREE.Vector3();
const cameraGoal = new THREE.Vector3();
const introTarget = new THREE.Vector3();
const introFrom = new THREE.Vector3();
const introUp = new THREE.Vector3();
const introAt = new THREE.Vector3();
/** How high the intro's flight may arch over the straight way at its middle (units), the lowest that is clear taken; how far it keeps off what it passes (units, 10 m); and how often its way is looked at. */
const INTRO_ARCS = [0, 2000, 4000, 8000, 12000, 16000, 24000];
const INTRO_ROOM = 200;
const INTRO_LOOKS = 120;
const look = new THREE.Matrix4();
const aim = new THREE.Quaternion();
/** The ground's normal under the camera's pilot (see feltNear). */
const feltNormal = new THREE.Vector3();
/** The chase camera's turn from the nose over a world's ground (see GROUND_TILT), and what it is built of. */
const groundLook = new THREE.Quaternion();
const groundLean = new THREE.Quaternion();
const shipTurn = new THREE.Quaternion();
const cameraAim = new THREE.Quaternion();
const leanNormal = new THREE.Vector3();
const backwards = new THREE.Vector3();
const behind: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };

/** The round as the camera reads it each frame: the round replaces its own ship, its field and its arena. */
export interface CameraWorld {
  /** The game's clock (s). */
  readonly time: number;
  readonly me: Ship | null;
  readonly state: BroadcastState;
  readonly field: AsteroidField;
  readonly venue: ArenaProfile;
  /** The running round's seconds since its start (see RoundClock). */
  readonly roundSeconds: number;
  /** The camera's view from inside the cockpit instead of the chase camera. */
  readonly cockpit: boolean;
  /** The round's intro flies the camera (see game/opening): open and not skipped. */
  readonly introFlying: boolean;
  /** The own Host watches and the director holds a wide shot (see game/director). */
  readonly wideShot: boolean;
  /** When the own hull last glided on a world's ground (game time, s; see ShipContacts). */
  readonly lastGlide: number;
  /** The menu's solo plate is open, and the arena chosen on it (null: by chance). */
  readonly choosingSolo: boolean;
  readonly soloArena: ArenaId | null;
  /** The Host asks for less motion: no camera shake. */
  readonly reducedMotion: boolean;
  /** Strength of the camera jolt after the own laser hit something, 0..2; the camera lets it fade (KICK_FADE). */
  kick: number;
}

/** What only the game does around the camera: the pilot shown, the sound of the ground, the screen, the arena and the page. */
export interface CameraCues {
  /** The pilot the camera follows: the own clone, or the one a watching Host follows. */
  subject(): Ship;
  /** The own hull's sound of flying low (see Sound.setGround). */
  ground(rush: number, speed: number, grind: number): void;
  /** The particles keep their size in the world with a new field of view. */
  viewport(fov: number): void;
  /** The picture's shape (width over height) and the canvas drawn into. */
  aspect(): number;
  canvas(): { readonly width: number; readonly height: number };
  /** The menu goes to an arena (see Game.enterArena). */
  enterArena(arena: ArenaProfile): void;
  /** The page steps the HUD aside for cinema mode, or brings it back. */
  cinema(on: boolean): void;
}

/**
 * The camera: the chase camera behind the pilot shown (or the cockpit's view, the director's wide
 * shot, the intro's flight), how wide it sees with the drive and with speed, how it trembles, and
 * the menu's slow drift, round the solo plate's arena beside the plate.
 */
export class CameraRig {
  /** Cinema mode is on (see setCinema). */
  cinema = false;
  /** Strength of the widened view after a coil boost, 0..1. */
  boostKick = 0;
  /** How much of its distance the chase camera lost to a wall behind the ship (0 none; see WALL_FOV). */
  private squeezed = 0;
  /** The velocity of the ship the camera rides with, for the dust's streaks; null without one. */
  riding: THREE.Vector3 | null = null;
  /** How near the camera's pilot flies to something, 0..1, eased (see feltNear). */
  near = 0;
  /** Whether the menu went to the arena the solo plate showed (see updateMenuCamera): the menu goes back to its own once the plate shows none. */
  private previewing = false;
  /** How far the chase camera looks down past the nose and leans with the ground (rad, eased; see GROUND_TILT). */
  private groundTilt = 0;
  private groundLean = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly world: CameraWorld,
    private readonly cues: CameraCues,
    /** The chance the camera's tremble takes its directions from (looks only). */
    private readonly chance: () => number,
  ) {}

  updateCamera(dt: number) {
    // the chase camera follows the own ship, or the pilot a watching Host follows
    const world = this.world;
    const me = this.cues.subject();
    const flight = me.flight;
    this.squeezed = 0;
    const intro = world.introFlying && me === world.me && me.alive;
    if (!intro) this.introArc = null;
    if (intro) {
      this.introCamera(me);
    } else if (world.cockpit) {
      this.camera.position.copy(flight.position).addScaledVector(flight.forward(scratch), me.radius * 0.3);
      this.camera.quaternion.copy(flight.orientation);
    } else if (world.wideShot && me !== world.me) {
      // the director's wide shot: off to the side and behind, the pilot in the frame
      flight.toWorld(cameraGoal.set(me.radius * 6, me.radius * 2.5, me.radius * 5), cameraGoal);
      this.camera.position.lerp(cameraGoal, 1 - exp(-CAMERA_FOLLOW * 0.4 * dt));
      look.lookAt(this.camera.position, flight.position, flight.up(scratch));
      slerp(this.camera.quaternion, aim.setFromRotationMatrix(look), 1 - exp(-CAMERA_TURN * 0.5 * dt));
    } else {
      // a burn presses the ship ahead of the camera, which hangs back a little; in cinema mode
      // it hangs farther back, follows softer and drifts slowly around the ship
      const lag = me.alive ? flight.throttle * DRIVE_LAG : 0;
      const film = this.cinema ? 1 : 0;
      const drift = world.time * CINEMA_DRIFT;
      flight.toWorld(cameraGoal.set(film * me.radius * sin(drift), me.radius * (CHASE_HEIGHT + film * (0.35 + 0.25 * cos(drift * 0.7))), me.radius * (CHASE_DISTANCE + film * CINEMA_DISTANCE + lag)), cameraGoal);
      this.keepInFront(flight.position, me.radius);
      const soft = this.cinema ? CINEMA_SOFTNESS : 1;
      this.camera.position.lerp(cameraGoal, 1 - exp(-CAMERA_FOLLOW * soft * dt));
      // along the nose, over a world's ground a little down past it and leaning with the ground (see GROUND_TILT)
      setFromAxisAngle(groundLook, ACROSS, -this.groundTilt).multiply(setFromAxisAngle(groundLean, ALONG, this.groundLean));
      slerp(this.camera.quaternion, cameraAim.copy(flight.orientation).multiply(groundLook), 1 - exp(-CAMERA_TURN * soft * dt));
    }
    this.riding = me.alive ? flight.velocity : null;
    // the drive kicks: the view widens while it burns and with speed, and the chase camera trembles
    const burn = me.alive ? flight.throttle : 0;
    const fast = me.alive ? Math.min(1, flight.velocity.length() / MAX_SPEED) : 0;
    const buffet = this.feltNear(me, dt) * fast;
    const fov = this.camera.fov + (CAMERA_FOV + DRIVE_FOV_KICK * burn + (SPEED_FOV + NEAR_FOV * this.near) * fast + BOOST_FOV * this.boostKick + WALL_FOV * this.squeezed - this.camera.fov) * (1 - exp(-6 * dt));
    this.boostKick *= exp(-BOOST_FADE * dt);
    if (Math.abs(fov - this.camera.fov) > 0.01) this.setFov(fov);
    if (!world.cockpit && !world.reducedMotion) {
      if (burn > 0.05) this.camera.position.add(randomDirection(scratch, this.chance).multiplyScalar(me.radius * DRIVE_SHAKE * burn));
      // the hover field's buffeting over the ground, harder while the hull glides on it
      if (buffet > 0.01) this.camera.position.add(randomDirection(scratch, this.chance).multiplyScalar(me.radius * buffet));
      // a jolt for every hit the own laser lands, bigger for a kill; it fades in a fraction of a second
      if (world.kick > 0.01) this.camera.position.add(randomDirection(scratch, this.chance).multiplyScalar(me.radius * KICK_SHAKE * world.kick));
    }
    world.kick *= exp(-KICK_FADE * dt);
    // the HUD projects with this frame's camera, not the one of the last rendered frame
    this.camera.updateMatrixWorld();
  }

  /** Pulls the chase camera's goal in before a wall or a ground between it and the ship at `ship`, of `radius` (see WALL_ROOM). */
  private keepInFront(ship: THREE.Vector3, radius: number) {
    const reach = backwards.subVectors(cameraGoal, ship).length();
    const hit = this.world.field.raycast(ship, backwards.divideScalar(reach), reach + WALL_ROOM, false, behind);
    const room = hit?.asteroid?.kind === 'rack' ? Math.max(radius * WALL_NEAREST, Math.min(reach, hit.distance - WALL_ROOM)) : reach;
    cameraGoal.copy(ship).addScaledVector(backwards, room);
    this.squeezed = 1 - room / reach;
  }

  /**
   * Cinema mode, for our own recordings and trailers, never a Host's option: switched from the
   * console in development (`game.setCinema(true)`). The whole HUD, the grid, the radio's title and
   * the subtitles step aside (body.cinema), and the chase camera hangs farther back, follows
   * softer and drifts a little (see updateCamera); every round starts without it.
   */
  setCinema(on: boolean) {
    this.cinema = on;
    this.cues.cinema(on);
  }

  /**
   * The intro's flight (see game/opening): it opens on the arena's landmark as the menu shows it,
   * drifting around it, and sweeps down onto the own ship, ending exactly where the chase camera
   * sits, so the round takes over without a cut. What stands in its way (a wreck, a wall, a rock)
   * it flies over (see introClear).
   */
  private introCamera(me: Ship) {
    const progress = THREE.MathUtils.clamp(this.world.roundSeconds / INTRO_SECONDS, 0, 1);
    this.introArc ??= INTRO_ARCS.find((arc) => this.introClear(me, arc)) ?? 0;
    const { at, sweep } = this.introPath(me, progress, this.introArc, this.camera.position);
    const flight = me.flight;
    const target = at.lerp(scratch.copy(cameraGoal).addScaledVector(flight.forward(forward), me.radius * 10), sweep);
    look.lookAt(this.camera.position, target, flight.up(introUp).multiplyScalar(sweep).addScaledVector(UP, 1 - sweep));
    this.camera.quaternion.setFromRotationMatrix(look);
  }

  /** How high the intro's flight arches over the straight way (units), found as it begins; null while none is flown. */
  private introArc: number | null = null;

  /** Whether the intro's flight arching `arc` up touches nothing solid until it is down at the ship. */
  private introClear(me: Ship, arc: number): boolean {
    for (let i = 0; i <= INTRO_LOOKS; i++) {
      const { sweep } = this.introPath(me, i / INTRO_LOOKS, arc, introAt);
      if (sweep < 0.99 && this.world.field.overlap(introAt, INTRO_ROOM)) return false;
    }
    return true;
  }

  /** Where the intro's camera is (into `out`) at `progress` of it, the landmark it looks at and its share of the sweep; the chase pose is left in cameraGoal. */
  private introPath(me: Ship, progress: number, arc: number, out: THREE.Vector3) {
    const venue = this.world.venue;
    const at = introTarget.fromArray(venue.preview?.at ?? [0, 0, 0]);
    const from = applyAxisAngle(introFrom.fromArray(venue.preview?.from ?? PREVIEW_FROM).sub(at), UP, (progress - 0.5) * INTRO_SWING).add(at);
    me.flight.toWorld(cameraGoal.set(0, me.radius * 0.75, me.radius * 2.6), cameraGoal);
    // the first part on the landmark, then the sweep, slow at both ends
    const sweep = THREE.MathUtils.smootherstep(progress, INTRO_HOLD, 1);
    out.copy(from).lerp(cameraGoal, sweep).addScaledVector(UP, arc * 4 * sweep * (1 - sweep));
    return { at, sweep };
  }

  /**
   * How near the camera's pilot `me` flies to something, eased into `near` over `dt` (see
   * NEAR_FULL): a world's ground under it, or anything of the field within CLOSE_CALL_REACH ship
   * radii. The own hull hears it (see Sound.setGround): the hover field's rush while it rides the
   * field, in air the squeeze of a close pass by anything, the grind while the hull glides on the
   * ground; in vacuum a rock passed close is not heard. Returns the camera's tremble in the hover
   * field's buffeting as a share of the ship radius at the speed limit (see HOVER_SHAKE).
   */
  private feltNear(me: Ship, dt: number): number {
    const world = this.world;
    const field = world.field;
    const flight = me.flight;
    const height = me.alive && field.fall > 0 ? field.groundBelow(flight.position, feltNormal) : null;
    const gap = height === null ? Infinity : height - me.radius;
    const ground = 1 - THREE.MathUtils.smoothstep(gap, NEAR_FULL, NEAR_REACH);
    // the chase camera looks down past the nose over the ground, and leans as the ground banks across the ship
    const across = height === null ? 0 : leanNormal.copy(feltNormal).applyQuaternion(shipTurn.copy(flight.orientation).invert()).x;
    const ease = 1 - exp(-GROUND_LOOK_EASE * dt);
    this.groundTilt += (ground * GROUND_TILT - this.groundTilt) * ease;
    this.groundLean += (ground * THREE.MathUtils.clamp(-across * GROUND_LEAN, -LEAN_MOST, LEAN_MOST) - this.groundLean) * ease;
    const close = me.alive && !!field.overlap(flight.position, me.radius * CLOSE_CALL_REACH);
    this.near += ((close ? 1 : ground) - this.near) * (1 - exp(-NEAR_EASE * dt));
    // the hover field carries within its reach (see world/hover)
    const riding = 1 - THREE.MathUtils.smoothstep(gap, HOVER_HEIGHT * (HOVER_REACH - 1), HOVER_HEIGHT * HOVER_REACH);
    const gliding = me.alive && world.time - world.lastGlide < 0.1 ? 1 : 0;
    const fast = Math.min(1, flight.velocity.length() / MAX_SPEED);
    if (me === world.me && world.state === 'playing') {
      const squeeze = close && field.air && altitudeIn(field.air, flight.position) < 0 ? 1 : 0;
      this.cues.ground(Math.max(riding, squeeze) * fast, fast, gliding * Math.min(1, fast * 2));
    } else this.cues.ground(0, 0, 0);
    return HOVER_SHAKE * riding + SCRAPE_SHAKE * gliding;
  }

  /** A new field of view: the particles keep their size in the world with it. */
  private setFov(fov: number) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.cues.viewport(fov);
  }

  /**
   * Ends the solo plate's view beside it (see updateMenuCamera): the camera shows the whole
   * picture again, in the picture's own shape (cutting a view from a wider one sets the
   * camera's aspect to the wider one's, and clearing the cut leaves it there).
   */
  endPreview() {
    if (!this.camera.view?.enabled) return;
    this.camera.aspect = this.cues.aspect();
    this.camera.clearViewOffset();
  }

  updateMenuCamera() {
    const world = this.world;
    this.riding = null;
    if (this.camera.fov !== CAMERA_FOV) this.setFov(CAMERA_FOV);
    // the solo plate shows the arena chosen on it: the menu goes there, and the camera drifts
    // slowly around its landmark (see ArenaProfile.preview), the rocks turning as in a round
    const chosen = world.choosingSolo && world.state === 'menu' && world.soloArena ? arenaById(world.soloArena) : undefined;
    if (chosen) {
      if (chosen !== world.venue) this.cues.enterArena(chosen);
      this.previewing = true;
      const at = scratch.fromArray(chosen.preview?.at ?? [0, 0, 0]);
      this.camera.position.fromArray(chosen.preview?.from ?? PREVIEW_FROM).sub(at);
      applyAxisAngle(this.camera.position, UP, world.time * PREVIEW_DRIFT).add(at);
      this.camera.lookAt(at);
      // the landmark beside the plate, not behind it: the picture is cut from a wider one
      const { width, height } = this.cues.canvas();
      const shift = width * PREVIEW_SHIFT;
      this.camera.setViewOffset(width + 2 * shift, height, 2 * shift, 0, width, height);
      return;
    }
    // the plate closed, or shows "By chance": the menu leaves the arena it showed (a planet's haze,
    // its sky and its color with it) for its own
    if (this.previewing) {
      this.previewing = false;
      if (world.state === 'menu' && world.venue !== DEFAULT_ARENA) this.cues.enterArena(DEFAULT_ARENA);
    }
    this.endPreview();
    // behind the results the picture stands off the arena's middle, where a hole or a hub may be
    if (world.venue !== DEFAULT_ARENA) {
      const at = scratch.fromArray(world.venue.preview?.at ?? [0, 0, 0]);
      this.camera.position.fromArray(world.venue.preview?.from ?? PREVIEW_FROM).sub(at);
      applyAxisAngle(this.camera.position, UP, world.time * PREVIEW_DRIFT).add(at);
      this.camera.lookAt(at);
      return;
    }
    const t = world.time * 0.08;
    this.camera.position.set(0, 0, 0);
    this.camera.lookAt(cos(t), sin(t * 0.7) * 0.2, sin(t));
  }
}
