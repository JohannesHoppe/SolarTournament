import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Measures how high the two sleeping Hosts of the Host deck reach over the pad they lie on
 * (`public/assets/people/extra-host.glb`, `extra-hostess.glb`, made by extras.py) and writes it as
 * `src/world/bodyshape.ts`, so a blanket lies on the very body under it (see src/world/bedding.ts).
 * Run with `node tools/people/heights.ts` once a figure changed; the unit test of world/bedding
 * fails while the table and the figures disagree.
 */

/** The table's grid in the body's frame (x across, z from the hips towards the head; units of 5 cm): its first point, its step, its columns and rows. */
export const GRID = { x: -6.5, z: -19.5, cell: 0.5, columns: 27, rows: 66 } as const;
/** One step of the table's heights (units); a height is one digit of base 36. */
export const STEP = 0.25;
/** The figures are in meters, a unit is 5 cm. */
const METER = 20;

type Triangle = [number[], number[], number[]];

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** The triangles of a figure's file (a binary glTF without compression), in its nodes' places. */
function triangles(file: string): Triangle[] {
  const bytes = readFileSync(file);
  const length = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + length).toString());
  const binary = bytes.subarray(28 + length);
  const read: Record<number, [number, (at: number) => number]> = {
    5120: [1, (at) => binary.readInt8(at)],
    5121: [1, (at) => binary.readUInt8(at)],
    5122: [2, (at) => binary.readInt16LE(at)],
    5123: [2, (at) => binary.readUInt16LE(at)],
    5125: [4, (at) => binary.readUInt32LE(at)],
    5126: [4, (at) => binary.readFloatLE(at)],
  };
  const values = (index: number): number[][] => {
    const accessor = gltf.accessors[index];
    const view = gltf.bufferViews[accessor.bufferView];
    const [size, get] = read[accessor.componentType];
    const count = COMPONENTS[accessor.type];
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return Array.from({ length: accessor.count }, (_, k) => Array.from({ length: count }, (_, c) => get(start + k * (view.byteStride ?? count * size) + c * size)));
  };
  const out: Triangle[] = [];
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue;
    const [scale, move] = [node.scale ?? [1, 1, 1], node.translation ?? [0, 0, 0]];
    for (const part of gltf.meshes[node.mesh].primitives) {
      const points = values(part.attributes.POSITION).map((p) => p.map((v, k) => v * scale[k] + move[k]));
      const corners = values(part.indices).flat();
      for (let i = 0; i < corners.length; i += 3) out.push([points[corners[i]], points[corners[i + 1]], points[corners[i + 2]]]);
    }
  }
  return out;
}

/** How high a figure reaches at every point of the grid, the highest within half a cell of it, in steps rounded up: a row of digits for every row, from the feet up. */
export function heights(file: string): string[] {
  const { x: x0, z: z0, cell, columns, rows } = GRID;
  // four times as fine, so the highest near a point is found
  const fine = 4;
  const [w, h] = [columns * fine, rows * fine];
  const top = new Float64Array(w * h);
  for (const triangle of triangles(file)) {
    // into the body's frame: the figure's head lies towards -z
    const [a, b, c] = triangle.map(([x, y, z]) => [((-x * METER - x0) / cell + 0.5) * fine - 0.5, ((-z * METER - z0) / cell + 0.5) * fine - 0.5, y * METER]);
    const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); j <= Math.min(h - 1, Math.max(a[1], b[1], c[1])); j++) {
      for (let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); i <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); i++) {
        const u = ((b[1] - c[1]) * (i - c[0]) + (c[0] - b[0]) * (j - c[1])) / area;
        const v = ((c[1] - a[1]) * (i - c[0]) + (a[0] - c[0]) * (j - c[1])) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        top[j * w + i] = Math.max(top[j * w + i], u * a[2] + v * b[2] + (1 - u - v) * c[2]);
      }
    }
  }
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => {
      let highest = 0;
      for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) highest = Math.max(highest, top[(row * fine + j) * w + column * fine + i]);
      return Math.min(35, Math.ceil(highest / STEP)).toString(36);
    }).join(''),
  );
}

export const figureFile = (figure: string) => new URL(`../../public/assets/people/extra-${figure}.glb`, import.meta.url).pathname;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const table = (figure: string) => `  ${figure}: [\n${heights(figureFile(figure)).map((row) => `    '${row}',\n`).join('')}  ],\n`;
  writeFileSync(
    new URL('../../src/world/bodyshape.ts', import.meta.url),
    `/**
 * How high the sleeping Hosts reach over the pad they lie on, measured on their figures by
 * tools/people/heights.ts, never by hand: a row for every ${GRID.cell} units along the body from its feet up,
 * a digit of base 36 for every ${GRID.cell} units across it, each ${STEP} units high.
 */
export const BODY_GRID = ${JSON.stringify(GRID).replace(/"(\w+)":/g, ' $1: ').replace('}', ' }').replace(/ {2}/g, ' ')} as const;
export const BODY_STEP = ${STEP};
export const BODY_SHAPES = {
${table('host')}${table('hostess')}} as const;
`,
  );
}
