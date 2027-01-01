import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setFromEuler } from '../detthree';
import { Reach } from './reach';

/** An arm of 0.3 m and 0.25 m hanging from a shoulder 1.4 m up, its elbow a little bent, in a figure turned and grown as a scene places it. */
function figure() {
  const body = new THREE.Group();
  body.scale.setScalar(20);
  body.position.set(100, 5, -40);
  setFromEuler(body.quaternion, 0, 1.1, 0);
  const names = ['Bip01_R_UpperArm', 'Bip01_R_Forearm', 'Bip01_R_Hand'];
  const [upper, fore, hand] = names.map((name) => Object.assign(new THREE.Bone(), { name }));
  upper.position.set(-0.2, 1.4, 0);
  fore.position.set(0, -0.3, 0);
  hand.position.set(0, -0.25, 0);
  setFromEuler(fore.quaternion, -0.4, 0, 0);
  body.add(upper);
  upper.add(fore);
  fore.add(hand);
  body.updateMatrixWorld(true);
  return { body, upper, fore, hand };
}
const at = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());

describe('A hand laid where the scene wants it', () => {
  it('lies at a point within reach, the arm’s bones as long as they were', () => {
    const { body, upper, fore, hand } = figure();
    const point = body.localToWorld(new THREE.Vector3(-0.1, 1.3, 0.4));
    new Reach(body, 'R').lay(point);
    expect(at(hand).distanceTo(point)).toBeLessThan(0.01);
    expect(at(upper).distanceTo(at(fore))).toBeCloseTo(6, 3);
    expect(at(fore).distanceTo(at(hand))).toBeCloseTo(5, 3);
  });

  it('is stretched towards a point out of reach, and goes only a share of the way when told so', () => {
    const { body, upper, hand } = figure();
    const point = body.localToWorld(new THREE.Vector3(-0.2, 1.4, 3));
    const reach = new Reach(body, 'R');
    reach.lay(point);
    const way = point.clone().sub(at(upper)).normalize();
    expect(at(hand).sub(at(upper)).normalize().dot(way)).toBeGreaterThan(0.999);
    reach.release();
    body.updateMatrixWorld(true);
    const [from, near] = [at(hand), body.localToWorld(new THREE.Vector3(-0.1, 1.3, 0.4))];
    reach.lay(near, 0.5);
    expect(at(hand).distanceTo(from.lerp(near, 0.5))).toBeLessThan(0.05);
  });

  it('keeps the elbow out beside the body when the hand comes up before the face', () => {
    const { body, upper, fore } = figure();
    const other = Object.assign(new THREE.Bone(), { name: 'Bip01_L_UpperArm' });
    other.position.set(0.2, 1.4, 0);
    body.add(other);
    // bent in over the chest by its motion
    setFromEuler(upper.quaternion, -0.6, 0, 0.9);
    body.updateMatrixWorld(true);
    const inward = body.worldToLocal(at(fore)).x;
    new Reach(body, 'R').lay(body.localToWorld(new THREE.Vector3(-0.04, 1.42, 0.22)));
    expect(inward).toBeGreaterThan(-0.2);
    expect(body.worldToLocal(at(fore)).x).toBeLessThan(-0.19);
  });

  it('gives the motion its own pose back, and leaves a figure without arms alone', () => {
    const { body, upper } = figure();
    const before = upper.quaternion.clone();
    const reach = new Reach(body, 'R');
    reach.lay(body.localToWorld(new THREE.Vector3(0, 1.5, 0.4)));
    expect(upper.quaternion.angleTo(before)).toBeGreaterThan(0.1);
    reach.release();
    expect(upper.quaternion.equals(before)).toBe(true);
    expect(() => new Reach(new THREE.Group(), 'L').lay(new THREE.Vector3())).not.toThrow();
  });
});
