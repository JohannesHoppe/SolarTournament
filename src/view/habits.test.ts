import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cos, sin } from '../detmath';
import { setFromAxisAngle, setFromEuler } from '../detthree';
import { drawing, GESTURE, type Habit, HABITS, Hands, leaning, opposing, rubbing, touching } from './habits';

/** A body at rest, facing +z, both arms hanging, placed and grown as a scene does it. */
function body() {
  const figure = new THREE.Group();
  const pelvis = Object.assign(new THREE.Bone(), { name: 'Bip01_Pelvis' });
  pelvis.position.set(0, 0.95, 0);
  figure.add(pelvis);
  for (const [side, out] of [['L', 1], ['R', -1]] as const) {
    const [upper, fore, hand, finger] = ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((part) => Object.assign(new THREE.Bone(), { name: `Bip01_${side}_${part}` }));
    upper.position.set(0.19 * out, 0.45, 0);
    fore.position.set(0, -0.28, 0);
    hand.position.set(0, -0.26, 0);
    finger.position.set(0, -0.09, 0);
    // the back of the hand outwards: the first finger ahead, the last behind
    for (const [name, z] of [['Finger1', 0.03], ['Finger4', -0.03]] as const) {
      const knuckle = Object.assign(new THREE.Bone(), { name: `Bip01_${side}_${name}` });
      knuckle.position.set(0, -0.09, z);
      hand.add(knuckle.add(Object.assign(new THREE.Bone(), { name: `Bip01_${side}_${name}1` })));
      knuckle.children[0].position.set(0, -0.04, 0);
    }
    pelvis.add(upper.add(fore.add(hand.add(finger))));
  }
  figure.scale.setScalar(20);
  figure.position.set(30, 4, -12);
  setFromEuler(figure.quaternion, 0, 0.8, 0);
  figure.updateMatrixWorld(true);
  return figure;
}
/** Where a bone is in the body's own frame, from the pelvis (m). */
const own = (figure: THREE.Object3D, name: string) => figure.worldToLocal(figure.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())).sub(new THREE.Vector3(0, 0.95, 0));

describe('The habits of the people in a room', () => {
  it('keep every hand within an arm’s reach of its shoulder, never in the body', () => {
    for (const [who, habit] of Object.entries(HABITS)) {
      expect(habit.L ?? habit.R, who).toBeDefined();
      if (habit.thing) expect(habit[habit.thing.side], who).toBeDefined();
      for (const hold of [habit, ...(habit.says ?? []), ...(habit.waits ?? [])].flatMap(({ L, R }) => [L, R])) {
        if (!hold) continue;
        const [out, up, ahead] = hold.at;
        expect(new THREE.Vector3(out, up, ahead).distanceTo(new THREE.Vector3(0.19, 0.45, 0)), who).toBeLessThan(0.54);
        // beside the hips, or before the belly
        expect(out >= 0.18 || ahead >= 0.2, who).toBe(true);
      }
    }
  });

  it('lay each hand on its own side, and let the talking one go while its person speaks', () => {
    const figure = body();
    const hands = new Hands(figure, HABITS.hedda!);
    hands.lay('idle', 0.02);
    expect(own(figure, 'Bip01_L_Hand').distanceTo(new THREE.Vector3(...HABITS.hedda!.L!.at))).toBeLessThan(0.01);
    expect(own(figure, 'Bip01_R_Hand').distanceTo(new THREE.Vector3(-0.215, 0.1, -0.01))).toBeLessThan(0.01);
    // the elbow stands out from the body
    expect(own(figure, 'Bip01_R_Forearm').x).toBeLessThan(-0.3);
    for (let t = 0; t < 3; t += 0.05) {
      hands.release();
      hands.lay('talk', 0.05);
    }
    expect(own(figure, 'Bip01_L_Hand').z).toBeCloseTo(0.24, 1);
    expect(own(figure, 'Bip01_R_Hand').y).toBeCloseTo(-0.09, 1);
    hands.release();
    expect(own(figure, 'Bip01_L_Hand').y).toBeCloseTo(-0.09, 5);
  });

  it('close every finger and the thumb round a cup until they touch it, none of them through it', () => {
    for (const round of [0.033, 0.045]) {
      const [figure, held] = [body(), new THREE.Group()];
      // whole hands: three limbs a finger, the thumb from the wrist towards the palm
      for (const [side, out] of [['L', 1], ['R', -1]] as const) {
        const hand = figure.getObjectByName(`Bip01_${side}_Hand`)!;
        for (const [name, x, y, z] of [['Finger0', -0.012, -0.03, 0.025], ['Finger1', 0, -0.09, 0.03], ['Finger2', 0, -0.09, 0.01], ['Finger3', 0, -0.09, -0.01], ['Finger4', 0, -0.09, -0.03]] as const) {
          let parent = hand;
          for (const [joint, long] of [['', 0], ['1', 0.045], ['2', 0.03]] as const) {
            const bone = figure.getObjectByName(`Bip01_${side}_${name}${joint}`) ?? Object.assign(new THREE.Bone(), { name: `Bip01_${side}_${name}${joint}` });
            bone.position.set(joint ? 0 : x * out, joint ? -long : y, joint ? 0 : z);
            parent.add(bone);
            parent = bone;
          }
        }
      }
      const hands = new Hands(figure, { L: HABITS.hedda!.L, thing: { ...HABITS.hedda!.thing!, round } }, held);
      for (let k = 0; k < 40; k++) {
        hands.release();
        hands.lay('idle', 0.05);
      }
      figure.updateMatrixWorld(true);
      // how far each limb's end is off the cup's axis (m)
      const off = (name: string) => {
        const at = figure.getObjectByName(`Bip01_L_${name}`)!.getWorldPosition(new THREE.Vector3()).sub(held.position);
        return Math.sqrt(at.x * at.x + at.z * at.z) / 20;
      };
      for (const finger of ['Finger1', 'Finger2', 'Finger3', 'Finger4'])
        for (const joint of ['1', '2']) {
          expect(off(finger + joint), finger + joint).toBeGreaterThan(round + 0.005);
          expect(off(finger + joint), finger + joint).toBeLessThan(round + 0.03);
        }
      // no joint of the thumb goes farther than one does, so on this short one the tip presses into a wide cup by less than its own thickness
      expect(off('Finger02')).toBeGreaterThan(round - 0.01);
    }
  });

  it('turn a joint until its limb touches a round thing, never open it and never past what a joint does', () => {
    // the middle square to the limb, twice its radius away: 60 degrees until it touches
    expect(touching(Math.PI / 2, 1, 2)).toBeCloseTo(Math.PI / 3, 9);
    expect(touching(0, 1, 2)).toBe(0);
    expect(touching(3, 1, 2)).toBe(1.5);
    // the thumb the other side round, opening as far as it can
    expect(opposing(0, 1, 2)).toBeCloseTo(Math.PI / 6, 9);
    expect(opposing(-1, 1, 2)).toBeCloseTo(Math.PI / 6 - 1, 9);
    expect(opposing(2, 1, 2)).toBe(1);
  });

  it('carry what is held in the hand, upright, whichever way the person faces', () => {
    const [figure, held] = [body(), new THREE.Group()];
    const hands = new Hands(figure, { L: HABITS.hedda!.L, thing: HABITS.hedda!.thing }, held);
    hands.lay('listen', 0.02);
    expect(held.position.distanceTo(figure.getObjectByName('Bip01_L_Hand')!.getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.15 * 20);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(held.quaternion).y).toBeCloseTo(1, 5);
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(held.quaternion).dot(new THREE.Vector3(sin(2.2), 0, cos(2.2)).applyQuaternion(figure.quaternion))).toBeCloseTo(1, 5);
    // in the palm, which faces the other side of the body, the fingers closing round it
    const [wrist, first, tip] = ['Hand', 'Finger1', 'Finger11'].map((part) => own(figure, `Bip01_L_${part}`));
    const mug = figure.worldToLocal(held.position.clone());
    expect(mug.x).toBeLessThan(first.x);
    expect(tip.clone().sub(first).x).toBeLessThan(first.clone().sub(wrist).normalize().x * 0.04);
  });

  it('draw a showman’s hands apart and together again while he talks, and hold them still while he listens', () => {
    const figure = body();
    const hands = new Hands(figure, HABITS.president!);
    const width = () => own(figure, 'Bip01_L_Hand').x - own(figure, 'Bip01_R_Hand').x;
    const widths = (role: 'talk' | 'listen') => Array.from({ length: 120 }, () => (hands.release(), hands.lay(role, 0.05), width()));
    const quiet = widths('listen').slice(0, 120);
    expect(Math.max(...quiet) - Math.min(...quiet)).toBeLessThan(0.005);
    const talking = widths('talk').slice(30);
    expect(Math.max(...talking) - Math.min(...talking)).toBeGreaterThan(0.2);
    // between the sweeps a gesture of one hand: the fist raised over the shoulder, closed
    const heights = Array.from({ length: (2 * 7 * GESTURE) / 0.05 }, () => (hands.release(), hands.lay('talk', 0.05), own(figure, 'Bip01_R_Hand').y));
    expect(Math.max(...heights)).toBeGreaterThan(0.6);
    expect(Math.min(...heights)).toBeGreaterThan(0.2);
    for (let t = 0; t < 30; t += 0.1) expect(drawing(t, 0.45)).toBeGreaterThanOrEqual(0);
  });

  it('rub in spells with a rest between them, and leave a figure without arms alone', () => {
    const widths = Array.from({ length: 90 }, (_, k) => rubbing(k / 10, 1).width);
    expect(Math.max(...widths)).toBe(1);
    expect(widths.filter((width) => width === 0).length).toBeGreaterThan(15);
    const habit: Habit = HABITS.kesh!;
    expect(() => new Hands(new THREE.Group(), habit, new THREE.Group()).lay('idle', 0.1)).not.toThrow();
  });

  it('lay the hand of somebody who leans on the furniture’s top, whatever they hold themselves by with the other', () => {
    const lean = { on: 'R', top: 0.97, tilt: 0.08 } as const;
    const figure = body();
    figure.quaternion.multiply(setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 0, 1), lean.tilt));
    figure.updateMatrixWorld(true);
    const habit = leaning(HABITS.spare, lean, 0.95);
    const hands = new Hands(figure, habit);
    hands.lay('idle', 0.02);
    const wrist = figure.getObjectByName('Bip01_R_Hand')!.getWorldPosition(new THREE.Vector3());
    // over the floor, in meters: flat on the top, not in it and not over it
    expect((wrist.y - 4) / 20).toBeGreaterThan(0.97);
    expect((wrist.y - 4) / 20).toBeLessThan(1.06);
    expect(habit.L).toBe(HABITS.spare!.L);
    expect(leaning(undefined, { ...lean, on: 'L' }, 0.95).R).toBeDefined();
  });
});
