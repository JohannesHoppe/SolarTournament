import * as THREE from 'three';
import { Randomizer } from '../random';
import { hazeUniforms } from '../view/haze';
import { type GroundGrid, gridHeight } from './groundlod';
import { Noise } from './noise';

/**
 * Stones strewn over a world's ground, thrown out by its impacts or broken off its ice: many as
 * large as a boot locker, few as large as a rover, half sunk into the dust, thick in some
 * stretches and hardly any in others, none where a site was cleared. They give the eye a scale
 * and something to pass by. Looks only (smaller than anything that collides), from a fixed seed,
 * standing on the ground as it is drawn (see world/groundlod), in chunks of one draw call each,
 * drawn only near enough to show (STONES_REACH).
 */

/** Stones over a place's ground, and the chunks along each edge of it. */
const STONES = 60000;
const CHUNKS = 16;
/** A stone's size (units, 50 cm to 8 m), most of them near the small end. */
const STONE_MIN = 10;
const STONE_MAX = 160;
/** How far a chunk's stones are drawn from the eye (units, 1.5 km): the largest is some 5 px high there. */
const STONES_REACH = 30000;

/** A few broken shapes, each a facetted lump one unit in radius, flattened towards its base. */
function shapes(r: Randomizer): THREE.BufferGeometry[] {
  return Array.from({ length: 3 }, () => {
    const shape = new THREE.IcosahedronGeometry(1, 1);
    const p = shape.getAttribute('position');
    const noise = new Noise(r.nextInt());
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const out = 1 + 0.55 * noise.sample(x * 1.3 + 7, y * 1.3 + 7, z * 1.3 + 7);
      p.setXYZ(i, x * out * 1.1, y * out * 0.75, z * out * 0.9);
    }
    shape.computeVertexNormals();
    return shape;
  });
}

/** Every ground's stones share one material, each stone's tone its own (see groundStones). */
const stone = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.02, flatShading: true });
stone.onBeforeCompile = (shader) => hazeUniforms(shader, stone);
/** The picture's quality (see view/quality, Look.stones): the stones drawn or not. */
export function setStones(drawn: boolean) {
  stone.visible = drawn;
}

/** The stones of a ground drawn on `grid`, from `seed`: in `tone` at their place, none within a cleared round (`x`, `z`, `size`) of `sites`. */
export function groundStones(grid: GroundGrid, seed: number, tone: (x: number, z: number, color: THREE.Color) => void, sites: readonly { x: number; z: number; size: number }[]): THREE.Group {
  const r = new Randomizer(seed);
  const thick = new Noise(seed + 1);
  const lumps = shapes(r);
  const material = stone;
  const [wide, deep] = [grid.nx * grid.cellX, grid.nz * grid.cellZ];
  const color = new THREE.Color();
  const turn = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const group = new THREE.Group();
  const each = Math.round(STONES / (CHUNKS * CHUNKS));
  for (let cx = 0; cx < CHUNKS; cx++) {
    for (let cz = 0; cz < CHUNKS; cz++) {
      const middle = new THREE.Vector3(grid.x0 + ((cx + 0.5) / CHUNKS) * wide, 0, grid.z0 + ((cz + 0.5) / CHUNKS) * deep);
      middle.y = gridHeight(grid, middle.x, middle.z);
      const mesh = new THREE.InstancedMesh(lumps[r.nextInt() % lumps.length], material, each);
      let count = 0;
      for (let k = 0; k < each; k++) {
        const x = middle.x + r.range(-0.5, 0.5) * (wide / CHUNKS);
        const z = middle.z + r.range(-0.5, 0.5) * (deep / CHUNKS);
        const rare = r.nextFloat();
        const size = STONE_MIN + (STONE_MAX - STONE_MIN) * rare * rare * rare * rare;
        turn.set(r.range(-0.3, 0.3), r.range(-1, 1), r.range(-0.3, 0.3), r.range(-1, 1)).normalize();
        const flat = r.range(0.6, 1);
        const shade = r.range(0.75, 1.15);
        // strewn in fields: where the noise is low, only a lone one
        if (r.nextFloat() > 0.12 + 2.2 * Math.max(0, thick.fractal(x / 9000, 0.5, z / 9000, 3))) continue;
        if (sites.some((site) => (x - site.x) * (x - site.x) + (z - site.z) * (z - site.z) < site.size * site.size)) continue;
        matrix.compose(new THREE.Vector3(x, gridHeight(grid, x, z) + size * 0.12, z).sub(middle), turn, new THREE.Vector3(size, size * flat, size).multiplyScalar(0.5));
        mesh.setMatrixAt(count, matrix);
        tone(x, z, color);
        mesh.setColorAt(count++, color.multiplyScalar(shade));
      }
      if (!count) continue;
      mesh.count = count;
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      mesh.userData.shadowless = true;
      const lod = new THREE.LOD();
      lod.position.copy(middle);
      lod.addLevel(mesh, 0).addLevel(new THREE.Object3D(), STONES_REACH);
      group.add(lod);
    }
  }
  return group;
}
