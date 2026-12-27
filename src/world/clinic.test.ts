import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { brushedPixels, CLEAR, CLINIC_SIZE, coat, coatPixels, cushion, deckMirror, drape, enamel, floorPixels, lidGlass, mistAt, MISTED, mistPixels, panelPixels, resin, stainless, wool, woolPixels } from './clinic';

/**
 * The Ministry's clinical surfaces (world/clinic): computed pixel by pixel, the same from a seed
 * every time; the panels' grooves, the floor's joints and the wool's twill where they belong, the
 * lids' glass clear over the middle and misted at the rims, and a blanket that lies over what it
 * covers and hangs over the pad's edges.
 */

const S = CLINIC_SIZE;
const lum = (data: Uint8Array, x: number, y: number) => data[(y * S + x) * 4 + 1];
const rough = (data: Uint8Array, x: number, y: number) => data[(y * S + x) * 4 + 1] / 255;

describe('the Ministry’s clinical surfaces', () => {
  it('draws the same pixels from the same seed, and others from another', () => {
    for (const make of [panelPixels, coatPixels, floorPixels, woolPixels, brushedPixels]) {
      expect(make(7).color).toEqual(make(7).color);
      expect(make(7).color).not.toEqual(make(8).color);
    }
    expect(mistPixels(3).alpha).toEqual(mistPixels(3).alpha);
  });

  it('coats the furniture in the same white enamel without a seam', () => {
    const { color, heights } = coatPixels(1);
    for (const x of [0, 40, S / 2]) expect(Math.abs(lum(color, x, 0) - lum(panelPixels(1).color, 40, 60))).toBeLessThan(8);
    expect(new Set(heights).size).toBe(1);
    expect(coat(1, 0xffffff)).toBe(coat(1, 0xffffff));
  });

  it('grooves the wall panels a meter apart, dark and rougher in the groove, smooth white enamel on the face', () => {
    const { color, orm, heights } = panelPixels(1);
    // the groove at the tile's edge and a panel's width in; the face between
    for (const x of [0, S / 2]) {
      expect(lum(color, x, 60)).toBeLessThan(lum(color, x + 30, 60) * 0.7);
      expect(rough(orm, x, 60)).toBeGreaterThan(rough(orm, x + 30, 60));
      expect(heights[60 * S + x]).toBe(0);
    }
    expect(lum(color, 40, 60)).toBeGreaterThan(200);
    expect(rough(orm, 40, 60)).toBeLessThan(0.4);
    // its seam across the tile's foot, and nothing of the metal in enamel
    expect(lum(color, 40, 0)).toBeLessThan(lum(color, 40, 60) * 0.7);
    expect(orm[(60 * S + 40) * 4 + 2]).toBe(0);
  });

  it('lays the floor in sheets of a meter, each a shade of its own, polished, their welds darker and matt', () => {
    const { color, orm } = floorPixels(2);
    const tile = S / 2;
    expect(lum(color, tile, 20)).toBeLessThan(lum(color, tile + 20, 20) - 30);
    expect(rough(orm, tile, 20)).toBeGreaterThan(0.7);
    // what most of a sheet is: scratches and worn lanes aside
    const median = (i: number, j: number) => Array.from({ length: 400 }, (_, k) => rough(orm, i * tile + 14 + (k % 20) * 5, j * tile + 14 + Math.floor(k / 20) * 5)).sort((a, b) => a - b)[200];
    const faces = [0, 1].flatMap((i) => [0, 1].map((j) => median(i, j)));
    for (const face of faces) expect(face).toBeLessThan(0.32);
    expect(new Set(faces).size).toBeGreaterThan(1);
  });

  it('weaves the wool in a twill, its ribs on the diagonal every eight threads, and matt', () => {
    const { heights, orm } = woolPixels(3);
    expect(heights[10 * S + 10]).toBeCloseTo(heights[18 * S + 10], 5);
    expect(heights[10 * S + 10]).toBeCloseTo(heights[11 * S + 9], 5);
    expect(heights[10 * S + 10]).not.toBeCloseTo(heights[10 * S + 14], 1);
    expect(rough(orm, 5, 5)).toBeGreaterThan(0.85);
  });

  it('brushes the stainless steel along u: all metal, each row a shade of its own', () => {
    const { color, orm } = brushedPixels(4);
    expect(orm[2]).toBe(255);
    const rowA = [0, 50, 100].map((x) => lum(color, x, 10));
    const across = [0, 50, 100].map((y) => lum(color, 10, y));
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect(spread(across)).toBeGreaterThan(spread(rowA));
  });

  it('keeps the lids’ glass clear over the middle and misted at the rims, its drops only where the mist is', () => {
    expect(mistAt(0.5, 0.5)).toBe(0);
    expect(mistAt(0, 0.5)).toBeCloseTo(1, 5);
    expect(mistAt(0.5, 0)).toBeCloseTo(0.6, 5);
    const { alpha, orm } = mistPixels(5);
    const at = (data: Uint8Array, x: number, y: number) => data[(y * S + x) * 4 + 1] / 255;
    expect(at(alpha, S / 2, S / 2)).toBeCloseTo(CLEAR, 1);
    expect(at(orm, S / 2, S / 2)).toBeLessThan(0.06);
    // across the clear middle not a drop
    for (let x = S * 0.35; x < S * 0.65; x++) for (let y = S * 0.2; y < S * 0.8; y += 7) expect(at(alpha, Math.floor(x), Math.floor(y))).toBeCloseTo(CLEAR, 1);
    // at the rim: misted, rough, a drop's clear spot here and there
    let misted = 0;
    let clearer = 0;
    for (let y = 0; y < S; y++) {
      const a = at(alpha, 1, y);
      if (a > MISTED * 0.8) misted++;
      if (a < MISTED * 0.9) clearer++;
    }
    expect(misted).toBeGreaterThan(S / 2);
    expect(clearer).toBeGreaterThan(0);
  });

  it('lays a blanket over what it covers, never lower than its thickness, its edges hanging over the pad’s sides and its foot', () => {
    const rise = (x: number, z: number) => (Math.abs(x) < 3 && z < 0 ? 5 : 0);
    const cloth = drape(18, 24, rise, 5, 1);
    const box = new THREE.Box3().setFromBufferAttribute(cloth.attributes.position as THREE.BufferAttribute);
    expect(box.max.y).toBeCloseTo(5.5, 5);
    expect(box.min.y).toBeCloseTo(0.5 - 5, 5);
    expect(box.max.x).toBeCloseTo(9.4, 5);
    expect(box.min.z).toBeCloseTo(-12.4, 5);
    expect(box.max.z).toBeCloseTo(12, 5);
    // over the body it lies on it, beside it flat on the pad, at the head's edge flat
    const position = cloth.attributes.position;
    const normal = cloth.attributes.normal;
    let up = 0;
    let over = 0;
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (Math.abs(x) < 2 && z < -2 && z > -11) expect(y, `${x}, ${z}`).toBeCloseTo(5.5, 5);
      if (Math.abs(x) > 5 && Math.abs(x) < 8.5 && z > 1 && z < 11) expect(y).toBeCloseTo(0.5, 5);
      if (Math.abs(x) < 8.5 && z > -11 && z < 11) {
        over++;
        if (normal.getY(i) > 0) up++;
      }
    }
    // its top faces up
    expect(up / over).toBeGreaterThan(0.95);
  });

  it('makes each material once, the glass see-through and drawn on both sides, what polishes mirror the deck', () => {
    expect(enamel(1)).toBe(enamel(1));
    expect(enamel(1, 0x223344)).not.toBe(enamel(1));
    expect(resin(1).roughnessMap).not.toBeNull();
    expect(wool(1, 0x334466).color.getHex()).toBe(0x334466);
    expect(cushion(1, 0x223344).roughness).toBeLessThan(1);
    expect(stainless(1).metalness).toBe(1);
    const glass = lidGlass(1);
    expect([glass.transparent, glass.depthWrite, glass.side]).toEqual([true, false, THREE.DoubleSide]);
    expect(glass.alphaMap).not.toBeNull();
    expect(deckMirror()).toBeInstanceOf(THREE.CubeTexture);
  });
});
