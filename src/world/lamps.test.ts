import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hangLamps, intensityAt, type Lamp, setLampShadows, shadowed } from './lamps';

const lamp = (rank?: number): Lamp => ({ at: [0, 80, 0], aim: [0, 0, 0], color: 0xffd9a8, level: 2, angle: 1, penumbra: 0.6, reach: 300, rank });

describe('a room’s lamps', () => {
  it('hang as spotlights at their bulbs, aimed, falling off with the square of the distance, lighting what lies at their aim as brightly as asked', () => {
    const room = new THREE.Group();
    const [spot] = hangLamps(room, [lamp(0)], [{ at: [10, 40, -60], color: 0xff9d00, level: 0.5, reach: 60 }]);
    expect(spot.position.toArray()).toEqual([0, 80, 0]);
    expect(spot.target.position.toArray()).toEqual([0, 0, 0]);
    expect(spot.target.parent).toBe(room);
    expect(spot.decay).toBe(2);
    expect(spot.angle).toBe(1);
    expect(spot.penumbra).toBe(0.6);
    // the level at the aim, 80 units away: intensity over the distance squared
    expect(spot.intensity / (80 * 80)).toBeCloseTo(2);
    expect(intensityAt(3, 10)).toBe(300);
    // and the sign's glow before the sign: no other light, none the room throws by itself
    const lights = room.children.filter((child) => (child as THREE.Light).isLight);
    expect(lights).toHaveLength(2);
    expect(lights[1].position.toArray()).toEqual([10, 40, -60]);
    expect((lights[1] as THREE.PointLight).decay).toBe(2);
  });

  it('shine under their rim onto the walls and through a shade of cloth onto the ceiling, from the bulb itself and by a share of its light', () => {
    const room = new THREE.Group();
    const spots = hangLamps(room, [{ ...lamp(0), wide: 0.5, through: 0.1 }]);
    expect(spots).toHaveLength(1);
    const [cone, rim, cloth] = room.children.filter((child) => (child as THREE.Light).isLight) as [THREE.SpotLight, THREE.SpotLight, THREE.PointLight];
    expect(cone).toBe(spots[0]);
    // nearly level with the bulb, never above it, and without a shadow of its own
    expect(rim.angle).toBeGreaterThan(1.4);
    expect(rim.angle).toBeLessThan(Math.PI / 2);
    expect(rim.castShadow || cloth.castShadow).toBe(false);
    expect(rim.intensity / cone.intensity).toBeCloseTo(0.5);
    expect(cloth.intensity / cone.intensity).toBeCloseTo(0.1);
    // a caged lamp does so by itself, a can never
    const lights = (look: 'cage' | 'spot') => {
      const other = new THREE.Group();
      hangLamps(other, [{ ...lamp(0), housing: { look, off: 4 } }]);
      return other.children.filter((child) => (child as THREE.Light).isLight).length;
    };
    expect([lights('cage'), lights('spot')]).toEqual([2, 1]);
    for (const light of [rim, cloth]) expect(light.position.toArray()).toEqual(cone.position.toArray());
  });

  it('cast shadows by their rank as the picture’s quality affords, into maps of its size, made anew when the size changes', () => {
    const room = new THREE.Group();
    const [first, second, never] = hangLamps(room, [lamp(0), lamp(1), lamp()]);
    setLampShadows(2, 1024);
    expect([first.castShadow, second.castShadow, never.castShadow]).toEqual([true, true, false]);
    expect(first.shadow.mapSize.x).toBe(1024);
    first.shadow.map = new THREE.WebGLRenderTarget(1, 1);
    setLampShadows(1, 512);
    expect([first.castShadow, second.castShadow, never.castShadow]).toEqual([true, false, false]);
    expect(first.shadow.mapSize.x).toBe(512);
    expect(first.shadow.map).toBeNull();
    setLampShadows(0, 0);
    expect(first.castShadow).toBe(false);
    // a lamp hung later takes the budget as it stands
    setLampShadows(3, 1024);
    const [late] = hangLamps(room, [lamp(2)]);
    expect(late.castShadow).toBe(true);
    expect(late.shadow.mapSize.x).toBe(1024);
    setLampShadows(0, 0);
  });

  it('shadow what is solid in a set, never what is light itself or see-through', () => {
    const set = new THREE.Group();
    const solid = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true }));
    const mixed = new THREE.Mesh(new THREE.BoxGeometry(), [new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial()]);
    // loose hair and its thin, half see-through ends: in the shade of the head they lie on, no shade on the face
    const [hair, ends] = [new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true }))];
    hair.userData.shadowless = ends.userData.shadowless = true;
    set.add(solid, bulb, glass, mixed, hair, ends, new THREE.Sprite());
    shadowed(set);
    expect([solid.castShadow, solid.receiveShadow]).toEqual([true, true]);
    for (const loose of [hair, ends]) expect([loose.castShadow, loose.receiveShadow]).toEqual([false, true]);
    expect([bulb.castShadow, glass.castShadow, mixed.castShadow]).toEqual([false, false, false]);
  });
});
