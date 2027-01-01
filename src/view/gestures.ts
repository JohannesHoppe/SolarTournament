import * as THREE from 'three';
import { acos, atan2, cos, exp, sin } from '../detmath';
import { setFromAxisAngle } from '../detthree';
import type { Cast } from '../music/lines';
import { turnInWorld } from './reach';

/**
 * How the people in a scene in person move (see view/stage): each stands, listens and talks in a
 * motion of Rocketbox's, the motions every figure shares (`public/assets/people/moves.glb`, by
 * tools/people/rocketbox.py); whoever speaks talks with their hands, the others listen to them,
 * and nobody stands still when no one speaks. The jaw moves with the speech and the eyes blink,
 * which no motion does.
 */

/** What a person is doing in a scene: standing about, listening to someone, or talking. */
export type Role = 'idle' | 'listen' | 'talk';

/** The motions a person stands, listens and talks in, as Rocketbox names them (a woman's f_, a man's m_). */
export type Motions = Readonly<Record<Role, string>>;

/** Each person met in the flesh: how they stand, listen and talk (Rask genial, Crisp excited, the President cool, Quill self-assured, Spare sad). */
export const MOTIONS: Readonly<Partial<Record<Cast, Motions>>> = {
  rask: { idle: 'm_idle_neutral_02', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_relaxed_01' },
  pim: { idle: 'f_idle_waiting_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_excited_01' },
  hedda: { idle: 'f_idle_neutral_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_cool' },
  quill: { idle: 'f_idle_neutral_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_self-assured_01' },
  spare: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_sad_01' },
  crisp: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_excited_01' },
  president: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_moderate_01' },
  double: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_sad_01' },
  velvet: { idle: 'f_idle_neutral_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_relaxed_01' },
  fresh: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_sad_01' },
  abel: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_sad_01' },
  navy: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_relaxed_01' },
  vey: { idle: 'm_idle_neutral_01', listen: 'm_gestic_listen_neutral_01', talk: 'm_gestic_talk_relaxed_01' },
  tanker: { idle: 'm_idle_neutral_01', listen: 'm_idle_neutral_01', talk: 'm_idle_neutral_01' },
  walt: { idle: 'm_idle_neutral_02', listen: 'm_idle_neutral_02', talk: 'm_idle_neutral_02' },
  ada: { idle: 'f_idle_neutral_01', listen: 'f_idle_neutral_01', talk: 'f_idle_neutral_01' },
  keeper: { idle: 'm_idle_neutral_02', listen: 'm_idle_neutral_02', talk: 'm_idle_neutral_02' },
  relief: { idle: 'm_idle_neutral_01', listen: 'm_idle_neutral_01', talk: 'm_idle_neutral_01' },
  bandit: { idle: 'm_idle_neutral_01', listen: 'm_idle_neutral_01', talk: 'm_idle_neutral_01' },
  osk: { idle: 'm_idle_neutral_02', listen: 'm_idle_neutral_02', talk: 'm_idle_neutral_02' },
  satin: { idle: 'f_idle_neutral_02', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_cool' },
  yelka: { idle: 'f_idle_neutral_01', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_relaxed_01' },
  kesh: { idle: 'f_idle_neutral_02', listen: 'f_gestic_listen_neutral_01', talk: 'f_gestic_talk_relaxed_01' },
};

/** How a man sits at a table: his hands on it, listening leaned back, talking with a shrug. */
export const SEATED: Motions = { idle: 'm_sit_table_idle_neutral_02', listen: 'm_sit_table_idle_relaxed_01', talk: 'm_sit_table_gestic_shrug_01' };

/** Sunk back in a chair, whoever speaks: the settlers in their folding chairs. */
const SUNK: Motions = { idle: 'm_sit_chair_idle_relaxed_01', listen: 'm_sit_chair_idle_relaxed_01', talk: 'm_sit_chair_idle_relaxed_01' };
/** Who sits in a way of their own: Rask sunk back in his armchair, his legs stretched out and crossed, sitting up only to talk. */
export const SEATED_AS: Readonly<Partial<Record<Cast, Motions>>> = { rask: { idle: 'm_sit_chair_idle_relaxed_01', listen: 'm_sit_chair_idle_relaxed_01', talk: 'm_sit_table_gestic_shrug_01' }, walt: SUNK, ada: SUNK };

/** How far the seat lies under the hip's bone of who sits on it (m), as tools/people/rocketbox.py poses the silent ones. */
const HIP_OVER_SEAT = 0.1;

/** How far a figure that stands on its origin has to come down to sit on it (m): the motions turn its joints alone, its hip stays at a standing height. */
export const seatDrop = (figure: THREE.Object3D) => (figure.getObjectByName('Bip01')?.position.y ?? HIP_OVER_SEAT) - HIP_OVER_SEAT;

/** What a person in the room does while `talking` speaks (one of the people, or nobody). */
export function roleOf(who: Cast, talking: Cast | null): Role {
  if (talking === who) return 'talk';
  return talking ? 'listen' : 'idle';
}

const bow = new THREE.Quaternion();
const turned = new THREE.Quaternion();
const across = new THREE.Vector3();

/**
 * A motion as a stooped figure makes it: each bone its file names (`stoop`, degrees about the axis
 * across the body, forward positive; written by tools/people/rocketbox.py) turned that much further
 * in its parent's frame, the back bowed, the head lifted again, the arms hanging down. `figure`
 * stands at rest, facing +z, its matrices up to date; a figure without a stoop takes the motion as it is.
 */
export function stooped(clip: THREE.AnimationClip, figure: THREE.Object3D): THREE.AnimationClip {
  let written: string | undefined;
  figure.traverse((part) => (written ??= part.userData.stoop as string | undefined));
  if (!written) return clip;
  const angles = JSON.parse(written) as Record<string, number>;
  const tracks = clip.tracks.map((track) => {
    const name = track.name.slice(0, track.name.lastIndexOf('.'));
    const parent = angles[name] ? figure.getObjectByName(name)?.parent : null;
    if (!parent) return track;
    parent.getWorldQuaternion(turned);
    across.set(1, 0, 0).applyQuaternion(turned.invert());
    setFromAxisAngle(bow, across, (angles[name] * Math.PI) / 180);
    const bent = track.clone();
    for (let i = 0; i < bent.values.length; i += 4) turned.fromArray(bent.values, i).premultiply(bow).toArray(bent.values, i);
    return bent;
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** How long one motion eases into the next (s). */
export const BLEND = 0.6;

/** How far the jaw drops on an open syllable (rad, about 9°), and how fast it follows (per second). */
export const JAW_OPEN = 0.16;
const JAW_RATE = 16;
/** A syllable's length (s): from a quick one to a drawn-out one. */
const SYLLABLE = [0.08, 0.24] as const;

/** A speaking mouth: syllables of random length and openness, now and then a closed pause, eased; shut when silent. */
export class Mouth {
  private open = 0;
  private target = 0;
  private left = 0;

  /** The jaw's opening after `dt` s (0 shut, 1 wide), while the person speaks or not. */
  step(dt: number, speaking: boolean, random: () => number): number {
    this.left -= dt;
    if (!speaking) this.target = 0;
    else if (this.left <= 0) {
      this.left = SYLLABLE[0] + (SYLLABLE[1] - SYLLABLE[0]) * random();
      // one syllable in six a closed consonant
      this.target = random() < 1 / 6 ? 0 : 0.25 + 0.75 * random();
    }
    this.open += (this.target - this.open) * Math.min(1, dt * JAW_RATE);
    return this.open;
  }
}

/** How far the upper lids turn down to close (rad, about 23°). */
export const LID_CLOSE = 0.4;
/** The time between blinks (s), and a blink's length (s). */
const BLINK_GAP = [2, 6] as const;
const BLINK_LENGTH = 0.16;

/** Eyes that blink every few seconds, each blink closing and opening again over a sixth of a second. */
export class Blink {
  private next: number;
  private at = 0;

  constructor(random: () => number) {
    this.next = BLINK_GAP[0] + (BLINK_GAP[1] - BLINK_GAP[0]) * random();
  }

  /** How far the lids are closed after `dt` s (0 open, 1 shut). */
  step(dt: number, random: () => number): number {
    this.at += dt;
    if (this.at < this.next) return 0;
    const into = this.at - this.next;
    if (into >= BLINK_LENGTH) {
      this.at = 0;
      this.next = BLINK_GAP[0] + (BLINK_GAP[1] - BLINK_GAP[0]) * random();
      return 0;
    }
    return 1 - Math.abs(2 * into / BLINK_LENGTH - 1);
  }
}

/** How far neck and head together turn from where the motion holds them (rad), how much of the way they go (nobody stares), and how fast they come round (per second). */
const REGARD_LIMIT = 1.35;
const REGARD_SHARE = 0.95;
const REGARD_RATE = 3;
/** Whoever stands this far round from where the body faces (rad) is let go of, over the span between the two. */
const REGARD_ROUND = [1.3, 1.9] as const;
/** How fast a head follows a gaze that goes to somebody else (per second): a spring without a swing past, most of the turn in some 0.4 s, setting out and arriving softly. */
const FOLLOW = 9;

const [forward, toward, about] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const seen = new THREE.Vector3();
const [held, inverse, turning] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

/**
 * A person looks at whom it is with: over its motion, which knows nothing of the room, the neck
 * takes half of the turn towards their eyes and the head the rest. Built from the figure at rest,
 * facing +z, its matrices up to date.
 */
export class Regard {
  private readonly bones: { bone: THREE.Object3D; ahead: THREE.Vector3; own: THREE.Quaternion }[] = [];
  private weight = 0;
  /** Where the head looks: round (rad, 0 along +z) and up (rad), how fast each changes (rad/s); null until it first looked. */
  private look: { round: number; up: number; turning: number; rising: number } | null = null;

  constructor(private readonly figure: THREE.Object3D) {
    for (const name of ['Bip01_Neck', 'Bip01_Head']) {
      const bone = figure.getObjectByName(name);
      if (!bone) continue;
      this.bones.push({ bone, ahead: new THREE.Vector3(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(inverse).invert()), own: bone.quaternion.clone() });
    }
  }

  /** The bones as the motion left them, before it moves them on (it writes only what changed). */
  release() {
    for (const { bone, own } of this.bones) bone.quaternion.copy(own);
  }

  /** The point the head looks at `dt` (s) later on its way to `eyes` (world), seen from the head's bone: it comes round, it never jumps. */
  private follow(head: THREE.Object3D, eyes: THREE.Vector3, dt: number): THREE.Vector3 {
    const from = head.getWorldPosition(toward);
    const [x, y, z] = [eyes.x - from.x, eyes.y - from.y, eyes.z - from.z];
    const flat = Math.sqrt(x * x + z * z), far = Math.sqrt(flat * flat + y * y);
    const round = atan2(x, z), up = atan2(y, flat);
    this.look ??= { round, up, turning: 0, rising: 0 };
    const look = this.look, fade = exp(-FOLLOW * dt);
    // the shorter way round
    const turn = look.round - round, off = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    const push = (look.turning + FOLLOW * off) * dt, lift = (look.rising + FOLLOW * (look.up - up)) * dt;
    look.round = round + (off + push) * fade;
    look.turning = (look.turning - FOLLOW * push) * fade;
    look.up = up + (look.up - up + lift) * fade;
    look.rising = (look.rising - FOLLOW * lift) * fade;
    return seen.set(sin(look.round) * cos(look.up), sin(look.up), cos(look.round) * cos(look.up)).multiplyScalar(far).add(from);
  }

  /** Turns the neck and the head towards `goal` (world) by `dt` (s) later, over the motion's pose. */
  meet(goal: THREE.Vector3, dt: number) {
    for (const { bone, own } of this.bones) own.copy(bone.quaternion);
    const last = this.bones.at(-1);
    if (!last) return;
    const eyes = this.follow(last.bone, goal, dt);
    last.bone.getWorldPosition(toward).sub(eyes).negate().setY(0).normalize();
    forward.set(0, 0, 1).applyQuaternion(this.figure.getWorldQuaternion(held)).setY(0).normalize();
    const round = acos(Math.min(1, Math.max(-1, forward.dot(toward))));
    const wanted = 1 - Math.min(1, Math.max(0, (round - REGARD_ROUND[0]) / (REGARD_ROUND[1] - REGARD_ROUND[0])));
    this.weight += (wanted - this.weight) * (1 - exp(-REGARD_RATE * dt));
    let left = REGARD_LIMIT;
    this.bones.forEach(({ bone, ahead }, k) => {
      bone.getWorldQuaternion(held);
      forward.copy(ahead).applyQuaternion(held);
      bone.getWorldPosition(toward).sub(eyes).negate().normalize();
      const off = acos(Math.min(1, Math.max(-1, forward.dot(toward))));
      if (off < 1e-4) return;
      // the neck half the way, the head what is left of it
      const angle = Math.min(left, off * (k < this.bones.length - 1 ? 0.5 : 1)) * REGARD_SHARE * this.weight;
      left -= angle;
      setFromAxisAngle(turning, about.crossVectors(forward, toward).normalize(), angle);
      turnInWorld(bone, turning);
    });
  }

  /** The head turned a little further, over where it looks: to its left, down, and over to its right shoulder (rad). */
  stir({ yaw, pitch, roll }: Stirring) {
    const head = this.bones.at(-1)?.bone;
    if (!head) return;
    this.figure.getWorldQuaternion(held);
    for (const [axis, angle] of [[AHEAD, roll], [ACROSS, pitch], [UP, yaw]] as const) turnInWorld(head, setFromAxisAngle(turning, about.copy(axis).applyQuaternion(held), angle));
  }
}

const [ACROSS, UP, AHEAD] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

/** How a head is turned out of its gaze (rad; see Regard.stir). */
export interface Stirring { yaw: number; pitch: number; roll: number }

/** How far a head drifts to either side, up and down and over to a shoulder (rad): some 3° at rest. */
const DRIFT = { yaw: 0.05, pitch: 0.03, roll: 0.04 } as const;
/** How much livelier it is while its owner talks. */
const TALKING = 1.6;
/** A nod: how deep (rad), how long (s), and the time from one to the next (s), of whoever talks and whoever listens. */
const NOD = { deep: [0.05, 0.11], long: 0.5, talk: [0.8, 2.4], listen: [3, 8] } as const;

/**
 * A living head is never still: it drifts slowly round where it looks, leans over a little, nods
 * with its own words and now and then at another's. Small and slow, so nobody bobs; it is also
 * what makes loose hair swing (see view/locks).
 */
export class Stir {
  private time: number;
  private lively = 1;
  private nod = Infinity;
  private deep = 0;
  private next = 1;
  private readonly out: Stirring = { yaw: 0, pitch: 0, roll: 0 };

  constructor(private readonly dice: () => number) {
    this.time = dice() * 100;
  }

  /** How the head is turned out of its gaze `dt` (s) later, its owner doing `role`. */
  step(dt: number, role: Role): Stirring {
    this.time += dt;
    this.lively += ((role === 'talk' ? TALKING : 1) - this.lively) * (1 - exp(-2 * dt));
    this.nod += dt;
    this.next -= dt;
    if (role === 'idle') this.next = Math.max(this.next, NOD.talk[0]);
    else if (this.next <= 0) {
      const between = NOD[role];
      this.next = NOD.long + between[0] + (between[1] - between[0]) * this.dice();
      this.deep = NOD.deep[0] + (NOD.deep[1] - NOD.deep[0]) * this.dice();
      this.nod = 0;
    }
    // down and up again, leaving and coming back without a jerk
    const down = this.nod < NOD.long ? sin(this.nod / NOD.long * Math.PI) : 0;
    const wave = (slow: number, quick: number) => (sin(this.time * slow) * 2 + sin(this.time * quick + slow * 9)) / 3;
    this.out.yaw = DRIFT.yaw * this.lively * wave(0.61, 1.37);
    this.out.pitch = DRIFT.pitch * this.lively * wave(0.83, 1.71) + this.deep * down * down;
    this.out.roll = DRIFT.roll * this.lively * wave(0.47, 1.13);
    return this.out;
  }
}
