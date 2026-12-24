import * as THREE from 'three';

/**
 * The rings a race hangs over a sea and the light of their windings, for the sea to mirror (see
 * SEA_MIRROR in world/kraken): the race writes them (game/race), the sea's sheet reads them; looks
 * only, in the world's frame.
 */

/** The most rings a sea mirrors: more than any race world sets up, its other ways' among them. */
export const SEA_RINGS = 32;
/** How bright the windings glow in the mirror: they are strips with gaps, and the mirror shows them as one band. */
const SPREAD = 0.45;

/** Middle and opening's radius, the way each faces, the light of its windings, and how many there are. */
export const seaRings = {
  seaRingAt: { value: Array.from({ length: SEA_RINGS }, () => new THREE.Vector4()) },
  seaRingFacing: { value: Array.from({ length: SEA_RINGS }, () => new THREE.Vector3(0, 0, 1)) },
  seaRingGlow: { value: Array.from({ length: SEA_RINGS }, () => new THREE.Vector3()) },
  seaRingCount: { value: 0 },
};

/** No ring over the water: a race begins or is over. */
export function clearSeaRings() {
  seaRings.seaRingCount.value = 0;
}

/** A ring over the water: where it stands, facing where, how wide; the number its glow is set by, -1 beyond SEA_RINGS. */
export function addSeaRing(position: THREE.Vector3, facing: THREE.Vector3, radius: number): number {
  const index = seaRings.seaRingCount.value;
  if (index >= SEA_RINGS) return -1;
  seaRings.seaRingAt.value[index].set(position.x, position.y, position.z, radius);
  seaRings.seaRingFacing.value[index].copy(facing);
  seaRings.seaRingGlow.value[index].set(0, 0, 0);
  seaRings.seaRingCount.value = index + 1;
  return index;
}

/** The light a ring's windings give now: their material's (see GateKit.coilMaterial). */
export function glowSeaRing(index: number, windings: THREE.Material) {
  if (index < 0 || !(windings instanceof THREE.MeshStandardMaterial)) return;
  const { r, g, b } = windings.emissive;
  seaRings.seaRingGlow.value[index].set(r, g, b).multiplyScalar(windings.emissiveIntensity * SPREAD);
}
