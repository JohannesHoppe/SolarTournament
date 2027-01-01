import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { SCENE_MUSIC, stageOf } from './scenes';

/** How far a lamp's light may start from the thing seen glowing there (units: 40 cm). */
const AT_ITS_BULB = 8;
/** Scenes whose light hangs under its lamp: a chandelier of the Ballroom is 8 m of crystal, and all of it gives the light that starts at its foot. */
const UNDER_CRYSTAL: Readonly<Record<string, number>> = { ballroom: 150, cover: 150 };
/** Light that comes in from outside through a window, by the scene and where it starts: the hole's glowing disk before Patience's bridge, its glow and its beam (x, units). */
const THROUGH_WINDOW: Readonly<Record<string, readonly number[]>> = { ninth: [-1, 150] };
/** The moments of a film its lamps are looked at (s): one that is out has nothing to show. */
const MOMENTS = [0, 4, 9, 14] as const;

/** Every light of a room, lamps and signs' glow alike, and every triangle in it that glows. */
function lightOf(root: THREE.Object3D, moment: number) {
  (root.userData.play as ((t: number) => void) | undefined)?.(moment);
  root.updateMatrixWorld(true);
  const [lights, glows]: [THREE.Light[], THREE.Triangle[]] = [[], []];
  // (a small green lamp too, so by its strongest color)
  const bright = ({ r, g, b }: THREE.Color, by = 1) => Math.max(r, g, b, (r + g + b) / 2) * by > 0.45;
  root.traverse((child) => {
    if ((child as THREE.Light).isLight && (child as THREE.Light).intensity > 0) lights.push(child as THREE.Light);
    // a flare drawn over a lamp far off
    if ((child as THREE.Sprite).isSprite && child.visible) {
      const at = child.getWorldPosition(new THREE.Vector3());
      glows.push(new THREE.Triangle(at, at.clone().setY(at.y + 0.1), at.clone().setX(at.x + 0.1)));
    }
    const mesh = child as THREE.Mesh;
    const at = mesh.isMesh ? mesh.geometry.getAttribute('position') : null;
    if (!at) return;
    const on = [mesh.material].flat().some((one) => {
      const { isMeshBasicMaterial, color, emissive, emissiveIntensity } = one as THREE.MeshBasicMaterial & THREE.MeshStandardMaterial;
      return isMeshBasicMaterial ? bright(color) : !!emissive && bright(emissive, emissiveIntensity);
    });
    const index = mesh.geometry.index;
    const count = index?.count ?? at.count;
    if (!on || count > 600000) return;
    const corner = (k: number) => new THREE.Vector3().fromBufferAttribute(at, index?.getX(k) ?? k).applyMatrix4(mesh.matrixWorld);
    for (let k = 0; k + 2 < count; k += 3) glows.push(new THREE.Triangle(corner(k), corner(k + 1), corner(k + 2)));
  });
  return { lights, glows };
}

describe('the light of the rooms', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  const lit = (Object.keys(SCENE_MUSIC) as (keyof typeof SCENE_MUSIC)[]).map((name) => [name] as const);
  it.each(lit)('comes from lamps one can see, and not from the room itself: %s', (name) => {
    const { set } = stageOf(name);
    const [at, nearest, near] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const moment of set.userData.play ? MOMENTS : [0]) {
      const { lights, glows } = lightOf(set, moment);
      const dark = lights.flatMap((light) => {
        if (THROUGH_WINDOW[name]?.some((x) => Math.abs(light.position.x - x) < 0.5)) return [];
        light.getWorldPosition(at);
        let off = Infinity;
        for (const face of glows) {
          const far = face.closestPointToPoint(at, nearest).distanceTo(at);
          if (far >= off) continue;
          off = far;
          near.copy(nearest);
        }
        return off > (UNDER_CRYSTAL[name] ?? AT_ITS_BULB) ? [`${light.type} ${light.position.toArray().map(Math.round).join()} (${off.toFixed(0)} off, glows at ${near.toArray().map(Math.round).join()})`] : [];
      });
      expect(dark, `at ${moment} s`).toEqual([]);
    }
    // things throw shadows from the lamp that leads
    const ranks: unknown[] = [];
    set.traverse((child) => (child as THREE.SpotLight).isSpotLight && ranks.push(child.userData.rank));
    if (ranks.length) expect(ranks).toContain(0);
    // and whatever is solid and lit throws them and takes them
    const without: string[] = [];
    set.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!ranks.length || !mesh.isMesh || (mesh.castShadow && mesh.receiveShadow)) return;
      const solid = [mesh.material].flat().some((one) => (one as THREE.MeshStandardMaterial).isMeshStandardMaterial && !one.transparent);
      if (solid) without.push(new THREE.Box3().setFromObject(mesh).getCenter(at).toArray().map(Math.round).join());
    });
    expect(without).toEqual([]);
  });
});
