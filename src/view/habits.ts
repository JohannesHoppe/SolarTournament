import * as THREE from 'three';
import { asin, atan2, cos, exp, sin } from '../detmath';
import { setFromAxisAngle, slerp } from '../detthree';
import type { Cast } from '../music/lines';
import type { Role } from './gestures';
import { handWays } from './grip';
import { Reach, type Side, turnInWorld } from './reach';

/**
 * What the people in a scene in person do with their hands: nobody stands stiff as a post, everybody
 * holds on to something, if only to their own hip. Each person's habit lays one hand or both over
 * the motion that runs (see view/reach), and may hold a thing (built by world/held); a hand that
 * talks is let go for as long as its person speaks. Looks only.
 *
 * Lengths in meters in the body's own frame, from the middle of the pelvis: outwards to the hand's
 * own side, up, ahead.
 */
type Vec = readonly [out: number, up: number, ahead: number];

export interface Hold {
  /** Where the wrist lies. */
  at: Vec;
  /** Where the fingers point, and where the elbow goes. */
  fingers: Vec;
  elbow: Vec;
  /** Where the palm faces, for a hand that holds something; the fingers close round it by `grip` a joint (rad). */
  palm?: Vec;
  grip?: number;
  /** How much of the arm goes there while the person talks (0 the talking hand is free); all of it while they stand or listen. */
  talking: number;
  /** The hand goes round on the spot (m, about the axis ahead-up), so many times a second, resting now and then. */
  rubs?: { round: number; rate: number };
  /** The four fingers closed each by its own (rad a joint, from the first), in place of `grip`. */
  closed?: readonly [number, number, number, number];
  /** While the person talks the hand is drawn by `by` (m) and back again, so many times a second, both hands together, or in turn (`against`); quiet, it stays where it lies, unless `always`. */
  draws?: { by: Vec; rate: number; against?: boolean; always?: boolean };
}

/** Both hands, or one, for a few seconds (see Habit.says). */
export interface Gesture {
  L?: Hold;
  R?: Hold;
}

/** The things held (see world/held). */
export type HeldThing = 'mug' | 'glass' | 'drink' | 'tablet' | 'can' | 'file' | 'rag';

export interface Habit extends Gesture {
  /** The gestures made one after another while talking, GESTURE seconds each; a hand a gesture leaves out lies as the habit has it. */
  says?: readonly Gesture[];
  /** The same while silent. */
  waits?: readonly Gesture[];
  /** What a hand holds: how far its middle axis lies off the palm (`off`, m), its foot how far under the hand (`under`, m), leaned back by `lean` (rad), turned about its own axis by `turned` (rad). A round one is `round` thick (its radius where the hand is, m): it lies in the palm, `off` of itself, and the fingers and the thumb close until they touch it. */
  thing?: { what: HeldThing; side: Side; off?: number; round?: number; under: number; lean: number; turned?: number };
}

/** A hand on the own hip, the elbow out, the palm on the hip bone and the fingers bent round it to the front. */
const onHip = (talking: number, out = 0.215): Hold => ({ at: [out, 0.1, -0.01], fingers: [-0.2, -0.5, 0.85], elbow: [1, 0, -0.5], palm: [-1, -0.1, -0.2], grip: 0.3, talking });
/** A hand before the belly, closed round something upright. */
const before = (talking: number, up = 0.2): Hold => ({ at: [0.17, up, 0.24], fingers: [-0.45, 0.05, 0.85], elbow: [0.7, -0.6, -0.5], palm: [-0.85, 0, -0.45], grip: 0.65, talking });
/** One of two hands laid over each other before the belt. */
const folded = (ahead: number): Hold => ({ at: [0.07, 0.03, ahead], fingers: [-0.8, -0.5, 0.2], elbow: [0.9, 0, -0.4], talking: 0 });

/** One of two hands held up before the chest, the palms facing each other, the elbows out. */
const showman: Hold = { at: [0.09, 0.27, 0.3], fingers: [-0.15, 0.45, 0.9], elbow: [1, -0.35, -0.3], palm: [-1, 0.1, 0], grip: 0.12, talking: 1, draws: { by: [0.2, 0, 0], rate: 0.45 } };
/** The other hand while one makes a gesture: open, low before the body. */
const low: Hold = { at: [0.2, 0.12, 0.26], fingers: [-0.3, 0.1, 0.95], elbow: [1, -0.4, -0.4], palm: [-0.5, 0.8, 0], grip: 0.2, talking: 1 };
const FIST = 1.35;
/** The President's hands while he speaks: apart and together, and between them the ring of thumb and forefinger, the flat palm, the thumb up, the fist raised. */
const SPEECH: readonly Gesture[] = [
  {},
  { R: { at: [0.2, 0.4, 0.32], fingers: [0.05, 0.9, 0.35], elbow: [1, -0.6, -0.2], palm: [-0.55, -0.1, 0.8], closed: [0.8, 0.12, 0.05, 0], talking: 1, draws: { by: [0, -0.07, 0.04], rate: 0.9 } }, L: low },
  {},
  { R: { at: [0.2, 0.42, 0.36], fingers: [0, 0.98, 0.1], elbow: [1, -0.6, -0.2], palm: [0, -0.1, 1], grip: 0.03, talking: 1, draws: { by: [0, 0, 0.07], rate: 0.6 } }, L: low },
  {},
  { R: { at: [0.17, 0.34, 0.36], fingers: [-0.35, 0, 0.95], elbow: [1, -0.7, -0.2], palm: [-0.95, 0, -0.35], grip: FIST, talking: 1, draws: { by: [0, 0.04, 0.03], rate: 0.5 } }, L: low },
  { R: { at: [0.34, 0.68, 0.2], fingers: [0, 1, 0.05], elbow: [1, -0.4, 0], palm: [-0.5, 0, 0.85], grip: FIST, talking: 1, draws: { by: [0, 0.05, 0], rate: 0.8 } }, L: low },
];
/** Both fists going up and down in turn before his chest, to a music he hears whether it plays or not. */
const pumping: Hold = { at: [0.17, 0.26, 0.3], fingers: [-0.3, 0.2, 0.95], elbow: [1, -0.5, -0.4], palm: [-0.95, 0, -0.3], grip: FIST, talking: 1, draws: { by: [0, 0.11, 0.02], rate: 0.95, against: true, always: true } };
/** How long a gesture lasts (s). */
export const GESTURE = 4.5;

export const HABITS: Readonly<Partial<Record<Cast, Habit>>> = {
  rask: { L: onHip(1, 0.25) },
  pim: { R: onHip(1) },
  // her coffee, at every hour but one (see campaign/scenes, eveningPlan)
  hedda: { L: before(1), R: onHip(0), thing: { what: 'mug', side: 'L', round: 0.039, under: 0.05, lean: 0, turned: 2.2 } },
  // straight as an office demands, her forms lying on her forearm, a finger going down them
  quill: { L: { at: [0.12, 0.235, 0.29], fingers: [-0.98, 0.09, 0.16], elbow: [0.8, -0.6, 0], palm: [0, 0.87, -0.5], grip: 0.02, talking: 1 }, R: { at: [0.1, 0.412, 0.25], fingers: [-0.4, -0.75, 0.35], elbow: [0.8, -0.4, 0], palm: [0, -0.42, -0.9], closed: [0.1, 0.9, 1.1, 1.2], talking: 0, draws: { by: [0, -0.035, -0.061], rate: 0.25, always: true } }, thing: { what: 'tablet', side: 'L', off: 0.024, under: 0.1, lean: -1.05 } },
  crisp: { R: before(1, 0.26), thing: { what: 'can', side: 'R', round: 0.033, under: 0.06, lean: 0, turned: Math.PI } },
  spare: { L: { at: [0.13, 0.04, 0.2], fingers: [-0.4, -0.9, 0.1], elbow: [1, 0, -0.4], talking: 1 }, R: { at: [0.13, 0.04, 0.2], fingers: [-0.4, -0.9, 0.1], elbow: [1, 0, -0.4], talking: 0 } },
  // never seen without a glass to wipe
  kesh: { L: before(1, 0.22), R: { ...before(0.8, 0.3), at: [0.08, 0.31, 0.3], fingers: [-0.7, -0.6, 0.3], rubs: { round: 0.03, rate: 1.1 } }, thing: { what: 'glass', side: 'L', round: 0.043, under: 0.05, lean: 0 } },
  // a showman: both hands before his chest, drawn apart and together again, a gesture for every sentence; bored, he dances with his fists
  president: { L: showman, R: showman, says: SPEECH, waits: [{}, {}, { L: pumping, R: pumping }] },
  velvet: { R: onHip(1) },
  satin: { L: onHip(1) },
  yelka: { L: folded(0.2), R: folded(0.23) },
  abel: { L: folded(0.2), R: folded(0.23) },
  // his hands before him, as he learned to stand
  navy: { L: folded(0.2), R: folded(0.23) },
  // his coffee, whatever happens behind him
  osk: { L: onHip(1), R: before(1, 0.26), thing: { what: 'mug', side: 'R', round: 0.039, under: 0.05, lean: 0, turned: Math.PI - 2.2 } },
};

/** Leaning on furniture beside them (a counter, a bar): the hand on it, how high its top is over the floor (m), how far over they tilt (rad). */
export interface Lean {
  on: Side;
  top: number;
  tilt: number;
}
/** How far from the body's middle the leaning hand lies (m), and how high its wrist is over what it rests on. */
const LEAN_OUT = 0.43;
const WRIST = 0.062;

/** The habit of somebody who leans (see Lean), their pelvis `pelvis` m over the floor: one hand flat on the furniture, talking or not, the other at the hip or where their own habit has it. */
export function leaning(habit: Habit | undefined, { on, top, tilt }: Lean, pelvis: number): Habit {
  const other: Side = on === 'L' ? 'R' : 'L';
  // the body tilted over, its own frame dips on that side
  const hand: Hold = { at: [LEAN_OUT, top + WRIST - pelvis + LEAN_OUT * tilt, 0.05], fingers: [0.35, -0.25, 0.9], elbow: [0.6, 0, -0.8], palm: [0, -1, -0.15], grip: 0.06, talking: 1 };
  return { ...habit, [on]: hand, [other]: habit?.[other] ?? onHip(0) };
}

/** How fast a hand goes to its place and leaves it (1/s). */
const EASE = 4;
/** A rubbing hand works for most of this long and rests for the end of it (s). */
const SPELL = 9;
const REST = 2;

/** How far round a rubbing hand is at `time` (rad), and how wide it goes (0 at rest). */
export function rubbing(time: number, rate: number): { angle: number; width: number } {
  const into = time % SPELL;
  const width = Math.min(1, into * 2, Math.max(0, (SPELL - REST - into) * 2));
  return { angle: 2 * Math.PI * rate * time, width };
}

/** How far a hand is drawn from its place at `time`: 0 at it, 1 all the way, now a wide sweep and now a small one, never like a clock. */
export function drawing(time: number, rate: number): number {
  const beat = (1 - cos(2 * Math.PI * rate * time)) / 2;
  return beat * (0.7 + 0.3 * sin(1.7 * rate * time));
}

const FINGERS = 'Finger2';
/** The four fingers' joints, which close round what is held, each with its finger (from 0). */
const JOINTS = [1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => ({ name: `Finger${finger}${joint}`, finger: finger - 1 })));
const [point, way, elbow, palm, tip, faces] = Array.from({ length: 6 }, () => new THREE.Vector3());

/** An arm at its hold, gliding from one gesture's to the next's. */
interface Arm {
  side: Side;
  /** As the habit has it. */
  own: Hold;
  /** What it does now, and where it is on its way there (see Hold). */
  hold: Hold;
  at: THREE.Vector3;
  fingers: THREE.Vector3;
  elbow: THREE.Vector3;
  palm: THREE.Vector3;
  closed: number[];
  /** How far the hand is drawn from its place (m). */
  drawn: THREE.Vector3;
  reach: Reach;
  share: number;
  joints: { bone: THREE.Object3D; finger: number; own: THREE.Quaternion }[];
}
const closedBy = (hold: Hold, finger: number) => hold.closed?.[finger] ?? hold.grip ?? 0;
/** Half a palm's and half a finger's thickness (m), and the farthest one joint closes (rad). */
const PALM = 0.013;
const PAD = 0.009;
const CLOSES = 1.5;
/** The farthest a joint of the thumb goes either way (rad). */
const OPPOSES = 1;
/** The thumb's joints, which close from the other side. */
const THUMB = -1;
const THUMB_JOINTS = ['Finger0', 'Finger01', 'Finger02'].map((name) => ({ name, finger: THUMB }));
const [centre, axis, bone0, along, across] = Array.from({ length: 5 }, () => new THREE.Vector3());

/** How far a finger's joint closes (rad) until its limb lies along a round thing of radius `radius`, `distance` off, `to` the angle from the limb to the thing's middle, counted the way the fingers close. Never opens, never closes farther than a joint does. */
export const touching = (to: number, radius: number, distance: number) => Math.min(CLOSES, Math.max(0, to - reachRound(radius, distance)));
/** The same for the thumb, which goes round the other side: first out past the thing, then in towards the fingers. */
export const opposing = (to: number, radius: number, distance: number) => Math.min(OPPOSES, Math.max(-OPPOSES, to + reachRound(radius, distance)));
const reachRound = (radius: number, distance: number) => asin(Math.min(1, radius / Math.max(distance, 1e-9)));
const [stood, turned, leaned] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const ACROSS = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

/** A person's hands at their habit, over the motion that runs. */
export class Hands {
  private readonly arms: Arm[] = [];
  private readonly pelvis: THREE.Object3D;
  private time: number;
  /** What a film has them do in place of their habit (see view/stage, Act). */
  gesture: Gesture | null = null;

  /** `held` stands in the scene's own frame, at the scale of the world. */
  constructor(
    private readonly figure: THREE.Object3D,
    private readonly habit: Habit,
    private readonly held: THREE.Object3D | null = null,
    begun = 0,
  ) {
    this.time = begun;
    this.pelvis = figure.getObjectByName('Bip01_Pelvis') ?? figure;
    for (const side of ['L', 'R'] as const) {
      const hold = habit[side];
      if (!hold) continue;
      const [at, fingers, elbow, palm] = [hold.at, hold.fingers, hold.elbow, hold.palm ?? [0, 0, 0]].map((vec) => new THREE.Vector3(...vec));
      const closed = [0, 1, 2, 3].map((finger) => closedBy(hold, finger));
      this.arms.push({ side, own: hold, hold, at, fingers, elbow, palm, closed, drawn: new THREE.Vector3(), reach: new Reach(figure, side), share: 1, joints: hold.grip || hold.closed || habit.says ? this.jointsOf(side) : [] });
    }
  }

  private jointsOf(side: Side) {
    const { thing } = this.habit;
    const joints = thing?.round && thing.side === side ? [...JOINTS, ...THUMB_JOINTS] : JOINTS;
    return joints.flatMap(({ name, finger }) => {
      const bone = this.figure.getObjectByName(`Bip01_${side}_${name}`);
      return bone ? [{ bone, finger, own: bone.quaternion.clone() }] : [];
    });
  }

  /** The arms and fingers as the motion left them, before it moves them on. */
  release() {
    for (const { reach, joints } of this.arms) {
      reach.release();
      for (const { bone, own } of joints) bone.quaternion.copy(own);
    }
  }

  /** Where the palm of `arm` faces (world): square to its fingers and its knuckles, from the first finger to the last. */
  private facing({ side }: { side: Side }): THREE.Vector3 {
    return handWays(this.figure, side, way, faces) ? faces : faces.set(0, 0, 0);
  }

  /** The hand rolled about its fingers until its palm faces as its hold wants it, and the fingers closed. */
  private grasp(arm: Arm) {
    const { side, share, joints, closed } = arm;
    for (const joint of joints) joint.own.copy(joint.bone.quaternion);
    if (!arm.palm.lengthSq() || !this.facing(arm).lengthSq()) return;
    // both square to the fingers, so the turn between them is a roll
    this.along(arm.palm, side, point).addScaledVector(way, -point.dot(way)).normalize();
    turnInWorld(arm.reach.hand, slerp(leaned.identity(), turned.setFromUnitVectors(faces, point), share));
    this.facing(arm);
    // from where the fingers point towards where the palm faces
    point.crossVectors(way, faces).normalize();
    if (this.held && this.habit.thing?.round && this.habit.thing.side === side) {
      this.carry(this.figure.scale.x);
      this.close(arm, this.habit.thing.round);
      return;
    }
    for (const { bone, finger } of joints) turnInWorld(bone, setFromAxisAngle(leaned, point, closed[finger] * share));
  }

  /** A length of the body's frame (`from` m) in the world, for the hand of `side`. */
  private along({ x: out, y: up, z: ahead }: THREE.Vector3, side: Side, into: THREE.Vector3) {
    // facing +z with +y up, the left hand is on +x
    return into.set(side === 'L' ? out : -out, up, ahead).applyQuaternion(stood);
  }

  /** The arm on its way to what the gesture of the moment wants of it. */
  private glide(arm: Arm, role: Role, ease: number) {
    const gestures = role === 'talk' ? this.habit.says : this.habit.waits;
    arm.hold = this.gesture?.[arm.side] ?? gestures?.[Math.floor(this.time / GESTURE) % gestures.length][arm.side] ?? arm.own;
    const { hold } = arm;
    arm.at.lerp(point.set(...hold.at), ease);
    arm.fingers.lerp(point.set(...hold.fingers), ease);
    arm.elbow.lerp(point.set(...hold.elbow), ease);
    if (hold.palm) arm.palm.lerp(point.set(...hold.palm), ease);
    for (let finger = 0; finger < 4; finger++) arm.closed[finger] += (closedBy(hold, finger) - arm.closed[finger]) * ease;
    const { draws } = hold;
    if (draws && (role === 'talk' || draws.always)) point.set(...draws.by).multiplyScalar(drawing(this.time + (draws.against && arm.side === 'L' ? 0.5 / draws.rate : 0), draws.rate));
    else point.set(0, 0, 0);
    // the stroke itself goes at its own pace: only what is left of the last one fades
    arm.drawn.lerp(point, Math.min(1, ease * 3));
  }

  /** Lays the hands `dt` s later, their person doing `role`. */
  lay(role: Role, dt: number) {
    this.time += dt;
    this.figure.getWorldQuaternion(stood);
    const size = this.figure.scale.x;
    for (const arm of this.arms) {
      const ease = 1 - exp(-EASE * dt);
      this.glide(arm, role, ease);
      const { hold, reach, side } = arm;
      arm.share += ((role === 'talk' ? hold.talking : 1) - arm.share) * ease;
      this.along(tip.addVectors(arm.at, arm.drawn), side, point);
      if (hold.rubs) {
        const { angle, width } = rubbing(this.time, hold.rubs.rate);
        point.add(this.along(tip.set(cos(angle) * hold.rubs.round * width, sin(angle) * hold.rubs.round * width, 0), side, way));
      }
      point.multiplyScalar(size).add(this.pelvis.getWorldPosition(tip));
      reach.lay(point, arm.share, this.along(arm.elbow, side, elbow));
      const fingers = reach.hand?.getObjectByName(`Bip01_${side}_${FINGERS}`);
      if (!fingers) continue;
      // the hand turned on the wrist to where the fingers point
      reach.hand.getWorldPosition(palm);
      way.subVectors(fingers.getWorldPosition(tip), palm).normalize();
      turned.setFromUnitVectors(way, this.along(arm.fingers, side, point).normalize());
      turnInWorld(reach.hand, slerp(leaned.identity(), turned, arm.share));
      this.grasp(arm);
    }
    this.carry(size);
  }

  /** The fingers closed round the thing held, joint by joint from the knuckles out until each touches it, the thumb from the other side. */
  private close({ joints, share }: Arm, round: number) {
    const size = this.figure.scale.x;
    axis.copy(UP).applyQuaternion(this.held!.quaternion);
    centre.copy(this.held!.position);
    this.held!.updateMatrixWorld();
    // the way the fingers go round: from where they point towards where the palm faces
    const goes = Math.sign(across.crossVectors(way, faces).dot(axis)) || 1;
    joints.forEach(({ bone, finger }, k) => {
      // a limb's way is its child's; the last one goes on as the one before it
      const child = joints[k + 1]?.finger === finger ? joints[k + 1].bone : null;
      along.copy(child ? child.position : bone.position).normalize();
      bone.updateWorldMatrix(true, false);
      along.transformDirection(bone.matrixWorld);
      along.addScaledVector(axis, -along.dot(axis));
      point.subVectors(centre, bone0.setFromMatrixPosition(bone.matrixWorld));
      point.addScaledVector(axis, -point.dot(axis));
      if (along.lengthSq() < 1e-6) return;
      const to = goes * atan2(across.crossVectors(along, point).dot(axis), along.dot(point));
      const closes = finger === THUMB ? opposing : touching;
      turnInWorld(bone, setFromAxisAngle(leaned, axis, goes * closes(to, (round + PAD) * size, point.length()) * share));
    });
  }

  /** What is held goes with its hand, upright as its person holds it. */
  private carry(size: number) {
    const { thing } = this.habit;
    const arm = thing && this.arms.find(({ side }) => side === thing.side);
    const fingers = arm?.reach.hand?.getObjectByName(`Bip01_${arm.side}_${FINGERS}`);
    if (!thing || !arm || !fingers || !this.held) return;
    arm.reach.hand.getWorldPosition(palm);
    fingers.getWorldPosition(tip);
    this.facing(arm);
    arm.reach.hand.getWorldPosition(palm);
    this.held.quaternion.copy(stood).multiply(setFromAxisAngle(leaned, ACROSS, -thing.lean)).multiply(setFromAxisAngle(leaned, UP, thing.turned ?? 0));
    // at the knuckles, where the fingers close
    this.held.position.lerpVectors(palm, tip, 0.85).addScaledVector(faces, (thing.round ? thing.round + PALM : (thing.off ?? 0)) * size);
    this.held.position.addScaledVector(point.copy(UP).applyQuaternion(this.held.quaternion), -thing.under * size);
  }
}
