import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hangLamps, intensityAt, type Lamp, setLampShadows, shadowed } from './lamps';

const lamp = (rank?: number, bounce?: number): Lamp => ({ at: [0, 80, 0], aim: [0, 0, 0], color: 0xffd9a8, level: 2, angle: 1, penumbra: 0.6, reach: 300, rank, bounce });

describe('a room’s lamps', () => {
  it('hang as spotlights at their bulbs, aimed, falling off with the square of the distance, lighting what lies at their aim as brightly as asked', () => {
    const room = new THREE.Group();
    const [spot] = hangLamps(room, [lamp(0, 0.2)], [{ at: [10, 40, -60], color: 0xff9d00, level: 0.5, reach: 60 }]);
    expect(spot.position.toArray()).toEqual([0, 80, 0]);
    expect(spot.target.position.toArray()).toEqual([0, 0, 0]);
    expect(spot.target.parent).toBe(room);
    expect(spot.decay).toBe(2);
    expect(spot.angle).toBe(1);
    expect(spot.penumbra).toBe(0.6);
    // the level at the aim, 80 units away: intensity over the distance squared
    expect(spot.intensity / (80 * 80)).toBeCloseTo(2);
    expect(intensityAt(3, 10)).toBe(300);
    // its bounce an even point light at the bulb, and the sign's spill before the sign
    const points = room.children.filter((child): child is THREE.PointLight => (child as THREE.PointLight).isPointLight);
    expect(points).toHaveLength(2);
    expect(points[0].decay).toBe(0);
    expect(points[0].intensity).toBeCloseTo(0.4);
    expect(points[1].position.toArray()).toEqual([10, 40, -60]);
    expect(points[1].decay).toBe(2);
    // a bounce from the room's middle where the lamp says so
    const middle = new THREE.Group();
    hangLamps(middle, [{ ...lamp(undefined, 0.3), bounceAt: [5, 20, -5] }]);
    const bounce = middle.children.find((child): child is THREE.PointLight => (child as THREE.PointLight).isPointLight)!;
    expect(bounce.position.toArray()).toEqual([5, 20, -5]);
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
    set.add(solid, bulb, glass, mixed, new THREE.Sprite());
    shadowed(set);
    expect([solid.castShadow, solid.receiveShadow]).toEqual([true, true]);
    expect([bulb.castShadow, glass.castShadow, mixed.castShadow]).toEqual([false, false, false]);
  });
});
