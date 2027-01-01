import * as THREE from 'three';
import { throwsShadows } from './shadows';

/**
 * Large pieces of one shape that never move (the Boneyard's racks), drawn together as instances:
 * a draw call a material for all of them in view, instead of one a material and piece. Those in
 * view stand first in the instances' list, laid out anew only when another set of them comes into
 * view, and the picture draws no more than these; a shadow map draws those its own light reaches, in
 * view or not, since a piece behind the camera may throw its shadow into the picture: a lamp in a
 * room none of the pieces outside, the sun those within its map (up to the last of them in the
 * list). Looks only: what a ship meets is each piece itself.
 */
export class Alike extends THREE.LOD {
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly spheres: THREE.Sphere[];
  /** Which pieces stood in view when the instances were last laid out, and how many. */
  private readonly seen: boolean[];
  private shown: number;
  /** Which piece stands at each place of the instances' list. */
  private readonly order: number[] = [];

  private static readonly frustum = new THREE.Frustum();
  private static readonly view = new THREE.Matrix4();

  /** `shape`'s visible meshes, standing at each of `places` (in the frame this hangs in, which has to be the world's). */
  constructor(
    shape: THREE.Object3D,
    private readonly places: readonly THREE.Matrix4[],
  ) {
    super();
    const box = new THREE.Box3();
    shape.updateMatrixWorld(true);
    const still = new THREE.Matrix4().copy(shape.matrixWorld).invert();
    shape.traverseVisible((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const geometry = (part.geometry as THREE.BufferGeometry).clone().applyMatrix4(Alike.view.multiplyMatrices(still, part.matrixWorld));
      geometry.computeBoundingBox();
      box.union(geometry.boundingBox!);
      const mesh = new THREE.InstancedMesh(geometry, part.material as THREE.Material, places.length);
      // culled here, a piece at a time
      mesh.frustumCulled = false;
      mesh.onBeforeShadow = (_renderer, _object, _camera, light) => void (mesh.count = this.casters(light));
      mesh.onAfterShadow = () => void (mesh.count = this.shown);
      this.meshes.push(mesh);
      this.add(mesh);
    });
    throwsShadows(this);
    const round = box.getBoundingSphere(new THREE.Sphere());
    this.spheres = places.map((place) => round.clone().applyMatrix4(place));
    this.seen = places.map(() => true);
    this.shown = places.length;
    this.layOut();
  }

  /** The instances anew: those in view first. */
  private layOut() {
    let front = 0;
    let back = this.places.length;
    for (const [i, place] of this.places.entries()) {
      const at = this.seen[i] ? front++ : --back;
      this.order[at] = i;
      for (const mesh of this.meshes) mesh.setMatrixAt(at, place);
    }
    this.shown = front;
    for (const mesh of this.meshes) {
      mesh.count = front;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** How many of the instances a shadow map seen from `light` takes: up to the last one in its sight. */
  private casters(light: THREE.Camera): number {
    const { frustum, view } = Alike;
    frustum.setFromProjectionMatrix(view.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse), light.coordinateSystem, light.reversedDepth);
    let count = this.order.length;
    while (count > 0 && !frustum.intersectsSphere(this.spheres[this.order[count - 1]])) count--;
    return count;
  }

  /** The renderer asks once a picture, before it lists what it draws (see THREE.LOD.autoUpdate). */
  override update(camera: THREE.Camera) {
    const { frustum, view } = Alike;
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let changed = false;
    for (let i = 0; i < this.spheres.length; i++) {
      const inView = frustum.intersectsSphere(this.spheres[i]);
      if (inView === this.seen[i]) continue;
      this.seen[i] = inView;
      changed = true;
    }
    if (changed) this.layOut();
  }

  /** Frees the graphics memory of the instances. */
  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}
