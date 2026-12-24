import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { archBody, type ArchForm, archRibs, crownHalf, RIB_HALF } from './arch';
import { ICE_BRIDGE } from './battlefield';
import { ICE_ARCHES } from './crack';
import { ROCK_ARCH } from './throat';

/** A natural arch is struck where it is seen: the boxes a ship meets and the body drawn follow one line. */
describe.each<[string, ArchForm]>([
  ['across the Crack', ICE_ARCHES[0]],
  ['in its gorge', ICE_ARCHES[1]],
  ['over the Throat', ROCK_ARCH],
  ['over a gorge at Valhalla', ICE_BRIDGE],
])('the arch %s', (_name, form) => {
  const ribs = archRibs(form);
  const boxes = ribs.map(({ position, orientation, scale }) => ({
    into: new THREE.Matrix4().compose(position, orientation, new THREE.Vector3(1, 1, 1)).invert(),
    half: crownHalf(form).multiplyScalar(scale),
  }));
  const p = new THREE.Vector3();
  /** How far a point lies outside the nearest rib (units), 0 inside one. */
  const outside = (point: THREE.Vector3) =>
    Math.min(...boxes.map(({ into, half }) => {
      p.copy(point).applyMatrix4(into);
      const [x, y, z] = [Math.max(0, Math.abs(p.x) - half.x), Math.max(0, Math.abs(p.y) - half.y), Math.max(0, Math.abs(p.z) - half.z)];
      return Math.sqrt(x * x + y * y + z * z);
    }));

  it('bears as one: each rib lies into the next, thickest at the feet, and its crown stands highest', () => {
    expect(ribs.length).toBeGreaterThan(6);
    for (let i = 1; i < ribs.length; i++) {
      const long = crownHalf(form).x * Math.min(ribs[i].scale, ribs[i - 1].scale);
      expect(ribs[i].position.distanceTo(ribs[i - 1].position)).toBeLessThan(2 * long);
    }
    const crown = ribs.findIndex(({ position }) => position.lengthSq() === 0);
    expect(ribs[crown].scale).toBe(1);
    for (const { position, scale } of ribs) {
      expect(position.y).toBeLessThanOrEqual(0);
      expect(scale).toBeGreaterThanOrEqual(1);
    }
    expect(Math.min(ribs[0].scale, ribs.at(-1)!.scale)).toBeGreaterThan(1.3);
  });

  const { geometry } = archBody(form);
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;

  it('is drawn where it collides, no point farther outside than a third of its thickness', () => {
    const point = new THREE.Vector3();
    let worst = 0;
    // the feet's last stretch lies deep in the walls
    for (let i = Math.round(at.count / 10); i < 0.9 * at.count; i += 31) worst = Math.max(worst, outside(point.fromBufferAttribute(at, i)) / form.thick);
    expect(worst).toBeLessThan(0.67);
  });

  it('leaves no box standing far out of it: rays from outside meet the ice about where they meet the ribs', () => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    let far = 0;
    let all = 0;
    for (const { position, orientation, scale } of ribs.slice(1, -1)) {
      const half = RIB_HALF.clone().multiplyScalar((form.thick / RIB_HALF.y) * scale);
      for (const axis of ['y', 'z'] as const) for (const side of [-1, 1]) for (const off of [-0.5, 0, 0.5]) {
        const out = new THREE.Vector3();
        out[axis] = side;
        const from = new THREE.Vector3();
        from[axis] = side * 4 * half[axis];
        from[axis === 'y' ? 'z' : 'y'] = off * half[axis === 'y' ? 'z' : 'y'];
        ray.set(from.applyQuaternion(orientation).add(position), out.negate().applyQuaternion(orientation));
        const hit = ray.intersectObject(mesh)[0];
        all++;
        if (!hit || Math.abs(hit.distance - 3 * half[axis]) > 0.6 * half.y) far++;
      }
    }
    expect(far / all).toBeLessThan(0.08);
  });

  it('faces outwards all round', () => {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let volume = 0;
    for (let i = 0; i < at.count; i += 3) volume += a.fromBufferAttribute(at, i).dot(b.fromBufferAttribute(at, i + 1).cross(c.fromBufferAttribute(at, i + 2)));
    expect(volume).toBeGreaterThan(0);
  });
});
