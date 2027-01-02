import * as THREE from 'three';
import { ownBody } from '../world/bedding';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRigged } from 'three/addons/utils/SkeletonUtils.js';
import type { Cast } from '../music/lines';
import { atan2, exp, hypot } from '../detmath';
import { setFromAxisAngle, setFromEuler } from '../detthree';
import { heldThing } from '../world/held';
import { shadowed } from '../world/lamps';
import type { Film } from './film';
import { type Habit, type Gesture, Hands, HABITS, type HeldThing, type Lean, leaning } from './habits';
import { Grip, gripOf, type Holding } from './grip';
import { Reach } from './reach';
import { BLEND, Blink, JAW_OPEN, LID_CLOSE, MOTIONS, Regard, Stir, SEATED, SEATED_AS, seatDrop, stooped, Mouth, type Role, roleOf } from './gestures';
import { isCloth } from './farfigure';
import { Crowd, RiggedFar } from './crowd';
import { Locks } from './locks';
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

/** A figure somebody is seen as besides their own (see Placement.figure). */
export type Seen = 'bare' | 'welder' | 'dealer' | 'cleaner' | 'tugger' | 'sulfur' | 'painter' | 'usher' | 'doorman' | 'newcomer' | 'clerk' | 'steward';

/** What somebody does in a film (see view/film) besides standing about: what they look at and where their right hand lies at a moment of it (s; world). */
export interface Act {
  who: Cast;
  /** What they look at. */
  gaze(t: number): THREE.Vector3;
  /** Where the right wrist lies, and how much of the arm goes there (0 none: their motion's own); without it their hands keep their habit (see view/habits). */
  hand?(t: number): { at: THREE.Vector3; share: number };
  /** How that hand is closed, and round what (see view/grip); left out, on something thin between thumb and fingers. */
  holds?(t: number): Holding;
  /**
   * What their mouth does while they eat, in place of talking: how far the jaw hangs open (rad), and
   * how far what they hold is at their lips (0 to 1), their fingers then `held` from the lips' middle
   * (units; x to their left, y up, z ahead), wherever the head has turned.
   */
  mouth?(t: number): { open: number; near: number; held: THREE.Vector3 } | null;
  /** What their hands do in place of their habit (null: the habit's own). */
  gesture?(t: number): Gesture | null;
  /** Which way they stand (rad about y, as Placement.facing); they turn on their feet between two shots. */
  facing?(t: number): number;
  /** Their whole body's place and turn, as they fall or lie (world; its origin between their heels, facing +z at no turn), in place of `facing`. */
  body?(t: number): { at: THREE.Vector3; turn: THREE.Quaternion };
}

/** Where a person stands in a scene: on the floor at `at` (world units), facing `facing` (rad about y, 0 towards +z). */
export interface Placement {
  who: Cast;
  /** The figure they are seen as, where it is not their own (`bare`: Spare without his helmet, the face every clone of the Host has; `welder`: Pim in her pressure suit, at work in vacuum; `dealer`: a dealer of Occator's market, `cleaner`: the night shift's at Stickney, `tugger`: an ice tug's pilot; these three are silent and stand about in the motions of `who`). */
  figure?: Seen;
  /** They sit at a table (see view/gestures, SEATED), `at` the seat under them. */
  seated?: boolean;
  /** They lean on what stands beside them, one hand on its top. */
  leans?: Lean;
  /** What their hands do here in place of their own habit. */
  habit?: Habit;
  /** What they hold here in place of what their habit has in that hand. */
  holds?: HeldThing;
  /** They are not seen until `unmask` puts them in the place of the one who sits there. */
  waits?: boolean;
  at: THREE.Vector3;
  facing: number;
}

const loader = new GLTFLoader();
/** The people's figures as fetched (`public/assets/people/<who>.glb`), once each. */
const figures = new Map<Cast | Seen, Promise<THREE.Group>>();
/** The motions every figure shares (`public/assets/people/moves.glb`), by their names, fetched once. */
let moves: Promise<Map<string, THREE.AnimationClip>> | null = null;

/** Fetches a person's figure, once. */
export function loadFigure(who: Cast | Seen): Promise<THREE.Group> {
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
  /** Still in its printer, done this high (see view/crowd, Member). */
  printed?: number;
  /** Not in the room until Stage.show brings them in. */
  waits?: boolean;
}

/** The parade's clones' visor: a pilot's sun visor, mirrored in a full gold that stands out from the pale marble it mirrors, no face behind it to be seen. */
const SUN_VISOR = new THREE.MeshPhysicalMaterial({ color: 0xb8842c, metalness: 0.6, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, envMap: shine() });

/** A rigged figure's materials, each its own copy, the clothes' (`<who>_cloth`) in `tint`, a parade clone's visor its light sun visor. */
export function dress(person: THREE.Object3D, tint: number | undefined, sunVisor: boolean) {
  person.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material as THREE.MeshStandardMaterial;
    if (sunVisor && material.name.endsWith('_visor')) part.material = SUN_VISOR;
    else if (tint !== undefined && isCloth(material)) {
      part.material = wornLook(material.clone());
      (part.material as THREE.MeshStandardMaterial).color.set(tint);
    }
  });
}

/** The silent people's posed figures as fetched, once each. */
const extras = new Map<string, Promise<THREE.Group>>();

/** The figures made from another's: the Host's own body in its couch, as its own eyes see it. */
const MADE: Readonly<Record<string, { from: string; make: (figure: THREE.Group) => THREE.Group }>> = { own: { from: 'host', make: ownBody } };

/** Who lies under a holed hull's frost (see world/hoarfrost), and how thick. */
const FROSTED: Readonly<Record<string, number>> = { toma: 0.12 };
const under = (group: THREE.Group, hoar: number) => {
  group.traverse((part) => {
    if (part instanceof THREE.Mesh) for (const material of [part.material].flat()) (material as THREE.Material).userData.hoar = hoar;
  });
  return group;
};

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
    if (figure in FROSTED) made = made.then((group) => under(group, FROSTED[figure]));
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

/** The bones a mouth is measured by: both lips' middles, on the skin, and the head they sit in. */
interface Lips {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  head: THREE.Object3D;
}
function lipsOf(figure: THREE.Object3D): Lips | null {
  const [upper, lower, head] = ['Bip01_MUpperLip', 'Bip01_MBottomLip', 'Bip01_Head'].map((name) => figure.getObjectByName(name));
  return upper && lower && head ? { upper, lower, head } : null;
}
const [lipsMiddle, ahead, aside] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
/** The point `held` from the lips' middle, in the head's own directions laid level (see Act.mouth). */
export function fromLips({ upper, lower, head }: Lips, held: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  upper.getWorldPosition(lipsMiddle).add(lower.getWorldPosition(out)).multiplyScalar(0.5);
  ahead.subVectors(lipsMiddle, head.getWorldPosition(out)).setY(0).normalize();
  aside.crossVectors(UP, ahead);
  return out.copy(lipsMiddle).addScaledVector(aside, held.x).addScaledVector(UP, held.y).addScaledVector(ahead, held.z);
}

/** A person standing in the scene, moving. */
interface Actor {
  who: Cast;
  mixer: THREE.AnimationMixer;
  actions: Record<Role, THREE.AnimationAction>;
  role: Role;
  jaw: Hinge | null;
  lips: Lips | null;
  lids: Hinge[];
  mouth: Mouth;
  blink: Blink;
  /** How it looks at the clone; those who are only in the room with others do not. */
  regard: Regard | null;
  stir: Stir;
  /** Their loose hair, swinging after the head. */
  locks: Locks;
  /** What their hands are at while they stand about (see view/habits); nothing in a film, which directs them, nor at a table. */
  hands: Hands | null;
  /** The right hand's reach, where a film directs it (see Act). */
  reach: Reach | null;
  grip: Grip | null;
}

/** How a directed hand is closed where its film says nothing else. */
const PINCH: Holding = { how: 'pinch' };
const across = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);
const step = new THREE.Vector3();
const [laid, off, toLips] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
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

/** The materials a suit's helmet is made of (see tools/people/rocketbox.py, helmet). */
const HELMET_PARTS = /_(helmet|visor|trim_helmet)$/;

/** How long a film waits for its people (s). */
const FILM_WAITS = 8;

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

  /** The film the scene is (see view/film), and what its people do in it; the clone's own eyes see a scene without one. */
  film: Film | null = null;
  /** The arena's field is not drawn behind it (see ScenePlan.empty). */
  empty = false;
  /** When the film has the stadium's crowd on the loudspeakers (s). */
  roar: readonly [number, number] | null = null;
  get roars() {
    return !!this.film && !!this.roar && this.film.time >= this.roar[0] && this.film.time < this.roar[1];
  }
  acts: readonly Act[] = [];
  private waited = 0;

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
        for (const { figure, waits } of posed) if (waits) this.crowd.show(figure, false);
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
      Promise.all([loadFigure(placement.figure ?? placement.who), loadMoves()]).then(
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
  private enter({ who, at, facing, seated, waits, leans, holds, habit: here, figure: seenAs }: Placement, figure: THREE.Group, clips: Map<string, THREE.AnimationClip>, into: THREE.Object3D = this.root, size = 1, sunVisor = false) {
    const person = cloneRigged(figure) as THREE.Group;
    if (sunVisor || seenAs === 'welder') dress(person, undefined, true);
    person.updateMatrixWorld(true);
    const jaw = hinge(person, 'Bip01_MJaw');
    const lids = ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop'].map((name) => hinge(person, name)).filter((h): h is Hinge => h !== null);
    const pelvis = (person.getObjectByName('Bip01_Pelvis')?.getWorldPosition(new THREE.Vector3()).y ?? 0) - person.getWorldPosition(new THREE.Vector3()).y;
    // a skinned body's bounds are its rest's: never culled by them
    person.traverse((part) => (part.frustumCulled = false));
    const motions = seated ? (SEATED_AS[who] ?? SEATED) : MOTIONS[who];
    // read off the figure at rest, before it is turned into its place
    const as = (role: Role) => stooped(clips.get(motions?.[role] ?? '') ?? new THREE.AnimationClip(role, 0, []), person);
    const regard = into === this.root ? new Regard(person) : null;
    const reach = this.acts.some((act) => act.who === who && act.hand) ? new Reach(person, 'R') : null;
    const down = seated ? seatDrop(person) * UNITS_PER_METER * size : 0;
    const moving = { idle: as('idle'), listen: as('listen'), talk: as('talk') };
    this.stand(person, at, facing, size, into);
    person.position.y -= down;
    // over towards that side, on their feet
    if (leans) person.quaternion.multiply(setFromAxisAngle(turn, AHEAD, leans.on === 'R' ? leans.tilt : -leans.tilt));
    if (seenAs === 'bare') this.masked.under = person;
    else if (seated) this.masked.over = person;
    if (waits) person.visible = false;
    if (!motions) return;
    const mixer = new THREE.AnimationMixer(person);
    const action = (role: Role) => mixer.clipAction(moving[role]);
    const actions = { idle: action('idle'), listen: action('listen'), talk: action('talk') };
    // nobody in a room moves in step with anyone else
    actions.idle.play();
    actions.idle.time = Math.random() * actions.idle.getClip().duration;
    const own = into !== this.root ? undefined : (here ?? (seated || reach ? undefined : HABITS[who]));
    const all = leans ? leaning(own, leans, pelvis) : own;
    // the right hand a film directs lies where the film says, whatever their habit does with the other
    const habit = all && reach ? { ...all, R: undefined } : all;
    const held = habit?.thing ? heldThing(holds ?? habit.thing.what) : null;
    if (held) {
      shadowed(held);
      this.root.add(held);
    }
    const hands = habit ? new Hands(person, habit, held, Math.random() * 9) : null;
    this.actors.push({ who, mixer, actions, role: 'idle', jaw, lips: lipsOf(person), lids, mouth: new Mouth(), blink: new Blink(Math.random), regard, stir: new Stir(Math.random), locks: new Locks(person), reach, grip: reach && new Grip(person, 'R'), hands });
  }

  /** Who sits there in a helmet, and the same man without it, waiting unseen (see Placement.waits). */
  private readonly masked: { over: THREE.Object3D | null; under: THREE.Object3D | null } = { over: null, under: null };

  /**
   * The helmet comes off (looks only): the figure in it gives its place to the one without, and the
   * helmet lies at `at` (world, its rim's middle), turned by `facing`, a copy of the parts the
   * figure wears it as, at rest.
   */
  unmask(at: THREE.Vector3, facing: number) {
    const { over, under } = this.masked;
    if (!over || !under || !over.visible) return;
    over.visible = false;
    under.visible = true;
    const helmet = new THREE.Group();
    over.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !HELMET_PARTS.test((part.material as THREE.Material).name)) return;
      const shell = new THREE.Mesh(part.geometry.clone(), part.material as THREE.Material);
      shell.geometry.deleteAttribute('skinIndex');
      shell.geometry.deleteAttribute('skinWeight');
      helmet.add(shell);
    });
    // its rim to the origin
    const bounds = new THREE.Box3().setFromObject(helmet);
    for (const part of helmet.children) (part as THREE.Mesh).geometry.translate(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
    this.stand(helmet, at, facing, 1, this.root);
  }

  /** The people move on by `dt` (s): who speaks (`talking`, one of them or nobody) talks, the others listen, and nobody stands still. */
  animate(dt: number, talking: Cast | null) {
    if (this.film) {
      // it begins once its people stand in it, or without them where they cannot be fetched
      this.waited += dt;
      if (this.settled || this.waited > FILM_WAITS) this.film.step(dt);
      (this.set.userData.play as ((t: number) => void) | undefined)?.(this.film.time);
    } else this.move(dt);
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
      const act = this.film && this.acts.find(({ who }) => who === actor.who);
      actor.grip?.release();
      actor.reach?.release();
      actor.regard?.release();
      actor.hands?.release();
      actor.mixer.update(dt);
      if (act?.body) {
        const { at, turn: lies } = act.body(this.film!.time);
        const person = actor.mixer.getRoot() as THREE.Object3D;
        person.position.copy(at);
        person.quaternion.copy(lies);
      }
      actor.regard?.meet(act ? act.gaze(this.film!.time) : this.eyeNow, dt);
      // who falls or lies there does not nod
      if (!act?.body) actor.regard?.stir(actor.stir.step(dt, role));
      if (act?.gesture && actor.hands) actor.hands.gesture = act.gesture(this.film!.time);
      actor.hands?.lay(role, dt);
      if (act?.facing) setFromEuler((actor.mixer.getRoot() as THREE.Object3D).quaternion, 0, act.facing(this.film!.time), 0);
      const eats = act?.mouth?.(this.film!.time);
      if (actor.jaw) bend(actor.jaw, eats ? eats.open : JAW_OPEN * actor.mouth.step(dt, role === 'talk', Math.random));
      if (act?.hand && actor.reach) {
        const { at, share } = act.hand(this.film!.time);
        actor.reach.lay(at, share);
        this.take(actor, at, share, act.holds?.(this.film!.time) ?? PINCH, eats);
        (this.set.userData.hold as ((t: number, grip: THREE.Object3D) => void) | undefined)?.(this.film!.time, actor.reach.hand);
      }
      actor.locks.swing(dt);
      const closed = LID_CLOSE * actor.blink.step(dt, Math.random);
      for (const lid of actor.lids) bend(lid, closed);
    }
  }

  /** A directed hand closed on what it holds; where that has a place of its own, the wrist is laid anew until the fingers are there. */
  private take({ reach, grip, lips }: Actor, wrist: THREE.Vector3, share: number, holding: Holding, eats?: ReturnType<NonNullable<Act['mouth']>>) {
    if (!reach || !grip) return;
    grip.close(reach.hand, holding, share);
    let at = holding.at;
    if (eats && eats.near > 0 && lips) at = gripOf(reach.hand, toLips).lerp(fromLips(lips, eats.held, step), eats.near);
    if (!at || share <= 0) return;
    laid.copy(wrist);
    for (let round = 0; round < 3; round++) {
      off.copy(at).sub(gripOf(reach.hand, step));
      if (off.lengthSq() < 0.001) return;
      laid.add(off);
      grip.release();
      reach.release();
      reach.lay(laid, share);
      grip.close(reach.hand, holding, share);
    }
  }

  /** A silent figure brought into the room, or taken out of it (see Extra.waits). */
  show(figure: string, on: boolean) {
    this.crowd?.show(figure, on);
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

  /** The camera at the clone's eyes, looking where its head is turned; in a film on its rails. */
  pose(camera: THREE.Camera) {
    if (this.film) {
      this.film.pose(camera);
      return;
    }
    camera.position.copy(this.eyeNow);
    setFromEuler(camera.quaternion, this.pitch, this.look + this.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  /** The set and the people leave the world (the figures and the set stay cached for the next time). */
  remove() {
    (this.set.userData.left as (() => void) | undefined)?.();
    for (const actor of this.actors) actor.mixer.stopAllAction();
    for (const dancer of this.dancers) dancer.mixer.stopAllAction();
    this.crowd?.dispose();
    this.root.traverse((part) => void (part instanceof RiggedFar && part.dispose()));
    this.root.removeFromParent();
  }
}
