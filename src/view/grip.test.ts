import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Grip, gripOf, handWays } from './grip';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A right hand at rest: its fingers up (+y), the forefinger at -x, its palm towards -z, the thumb out to the side of the forefinger. */
function rightHand(fingers = [0, 1, 2, 3, 4]) {
  const figure = new THREE.Group();
  const bone = (name: string, at: THREE.Vector3, parent: THREE.Object3D) => {
    const made = new THREE.Bone();
    made.name = `Bip01_R_${name}`;
    made.position.copy(at);
    parent.add(made);
    return made;
  };
  const hand = bone('Hand', v(0, 0, 0), figure);
  for (const f of fingers) {
    let parent = bone(`Finger${f}`, f ? v(-0.6 + (f - 1) * 0.4, 1.6, 0) : v(-0.6, 0.4, 0), hand);
    for (const joint of ['1', '2']) parent = bone(`Finger${f}${joint}`, f ? v(0, 0.7, 0) : v(-0.4, 0.45, 0), parent);
  }
  figure.updateMatrixWorld(true);
  return { figure, hand, named: (name: string) => figure.getObjectByName(`Bip01_R_${name}`)! };
}

/** A finger's pad in the world: past its last joint by most of that limb. */
const padOf = (last: THREE.Object3D) => last.localToWorld(last.position.clone().multiplyScalar(0.8));

describe('a hand that holds something', () => {
  it('knows where its fingers point and its palm faces', () => {
    const [way, palm] = [v(0, 0, 0), v(0, 0, 0)];
    expect(handWays(rightHand().figure, 'R', way, palm)).toBe(true);
    // the middle finger stands a little beside the wrist's own axis
    expect(way.y).toBeGreaterThan(0.98);
    expect(palm.z).toBeLessThan(-0.98);
    expect(handWays(new THREE.Group(), 'R', way, palm)).toBe(false);
  });

  it('brings the thumb to the forefinger, and says that what it pinches is between the two', () => {
    const { figure, hand, named } = rightHand();
    const apart = padOf(named('Finger02')).distanceTo(padOf(named('Finger12')));
    new Grip(figure, 'R').close(hand, { how: 'pinch', thick: 0.1 }, 1);
    figure.updateMatrixWorld(true);
    const [thumb, finger] = [padOf(named('Finger02')), padOf(named('Finger12'))];
    expect(thumb.distanceTo(finger)).toBeLessThan(apart * 0.6);
    expect(gripOf(hand, v(0, 0, 0)).distanceTo(thumb.lerp(finger, 0.5))).toBeLessThan(0.05);
  });

  it('lays all four fingers of a hand flat behind a sheet', () => {
    const { figure, hand, named } = rightHand();
    new Grip(figure, 'R').close(hand, { how: 'sheet', thick: 0.1 }, 1);
    figure.updateMatrixWorld(true);
    // the sheet through where the hand holds it: every finger behind it, the thumb before it
    const [way, palm, held] = [v(0, 0, 0), v(0, 0, 0), gripOf(hand, v(0, 0, 0)).clone()];
    handWays(figure, 'R', way, palm);
    for (const f of [1, 2, 3, 4]) for (const joint of ['1', '2']) expect(padOf(named(`Finger${f}${joint}`)).sub(held).dot(palm)).toBeLessThan(-0.15);
    expect(padOf(named('Finger02')).sub(held).dot(palm)).toBeGreaterThan(0);
    // no finger curled through to the thumb's side of the forefinger's
    const [first, ...others] = [1, 2, 3, 4].map((f) => padOf(named(`Finger${f}2`)));
    for (const tip of others) expect(Math.abs(tip.z - first.z)).toBeLessThan(0.35);
  });

  it('closes its fingers round a handle, on the side its palm faces', () => {
    const { figure, hand, named } = rightHand();
    new Grip(figure, 'R').close(hand, { how: 'fist' }, 1);
    figure.updateMatrixWorld(true);
    for (const f of [1, 2, 3, 4]) {
      const tip = padOf(named(`Finger${f}2`));
      expect(tip.z).toBeLessThan(-0.3);
      expect(tip.y).toBeLessThan(2.2);
    }
    expect(gripOf(hand, v(0, 0, 0)).z).toBeLessThan(-0.1);
  });

  it('holds what lies on the open hand over its palm, by half its thickness', () => {
    const { figure, hand } = rightHand();
    const grip = new Grip(figure, 'R');
    grip.close(hand, { how: 'open' }, 1);
    const bare = gripOf(hand, v(0, 0, 0)).clone();
    grip.release();
    grip.close(hand, { how: 'open', thick: 1 }, 1);
    expect(gripOf(hand, v(0, 0, 0)).z).toBeCloseTo(bare.z - 0.5, 1);
  });

  it('turns on its wrist to where the fingers shall point and the palm face', () => {
    const { figure, hand } = rightHand();
    new Grip(figure, 'R').close(hand, { how: 'open', points: v(1, 0, 0), palm: v(0, -1, 0) }, 1);
    figure.updateMatrixWorld(true);
    const [way, palm] = [v(0, 0, 0), v(0, 0, 0)];
    handWays(figure, 'R', way, palm);
    expect(way.x).toBeGreaterThan(0.9);
    expect(palm.y).toBeLessThan(-0.9);
  });

  it('is let go again as the motion left it', () => {
    const { figure, hand, named } = rightHand();
    const grip = new Grip(figure, 'R');
    const before = ['Finger0', 'Finger1', 'Finger22', 'Finger41'].map((name) => named(name).quaternion.toArray());
    grip.close(hand, { how: 'fist' }, 1);
    expect(named('Finger22').quaternion.toArray()).not.toEqual(before[2]);
    grip.release();
    expect(['Finger0', 'Finger1', 'Finger22', 'Finger41'].map((name) => named(name).quaternion.toArray())).toEqual(before);
  });

  it('holds at the wrist where a figure has no fingers, or nothing was ever closed', () => {
    const { figure, hand } = rightHand([1, 2, 4]);
    hand.position.set(3, 4, 5);
    expect(gripOf(hand, v(0, 0, 0)).toArray()).toEqual([3, 4, 5]);
    new Grip(figure, 'R').close(hand, { how: 'pinch' }, 1);
    expect(gripOf(hand, v(0, 0, 0)).toArray()).toEqual([3, 4, 5]);
  });
});
