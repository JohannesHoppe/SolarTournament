import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cos } from '../detmath';
import { hangLamps, type Lamp } from './lamps';
import { lampShaft, setBeams, SMOKE, smokeIn } from './shafts';

const shaft = () => lampShaft({ at: new THREE.Vector3(10, 50, -4), aim: new THREE.Vector3(10, 0, -4), color: 0xffc88a, intensity: 5000, angle: 0.95, air: 1e-4 });

describe('the air under a lamp', () => {
  it('hangs at the bulb, its motes in the cone and short of the aim, alike on every call', () => {
    const group = shaft();
    expect(group.position.toArray()).toEqual([10, 50, -4]);
    const motes = group.children[1] as THREE.Points;
    const places = motes.geometry.getAttribute('position');
    expect(places.count).toBeGreaterThan(50);
    const spot = new THREE.Vector3();
    for (let i = 0; i < places.count; i++) {
      spot.fromBufferAttribute(places, i);
      expect(spot.length()).toBeLessThan(50);
      expect(-spot.y / spot.length()).toBeGreaterThanOrEqual(cos(0.95) - 1e-6);
    }
    expect((shaft().children[1] as THREE.Points).geometry.getAttribute('position').array).toEqual(places.array);
  });

  it('is only there where a lamp says how thick its air is', () => {
    const lamp: Lamp = { at: [0, 40, 0], aim: [0, 0, 0], color: 0xffffff, level: 2, angle: 1, penumbra: 0.5, reach: 100 };
    const count = (lamps: Lamp[]) => {
      const root = new THREE.Group();
      hangLamps(root, lamps);
      let points = 0;
      root.traverse((part) => (points += part instanceof THREE.Points ? 1 : 0));
      return points;
    };
    expect(count([lamp])).toBe(0);
    expect(count([lamp, { ...lamp, air: 1e-4 }])).toBe(1);
  });

  it('goes where the quality leaves it out, for what is hung later too', () => {
    const before = shaft();
    setBeams(false);
    expect([...before.children, ...shaft().children].every((part) => !part.visible)).toBe(true);
    setBeams(true);
    expect(before.children.every((part) => part.visible)).toBe(true);
  });

  it('is drawn after the scene, only where it hangs in it and shows, so what stands there ends it', () => {
    const [scene, room, group] = [new THREE.Scene(), new THREE.Group(), shaft()];
    expect(smokeIn(scene)).toEqual([]);
    scene.add(room.add(group));
    const [cone] = smokeIn(scene);
    expect(cone).toBe(group.children[0]);
    expect(cone.layers.mask).toBe(1 << SMOKE);
    expect((cone.material as THREE.ShaderMaterial).fragmentShader).toContain('texture2D(depth');
    room.visible = false;
    expect(smokeIn(scene)).toEqual([]);
  });

  it('is as thin as smoke in every room: a few parts in a thousand a unit at most, never a wall of light', () => {
    for (const [file, text] of Object.entries(import.meta.glob<string>('./*.ts', { query: '?raw', import: 'default', eager: true }))) {
      if (file.includes('.test.')) continue;
      for (const [, thick] of text.matchAll(/angle: [\d.]+,.*?\bair: ([\d.e-]+)/g)) expect(Number(thick), `${file}: air ${thick}`).toBeLessThan(5e-3);
    }
  });
});
