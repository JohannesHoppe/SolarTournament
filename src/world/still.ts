import * as THREE from 'three';

const placed = new THREE.Matrix4();

/**
 * A group whose parts never move within it (a world's ground with its tiles, traces and stones, some
 * 2,800 objects on a race world): they are placed in the world once and again only when the group
 * itself was moved or got another part, where three.js would place every one of them anew each
 * frame. Nothing below it may move by itself, and what joins a part of
 * it later places itself (see ChunkLOD in world/rafts).
 */
export class Still extends THREE.Group {
  private settled = false;

  override add(...objects: THREE.Object3D[]): this {
    this.settled = false;
    return super.add(...objects);
  }

  override updateMatrixWorld(force?: boolean) {
    this.updateMatrix();
    if (this.parent) placed.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    else placed.copy(this.matrix);
    if (this.settled && placed.equals(this.matrixWorld)) return;
    super.updateMatrixWorld(force);
    this.settled = true;
  }
}
