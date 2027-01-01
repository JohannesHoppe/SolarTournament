import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setFromAxisAngle } from '../detthree';
import { Locks } from './locks';

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);

/** A head 32 units up with a chain of three joints down each side of it, 1 unit apart. */
function figure() {
  const root = new THREE.Object3D();
  const head = new THREE.Bone();
  head.name = 'Bip01_Head';
  head.position.y = 32;
  root.add(head);
  const chains = [-1, 1].map((side, n) => {
    let on: THREE.Object3D = head;
    return ['a', 'b', 'c'].map((joint, k) => {
      const bone = new THREE.Bone();
      bone.name = `Bip01_Hair${n + 9}${joint}`;
      bone.position.set(k ? 0 : side * 2, k ? -1 : 1, 0);
      on.add(bone);
      on = bone;
      return bone;
    });
  });
  const locks = new Locks(root);
  const swing = (seconds: number, pose = (_t: number) => {}) => {
    for (let i = 1; i <= Math.round(seconds * 60); i++) {
      pose(i / 60);
      locks.swing(1 / 60);
    }
    root.updateWorldMatrix(true, true);
  };
  /** Where a chain's last joint is, and where the head alone would have it. */
  const end = (n: number) => chains[n][2].getWorldPosition(new THREE.Vector3());
  const held = (n: number) => head.localToWorld(new THREE.Vector3(n ? 2 : -2, -1, 0));
  swing(0.1);
  return { root, head, chains, locks, swing, end, held };
}

describe('loose hair', () => {
  it('hangs as it was made while the head rests', () => {
    const { swing, end, held } = figure();
    swing(1);
    for (const n of [0, 1]) expect(end(n).distanceTo(held(n))).toBeLessThan(1e-4);
  });

  it('stays behind a turning head, swings past and comes to rest', () => {
    const { head, swing, end, held } = figure();
    swing(0.3, (t) => setFromAxisAngle(head.quaternion, UP, 2 * t));
    // the lock on the left (+x) is carried towards −z: it lags on the +z side
    expect(end(1).z - held(1).z).toBeGreaterThan(0.1);
    let past = 0;
    for (let i = 0; i < 60; i++) {
      swing(1 / 60);
      past = Math.min(past, end(1).z - held(1).z);
    }
    expect(past).toBeLessThan(-0.01);
    swing(4);
    for (const n of [0, 1]) expect(end(n).distanceTo(held(n))).toBeLessThan(0.02);
  });

  it('swings in one curve, never folded at a joint, however fast the head turns', () => {
    const { head, chains, swing } = figure();
    const at = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());
    let sharpest = 0;
    for (let i = 1; i <= 60; i++) {
      swing(1 / 60, () => setFromAxisAngle(head.quaternion, UP, Math.min(2, i / 8)));
      for (const [a, b, c] of chains) sharpest = Math.max(sharpest, at(b).sub(at(a)).angleTo(at(c).sub(at(b))));
    }
    // it does bend
    expect(sharpest).toBeGreaterThan(0.05);
    expect(sharpest).toBeLessThan(0.34);
  });

  it('stays behind a head carried along by its body', () => {
    const { root, swing, end, held } = figure();
    swing(0.3, (t) => root.position.setZ(12 * t));
    expect(end(0).z - held(0).z).toBeLessThan(-0.1);
  });

  it('falls the way things fall when the head bows', () => {
    const { head, swing, end, held } = figure();
    swing(4, (t) => setFromAxisAngle(head.quaternion, ACROSS, Math.min(0.5, t)));
    // the head bows towards +z: the ends stay nearer to straight down than the head has them
    const root = head.localToWorld(new THREE.Vector3(2, 1, 0));
    expect(Math.abs(end(1).z - root.z)).toBeLessThan(Math.abs(held(1).z - root.z) * 0.8);
  });

  it('never swings into the head, grows longer or breaks, however hard it is thrown and however long a frame lasts', () => {
    const { root, head, chains, locks } = figure();
    for (let i = 0; i < 300; i++) {
      setFromAxisAngle(head.quaternion, i % 5 ? UP : ACROSS, i % 2 ? 0.7 : -0.7);
      locks.swing(i % 3 ? 0.4 : 1 / 60);
      root.updateWorldMatrix(true, true);
      for (const [n, chain] of chains.entries()) {
        const at = chain.map((bone) => bone.getWorldPosition(new THREE.Vector3()));
        expect(at[1].distanceTo(at[0])).toBeCloseTo(1, 4);
        expect(at[2].distanceTo(at[1])).toBeCloseTo(1, 4);
        expect(Math.abs(head.worldToLocal(at[2]).x)).toBeGreaterThan(1.3);
        expect(Number.isFinite(chains[n][2].quaternion.w)).toBe(true);
      }
    }
  });

  it('takes its place at once where the figure was put somewhere else', () => {
    const { root, swing, end, held } = figure();
    root.position.set(100, 0, 0);
    swing(1 / 60);
    expect(end(0).distanceTo(held(0))).toBeLessThan(1e-3);
  });

  it('leaves a figure without loose hair alone', () => {
    expect(() => new Locks(new THREE.Object3D()).swing(0.1)).not.toThrow();
  });
});
