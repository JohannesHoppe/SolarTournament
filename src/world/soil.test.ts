import { afterEach, describe, expect, it, vi } from 'vitest';
import { bedAt, raggedShadows, rockRead, SOIL_SIZE, soilHeights, type SoilKind, soilRead, soilTexture, soilTile } from './soil';

const SIZE = 256;

describe.each(['dust', 'ice', 'sand', 'rock'] as SoilKind[])('the small relief of a ground of %s', (kind) => {
  const heights = soilHeights(kind, SIZE);
  const tile = soilTile(kind, SIZE);

  it('wraps at its edges without a step: no steeper across a seam than anywhere inside', () => {
    const steps = (from: number, to: number) => Array.from({ length: SIZE }, (_, y) => Math.abs(heights[y * SIZE + from] - heights[y * SIZE + to]));
    const inside = Math.max(...Array.from({ length: SIZE - 1 }, (_, x) => Math.max(...steps(x, x + 1))));
    expect(Math.max(...steps(SIZE - 1, 0))).toBeLessThanOrEqual(inside);
  });

  it('is level on average, so far away, where its mipmaps blend, a ground neither leans nor darkens', () => {
    for (const channel of [0, 1, 2]) {
      let sum = 0;
      for (let k = channel; k < tile.length; k += 4) sum += tile[k];
      expect(sum / (SIZE * SIZE)).toBeCloseTo(128, -0.6);
    }
  });

  it('is steep enough somewhere for a low sun to draw it', () => {
    let steep = 0;
    for (let k = 0; k < tile.length; k += 4) if (Math.abs(tile[k] - 128) > 20) steep++;
    expect(steep / (SIZE * SIZE)).toBeGreaterThan(0.05);
  });
});

/** Stands in for the soil's worker: answers what it is sent as `answer` says. */
function soilWorker(answer: (worker: { onmessage: ((event: { data: Uint8Array }) => void) | null; onerror: (() => void) | null }) => void) {
  const state = { terminated: 0 };
  vi.stubGlobal('Worker', class {
    onmessage = null;
    onerror = null;
    onmessageerror = null;
    terminate() {
      state.terminated++;
    }
    postMessage() {
      queueMicrotask(() => answer(this));
    }
  });
  return state;
}

describe('the soil as a texture', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is level ground until its worker is done, then the baked tile, each kind made once', async () => {
    const state = soilWorker((worker) => worker.onmessage?.({ data: new Uint8Array(SOIL_SIZE * SOIL_SIZE * 4).fill(7) }));
    const texture = soilTexture('ice');
    const data = texture.image.data as Uint8Array;
    const version = texture.version;
    expect([data[0], data[1], data[2]]).toEqual([128, 128, 128]);
    await Promise.resolve();
    expect(data[0]).toBe(7);
    expect(texture.version).toBeGreaterThan(version);
    expect(state.terminated).toBe(1);
    expect(soilTexture('ice')).toBe(texture);
  });

  it('is baked here where its worker fails', async () => {
    soilWorker((worker) => worker.onerror?.());
    const data = soilTexture().image.data as Uint8Array;
    await Promise.resolve();
    expect(data.some((byte) => byte !== 128 && byte !== 255)).toBe(true);
  });
});

describe('the soil in a shader', () => {
  it('reads every layer at the place given', () => {
    expect(soilRead('vHere').match(/vec2 g = vHere;/g)).toHaveLength(4);
  });
  it('gives every bed of a rock face its own span, over the tile\'s edge too', () => {
    const lines = [-0.02, 0.1, 0.4, 0.9];
    expect([0.99, 0, 0.09, 0.11, 0.39, 0.5, 0.89, 0.95].map((at) => bedAt(at, lines))).toEqual([0, 0, 0, 1, 1, 2, 2, 3]);
    // the first line over the edge: what lies under it is the last bed's, from the tile before
    expect([0, 0.04, 0.06].map((at) => bedAt(at, [0.05, 0.5]))).toEqual([1, 1, 0]);
  });

  it('lays the rock upright on a steep face: every layer along both sides, its beds up the face, the small one close by alone', () => {
    const read = rockRead('vHere', 'up', 'plain');
    expect(read.match(/textureGrad\( rockMap, vHere\.zy /g)).toHaveLength(4);
    expect(read.match(/textureGrad\( rockMap, vHere\.xy /g)).toHaveLength(4);
    expect(read.split('if ( cragNear > 0.0 )')[1].match(/textureGrad/g)).toHaveLength(2);
  });

  it('moves the place a shadow is read at by the soil’s slopes, in the one read of the sun’s shadow', () => {
    const shader = raggedShadows('void main() {\n#include <lights_fragment_begin>\n}');
    expect(shader.match(/vDirectionalShadowCoord\[ i \] \+ directionalShadowMatrix\[ i \] \* ragged/g)).toHaveLength(1);
    expect(shader.indexOf('uniform mat4 directionalShadowMatrix')).toBeLessThan(shader.indexOf('void main() {'));
    expect(shader).not.toContain('#include <lights_fragment_begin>');
  });
});
