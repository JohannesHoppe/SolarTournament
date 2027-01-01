import * as THREE from 'three';

const [parent, turn] = [new THREE.Quaternion(), new THREE.Quaternion()];
const [shoulder, elbow, hand, along, pole, bent] = Array.from({ length: 6 }, () => new THREE.Vector3());
const [was, now, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
/** How far out from the body an elbow points at least (share of its direction): a forearm goes round a chest, never through it. */
const ELBOW_OUT = 0.65;

/** Turns a bone by `turned`, a turn in the world, whatever its parents do; its matrices up to date after it. */
export function turnInWorld(bone: THREE.Object3D, turned: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(parent);
  bone.quaternion.premultiply(parent).premultiply(turned).premultiply(parent.invert());
  bone.updateWorldMatrix(false, true);
}

/** The side of the body an arm hangs at, as the figures' bones are named. */
export type Side = 'L' | 'R';

/**
 * A hand laid where the scene wants it (a torch at a seam, a hand on a rail or on the hip) over
 * whatever motion runs: the upper arm and the forearm turned so the wrist lies at the point, the
 * elbow bending the way the motion bends it, but never in through the chest; a point out of reach is reached for with a
 * stretched arm.
 */
export class Reach {
  private readonly arm: THREE.Object3D[];
  private readonly own: THREE.Quaternion[];
  private readonly other?: THREE.Object3D;

  constructor(figure: THREE.Object3D, side: Side) {
    this.arm = ['UpperArm', 'Forearm', 'Hand'].map((part) => figure.getObjectByName(`Bip01_${side}_${part}`)).filter((bone): bone is THREE.Object3D => !!bone);
    this.other = figure.getObjectByName(`Bip01_${side === 'L' ? 'R' : 'L'}_UpperArm`);
    this.own = this.arm.map((bone) => bone.quaternion.clone());
  }

  /** The hand's own bone. */
  get hand(): THREE.Object3D {
    return this.arm[2];
  }

  /** The bones as the motion left them, before it moves them on (it writes only what changed). */
  release() {
    this.arm.forEach((bone, k) => bone.quaternion.copy(this.own[k]));
  }

  /** Lays the wrist at `point` (world), `share` of the way from where the motion holds it (1 all of it), the elbow turned towards `elbowTo` (a direction in the world) by as much, where one is given. */
  lay(point: THREE.Vector3, share = 1, elbowTo?: THREE.Vector3) {
    this.arm.forEach((bone, k) => this.own[k].copy(bone.quaternion));
    if (this.arm.length < 3 || share <= 0) return;
    const [upper, fore, wrist] = this.arm;
    upper.updateWorldMatrix(true, true);
    upper.getWorldPosition(shoulder);
    fore.getWorldPosition(elbow);
    wrist.getWorldPosition(hand);
    const [a, b] = [shoulder.distanceTo(elbow), elbow.distanceTo(hand)];
    now.copy(point).sub(hand).multiplyScalar(share).add(hand);
    along.subVectors(now, shoulder);
    const far = Math.min(Math.max(along.length(), Math.abs(a - b) * 1.01, 1e-6), (a + b) * 0.999);
    along.normalize();
    // the elbow in the plane it bends in now, hanging down where the arm is straight
    pole.subVectors(elbow, shoulder);
    pole.addScaledVector(along, -pole.dot(along));
    if (pole.lengthSq() < 1e-4 * a * a) pole.set(0, -1, 0).addScaledVector(along, along.y);
    pole.normalize();
    if (elbowTo) {
      pole.lerp(was.copy(elbowTo).addScaledVector(along, -elbowTo.dot(along)).normalize(), Math.min(1, share));
      pole.addScaledVector(along, -pole.dot(along)).normalize();
    } else if (this.other) {
      out.subVectors(shoulder, this.other.getWorldPosition(out)).normalize();
      out.addScaledVector(along, -out.dot(along));
      const short = ELBOW_OUT - pole.dot(out);
      if (short > 0 && out.lengthSq() > 0.01) pole.addScaledVector(out.normalize(), short * Math.min(1, share)).normalize();
    }
    const reach = (a * a - b * b + far * far) / (2 * far);
    bent.copy(shoulder).addScaledVector(along, reach).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - reach * reach)));
    turnInWorld(upper, turn.setFromUnitVectors(was.subVectors(elbow, shoulder).normalize(), pole.subVectors(bent, shoulder).normalize()));
    fore.getWorldPosition(elbow);
    wrist.getWorldPosition(hand);
    now.copy(shoulder).addScaledVector(along, far);
    turnInWorld(fore, turn.setFromUnitVectors(was.subVectors(hand, elbow).normalize(), pole.subVectors(now, elbow).normalize()));
  }
}
