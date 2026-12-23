import * as THREE from 'three';

/**
 * Lets `root` take the sun's shadows and throw its own, in every part of it: all but what is
 * see-through (glass, paint laid on a hull, a glow) and what says of itself that it throws none
 * (`userData.shadowless`). For everything solid put into the world, whether it belongs to the
 * field or a job sets it out: a hull without a shadow leaves the rocks behind it in the sun, as
 * if it were not there.
 */
export function throwsShadows<T extends THREE.Object3D>(root: T): T {
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material];
    part.receiveShadow = true;
    part.castShadow = !part.userData.shadowless && !materials.some((material) => material.transparent);
  });
  return root;
}
