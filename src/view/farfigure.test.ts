import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { farFigure, type FigurePart, type Reader } from './farfigure';

const part = (geometry: THREE.BufferGeometry, material: Partial<THREE.MeshStandardMaterialParameters> = {}): FigurePart => ({ geometry, material: new THREE.MeshStandardMaterial(material) });
const faces = (shape: THREE.BufferGeometry) => shape.index!.count / 3;

describe('a figure seen from across a room', () => {
  it('keeps the outline within a cell with a fraction of the faces', () => {
    const body = new THREE.CapsuleGeometry(0.25, 1.3, 24, 64).translate(0, 0.9, 0);
    const far = farFigure([part(body)], 0.05);
    expect(faces(far)).toBeLessThan(faces(body) / 2);
    expect(faces(far)).toBeGreaterThan(200);
    body.computeBoundingBox();
    far.computeBoundingBox();
    expect(far.boundingBox!.min.distanceTo(body.boundingBox!.min)).toBeLessThan(0.09);
    expect(far.boundingBox!.max.distanceTo(body.boundingBox!.max)).toBeLessThan(0.09);
    const normal = far.attributes.normal;
    for (let i = 0; i < normal.count; i++) expect(Math.sqrt(normal.getX(i) * normal.getX(i) + normal.getY(i) * normal.getY(i) + normal.getZ(i) * normal.getZ(i))).toBeCloseTo(1, 4);
  });

  it('carries each part’s color, tells the clothes apart, and leaves glass out', () => {
    const at = (x: number) => new THREE.BoxGeometry(0.3, 0.3, 0.3).translate(x, 0, 0);
    const far = farFigure([part(at(0), { name: 'gala_body', color: 0xff0000 }), part(at(1), { name: 'gala_cloth', color: 0x0000ff }), part(at(2), { name: 'glass', transparent: true, opacity: 0.4 })], 0.05);
    const { position, color, cloth } = far.attributes;
    for (let i = 0; i < position.count; i++) {
      const clothes = position.getX(i) > 0.5;
      expect(position.getX(i)).toBeLessThan(1.5);
      expect([color.getX(i), color.getZ(i), cloth.getX(i)]).toEqual(clothes ? [0, 1, 1] : [1, 0, 0]);
    }
  });

  it('takes the picture’s colors, and leaves out what is cut out of it', () => {
    const map = new THREE.Texture({ width: 2, height: 2 } as HTMLImageElement);
    // solid and green on its left half, empty on its right
    const read = (): Reader => (u, _v, out) => void out.set(0, 1, 0, u < 0.5 ? 1 : 0);
    const lock = new THREE.PlaneGeometry(1, 1, 20, 20);
    const far = farFigure([part(lock, { name: 'gala_opacity', map, alphaTest: 0.5 })], 0.05, read);
    const { position, color } = far.attributes;
    expect(faces(far)).toBeGreaterThan(100);
    for (const i of far.index!.array) {
      expect(position.getX(i)).toBeLessThan(0.06);
      expect(color.getY(i)).toBe(1);
    }
  });

  it('shows the outermost layer alone: no body through the clothes over it', () => {
    const [skin, dress] = [0.24, 0.25].map((radius) => new THREE.SphereGeometry(radius, 60, 40));
    const far = farFigure([part(dress, { name: 'gala_cloth', color: 0x0000ff }), part(skin, { name: 'gala_body', color: 0xff0000 })], 0.05);
    const { color, cloth } = far.attributes;
    let clean = 0;
    for (let i = 0; i < color.count; i++) if (color.getX(i) < 0.35 && cloth.getX(i) > 0.65) clean++;
    expect(clean / color.count).toBeGreaterThan(0.9);
  });
});
