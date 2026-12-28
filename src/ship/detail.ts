import * as THREE from 'three';

/**
 * How finely a ship's hull is drawn by how large it stands in the picture: whole up close, and
 * farther off without what would be smaller there than a pixel or two (bolts, cables, pipes, the
 * plates' beveled edges), in the same paint and with the same outline, so nobody sees it change.
 * Looks only.
 */

/** What each level leaves out (units): nothing; whatever is smaller than 30 cm; than 80 cm. */
export const LEFT_OUT = [0, 6, 16] as const;
/** A level is drawn once the largest thing it leaves out would be smaller than this (pixels). */
const UNSEEN = 2;
/** A ship comes back to a finer level only this much nearer than it left it, so it never flickers between two. */
const HOLD = 0.9;

/** A hull's coarser shapes by its whole one, from the finer to the coarser. */
const coarser = new WeakMap<THREE.BufferGeometry, readonly THREE.BufferGeometry[]>();

/** Keeps the coarser shapes of `whole` (levels 1 and 2) and returns it. */
export function levelled(whole: THREE.BufferGeometry, levels: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  coarser.set(whole, levels);
  return whole;
}

/** Whether a hull's shape has coarser ones. */
export const hasLevels = (whole: THREE.BufferGeometry) => coarser.has(whole);

/** The shape `whole` is drawn in at a level; itself where it has no coarser one. */
export const shapeAt = (whole: THREE.BufferGeometry, level: number): THREE.BufferGeometry => (level === 0 ? whole : (coarser.get(whole)?.[level - 1] ?? whole));

/**
 * The level a hull is drawn at from `distance` (units) in a picture where one unit at a distance
 * of one unit is `sharp` pixels long, for a hull drawn at `now`.
 */
export function levelFrom(distance: number, sharp: number, now: number): number {
  let level = 0;
  for (let k = 1; k < LEFT_OUT.length; k++) if (LEFT_OUT[k] * sharp < UNSEEN * distance * (k <= now ? 1 / HOLD : 1)) level = k;
  return level;
}

/** Every `every`th of a faired body's stations, its first and last always: the body as a coarser level draws it. */
export const thinned = <T>(ends: readonly T[], every: number): T[] => ends.filter((_, i) => i === 0 || i === ends.length - 1 || (i % every === 0 && i + every / 2 < ends.length - 1));

/** Marks a plate of armor, of which only its face is drawn from afar. */
export function asPlate(plate: THREE.BufferGeometry): THREE.BufferGeometry {
  plate.userData = { plate: true };
  return plate;
}

const size = new THREE.Vector3();

/** How large a part looks from afar (units): a pipe, a hoop or a stretch of a faired body as the whole is thick (`userData.thick`), else the middle one of its three measures, so neither a long wire nor a thin plate edge on counts by its length. */
function seenSize(part: THREE.BufferGeometry): number {
  if (part.userData.thick) return part.userData.thick;
  part.computeBoundingBox();
  part.boundingBox!.getSize(size);
  return size.x + size.y + size.z - Math.max(size.x, size.y, size.z) - Math.min(size.x, size.y, size.z);
}

/** A plate's face alone: of its triangles (three corners each, unindexed) the two largest. */
function faceOf(plate: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position } = plate.attributes;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const areas = Array.from({ length: position.count / 3 }, (_, k) => {
    a.fromBufferAttribute(position, k * 3);
    return { k, area: b.fromBufferAttribute(position, k * 3 + 1).sub(a).cross(c.fromBufferAttribute(position, k * 3 + 2).sub(a)).lengthSq() };
  });
  const kept = areas.sort((p, q) => q.area - p.area || p.k - q.k).slice(0, 2);
  const face = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(plate.attributes)) {
    const { itemSize } = attribute;
    const values = new Float32Array(kept.length * 3 * itemSize);
    kept.forEach(({ k }, i) => {
      for (let j = 0; j < 3 * itemSize; j++) values[i * 3 * itemSize + j] = attribute.getComponent(k * 3 + Math.floor(j / itemSize), j % itemSize);
    });
    face.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
  }
  return face;
}

/** A hull's `parts` as a level draws them: those smaller than what it leaves out gone, of the plates their faces; its largest part always. */
export function coarsened(parts: readonly THREE.BufferGeometry[], level: number): THREE.BufferGeometry[] {
  const seen = parts.map(seenSize);
  const least = Math.min(LEFT_OUT[level], Math.max(...seen));
  return parts.filter((_, k) => seen[k] >= least).map((part) => (part.userData.plate ? faceOf(part) : part));
}
