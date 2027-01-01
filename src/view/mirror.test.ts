import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bulbsOf, RoomMirror } from './mirror';

/** The names of what the last mirror was drawn of. */
const drawn = vi.hoisted((): string[] => []);
vi.mock('three', async (original) => {
  const three = await original<typeof THREE>();
  return { ...three, PMREMGenerator: class { fromScene = (scene: THREE.Scene) => { drawn.length = 0; scene.traverseVisible((part) => drawn.push(part.name)); return new three.WebGLRenderTarget(1, 1); }; } };
});

describe('what the polished things of a room mirror', () => {
  it('is the room while its mirror hangs, in place of a painted stand-in, and what they mirrored before once it is gone', () => {
    const [painted, own] = [new THREE.Texture(), new THREE.Texture()];
    painted.userData.standIn = true;
    const [enamel, visor] = [painted, own].map((envMap) => new THREE.MeshStandardMaterial({ envMap }));
    const set = new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry(), enamel), new THREE.Mesh(new THREE.BufferGeometry(), visor));
    const scene = new THREE.Scene().add(set);
    const mirror = new RoomMirror({} as THREE.WebGLRenderer, scene);
    mirror.bake(set, [], new THREE.Vector3());
    expect([enamel.envMap, visor.envMap]).toEqual([null, own]);
    expect(scene.environment).not.toBeNull();
    mirror.drop();
    expect([enamel.envMap, visor.envMap, scene.environment]).toEqual([painted, own, null]);
  });

  it('shows a bare bulb dimmer than it burns, a sign as it is, and leaves the bulb burning', () => {
    const plain = (color: THREE.Color, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ color, map, toneMapped: false });
    const bulb = plain(new THREE.Color(1.6, 1.5, 1.2));
    const set = new THREE.Group();
    for (const material of [bulb, bulb, plain(new THREE.Color(2, 2, 2), new THREE.Texture()), plain(new THREE.Color(0.8, 0.8, 0.8)), new THREE.MeshStandardMaterial()]) set.add(new THREE.Mesh(new THREE.BufferGeometry(), material));
    expect(bulbsOf(set)).toEqual([bulb]);
    new RoomMirror({} as THREE.WebGLRenderer, new THREE.Scene().add(set)).bake(set, [], new THREE.Vector3());
    expect(bulb.color.r).toBe(1.6);
  });
  it('leaves out the people and the lines of light too thin for it, and puts both back', () => {
    const [wall, line, someone] = ['wall', 'line', 'someone'].map((name) => Object.assign(new THREE.Group(), { name }));
    line.userData.thin = true;
    const set = new THREE.Group().add(wall, line);
    new RoomMirror({} as THREE.WebGLRenderer, new THREE.Scene().add(set, someone)).bake(set, [someone], new THREE.Vector3());
    expect(drawn.filter(Boolean)).toEqual(['wall']);
    expect([line.visible, someone.visible]).toEqual([true, true]);
  });
});
