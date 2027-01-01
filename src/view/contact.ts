import * as THREE from 'three';

/**
 * Contact shadows in a scene in person: what stands on a floor or a table (a crate, a chair's
 * legs, a bottle, a person's boots) darkens it right where it touches and a little round it, the
 * light the room bounces about kept off by it. Baked once a set is in the world and again as its
 * people come in (see Render.stage): drawn flat from just over the surface looking up, the lowest
 * thing over each point shows whether something stands there low (a crate, a boot, a bottle,
 * a chair's seat: the contact) or overhangs it up to a person's chest (a table, a person: the soft
 * shade); both are blurred and laid as a sheet of see-through black just over the surface, only
 * where the surface is (drawn as thin as itself from under it). Drawn on every rung of the
 * picture's quality, the lamps' shadows or not: one draw call per surface.
 */

/**
 * A surface things stand on, in the room's frame (units): its height, and the rectangle over
 * which to look for it (from x0, z0 to x1, z1). The sheet lies only where the bake finds the
 * surface, so a rectangle may take in a hole, a round table's edge or the room beyond its walls.
 */
export interface Surface {
  y: number;
  rect: readonly [number, number, number, number];
}

/** Over a surface the bake looks from this high (units, 1.5 cm): what lies lower (a sheet of paper, a floor's tread) is the surface's own. */
export const LOOK_FROM = 0.3;
/** The lowest thing over a point under this height (units, 50 cm) stands on the surface there: the dark contact. */
export const CONTACT_HEIGHT = 10;
/** The lowest thing over a point under this height (units, 1.5 m) shades it: the soft shade round it. */
export const SHADE_HEIGHT = 30;
/** How far below and above a surface the bake takes it for the surface itself (units): a floor with a plate welded in 2 cm higher is one floor. */
export const SURFACE_BELOW = 0.45;
export const SURFACE_ABOVE = 0.05;
/** How far over the surface the sheet lies (units, 5 mm), clear of it in the depth buffer. */
export const SHEET_LIFT = 0.1;
/** How far the contact and the shade spread (units: 10 cm and 40 cm), and how dark each makes the surface at most. */
export const CONTACT_SPREAD = 2;
export const SHADE_SPREAD = 8;
export const CONTACT_DARK = 0.7;
export const SHADE_DARK = 0.35;
/** The finest a bake's texel is (units, 2.5 cm) and the most texels along its longer side. */
export const FINEST_TEXEL = 0.5;
export const MOST_TEXELS = 1024;

/** The bake's grid over a surface: its texels along x and z and how wide one is (units). */
export function grid(surface: Surface): { width: number; depth: number; texel: number } {
  const [x0, z0, x1, z1] = surface.rect;
  const texel = Math.max(FINEST_TEXEL, Math.max(x1 - x0, z1 - z0) / MOST_TEXELS);
  return { width: Math.max(1, Math.ceil((x1 - x0) / texel)), depth: Math.max(1, Math.ceil((z1 - z0) / texel)), texel };
}

/**
 * The bake's masks from what its three pictures read back (RGBA bytes, one texel each, as many as
 * `count`): `slab` the surface drawn black on white where it is; `back` and `front` the depth (three.js's RGBA
 * packing, its first byte enough: an even depth over the orthographic camera's reach, white where
 * nothing is) of the nearest face turned away from the camera and of the nearest turned to it,
 * looking up from LOOK_FROM over the surface out to SHADE_HEIGHT. A face turned away nearest means
 * the point lies inside something solid that stands there (a crate, a leg, a boot); else the
 * lowest face over it says how high it overhangs.
 */
export function masks(slab: Uint8Array, back: Uint8Array, front: Uint8Array, count: number): { surface: Float32Array; contact: Float32Array; shade: Float32Array } {
  const surface = new Float32Array(count);
  const contact = new Float32Array(count);
  const shade = new Float32Array(count);
  const reach = SHADE_HEIGHT - LOOK_FROM;
  // the height over the surface of a depth's first byte, Infinity where nothing is
  const height = (byte: number) => (byte >= 255 ? Infinity : LOOK_FROM + ((byte + 0.5) / 256) * reach);
  for (let i = 0; i < count; i++) {
    surface[i] = slab[i * 4] < 128 ? 1 : 0;
    const away = height(back[i * 4]);
    const toward = height(front[i * 4]);
    const lowest = Math.min(away, toward);
    shade[i] = lowest < SHADE_HEIGHT ? 1 : 0;
    contact[i] = away < toward || lowest < CONTACT_HEIGHT ? 1 : 0;
  }
  return { surface, contact, shade };
}

/**
 * Blurs `values` (width × depth, row by row) in place by about a Gaussian of `radius` texels:
 * three box blurs along each axis, each a running sum, so its cost does not grow with the radius.
 * Beyond the edges the values are taken as the edge's own.
 */
export function blur(values: Float32Array, width: number, depth: number, radius: number) {
  const box = Math.max(0, Math.round(radius / Math.sqrt(3)));
  if (box === 0) return values;
  const line = new Float32Array(Math.max(width, depth));
  const pass = (count: number, lines: number, at: (line: number, k: number) => number) => {
    for (let l = 0; l < lines; l++) {
      for (let k = 0; k < count; k++) line[k] = values[at(l, k)];
      let sum = 0;
      for (let k = -box; k <= box; k++) sum += line[THREE.MathUtils.clamp(k, 0, count - 1)];
      for (let k = 0; k < count; k++) {
        values[at(l, k)] = sum / (2 * box + 1);
        sum += line[Math.min(count - 1, k + box + 1)] - line[Math.max(0, k - box)];
      }
    }
  };
  for (let n = 0; n < 3; n++) {
    pass(width, depth, (l, k) => l * width + k);
    pass(depth, width, (l, k) => k * width + l);
  }
  return values;
}

/**
 * The darkness of the sheet over a surface (0 clear to 1 black), from the bake's three masks (1
 * where something is, 0 where nothing; width × depth texels of `texel` units): where the
 * `surface` is, how dark the blurred `contact` and `shade` make it, and the `people` over it, at
 * most `peopleDark`.
 */
export function darkness(surface: Float32Array, contact: Float32Array, shade: Float32Array, width: number, depth: number, texel: number, people: Float32Array | null = null, peopleDark = PEOPLE_DARK): Float32Array {
  blur(contact, width, depth, CONTACT_SPREAD / texel);
  blur(shade, width, depth, SHADE_SPREAD / texel);
  if (people) blur(people, width, depth, PEOPLE_SPREAD / texel);
  const dark = new Float32Array(width * depth);
  for (let i = 0; i < dark.length; i++) dark[i] = surface[i] * (1 - (1 - CONTACT_DARK * contact[i]) * (1 - SHADE_DARK * shade[i]) * (1 - peopleDark * (people?.[i] ?? 0)));
  return dark;
}

/**
 * The shade the people cast round themselves on the surface they stand, sit or lie on: their whole
 * outline seen from below up to a standing person's chest (a drunk slumped over a table, a sitter's
 * legs and stool), blurred (units, 20 cm). Where no lamp throws a person's shadow (the cheaper
 * rungs, see view/quality) it is as dark as a lamp's soft shadow. Where the lamps do, it is the
 * light of the room they keep off the floor, beside the lamps' shadows: a boot alone is too narrow
 * to darken a floor to be seen, and in a hall lit from everywhere people would stand on it as if
 * pasted there.
 */
export const PEOPLE_HEIGHT = 30;
export const PEOPLE_SPREAD = 4;
export const PEOPLE_DARK = 0.55;
export const PEOPLE_DARK_LIT = 0.4;

/** The people's outline from what a picture of them alone from below reads back (RGBA bytes, black where one is). */
export function outline(picture: Uint8Array, count: number): Float32Array {
  const people = new Float32Array(count);
  for (let i = 0; i < count; i++) people[i] = picture[i * 4] < 128 ? 1 : 0;
  return people;
}

/** A shape built in the xy plane laid flat, facing up, its +y turned to -z (a quarter turn about x, no trigonometry). */
const FLAT = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

/**
 * The sheet over a surface (in the room's frame) dark by `dark` (width × depth, its first row at
 * the rectangle's near end in -z, as the bake reads it from a camera under the surface looking up
 * with +z up). See-through black, writing no depth, casting no shadow and lifted a little over the
 * surface.
 */
export function sheet(surface: Surface, dark: Float32Array, width: number, depth: number): THREE.Mesh {
  const [x0, z0, x1, z1] = surface.rect;
  const texels = new Uint8Array(width * depth * 4);
  // the laid plane's texture runs from +z (its first row) to -z
  for (let row = 0; row < depth; row++) {
    for (let k = 0; k < width; k++) texels.fill(Math.round(THREE.MathUtils.clamp(dark[row * width + k], 0, 1) * 255), ((depth - 1 - row) * width + k) * 4, ((depth - 1 - row) * width + k) * 4 + 4);
  }
  const map = new THREE.DataTexture(texels, width, depth);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).applyMatrix4(FLAT).translate((x0 + x1) / 2, surface.y + SHEET_LIFT, (z0 + z1) / 2), material);
  mesh.name = 'contact';
  return mesh;
}
