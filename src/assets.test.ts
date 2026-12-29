import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { colliderBox, colliderRadius, loadPlanetMap } from './assets';

afterEach(() => void vi.restoreAllMocks());

const box = (size: number, x = 0) => new THREE.Mesh(new THREE.BoxGeometry(size, size, size).translate(x, 0, 0));

describe('a planet’s sharp map', () => {
  it('is the file twice as wide, in sRGB, its longitude running round, filtered at a slant', async () => {
    const asked: string[] = [];
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation((file) => {
      asked.push(file);
      return Promise.resolve(new THREE.Texture());
    });
    const map = await loadPlanetMap('earth-day');
    expect(asked).toEqual([expect.stringMatching(/assets\/planets\/earth-day-2k\.jpg$/)]);
    expect([map.colorSpace, map.wrapS, map.anisotropy]).toEqual([THREE.SRGBColorSpace, THREE.RepeatWrapping, 8]);
  });
});

describe('the size a model collides with', () => {
  it('is its collider’s alone, or that of all it shows where it has none', () => {
    const root = new THREE.Group().add(box(2), box(2, 10));
    expect(colliderBox(root).max.x).toBeCloseTo(11, 9);
    const collider = box(4);
    collider.userData.collider = true;
    root.add(collider);
    expect(colliderBox(root).max.toArray()).toEqual([2, 2, 2]);
  });

  it('is told in the model’s own coordinates, wherever it stands, and as a radius grows with its scale', () => {
    const root = new THREE.Group().add(box(2));
    root.position.set(100, 0, 0);
    root.scale.setScalar(3);
    expect(colliderBox(root).max.x).toBeCloseTo(1, 9);
    expect(colliderRadius(root)).toBeCloseTo(3 * Math.sqrt(3), 9);
  });
});
