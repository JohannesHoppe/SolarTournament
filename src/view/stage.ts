import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRigged } from 'three/addons/utils/SkeletonUtils.js';
import type { Cast } from '../music/lines';
import { setFromAxisAngle, setFromEuler } from '../detthree';
import { BLEND, Blink, JAW_OPEN, LID_CLOSE, MOTIONS, Mouth, type Role, roleOf } from './gestures';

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
    figure = loader.loadAsync(`${import.meta.env.BASE_URL}assets/people/${who}.glb`).then((gltf) => gltf.scene);
    figures.set(who, figure);
  }
  return figure;
}

/** Fetches the shared motions, once: each a clip of the bones' turns alone, so a figure keeps its own bones' lengths. */
export function loadMoves(): Promise<Map<string, THREE.AnimationClip>> {
  moves ??= loader.loadAsync(`${import.meta.env.BASE_URL}assets/people/moves.glb`).then(
    (gltf) => new Map(gltf.animations.map((clip) => [clip.name, new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((track) => track.name.endsWith('.quaternion')))])),
  );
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

export class Stage {
  readonly root = new THREE.Group();
  private yaw = 0;
  private pitch = 0;
  private readonly actors: Actor[] = [];

  /**
   * The set (built in place in the world), the people placed in it, and the clone's eyes at `eye`
   * looking along `look` (rad about y, 0 towards -z, as a camera looks).
   */
  constructor(
    set: THREE.Object3D,
    people: readonly Placement[],
    private readonly eye: THREE.Vector3,
    private readonly look: number,
    /** The set is shut in rock: the world's sun and sky light none of it (see ScenePlan.indoors). */
    readonly indoors = false,
    /** The share of the sun's direct light that reaches the set through its glass (see ScenePlan.sun). */
    readonly sun = 1,
  ) {
    this.root.add(set);
    for (const placement of people) {
      Promise.all([loadFigure(placement.who), loadMoves()]).then(
        ([figure, clips]) => this.enter(placement, figure, clips),
        (error) => console.warn('Figure failed', placement.who, error),
      );
    }
  }

  /** A person steps in: their own copy of the figure, its bones and its motions, standing about at a moment of its own. */
  private enter({ who, at, facing }: Placement, figure: THREE.Group, clips: Map<string, THREE.AnimationClip>) {
    const person = cloneRigged(figure) as THREE.Group;
    person.updateMatrixWorld(true);
    const jaw = hinge(person, 'Bip01_MJaw');
    const lids = ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop'].map((name) => hinge(person, name)).filter((h): h is Hinge => h !== null);
    // a skinned body's bounds are its rest's: never culled by them
    person.traverse((part) => (part.frustumCulled = false));
    person.scale.setScalar(UNITS_PER_METER);
    person.position.copy(at);
    setFromEuler(person.quaternion, 0, facing, 0);
    this.root.add(person);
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

  /** The Host's stick turns the clone's head (rate per second, as it turns a ship's nose). */
  turnHead(yaw: number, pitch: number, dt: number) {
    this.yaw = THREE.MathUtils.clamp(this.yaw - yaw * TURN_RATE * dt, -YAW_LIMIT, YAW_LIMIT);
    this.pitch = THREE.MathUtils.clamp(this.pitch + pitch * TURN_RATE * dt, -PITCH_LIMIT, PITCH_LIMIT);
  }

  /** The camera at the clone's eyes, looking where its head is turned. */
  pose(camera: THREE.Camera) {
    camera.position.copy(this.eye);
    setFromEuler(camera.quaternion, this.pitch, this.look + this.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  /** The set and the people leave the world (the figures and the set stay cached for the next time). */
  remove() {
    for (const actor of this.actors) actor.mixer.stopAllAction();
    this.root.removeFromParent();
  }
}
