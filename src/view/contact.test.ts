import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blur, CONTACT_DARK, darkness, FINEST_TEXEL, grid, LOOK_FROM, masks, MOST_TEXELS, outline, PEOPLE_DARK, PEOPLE_DARK_LIT, SHADE_DARK, SHADE_HEIGHT, sheet, SHEET_LIFT } from './contact';

/** RGBA bytes of `count` texels, each texel's first byte from `first`. */
const bytes = (first: readonly number[]) => {
  const out = new Uint8Array(first.length * 4);
  first.forEach((value, i) => out.fill(value, i * 4, i * 4 + 4));
  return out;
};
/** The first byte of a depth at `height` over the surface (see masks). */
const depthAt = (height: number) => Math.floor(((height - LOOK_FROM) / (SHADE_HEIGHT - LOOK_FROM)) * 256);

describe('contact shadows', () => {
  it('bake a surface on a grid no finer than a texel of 2.5 cm and no larger than its most texels', () => {
    expect(grid({ y: 0, rect: [-10, -5, 10, 5] })).toEqual({ width: 40, depth: 20, texel: FINEST_TEXEL });
    const hall = grid({ y: 0, rect: [-1000, -500, 1000, 500] });
    expect(hall.width).toBe(MOST_TEXELS);
    expect(hall.texel).toBeCloseTo(2000 / MOST_TEXELS);
  });

  it('read what stands on a surface from below: inside something solid, low over it or overhanging it, or nothing', () => {
    // texels: open floor; inside a crate (its lid seen from inside); under a low shelf (its underside, 20 cm up); under a table (75 cm up); off the surface (a hole)
    const slab = bytes([0, 0, 0, 0, 255]);
    const back = bytes([255, depthAt(8), 255, 255, 255]);
    const front = bytes([255, 255, depthAt(4), depthAt(15), 255]);
    const { surface, contact, shade } = masks(slab, back, front, 5);
    expect(Array.from(surface)).toEqual([1, 1, 1, 1, 0]);
    expect(Array.from(contact)).toEqual([0, 1, 1, 0, 0]);
    expect(Array.from(shade)).toEqual([0, 1, 1, 1, 0]);
  });

  it('blur keeps what it spreads and spreads it evenly round a point', () => {
    const values = new Float32Array(21 * 21);
    values[10 * 21 + 10] = 1;
    blur(values, 21, 21, 3);
    const total = values.reduce((sum, value) => sum + value, 0);
    expect(total).toBeCloseTo(1, 5);
    expect(values[10 * 21 + 10]).toBeGreaterThan(values[10 * 21 + 13]);
    expect(values[10 * 21 + 13]).toBeCloseTo(values[13 * 21 + 10], 6);
    expect(values[10 * 21 + 13]).toBeCloseTo(values[10 * 21 + 7], 6);
    // a radius under a texel leaves the values as they are
    const still = new Float32Array([0, 1, 0]);
    expect(Array.from(blur(still, 3, 1, 0.5))).toEqual([0, 1, 0]);
  });

  it('darken the surface round what stands on it, most right at its foot, and never off the surface', () => {
    const [width, depth] = [40, 1];
    const surface = new Float32Array(width).fill(1);
    surface[39] = 0;
    const contact = new Float32Array(width);
    const shade = new Float32Array(width);
    for (let k = 10; k < 14; k++) contact[k] = shade[k] = 1;
    const dark = darkness(surface, contact, shade, width, depth, 0.5);
    expect(dark[12]).toBeGreaterThan(dark[16]);
    expect(dark[16]).toBeGreaterThan(dark[30]);
    expect(Math.max(...dark)).toBeLessThanOrEqual(1 - (1 - CONTACT_DARK) * (1 - SHADE_DARK) + 1e-6);
    expect(dark[39]).toBe(0);
  });

  it('take the people’s whole outline into the shade, darker where no lamp throws their shadow', () => {
    const [width, depth] = [60, 1];
    const people = outline(bytes(Array.from({ length: width }, (_, k) => (k >= 20 && k < 30 ? 0 : 255))), width);
    expect(people[25]).toBe(1);
    expect(people[5]).toBe(0);
    const none = () => new Float32Array(width);
    const surface = new Float32Array(width).fill(1);
    const lit = darkness(surface, none(), none(), width, depth, 0.5);
    const unlit = darkness(surface, none(), none(), width, depth, 0.5, people);
    expect(lit[25]).toBe(0);
    expect(unlit[25]).toBeGreaterThan(0.2);
    expect(unlit[25]).toBeLessThanOrEqual(PEOPLE_DARK);
    // lighter beside the lamps' shadows, but there
    const beside = darkness(surface, none(), none(), width, depth, 0.5, outline(bytes(Array.from({ length: width }, (_, k) => (k >= 20 && k < 30 ? 0 : 255))), width), PEOPLE_DARK_LIT);
    expect(beside[25]).toBeGreaterThan(0.15);
    expect(beside[25]).toBeLessThan(unlit[25]);
    // wider than the outline itself
    expect(unlit[33]).toBeGreaterThan(0);
  });

  it('lay the sheet flat over the surface, see-through black, its rows turned as the bake reads them', () => {
    const dark = new Float32Array([1, 0, 0, 0.5]);
    const mesh = sheet({ y: 3, rect: [0, 0, 20, 10] }, dark, 2, 2);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    for (const [got, want] of [[box.min, [0, 3 + SHEET_LIFT, 0]], [box.max, [20, 3 + SHEET_LIFT, 10]]] as const) got.toArray().forEach((value, k) => expect(value).toBeCloseTo(want[k], 5));
    const normal = mesh.geometry.getAttribute('normal');
    expect(normal.getY(0)).toBeCloseTo(1);
    const material = mesh.material as THREE.MeshBasicMaterial;
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    // the bake's first row (-z) is the texture's last
    const data = (material.alphaMap as THREE.DataTexture).image.data as Uint8Array;
    expect(Array.from(data.filter((_, i) => i % 4 === 0))).toEqual([0, 128, 255, 0]);
    expect(mesh.castShadow).toBe(false);
  });
});
