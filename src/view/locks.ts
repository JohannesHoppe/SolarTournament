import * as THREE from 'three';
import { cos, sin } from '../detmath';

/**
 * Loose hair (looks only): a head of hair set on a figure by tools/people/wig.py hangs on chains of
 * bones round the skull, a ponytail on one of its own (`Bip01 Hair<chain><joint>`, the joints from
 * the root down). Each joint is a small weight on a spring: when the head turns, nods or is carried
 * along, the hair stays behind, swings past and comes to rest, the ends last; when the head tilts,
 * it falls the way things fall. It never swings into the head, and never grows longer.
 */

/** How stiffly a joint is held to the hair's own shape (1/s²), from the root down: the ends swing about once a second. */
const STIFF = [130, 70, 42, 32] as const;
/** How fast a swing dies (1/s): after two or three. */
const DYING = 4.5;
/** What draws a lock down as the head tilts (units/s², 1 unit = 5 cm): a little over half of Earth's pull, hair is light and the air holds it. */
const FALL = 110;
/** How far a lock comes nearer to the head than it hangs (share of its length down to there). */
const INWARD = 0.04;
/** How far it swings out of its place (share of its length down to there). */
const FARTHEST = 0.5;
/** How far a lock bends at its root and at each joint after it (rad): hair swings in a long curve, it never folds. */
const BEND = [0.6, 0.32] as const;
/** The longest step of a swing (s), and the longest frame it follows. */
const STEP = 1 / 60;
const LONGEST = 1 / 20;
/** A head this far from where it was a frame ago (units) was put there, by a cut or a new shot. */
const PUT = 6;

const DOWN = new THREE.Vector3(0, -1, 0);
const [headNow, was, bent, parent] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const [place, off, inward, before, after, sag, along, shaped, aside] = Array.from({ length: 9 }, () => new THREE.Vector3());
const inverse = new THREE.Matrix4();

interface Joint {
  bone: THREE.Object3D | null;
  /** Where it lies on the head at rest and which way its bone stands there, both in the head's frame. */
  rest: THREE.Vector3;
  stands: THREE.Quaternion;
  /** The skull's axis at its height, in the head's frame. */
  axis: THREE.Vector3;
  /** Where the hair's shape would have it now, where it is, and how fast it moves (world). */
  goal: THREE.Vector3;
  at: THREE.Vector3;
  speed: THREE.Vector3;
}

export class Locks {
  private head: THREE.Object3D | undefined;
  private readonly chains: Joint[][] = [];
  private readonly lastHead = new THREE.Vector3();
  /** Which way down lies at rest, in the head's frame. */
  private readonly down = new THREE.Vector3();
  private met = false;

  constructor(figure: THREE.Object3D) {
    figure.updateWorldMatrix(true, true);
    const chains = new Map<string, THREE.Object3D[]>();
    figure.traverse((bone) => {
      const [, chain, joint] = /^Bip01_Hair(\d+)([a-d])$/.exec(bone.name) ?? [];
      if (joint) chains.set(chain, [...(chains.get(chain) ?? []), bone].sort((a, b) => (a.name < b.name ? -1 : 1)));
    });
    for (const bones of chains.values()) {
      this.head ??= bones[0].parent ?? undefined;
      if (!this.head || bones.length < 2) continue;
      inverse.copy(this.head.matrixWorld).invert();
      this.head.getWorldQuaternion(headNow).invert();
      const rests = bones.map((bone) => bone.getWorldPosition(new THREE.Vector3()));
      // the last bone's end lies as far on as it is long, which the file does not say
      rests.push(rests.at(-1)!.clone().multiplyScalar(2).sub(rests.at(-2)!));
      const middle = this.head.getWorldPosition(new THREE.Vector3());
      this.chains.push(rests.map((rest, k) => ({
        bone: bones[k] ?? null,
        axis: new THREE.Vector3(middle.x, rest.y, middle.z).applyMatrix4(inverse),
        rest: rest.applyMatrix4(inverse),
        stands: bones[k] ? bones[k].getWorldQuaternion(new THREE.Quaternion()).premultiply(headNow) : new THREE.Quaternion(),
        goal: new THREE.Vector3(),
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
      })));
      this.down.copy(DOWN).applyQuaternion(headNow);
    }
  }

  /** The hair `dt` seconds later, the head posed. */
  swing(dt: number) {
    if (!this.head || !this.chains.length || dt <= 0) return;
    this.head.updateWorldMatrix(true, false);
    this.head.getWorldQuaternion(headNow);
    this.head.getWorldPosition(place);
    const put = !this.met || place.distanceTo(this.lastHead) > PUT;
    this.met = true;
    this.lastHead.copy(place);
    // how the hair's own weight draws it out of its shape as the head tilts
    sag.copy(this.down).applyQuaternion(headNow).negate().add(DOWN).multiplyScalar(FALL);
    const time = Math.min(dt, LONGEST);
    const steps = Math.ceil(time / STEP);
    for (const chain of this.chains) {
      for (const joint of chain) {
        joint.goal.copy(joint.rest).applyMatrix4(this.head.matrixWorld);
        if (!put) continue;
        joint.at.copy(joint.goal);
        joint.speed.set(0, 0, 0);
      }
      for (let s = 0; s < steps; s++) this.move(chain, time / steps);
      this.pose(chain);
    }
  }

  private move(chain: Joint[], time: number) {
    chain[0].at.copy(chain[0].goal);
    // how far the stretch above is turned out of the hair's shape
    bent.identity();
    let long = 0;
    for (let k = 1; k < chain.length; k++) {
      const [joint, above] = [chain[k], chain[k - 1]];
      const length = joint.goal.distanceTo(above.goal);
      long += length;
      before.copy(joint.at);
      off.copy(joint.at).sub(joint.goal);
      joint.speed.addScaledVector(off, -STIFF[Math.min(k, STIFF.length) - 1] * time).addScaledVector(sag, time).multiplyScalar(1 / (1 + DYING * time));
      off.addScaledVector(joint.speed, time).clampLength(0, FARTHEST * long);
      // never into the head
      inward.copy(joint.axis).applyMatrix4(this.head!.matrixWorld).sub(joint.goal).normalize();
      const into = off.dot(inward) - INWARD * long;
      if (into > 0) off.addScaledVector(inward, -into);
      // and never longer than it is
      along.copy(joint.goal).add(off).sub(above.at).normalize();
      // in one curve with the stretch above
      after.copy(joint.goal).sub(above.goal).normalize();
      shaped.copy(after).applyQuaternion(bent);
      const most = BEND[Math.min(k, BEND.length) - 1];
      if (along.dot(shaped) < cos(most)) {
        aside.copy(along).addScaledVector(shaped, -along.dot(shaped)).normalize();
        along.copy(shaped).multiplyScalar(cos(most)).addScaledVector(aside, sin(most));
      }
      bent.setFromUnitVectors(after, along);
      joint.at.copy(above.at).addScaledVector(along, length);
      joint.speed.copy(joint.at).sub(before).divideScalar(time);
    }
  }

  /** Each bone turned from where the hair's shape has it to where the next joint is. */
  private pose(chain: Joint[]) {
    parent.copy(headNow);
    for (let k = 0; k < chain.length - 1; k++) {
      const { bone, stands, goal, at } = chain[k];
      before.copy(chain[k + 1].goal).sub(goal).normalize();
      after.copy(chain[k + 1].at).sub(at).normalize();
      was.copy(headNow).multiply(stands).premultiply(bent.setFromUnitVectors(before, after));
      bone!.quaternion.copy(parent).invert().multiply(was);
      parent.copy(was);
    }
  }
}
