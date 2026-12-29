import * as THREE from 'three';
import { ownBody } from '../world/bedding';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRigged } from 'three/addons/utils/SkeletonUtils.js';
import type { Cast } from '../music/lines';
import { atan2, exp, hypot } from '../detmath';
import { setFromAxisAngle, setFromEuler } from '../detthree';
import { shadowed } from '../world/lamps';
import { BLEND, Blink, JAW_OPEN, LID_CLOSE, MOTIONS, Mouth, type Role, roleOf } from './gestures';
import { Crowd, RiggedFar } from './crowd';
import { personLook, wornLook } from './personlook';
import { shine } from './surfaces';

/**
 * A scene in person (see campaign/scenes): a set the clone stands in, the people there in the
 * flesh, and the clone's own eyes. The Host looks around with the stick it steers with (the mouse,
 * a gamepad's stick, a finger), the head turning as far as a head turns; the clone does not walk.
 * The people move as people do (see view/gestures): they stand about, listen to whoever speaks and
 * talk with their hands, their jaws moving with their words, their eyes blinking.
 */

/** How far the clone's head turns from where it first looks (rad): about 100° to either side, 50° up and down. */
const YAW_LIMIT = 1.75;
const PITCH_LIMIT = 0.85;
/** How fast the head turns at full stick (rad/s). */
const TURN_RATE = 1.4;
/** How fast the clone walks a room (units/s, 1.6 m/s), and how fast its eyes follow what they watch (1/s). */
const WALK = 32;
const GAZE = 4;
/** A person's figure is built in meters (see tools/people); the world counts in units of 5 cm. */
const UNITS_PER_METER = 20;

/** Where a person stands in a scene: on the floor at `at` (world units), facing `facing` (rad about y, 0 towards +z). */
export interface Placement {
  who: Cast;
  at: THREE.Vector3;
  facing: number;
}

const loader = new GLTFLoader();
/** The people's figures as fetched (`public/assets/people/<who>.glb`), once each. */
const figures = new Map<Cast, Promise<THREE.Group>>();
/** The motions every figure shares (`public/assets/people/moves.glb`), by their names, fetched once. */
let moves: Promise<Map<string, THREE.AnimationClip>> | null = null;

/** Fetches a person's figure, once. */
export function loadFigure(who: Cast): Promise<THREE.Group> {
  let figure = figures.get(who);
  if (!figure) {
    figure = loader.loadAsync(`${import.meta.env.BASE_URL}assets/people/${who}.glb`).then((gltf) => personLook(gltf.scene)).catch((error) => {
      // a lost download is asked for again the next time
      figures.delete(who);
      throw error;
    });
    figures.set(who, figure);
  }
  return figure;
}

/**
 * Someone in the room who says nothing: a drinker at the bar, a waiter with his tray, a guest
 * with a flute, a player of the quartet, a dancer, a new Host's clone on parade. Either a figure
 * of their own posed as they stand, sit or lie, with what they hold
 * (`public/assets/people/extra-<figure>.glb`, see tools/people), drawn with the others of its
 * figure as instances and breathing, shifting its weight, sipping or bowing (see view/crowd); or a
 * rigged figure of their own dancing in `motion` (one of moves.glb's), turning about `orbit`'s
 * middle at its rate (rad/s) with a partner; or a person's rigged figure standing about in its idle
 * motion (`cast`; the parade's clones, `figure` 'clone', in Spare's suit with a mirrored gold
 * visor). At `at` (world units: the floor under the feet, or the seat under a sitting figure),
 * facing `facing` (rad about y, 0 towards +z), `size` times as tall as built, its clothes in
 * `tint` (sRGB hex) where its figure is made to be tinted.
 */
export interface Extra {
  figure: string;
  cast?: Cast;
  motion?: string;
  orbit?: { centre: THREE.Vector3; rate: number };
  at: THREE.Vector3;
  facing: number;
  size?: number;
  tint?: number;
}

/** The parade's clones' visor: a pilot's sun visor, mirrored in a full gold that stands out from the pale marble it mirrors, no face behind it to be seen. */
const SUN_VISOR = new THREE.MeshPhysicalMaterial({ color: 0xb8842c, metalness: 1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMap: shine() });

/** A rigged figure's materials, each its own copy, the clothes' (`<who>_cloth`) in `tint`, a parade clone's visor its light sun visor. */
export function dress(person: THREE.Object3D, tint: number | undefined, sunVisor: boolean) {
  person.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material as THREE.MeshStandardMaterial;
    if (sunVisor && material.name.endsWith('_visor')) part.material = SUN_VISOR;
    else if (tint !== undefined && material.name.endsWith('_cloth')) {
      part.material = wornLook(material.clone());
      (part.material as THREE.MeshStandardMaterial).color.set(tint);
    }
  });
}

/** The silent people's posed figures as fetched, once each. */
const extras = new Map<string, Promise<THREE.Group>>();

/** The figures made from another's: the Host's own body in its couch, as its own eyes see it. */
const MADE: Readonly<Record<string, { from: string; make: (figure: THREE.Group) => THREE.Group }>> = { own: { from: 'host', make: ownBody } };

/** Fetches a silent person's posed figure, once. */
export function loadExtra(figure: string): Promise<THREE.Group> {
  let made = extras.get(figure);
  if (!made) {
    const other = MADE[figure];
    made = (other ? loadExtra(other.from).then(other.make) : loader.loadAsync(`${import.meta.env.BASE_URL}assets/people/extra-${figure}.glb`).then((gltf) => personLook(gltf.scene))).catch((error) => {
      // a lost download is asked for again the next time
      extras.delete(figure);
      throw error;
    });
    extras.set(figure, made);
  }
  return made;
}

/** Fetches the shared motions, once: each a clip of the bones' turns alone, so a figure keeps its own bones' lengths. */
export function loadMoves(): Promise<Map<string, THREE.AnimationClip>> {
  moves ??= loader.loadAsync(`${import.meta.env.BASE_URL}assets/people/moves.glb`).then(
    (gltf) => new Map(gltf.animations.map((clip) => [clip.name, new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((track) => track.name.endsWith('.quaternion')))])),
  ).catch((error) => {
    moves = null;
    throw error;
  });
  return moves;
}

/** A face's bone the game turns itself (the jaw, an upper lid): its rest and the axis across the face in its own frame. */
interface Hinge {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  axis: THREE.Vector3;
}

/** A person standing in the scene, moving. */
interface Actor {
  who: Cast;
  mixer: THREE.AnimationMixer;
  actions: Record<Role, THREE.AnimationAction>;
  role: Role;
  jaw: Hinge | null;
  lids: Hinge[];
  mouth: Mouth;
  blink: Blink;
}

const across = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const step = new THREE.Vector3();
const turn = new THREE.Quaternion();
const world = new THREE.Quaternion();

/** A face's bone by its name in the figure (glTF's names, spaces as underscores), with the axis across the figure (its +x, the person's left) in the bone's frame at rest. */
function hinge(figure: THREE.Object3D, name: string): Hinge | null {
  const bone = figure.getObjectByName(name);
  if (!bone) return null;
  bone.getWorldQuaternion(world);
  return { bone, rest: bone.quaternion.clone(), axis: across.clone().applyQuaternion(world.invert()).normalize() };
}

/** Turns a hinge from its rest by `angle` (rad) about its axis: positive drops the jaw and closes the lids. */
function bend(h: Hinge, angle: number) {
  h.bone.quaternion.copy(h.rest).multiply(setFromAxisAngle(turn, h.axis, angle));
}

/**
 * What of `scene` is drawn besides `kept`: its children, but none that is a light or holds one, of
 * which the parts without a light are named instead (the lit shaders count the lights, so a light
 * gone compiles them all anew).
 */
export function besides(scene: THREE.Object3D, kept: readonly (THREE.Object3D | null)[], found: THREE.Object3D[] = []): THREE.Object3D[] {
  gather(scene, kept, found);
  return found;
}

/** Whether `object` holds a light anywhere below it. */
const holdsLight = (object: THREE.Object3D): boolean => object.children.some((child) => (child as THREE.Light).isLight || holdsLight(child));

/** Adds to `found` what besides names of `parent`'s children, each part looked at once, and says whether a light hangs among them. */
function gather(parent: THREE.Object3D, kept: readonly (THREE.Object3D | null)[], found: THREE.Object3D[]): boolean {
  let lit = false;
  for (const part of parent.children) {
    if ((part as THREE.Light).isLight) lit = true;
    else if (kept.includes(part) || !part.visible) lit ||= holdsLight(part);
    else {
      const before = found.length;
      if (gather(part, kept, found)) lit = true;
      else {
        // no light in it: the part as a whole, not its pieces
        found.length = before;
        found.push(part);
      }
    }
  }
  return lit;
}

/** An angle past its `limit` brought back by `share` of the way to a little within it; any other stays. */
const within = (angle: number, limit: number, share: number) => (Math.abs(angle) <= limit ? angle : angle + (Math.sign(angle) * limit * 0.9 - angle) * share);

export class Stage {
  readonly root = new THREE.Group();
  private yaw = 0;
  private pitch = 0;
  /** How far the clone turns to either side (rad; see ScenePlan.turns). */
  yawLimit = YAW_LIMIT;
  /** Where its eyes are now, and where it goes (null: back to where it stood). */
  private readonly eyeNow: THREE.Vector3;
  private goal: THREE.Vector3 | null = null;
  private gaze: THREE.Vector3 | null = null;
  private readonly actors: Actor[] = [];
  private readonly crowd: Crowd | null = null;
  private readonly dancers: { person: THREE.Object3D; mixer: THREE.AnimationMixer; orbit?: Extra['orbit']; angle: number; at: THREE.Vector3; facing: number }[] = [];

  /** How many people have come in so far, the silent ones too: what stands on the floor changed (see Render's contact shadows). */
  arrivals = 0;
  private readonly expected: number;
  /** Whether the people placed in it all stand there (the silent ones come as they are fetched). */
  get settled() {
    return this.actors.length >= this.expected;
  }

  /**
   * The set (built in place in the world), the people placed in it, and the clone's eyes at `eye`
   * looking along `look` (rad about y, 0 towards -z, as a camera looks).
   */
  constructor(
    readonly set: THREE.Object3D,
    people: readonly Placement[],
    private readonly eye: THREE.Vector3,
    private readonly look: number,
    /** The set is shut in rock: the world's sun and sky light none of it (see ScenePlan.indoors). */
    readonly indoors = false,
    /** The share of the sun's direct light that reaches the set through its glass (see ScenePlan.sun). */
    readonly sun = 1,
    /** Who else is in the room, silent (see Extra). */
    silent: readonly Extra[] = [],
    /** The share of the sky's light that reaches the set through its windows (see ScenePlan.sky). */
    readonly sky = 1,
    /** How near the eyes see (units; see ScenePlan.near), the camera's own if not given. */
    readonly near?: number,
  ) {
    this.expected = people.length;
    this.eyeNow = eye.clone();
    this.root.add(set);
    // the room's lamps throw the shadows of everything solid in it (see world/lamps)
    shadowed(set);
    // the silent ones in a group of their own, in the room from the start, each coming in as it is fetched
    if (silent.length) {
      const crowd = new THREE.Group();
      crowd.name = 'crowd';
      this.root.add(crowd);
      const posed = silent.filter((extra) => !extra.cast && !extra.motion);
      if (posed.length) {
        this.crowd = new Crowd(posed, loadExtra, () => this.arrivals++);
        crowd.add(this.crowd.root);
      }
      for (const extra of silent) {
        if (extra.cast) {
          Promise.all([loadFigure(extra.cast), loadMoves()]).then(
            ([figure, clips]) => this.enter({ who: extra.cast!, at: extra.at, facing: extra.facing }, figure, clips, crowd, extra.size, extra.figure === 'clone'),
            (error) => console.warn('Figure failed', extra.figure, error),
          );
        } else if (extra.motion) {
          Promise.all([loadExtra(extra.figure), loadMoves()]).then(
            ([figure, clips]) => this.dance(extra, figure, clips.get(extra.motion!), crowd),
            (error) => console.warn('Figure failed', extra.figure, error),
          );
        }
      }
    }
    for (const placement of people) {
      Promise.all([loadFigure(placement.who), loadMoves()]).then(
        ([figure, clips]) => this.enter(placement, figure, clips),
        (error) => console.warn('Figure failed', placement.who, error),
      );
    }
  }

  /** A person's figure stands at `at` facing `facing`, `size` times as tall as built, in the lamps' shadows and throwing them. */
  private stand(person: THREE.Object3D, at: THREE.Vector3, facing: number, size: number, into: THREE.Object3D) {
    person.scale.setScalar(UNITS_PER_METER * size);
    person.position.copy(at);
    setFromEuler(person.quaternion, 0, facing, 0);
    shadowed(person);
    into.add(person);
    this.arrivals++;
  }

  /**
   * A dancer steps onto the floor: a copy of the rigged figure, its clothes in its tint, dancing its
   * motion from a moment of its own, in the lamps' shadows and throwing them; it moves over the
   * floor, so no contact shadow is baked under it (`moving`, see Render's contact shadows).
   */
  private dance(extra: Extra, figure: THREE.Object3D, clip: THREE.AnimationClip | undefined, into: THREE.Object3D) {
    const person = cloneRigged(figure);
    dress(person, extra.tint, false);
    person.traverse((part) => (part.frustumCulled = false));
    person.userData.moving = true;
    new RiggedFar(person);
    this.stand(person, extra.at, extra.facing, extra.size ?? 1, into);
    const mixer = new THREE.AnimationMixer(person);
    if (clip) {
      const action = mixer.clipAction(clip);
      action.play();
      action.time = Math.random() * clip.duration;
    }
    this.dancers.push({ person, mixer, orbit: extra.orbit, angle: 0, at: extra.at.clone(), facing: extra.facing });
  }

  /** A person steps in: their own copy of the figure, its bones and its motions, standing about at a moment of its own; they throw the lamps' shadows and take them. */
  private enter({ who, at, facing }: Placement, figure: THREE.Group, clips: Map<string, THREE.AnimationClip>, into: THREE.Object3D = this.root, size = 1, sunVisor = false) {
    const person = cloneRigged(figure) as THREE.Group;
    if (sunVisor) dress(person, undefined, true);
    person.updateMatrixWorld(true);
    const jaw = hinge(person, 'Bip01_MJaw');
    const lids = ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop'].map((name) => hinge(person, name)).filter((h): h is Hinge => h !== null);
    // a skinned body's bounds are its rest's: never culled by them
    person.traverse((part) => (part.frustumCulled = false));
    this.stand(person, at, facing, size, into);
    const motions = MOTIONS[who];
    if (!motions) return;
    const mixer = new THREE.AnimationMixer(person);
    const action = (role: Role) => mixer.clipAction(clips.get(motions[role]) ?? new THREE.AnimationClip(motions[role], 0, []));
    const actions = { idle: action('idle'), listen: action('listen'), talk: action('talk') };
    // nobody in a room moves in step with anyone else
    actions.idle.play();
    actions.idle.time = Math.random() * actions.idle.getClip().duration;
    this.actors.push({ who, mixer, actions, role: 'idle', jaw, lids, mouth: new Mouth(), blink: new Blink(Math.random) });
  }

  /** The people move on by `dt` (s): who speaks (`talking`, one of them or nobody) talks, the others listen, and nobody stands still. */
  animate(dt: number, talking: Cast | null) {
    this.move(dt);
    this.crowd?.animate(dt);
    // what moves in the room by itself (Rask's lamp in the draft)
    (this.set.userData.animate as ((dt: number) => void) | undefined)?.(dt);
    for (const dancer of this.dancers) {
      dancer.mixer.update(dt);
      if (!dancer.orbit) continue;
      // a couple turning as it dances, about the middle between the two
      dancer.angle += dancer.orbit.rate * dt;
      setFromAxisAngle(turn, UP, dancer.angle);
      dancer.person.position.copy(dancer.at).sub(dancer.orbit.centre).applyQuaternion(turn).add(dancer.orbit.centre);
      setFromEuler(dancer.person.quaternion, 0, dancer.facing + dancer.angle, 0);
    }
    for (const actor of this.actors) {
      const role = roleOf(actor.who, talking);
      if (role !== actor.role) {
        const next = actor.actions[role];
        next.reset().fadeIn(BLEND).play();
        actor.actions[actor.role].fadeOut(BLEND);
        actor.role = role;
      }
      actor.mixer.update(dt);
      if (actor.jaw) bend(actor.jaw, JAW_OPEN * actor.mouth.step(dt, role === 'talk', Math.random));
      const closed = LID_CLOSE * actor.blink.step(dt, Math.random);
      for (const lid of actor.lids) bend(lid, closed);
    }
  }

  /** The clone steps over so its eyes stand at `to` (world), or back to where it stood; whether it is there yet is `arrived`. */
  walk(to: THREE.Vector3 | null) {
    this.goal = to?.clone() ?? null;
  }

  /** How high its eyes stand in the world. */
  get eyeHeight() {
    return this.eye.y;
  }

  get arrived() {
    return this.eyeNow.distanceToSquared(this.goal ?? this.eye) < 1;
  }

  /** Its eyes follow a point of the world (kept by reference), or the stick again. */
  watch(point: THREE.Vector3 | null) {
    this.gaze = point;
  }

  /** The clone's steps and its eyes' turn by `dt` (s), in heavy boots: no hop, no hurry. */
  private move(dt: number) {
    const way = step.subVectors(this.goal ?? this.eye, this.eyeNow);
    const far = way.length();
    // easing off over the last step
    if (far > 0) this.eyeNow.addScaledVector(way, Math.min(1, (Math.min(WALK, 4 + far * 2) * dt) / far));
    const share = 1 - exp(-GAZE * dt);
    if (!this.gaze) {
      // nothing left to follow: a head turned past the stick's reach comes back within it
      this.yaw = within(this.yaw, this.yawLimit, share);
      this.pitch = within(this.pitch, PITCH_LIMIT, share);
      return;
    }
    const to = step.subVectors(this.gaze, this.eyeNow);
    const pitch = atan2(to.y, hypot(to.x, to.z));
    let yaw = atan2(-to.x, -to.z) - this.look - this.yaw;
    yaw -= Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI;
    this.yaw += yaw * share;
    this.pitch += (THREE.MathUtils.clamp(pitch, -1.3, 1) - this.pitch) * share;
  }

  /** The Host's stick turns the clone's head (rate per second, as it turns a ship's nose). */
  turnHead(yaw: number, pitch: number, dt: number) {
    // eyes that follow something past the stick's reach are not pulled back by it
    this.yaw = THREE.MathUtils.clamp(this.yaw - yaw * TURN_RATE * dt, Math.min(-this.yawLimit, this.yaw), Math.max(this.yawLimit, this.yaw));
    this.pitch = THREE.MathUtils.clamp(this.pitch + pitch * TURN_RATE * dt, Math.min(-PITCH_LIMIT, this.pitch), Math.max(PITCH_LIMIT, this.pitch));
  }

  /** The camera at the clone's eyes, looking where its head is turned. */
  pose(camera: THREE.Camera) {
    camera.position.copy(this.eyeNow);
    setFromEuler(camera.quaternion, this.pitch, this.look + this.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  /** The set and the people leave the world (the figures and the set stay cached for the next time). */
  remove() {
    for (const actor of this.actors) actor.mixer.stopAllAction();
    for (const dancer of this.dancers) dancer.mixer.stopAllAction();
    this.crowd?.dispose();
    this.root.traverse((part) => void (part instanceof RiggedFar && part.dispose()));
    this.root.removeFromParent();
  }
}
