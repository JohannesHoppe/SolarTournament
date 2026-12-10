import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boxContact, rayBox, rayHull, touchHull, type HullBox } from './boxes';
import { setFromAxisAngle } from '../detthree';

const axisAngle = (axis: THREE.Vector3, angle: number) => setFromAxisAngle(new THREE.Quaternion(), axis, angle);

const half = new THREE.Vector3(10, 4, 2);
const normal = new THREE.Vector3();
const closest = new THREE.Vector3();

describe('a sphere against a box', () => {
  it('misses a box farther than its radius, and touches it at the closest point with the outward normal', () => {
    expect(boxContact(new THREE.Vector3(0, 0, 5), half, 3, normal, closest)).toBeNull();
    // exactly the radius away is no touch
    expect(boxContact(new THREE.Vector3(0, 0, 5), half, 3 - 1e-9, normal, closest)).toBeNull();
    expect(boxContact(new THREE.Vector3(0, 0, 4), half, 3, normal, closest)).toBe(closest);
    expect(closest.toArray()).toEqual([0, 0, 2]);
    expect(normal.toArray()).toEqual([0, 0, 1]);
  });

  it('beyond a corner, the normal points from the corner to the center', () => {
    expect(boxContact(new THREE.Vector3(11, 5, 0), half, 2, normal, closest)).not.toBeNull();
    expect(closest.toArray()).toEqual([10, 4, 0]);
    expect(normal.x).toBeCloseTo(Math.SQRT1_2, 12);
    expect(normal.y).toBeCloseTo(Math.SQRT1_2, 12);
    expect(normal.z).toBe(0);
  });

  it('a center inside goes out through the nearest face, on either side', () => {
    // 1 from the +z face (z extent 2), far from the others
    boxContact(new THREE.Vector3(3, 1, 1), half, 0.5, normal, closest);
    expect(normal.toArray()).toEqual([0, 0, 1]);
    expect(closest.toArray()).toEqual([3, 1, 2]);
    boxContact(new THREE.Vector3(-9.5, 0, 0), half, 0.5, normal, closest);
    expect(normal.toArray()).toEqual([-1, 0, 0]);
    expect(closest.toArray()).toEqual([-10, 0, 0]);
    boxContact(new THREE.Vector3(0, -3.9, 0), half, 0.5, normal, closest);
    expect(normal.toArray()).toEqual([0, -1, 0]);
    expect(closest.toArray()).toEqual([0, -4, 0]);
  });

  it('the very center of a cube goes out along the first axis, the positive way', () => {
    boxContact(new THREE.Vector3(), new THREE.Vector3(1, 1, 1), 0.5, normal, closest);
    expect(normal.toArray()).toEqual([1, 0, 0]);
    expect(closest.toArray()).toEqual([1, 0, 0]);
  });
});

describe('a ray into a box', () => {
  it('counts the steps to the near face, 0 from inside, null when it misses or points away', () => {
    expect(rayBox(new THREE.Vector3(-20, 0, 0), new THREE.Vector3(2, 0, 0), half)).toBe(5);
    expect(rayBox(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), half)).toBe(0);
    expect(rayBox(new THREE.Vector3(-20, 0, 0), new THREE.Vector3(-1, 0, 0), half)).toBeNull();
    expect(rayBox(new THREE.Vector3(-20, 5, 0), new THREE.Vector3(1, 0, 0), half)).toBeNull();
    // a slanted ray that passes the box's corner
    expect(rayBox(new THREE.Vector3(-20, 0, 0), new THREE.Vector3(1, 1, 0), half)).toBeNull();
    // and one that strikes the top face
    expect(rayBox(new THREE.Vector3(0, 10, 0), new THREE.Vector3(0.5, -1, 0), half)).toBe(6);
  });
});

/** A hull of two boxes: a long spine along x and a tower above its end, turned 45° about z. */
const hull: HullBox[] = [
  { center: new THREE.Vector3(0, 0, 0), turn: new THREE.Quaternion(), half: new THREE.Vector3(10, 1, 1) },
  { center: new THREE.Vector3(8, 4, 0), turn: axisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 4), half: new THREE.Vector3(1, 1, 1) },
];

describe('a hull built of boxes', () => {
  const pose = { position: new THREE.Vector3(100, 0, 0), quaternion: axisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2) };

  it('a sphere touching the hull is pushed out to its radius beyond the surface, along the world normal', () => {
    // the hull turned 90° about y: its spine runs along world -z..+z through x = 100, its top at y = 1
    const position = new THREE.Vector3(100, 1.5, 3);
    expect(touchHull(hull, pose, position, 1, normal)).toBe(true);
    expect(normal.x).toBeCloseTo(0, 12);
    expect(normal.y).toBeCloseTo(1, 12);
    expect(normal.z).toBeCloseTo(0, 12);
    expect(position.x).toBeCloseTo(100, 12);
    expect(position.y).toBeCloseTo(2, 12);
    expect(position.z).toBeCloseTo(3, 12);
  });

  it('a sphere clear of the hull is left where it is', () => {
    const position = new THREE.Vector3(100, 3, -3);
    expect(touchHull(hull, pose, position, 1, normal)).toBe(false);
    expect(position.toArray()).toEqual([100, 3, -3]);
  });

  it('a box with a turn of its own answers in its own frame: the tower\'s slanted face', () => {
    const tower = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    // the tower, a cube of side 2 turned 45° about z, at (8, 4): its corner points along +x at 8 + √2
    const position = new THREE.Vector3(8 + 1.6, 4 + 0.5, 0);
    expect(touchHull(hull, tower, position, 0.5, normal)).toBe(true);
    // pushed out along a face's normal, which is diagonal in the world
    expect(Math.abs(normal.x)).toBeCloseTo(Math.SQRT1_2, 9);
    expect(Math.abs(normal.y)).toBeCloseTo(Math.SQRT1_2, 9);
    // and now just touches: no deeper than the radius
    expect(touchHull(hull, tower, position.clone(), 0.5 - 1e-6, normal)).toBe(false);
  });

  it('a beam meets the nearest box of the hull, nearer than its reach', () => {
    const origin = new THREE.Vector3(100, 20, -8);
    const down = new THREE.Vector3(0, -1, 0);
    // the tower stands over the spine's end at hull x = 8, world z = -8 after the turn
    const distance = rayHull(hull, pose, origin, down, 1000)!;
    // the tower's top corner (turned 45°) lies √2 above its middle at y = 4
    expect(distance).toBeCloseTo(20 - 4 - Math.SQRT2, 9);
    // beyond its reach it misses
    expect(rayHull(hull, pose, origin, down, 10)).toBeNull();
    // a beam beside the hull misses
    expect(rayHull(hull, pose, new THREE.Vector3(110, 20, 0), down, 1000)).toBeNull();
  });
});
