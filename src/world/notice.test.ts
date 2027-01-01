import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MISSIONS } from '../campaign/missions';
import { planOf } from '../campaign/scenes';
import { cos, sin } from '../detmath';
import { stubCanvas } from '../test/canvas';
import { CHAIR, EARLIER, FACED, GRIPS, HELMET, helmetTurn, inCabin, JACK_SEAT, LOOKS, notice, NOTICE_EYES, NOTICE_SECONDS, noticeHand, RAISED, SAYS, SCREEN_AT, SUMS } from './notice';

describe('the scene chapter 8 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('raises the price to what the Host is paid for him, every notice worth more than the last', () => {
    const sums = [...EARLIER, ...SUMS];
    expect([...sums].sort((a, b) => a - b)).toEqual(sums);
    expect(SUMS[1]).toBe(MISSIONS.find(({ id }) => id === 'hollowJack')!.pay);
  });

  it('turns the helmet until its visor faces the screen, in his hand all the while', () => {
    const towards = (t: number) => {
      const way = SCREEN_AT.clone().sub(HELMET).setY(0).normalize();
      return way.x * sin(helmetTurn(t)) + way.z * cos(helmetTurn(t));
    };
    expect(towards(0)).toBeLessThan(0);
    expect(towards(FACED)).toBeGreaterThan(0.95);
    expect(helmetTurn(GRIPS)).toBe(helmetTurn(0));
    expect(noticeHand(GRIPS).share).toBe(1);
    expect(noticeHand(LOOKS).share).toBe(0);
    // on its crown, a hand's breadth over it, never in it
    for (let t = GRIPS; t < FACED; t += 0.1) expect(noticeHand(t).at.distanceTo(HELMET.clone().setY(HELMET.y + 3.1))).toBeLessThan(6.5);
  });

  it('shows the notice, turns the helmet, and has its cameras inside the cabin', () => {
    const root = notice();
    const { play } = root.userData as { play: (t: number) => void };
    const screens = new Set<THREE.Texture | null>();
    for (const t of [0, RAISED + 0.3, LOOKS, FACED, SAYS]) {
      play(t);
      root.traverse((part) => {
        if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshBasicMaterial && part.material.map) screens.add(part.material.map);
      });
    }
    expect(screens.size).toBe(2);
    for (const { from, to } of NOTICE_EYES) for (const eye of [from, to ?? from]) expect(Math.max(Math.abs(eye.x) / 34, Math.abs(eye.z) / 36, eye.y / 44)).toBeLessThan(0.97);
    expect(NOTICE_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(NOTICE_SECONDS, 6);
  });

  it('never has the screen between a camera and his face', () => {
    const head = JACK_SEAT.clone().add(new THREE.Vector3(0, 14.8, 3.1));
    const box = new THREE.Box3().setFromCenterAndSize(SCREEN_AT, new THREE.Vector3(14, 11, 8));
    for (const { from, to } of NOTICE_EYES) {
      for (const eye of [from, to ?? from]) {
        const met = new THREE.Ray(eye, head.clone().sub(eye).normalize()).intersectBox(box, new THREE.Vector3());
        expect(met && met.distanceTo(eye) < head.distanceTo(eye)).toBeFalsy();
        expect(eye.distanceTo(head)).toBeGreaterThan(8);
      }
    }
  });

  it('has him look at the screen, at an empty chair, and at the helmet he tells it to', () => {
    const { acts, people } = planOf('notice');
    expect(people).toHaveLength(1);
    expect(people[0].at.equals(inCabin(JACK_SEAT))).toBe(true);
    const at = (t: number) => acts![0].gaze(t);
    expect(at(RAISED).equals(inCabin(SCREEN_AT))).toBe(true);
    expect(at(LOOKS + 1.5).distanceTo(inCabin(CHAIR))).toBeLessThan(14);
    expect(at(SAYS + 1).distanceTo(inCabin(HELMET))).toBeLessThan(4);
  });
});
