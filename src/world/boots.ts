import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * The laced boot the people wear (public/assets/people/boot.glb) as a thing of its own, wherever one
 * stands or hangs without a foot in it (the rack of world/otherboot, the suit on the galley's wall).
 */

/** Its ankle's height over its sole (units). */
const ANKLE = 2.2;
const BOOT_URL = '/assets/people/boot.glb';
let worn: Promise<THREE.Group> | null = null;

/** One boot, its ankle at the origin and its toe towards +z, fetched into `into`, its leather in `tint`. */
export function bootInto(into: THREE.Object3D, tint: number) {
  if (typeof Image === 'undefined') return;
  worn ??= new GLTFLoader().loadAsync(BOOT_URL).then(({ scene }) => scene);
  void worn.then((scene) => {
    const boot = scene.clone();
    boot.scale.setScalar(20);
    boot.position.y = -ANKLE;
    boot.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.castShadow = part.receiveShadow = true;
      part.material = (part.material as THREE.MeshStandardMaterial).clone();
      if (/_boot(cap)?$/.test((part.material as THREE.Material).name)) (part.material as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(tint));
    });
    into.add(boot);
  }, () => (worn = null));
}
