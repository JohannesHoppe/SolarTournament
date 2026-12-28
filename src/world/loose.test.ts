import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { CERES_PULL, Loose } from './loose';

beforeAll(() => stubCanvas());
afterAll(() => vi.unstubAllGlobals());

const HEIGHT = 20;
const spots = [0, 3, 6].map((z) => new THREE.Vector3(-60, HEIGHT, z));

function room() {
  const knocks: [string, number][] = [];
  const loose = new Loose(spots, new THREE.Vector3(60, 20, 0), (what, hard) => knocks.push([what, hard]));
  const run = (seconds: number, until = () => false) => {
    let t = 0;
    for (; t < seconds && !until(); t += 1 / 60) loose.step(1 / 60);
    return t;
  };
  const [first, second, third, full, ...shards] = loose.root.children;
  return { loose, knocks, run, bottles: [first, second, third], full, shards };
}

describe('the loose things of the Gullet', () => {
  it('stands the bottles left on the counter and the drunk’s where a visit finds them', () => {
    const { loose, bottles, full, shards } = room();
    expect(full.visible).toBe(false);
    loose.set(2, true);
    expect(bottles.map((bottle) => bottle.visible)).toEqual([false, false, true]);
    expect(full.visible).toBe(true);
    expect(shards.some((shard) => shard.visible)).toBe(false);
    loose.take();
    expect(full.visible).toBe(false);
  });

  it('lets a bottle fall as slowly as Ceres pulls, bounce softer each time and come to lie on the floor, whole', () => {
    const { loose, knocks, run, bottles } = room();
    loose.push(0);
    expect(loose.moving).toBe(bottles[0]);
    const landed = run(20, () => knocks.length > 0);
    // from the counter's height under 0.029 g: over two seconds
    expect(landed).toBeGreaterThan(Math.sqrt((2 * (HEIGHT - 3)) / CERES_PULL) - 0.3);
    run(60, () => !loose.moving);
    expect(loose.moving).toBeNull();
    expect(knocks.every(([what]) => what === 'bounce')).toBe(true);
    for (let i = 1; i < knocks.length; i++) expect(knocks[i][1]).toBeLessThan(knocks[i - 1][1]);
    expect(bottles[0].visible).toBe(true);
    expect(bottles[0].position.y).toBeLessThan(2);
    expect(bottles[0].position.x).toBeGreaterThan(spots[0].x + 4);
  });

  it('breaks one thrown at the rock into shards that sink to the floor', () => {
    const { loose, knocks, run, bottles, shards } = room();
    loose.hurl(2);
    run(5, () => !loose.moving);
    expect(knocks).toEqual([['break', 1]]);
    expect(bottles[2].visible).toBe(false);
    expect(shards.every((shard) => shard.visible)).toBe(true);
    run(12);
    expect(shards.every((shard) => shard.position.y >= 0 && shard.position.y < 1)).toBe(true);
  });
});
