import * as THREE from 'three';
import { acos } from '../detmath';
import { setFromAxisAngle, slerp } from '../detthree';
import { type Side, turnInWorld } from './reach';

/**
 * A hand that holds something a film gives it (see view/stage, Act): the hand turned on its wrist
 * to where its fingers shall point and its palm face, the fingers bent, and the thumb brought to
 * them, so that what it holds sits between its pads (`pinch`: a key, a pen; `sheet`: a card or a page, all four fingers flat behind it) or in its fist
 * (`fist`: a handle, the shaft of a boot). Where that is, `gripOf` says; whatever is held stands
 * there and nowhere else, or it floats beside the fingers. Looks only.
 */
export interface Holding {
  how: 'pinch' | 'sheet' | 'fist' | 'open';
  /** Where the fingers point and where the palm faces (directions in the world); left out, as the arm brings them. */
  points?: THREE.Vector3;
  palm?: THREE.Vector3;
  /** How thick what is held is (units). */
  thick?: number;
  /** Where the hand has to hold it (world): the wrist goes wherever that takes it, as far as the arm reaches. */
  at?: THREE.Vector3;
}

/** How far each joint of each finger bends (rad), from the knuckle out, the forefinger first. */
const BENDS = {
  pinch: [[0.5, 0.75, 0.3], [0.62, 0.8, 0.35], [0.8, 0.9, 0.45], [0.9, 0.95, 0.5]],
  sheet: [[0.12, 0.02, 0], [0.12, 0.02, 0], [0.12, 0.02, 0], [0.12, 0.02, 0]],
  fist: [[1.05, 1.25, 0.7], [1.15, 1.3, 0.75], [1.2, 1.3, 0.8], [1.2, 1.3, 0.8]],
  open: [[0.08, 0.1, 0.05], [0.08, 0.1, 0.05], [0.1, 0.12, 0.06], [0.12, 0.14, 0.08]],
} as const;
const JOINTS = ['', '1', '2'] as const;
/** From the middle of a finger's pad to its skin, a glove's on it (units, 1.5 cm). */
const FLESH = 0.3;
/** Where a finger ends, in shares of its last limb but one from its last joint (its pad: 0.8). */
const FINGERTIP = 1.25;
/** The farthest a joint of the thumb turns from where the motion has it (rad). */
const THUMB_TURNS = 0.95;
/** Before a sheet it comes farther round, the fingers being straight (rad). */
const SHEET_THUMB = 1.3;
const [tip, end, base, way, across, palm, want, goal] = Array.from({ length: 8 }, () => new THREE.Vector3());
const [turned, rest] = [new THREE.Quaternion(), new THREE.Quaternion()];

/** Where a hand's fingers point, and where its palm faces, square to them and to the row of its knuckles (world). */
export function handWays(figure: THREE.Object3D, side: Side, pointing: THREE.Vector3, facing: THREE.Vector3): boolean {
  const [hand, first, middle, last] = ['Hand', 'Finger1', 'Finger2', 'Finger4'].map((name) => figure.getObjectByName(`Bip01_${side}_${name}`));
  if (!hand || !first || !middle || !last) return false;
  across.subVectors(last.getWorldPosition(tip), first.getWorldPosition(end)).normalize();
  pointing.subVectors(middle.getWorldPosition(tip), hand.getWorldPosition(end)).normalize();
  if (side === 'L') facing.crossVectors(across, pointing).normalize();
  else facing.crossVectors(pointing, across).normalize();
  return true;
}

/** Where a finger's pad is (world): the end of its last limb, which has no bone of its own and is most of the one before it long. */
function pad(joints: readonly THREE.Object3D[], out: THREE.Vector3, reach = 0.8): THREE.Vector3 {
  const last = joints[joints.length - 1];
  return last.localToWorld(out.copy(last.position).multiplyScalar(reach));
}

export class Grip {
  private readonly fingers: THREE.Object3D[][];
  private readonly thumb: THREE.Object3D[];
  private readonly own: { bone: THREE.Object3D; as: THREE.Quaternion }[];

  constructor(
    private readonly figure: THREE.Object3D,
    private readonly side: Side,
  ) {
    const joints = (finger: number) => JOINTS.map((joint) => figure.getObjectByName(`Bip01_${side}_Finger${finger}${joint}`)).filter((bone): bone is THREE.Object3D => !!bone);
    this.thumb = joints(0);
    this.fingers = [1, 2, 3, 4].map(joints);
    this.own = [...this.thumb, ...this.fingers.flat()].map((bone) => ({ bone, as: bone.quaternion.clone() }));
  }

  /** The fingers as the motion left them, before it moves them on. */
  release() {
    for (const { bone, as } of this.own) bone.quaternion.copy(as);
  }

  /** Closes the hand, `share` of the way (1 all of it), and notes where it holds what it holds. */
  close(hand: THREE.Object3D, { how, points, palm: faces, thick = 0 }: Holding, share: number) {
    for (const { bone, as } of this.own) as.copy(bone.quaternion);
    hand.updateWorldMatrix(true, true);
    const at = ((hand.userData.grip as THREE.Vector3 | undefined) ?? (hand.userData.grip = new THREE.Vector3())) as THREE.Vector3;
    if (this.thumb.length < 3 || this.fingers.some((finger) => finger.length < 3) || !handWays(this.figure, this.side, way, palm)) {
      hand.getWorldPosition(at);
      return;
    }
    if (points) turnInWorld(hand, slerp(rest.identity(), turned.setFromUnitVectors(way, want.copy(points).normalize()), share));
    if (faces) {
      handWays(this.figure, this.side, way, palm);
      // both square to the fingers, so the turn between them is a roll of the wrist
      want.copy(faces).addScaledVector(way, -faces.dot(way)).normalize();
      turnInWorld(hand, slerp(rest.identity(), turned.setFromUnitVectors(palm, want), share));
    }
    handWays(this.figure, this.side, way, palm);
    // the axis the fingers bend about, from where they point towards where the palm faces
    const bend = across.crossVectors(way, palm).normalize().clone();
    this.fingers.forEach((finger, f) => finger.forEach((bone, j) => turnInWorld(bone, setFromAxisAngle(turned, bend, BENDS[how][f][j] * share))));
    if (how === 'open') {
      this.fingers[1][0].getWorldPosition(at).addScaledVector(palm, thick / 2);
      return;
    }
    if (how === 'fist') {
      // the middle of the hollow the fingers go round
      this.fingers[1][0].getWorldPosition(at).lerp(this.fingers[1][2].getWorldPosition(tip), 0.5).lerp(hand.getWorldPosition(end), 0.12);
      this.fingers[0][1].getWorldPosition(goal);
    } else pad(this.fingers[0], goal);
    if (how === 'sheet') {
      // the sheet lies on the finger that reaches farthest towards it, so none comes through it, and the thumb on its other side
      const deepest = Math.max(...this.fingers.map((finger) => pad(finger, tip, FINGERTIP).sub(goal).dot(palm)));
      at.copy(goal).addScaledVector(palm, deepest + FLESH + thick / 2);
      // a thumb is short: it comes to the sheet over the forefinger's middle joint, not over its tip
      this.fingers[0][1].getWorldPosition(tip);
      at.addScaledVector(way, tip.sub(at).dot(way));
      this.oppose(goal.copy(at).addScaledVector(palm, FLESH + thick / 2), 0.02, share, SHEET_THUMB);
      return;
    }
    this.oppose(goal, thick, share);
    if (how !== 'fist') at.copy(goal).lerp(pad(this.thumb, tip), 0.5);
  }

  /** The thumb bent joint by joint until its pad is at `to`, `thick` short of it. */
  private oppose(to: THREE.Vector3, thick: number, share: number, turns = THUMB_TURNS) {
    for (let round = 0; round < 6; round++) {
      for (let j = this.thumb.length - 1; j >= 0; j--) {
        const bone = this.thumb[j];
        pad(this.thumb, tip);
        want.subVectors(tip, to);
        if (want.length() <= thick) return;
        want.setLength(thick).add(to);
        bone.getWorldPosition(base);
        turnInWorld(bone, slerp(rest.identity(), turned.setFromUnitVectors(tip.sub(base).normalize(), want.sub(base).normalize()), share));
        // no joint past what a thumb does
        const as = this.own[j].as;
        const far = 2 * acos(Math.min(1, Math.abs(bone.quaternion.dot(as))));
        if (far <= turns) continue;
        slerp(rest.copy(as), bone.quaternion, turns / far);
        bone.quaternion.copy(rest);
        bone.updateWorldMatrix(false, true);
      }
    }
  }
}

/** Where a hand holds what it holds (world), as its film closed it; its wrist where nothing did. */
export function gripOf(hand: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  const at = hand.userData.grip as THREE.Vector3 | undefined;
  return at ? out.copy(at) : hand.getWorldPosition(out);
}
