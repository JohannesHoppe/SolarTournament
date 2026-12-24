import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { addSeaRing, clearSeaRings, glowSeaRing, SEA_RINGS, seaRings } from './searings';

describe('the rings a sea mirrors', () => {
  afterEach(clearSeaRings);

  it('stand where the race sets them and shine as their windings do', () => {
    const at = new THREE.Vector3(100, 900, -300);
    const ring = addSeaRing(at, new THREE.Vector3(1, 0, 0), 700);
    expect(seaRings.seaRingAt.value[ring].toArray()).toEqual([100, 900, -300, 700]);
    expect(seaRings.seaRingGlow.value[ring].length()).toBe(0);
    glowSeaRing(ring, new THREE.MeshStandardMaterial({ emissive: 0xff0000, emissiveIntensity: 2 }));
    const bright = seaRings.seaRingGlow.value[ring].clone();
    expect(bright.x).toBeGreaterThan(0);
    expect(bright.y).toBe(0);
    glowSeaRing(ring, new THREE.MeshBasicMaterial());
    expect(seaRings.seaRingGlow.value[ring]).toEqual(bright);
  });

  it('are at most as many as the shader holds, and none once cleared', () => {
    const [at, facing] = [new THREE.Vector3(), new THREE.Vector3(0, 0, 1)];
    for (let i = 0; i < SEA_RINGS; i++) expect(addSeaRing(at, facing, 1)).toBe(i);
    expect(addSeaRing(at, facing, 1)).toBe(-1);
    glowSeaRing(-1, new THREE.MeshStandardMaterial());
    clearSeaRings();
    expect(seaRings.seaRingCount.value).toBe(0);
  });
});
