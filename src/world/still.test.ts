import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Still } from './still';

/** A still group in a parent, a part 1 to its right with a part of its own 1 above that. */
function scene() {
  const parent = new THREE.Group();
  const still = new Still();
  const part = new THREE.Object3D();
  const tip = new THREE.Object3D();
  part.position.x = 1;
  tip.position.y = 1;
  still.add(part.add(tip));
  parent.add(still);
  parent.updateMatrixWorld();
  return { parent, still, part, tip };
}
const at = (object: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(object.matrixWorld).toArray();

describe('a group whose parts never move', () => {
  it('places its parts in the world once, not every frame', () => {
    const { parent, part, tip } = scene();
    expect(at(tip)).toEqual([1, 1, 0]);
    const update = vi.spyOn(part, 'updateMatrixWorld');
    parent.updateMatrixWorld();
    parent.updateMatrixWorld(true);
    expect(update).not.toHaveBeenCalled();
  });

  it('places them again once it, or what it stands in, was moved', () => {
    const { parent, still, tip } = scene();
    still.position.z = 5;
    parent.updateMatrixWorld();
    expect(at(tip)).toEqual([1, 1, 5]);
    parent.position.x = 10;
    parent.updateMatrixWorld();
    expect(at(tip)).toEqual([11, 1, 5]);
  });

  it('places a part added later, and a copy’s parts', () => {
    const { parent, still } = scene();
    const late = new THREE.Object3D();
    late.position.x = 3;
    still.add(late);
    parent.updateMatrixWorld();
    expect(at(late)).toEqual([3, 0, 0]);
    const copy = still.clone();
    copy.position.y = 2;
    copy.updateMatrixWorld();
    expect(at(copy.children[1])).toEqual([3, 2, 0]);
  });

  it('stands alone too', () => {
    const still = new Still();
    const part = new THREE.Object3D();
    part.position.x = 1;
    still.add(part);
    still.updateMatrixWorld();
    still.position.x = 1;
    still.updateMatrixWorld();
    expect(at(part)).toEqual([2, 0, 0]);
  });
});
