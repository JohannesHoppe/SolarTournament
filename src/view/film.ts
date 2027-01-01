import * as THREE from 'three';

/** A share (kept to 0..1) eased at both its ends: how a hand sets out and comes to rest. */
export const soft = (share: number) => {
  const x = Math.min(1, Math.max(0, share));
  return x * x * (3 - 2 * x);
};
/** How far a film at `t` is from `from` to `to` (s), eased (0 not begun, 1 done). */
export const between = (t: number, from: number, to: number) => soft((t - from) / (to - from));

/** One shot of a film: how long it stands (s), where the camera goes from and to, and what it looks at, from and to (world); a cut to the next. */
export interface Shot {
  readonly seconds: number;
  readonly from: THREE.Vector3;
  readonly to?: THREE.Vector3;
  readonly at: THREE.Vector3;
  readonly atTo?: THREE.Vector3;
}

const [eye, look] = [new THREE.Vector3(), new THREE.Vector3()];
const UP = new THREE.Vector3(0, 1, 0);
const facing = new THREE.Matrix4();

/**
 * A scene somebody else is in (docs/campaign/STORY.md, "How a chapter begins"): shot after
 * shot, the camera still or on its way, the picture held on the last one once it is over; whoever watches cuts
 * it short whenever they like.
 */
export class Film {
  readonly seconds: number;
  time = 0;

  constructor(private readonly shots: readonly Shot[]) {
    this.seconds = shots.reduce((sum, shot) => sum + shot.seconds, 0);
  }

  get over() {
    return this.time >= this.seconds;
  }

  step(dt: number) {
    this.time = Math.min(this.seconds, this.time + dt);
  }

  /** Cut short; whether it still ran. */
  cut(): boolean {
    const ran = !this.over;
    this.time = this.seconds;
    return ran;
  }

  pose(camera: THREE.Object3D) {
    let left = this.time;
    let k = 0;
    while (k < this.shots.length - 1 && left >= this.shots[k].seconds) left -= this.shots[k++].seconds;
    const shot = this.shots[k];
    const share = soft(Math.min(1, left / shot.seconds));
    eye.copy(shot.from).lerp(shot.to ?? shot.from, share);
    look.copy(shot.at).lerp(shot.atTo ?? shot.at, share);
    camera.position.copy(eye);
    camera.quaternion.setFromRotationMatrix(facing.lookAt(eye, look, UP));
    camera.updateMatrixWorld();
  }
}
