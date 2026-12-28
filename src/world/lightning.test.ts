import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HAZE_UNIFORMS } from '../view/haze';
import { altitudeIn } from './air';
import { ARENAS, PLACES, RACE_WORLDS } from './arenas';
import { Lightning } from './lightning';

const AHEAD = new THREE.Vector3(1, 0, 0);
const arena = (id: string) => [...ARENAS, ...PLACES, ...RACE_WORLDS].find((one) => one.id === id)!;
const flash = HAZE_UNIFORMS.hazeFlash.value;

/** The bolts' ends as laid. */
function ends(lightning: Lightning): THREE.Vector3[] {
  const { from, to } = lightning.mesh.geometry.attributes;
  return [from, to].flatMap((attribute) => Array.from({ length: lightning.mesh.geometry.instanceCount }, (_, i) => new THREE.Vector3().fromBufferAttribute(attribute as THREE.BufferAttribute, i)));
}

describe('lightning in an air', () => {
  afterEach(() => vi.restoreAllMocks());

  it('strikes again and again, in squalls, never twice within a second and never by the frame', () => {
    const lightning = new Lightning();
    const { air } = arena('giant').layout;
    lightning.setAir(air!);
    const eye = air!.center.clone().add(new THREE.Vector3(0, air!.radius - 30000, 0));
    const at: number[] = [];
    for (let time = 0; time < 330; time += 0.05) if (lightning.update(time, eye, AHEAD)) at.push(time);
    // six squalls of 55 s, a strike every 1.8 s at their height, every 8 s between them
    expect(at.length).toBeGreaterThan(45);
    expect(at.length).toBeLessThan(190);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(1);
    const loud = at.filter((time) => time % 55 > 18 && time % 55 < 37).length;
    expect(loud).toBeGreaterThan(at.length / 3);
  });

  it('strikes under the cloud deck, onto the sea where one lies there, its glow gone within two seconds', () => {
    for (const id of ['giant', 'titan', 'venus', 'throat']) {
      const { layout, sea } = arena(id);
      const lightning = new Lightning();
      lightning.setAir(layout.air!, sea);
      const eye = layout.air!.center.clone().add(new THREE.Vector3(0, layout.air!.radius - 3000, 0));
      for (let k = 0; k < 30; k++) {
        lightning.begin(k * 10, eye, AHEAD);
        lightning.update(k * 10, eye, AHEAD);
        expect(flash.w).toBeCloseTo(0.22, 6);
        expect(lightning.mesh.visible).toBe(true);
        const height = altitudeIn(layout.air!, lightning.strikePoint);
        expect(height).toBeLessThan(0);
        if (sea) for (const end of ends(lightning).slice(0, 128)) expect(altitudeIn(layout.air!, end)).toBeGreaterThan(-sea - 5000);
      }
      lightning.update(292, eye, AHEAD);
      lightning.calm();
      expect(flash.w).toBe(0);
      expect(lightning.mesh.visible).toBe(false);
    }
  });

  it('holds its channel together from the cloud to its end', () => {
    const lightning = new Lightning();
    lightning.setAir(arena('giant').layout.air!);
    lightning.begin(0, new THREE.Vector3(0, -3000, 0), AHEAD, true);
    const { from, to } = lightning.mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    for (let i = 0; i < 127; i++) for (const axis of ['getX', 'getY', 'getZ'] as const) expect(to[axis](i)).toBe(from[axis](i + 1));
    expect(from.getY(0)).toBeGreaterThan(to.getY(127) + 8000);
  });
});
