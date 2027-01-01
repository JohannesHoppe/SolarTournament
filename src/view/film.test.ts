import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Film } from './film';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SHOTS = [{ seconds: 2, from: v(0, 0, 10), to: v(0, 0, 6), at: v(0, 0, 0) }, { seconds: 3, from: v(5, 1, 0), at: v(0, 1, 0), atTo: v(5, 1, -5) }];

describe('A film', () => {
  it('goes from shot to shot, each on its own rails, and stands on the last one', () => {
    const film = new Film(SHOTS);
    const camera = new THREE.Object3D();
    const ahead = () => v(0, 0, -1).applyQuaternion(camera.quaternion);
    film.pose(camera);
    expect(camera.position.z).toBe(10);
    expect(ahead().z).toBeCloseTo(-1, 6);
    film.step(1);
    film.pose(camera);
    expect(camera.position.z).toBeCloseTo(8, 6);
    film.step(1);
    film.pose(camera);
    expect(camera.position.toArray()).toEqual([5, 1, 0]);
    expect(ahead().x).toBeCloseTo(-1, 6);
    expect(film.over).toBe(false);
    film.step(60);
    film.pose(camera);
    expect([film.over, film.time]).toEqual([true, 5]);
    expect(ahead().z).toBeCloseTo(-1, 6);
  });

  it('is cut short once', () => {
    const film = new Film(SHOTS);
    film.step(0.5);
    expect([film.cut(), film.over, film.cut()]).toEqual([true, true, false]);
  });
});
