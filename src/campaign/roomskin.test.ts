import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { SCENE_MUSIC, stageOf } from './scenes';

/** How far a texture may be read past its edge where it does not repeat (its width 1): what a rounding leaves. */
const PAST_EDGE = 0.02;

/** What is wrong with the way a mesh wears its textures: laid on without coordinates (one color of it everywhere), or read past the edge of a picture that does not repeat (its last pixels drawn out into stripes). */
function worn(mesh: THREE.Mesh): string[] {
  const uv = mesh.geometry.getAttribute('uv');
  return [mesh.material].flat().flatMap((one) => {
    const { map, roughnessMap, bumpMap, normalMap } = one as THREE.MeshStandardMaterial;
    const maps = [map, roughnessMap, bumpMap, normalMap].filter((texture) => !!texture);
    if (!maps.length) return [];
    if (!uv) return ['no coordinates'];
    return maps.flatMap((texture) => {
      texture.updateMatrix();
      const at = new THREE.Vector2();
      const [low, high] = [new THREE.Vector2(Infinity, Infinity), new THREE.Vector2(-Infinity, -Infinity)];
      for (let k = 0; k < uv.count; k++) {
        at.set(uv.getX(k), uv.getY(k)).applyMatrix3(texture.matrix);
        low.min(at);
        high.max(at);
      }
      const past = (wrap: THREE.Wrapping, from: number, to: number) => wrap === THREE.ClampToEdgeWrapping && (from < -PAST_EDGE || to > 1 + PAST_EDGE);
      // a surface not drawn in Node (see view/surfaces) says nothing of how it repeats
      if (!texture.image) return [];
      // a wall's or a ceiling's painted picture repeats along it and ends at its top and foot (see world/cladding)
      if (texture.wrapS === THREE.RepeatWrapping) return [];
      return past(texture.wrapS, low.x, high.x) || past(texture.wrapT, low.y, high.y) ? [`past its edge (${low.toArray().map((n) => n.toFixed(1)).join()} to ${high.toArray().map((n) => n.toFixed(1)).join()})`] : [];
    });
  });
}

describe('the surfaces of the rooms', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it.each((Object.keys(SCENE_MUSIC) as (keyof typeof SCENE_MUSIC)[]).map((name) => [name] as const))('are laid on as they were drawn, never one color or stripes: %s', (name) => {
    const { set } = stageOf(name);
    const wrong = new Set<string>();
    set.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      mesh.geometry.computeBoundingBox();
      const { min, max } = mesh.geometry.boundingBox!;
      for (const fault of worn(mesh)) wrong.add(`${mesh.name || mesh.parent?.name || 'mesh'} ${min.toArray().map(Math.round).join()} to ${max.toArray().map(Math.round).join()}: ${fault}`);
    });
    expect([...wrong]).toEqual([]);
  });
});
