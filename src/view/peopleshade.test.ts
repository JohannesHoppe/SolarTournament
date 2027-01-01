import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PEOPLE = 'public/assets/people';

interface Accessor { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }
interface Gltf {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  meshes?: { name?: string; primitives: { attributes: Record<string, number> }[] }[];
}

/** A binary glTF's description and its data (the format's two chunks). */
function read(file: string): { gltf: Gltf; data: Buffer } {
  const bytes = readFileSync(`${PEOPLE}/${file}`);
  const long = bytes.readUInt32LE(12);
  return { gltf: JSON.parse(bytes.toString('utf8', 20, 20 + long)) as Gltf, data: bytes.subarray(28 + long) };
}

/** The first number of every point of a FLOAT attribute. */
function firsts({ gltf, data }: ReturnType<typeof read>, index: number): number[] {
  const { bufferView, byteOffset = 0, count } = gltf.accessors[index];
  const view = gltf.bufferViews[bufferView];
  return Array.from({ length: count }, (_, k) => data.readFloatLE((view.byteOffset ?? 0) + byteOffset + k * (view.byteStride ?? 4)));
}

describe('the shade every figure carries (tools/people/shade.ts)', () => {
  // but the Derelict's frozen dead and the suits theirs are cut from: they drift in the open, out of the people's shader (view/frozen)
  const figures = readdirSync(PEOPLE).filter((file) => file.endsWith('.glb') && !/^(moves|frozen-\d+|suit-\w+)\.glb$/.test(file));

  it.each(figures)('%s has it on every point: how shut in it is, and from where light reaches it', (file) => {
    const figure = read(file);
    const parts = (figure.gltf.meshes ?? []).flatMap((mesh) => mesh.primitives);
    expect(parts.length).toBeGreaterThan(0);
    const shade: number[] = [];
    for (const { attributes } of parts) {
      const points = figure.gltf.accessors[attributes.POSITION].count;
      expect(figure.gltf.accessors[attributes._SHADE]?.count).toBe(points);
      expect(figure.gltf.accessors[attributes._OPEN]).toMatchObject({ count: points, type: 'VEC4' });
      shade.push(...firsts(figure, attributes._SHADE));
    }
    expect(shade.every((value) => value >= 0 && value <= 1)).toBe(true);
    // a body has open places and shut in ones: neither all lit nor all dark
    expect(shade.some((value) => value < 0.3)).toBe(true);
    expect(shade.some((value) => value > 0.6)).toBe(true);
  });
});
