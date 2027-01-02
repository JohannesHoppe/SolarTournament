import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { altitudeIn } from './air';
import { ARENAS, RACE_WORLDS } from './arenas';
import { cloudVolume, HEADS, StormClouds } from './stormclouds';

const arena = (id: string) => [...ARENAS, ...RACE_WORLDS].find((one) => one.id === id)!;

describe('storm clouds', () => {
  it('stand round the eye wherever it flies, their bellies under the deck along the planet\'s curve', () => {
    for (const id of ['giant', 'throat']) {
      const { layout, sea } = arena(id);
      const air = layout.air!;
      const clouds = new StormClouds();
      clouds.setAir(air, !!sea);
      expect(clouds.mesh.visible).toBe(true);
      for (const [time, x] of [[0, 0], [90, 60000], [4000, -90000]]) {
        const eye = air.center.clone().add(new THREE.Vector3(x, air.radius - 3000, 0));
        clouds.place(time, eye);
        expect(clouds.at).toHaveLength(HEADS);
        for (const at of clouds.at) {
          expect(Math.abs(at.x - eye.x)).toBeLessThanOrEqual(170000);
          expect(Math.abs(at.z - eye.z)).toBeLessThanOrEqual(170000);
          expect(altitudeIn(air, at)).toBeLessThan(-2600);
          expect(altitudeIn(air, at)).toBeGreaterThan(-7100);
        }
      }
      clouds.setAir(null, false);
      expect(clouds.mesh.visible).toBe(false);
    }
  });

  it('lie as a floor under the eye where no sea does, gone as a ship comes down to it and the next one there', () => {
    const { air } = arena('giant').layout;
    const clouds = new StormClouds();
    const uniforms = clouds.image.material.uniforms;
    const at = (deep: number) => {
      clouds.place(0, air!.center.clone().add(new THREE.Vector3(0, air!.radius - deep, 0)));
      return { shown: uniforms.flooring.value as number, under: air!.center.y + air!.radius - deep - (uniforms.level.value as number) };
    };
    clouds.setAir(air!, false);
    expect(at(0).shown).toBe(1);
    let last = at(0).shown;
    for (let deep = 0; deep < 60000; deep += 100) {
      const { shown, under } = at(deep);
      if (shown > 0) expect(under).toBeGreaterThan(0);
      expect(Math.abs(shown - last)).toBeLessThan(0.05);
      last = shown;
    }
    expect(last).toBe(0);
    clouds.setAir(air!, true);
    expect(at(0).shown).toBe(0);
  });

  it('are shaped by one noise over its whole range that tiles without a seam', () => {
    const noise = cloudVolume();
    expect(cloudVolume()).toBe(noise);
    const { data, width } = noise.image as unknown as { data: Uint8Array; width: number };
    const red = (x: number, y: number, z: number) => data[2 * (z * width * width + y * width + x)];
    let [low, high, seam, within] = [255, 0, 0, 0];
    for (let z = 0; z < width; z++) for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) { low = Math.min(low, red(x, y, z)); high = Math.max(high, red(x, y, z)); }
      seam += Math.abs(red(width - 1, y, z) - red(0, y, z));
      within += Math.abs(red(20, y, z) - red(21, y, z));
    }
    expect([low, high]).toEqual([0, 255]);
    expect(seam).toBeLessThan(1.5 * within);
  });

  it('hides the floor and the towers\' feet under a closed deck from an eye over it, and shows them to one under it', () => {
    const clouds = new StormClouds();
    const air = ARENAS.find((a) => a.id === 'giant')!.layout.air!;
    const deck = air.center.y + air.radius;
    const seen = (y: number, closed: boolean) => {
      clouds.setAir(air, false, closed);
      clouds.place(0, new THREE.Vector3(0, y, 0));
      const { flooring, shut } = (clouds.image.material as THREE.ShaderMaterial).uniforms;
      return [flooring.value, shut.value === deck];
    };
    expect(seen(deck + 2000, true)).toEqual([0, true]);
    expect(seen(deck + 2000, false)).toEqual([1, false]);
    expect(seen(deck - 3000, true)).toEqual([1, false]);
  });
});
