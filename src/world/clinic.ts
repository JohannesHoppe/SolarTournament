import * as THREE from 'three';
import { Randomizer } from '../random';
import { normalPixels } from '../view/surfaces';
import { cos, exp, hypot } from '../detmath';

/**
 * What the Ministry's Host deck (see world/couches) is lined and fitted with: the state's own,
 * new and kept clean, as nothing outside the elite's reach is. The walls in panels of white enamel
 * a meter wide, butted at fine grooves, the floor a polished resin in tiles of half a meter with
 * a fleck in it, the couches' lids of real glass (clear, misted at their rims where the sleepers'
 * breath condenses on the cold pane, a bead of water here and there), the blankets of a twill wool.
 * Each surface is computed pixel by pixel from a seed, the same on every machine and in the tests,
 * and kept once made; what they mirror is the deck itself (see deckMirror).
 */

/** The side of every map here (px). */
export const CLINIC_SIZE = 256;
/** One tile of the wall panels (units, 2 m): two panels of a meter across, one seam across its foot. */
export const PANEL_TILE = 40;
/** One tile of the floor (units, 2 m): two sheets of a meter each way. */
export const FLOOR_TILE = 40;
/** One tile of the blanket's twill (units, 40 cm). */
export const WOOL_TILE = 8;
/** A panel's width (px of its map, a meter) and the floor's sheet's (a meter). */
const PANEL = CLINIC_SIZE / 2;
const TILE = CLINIC_SIZE / 2;
/** How a seam's groove and its bevel lie (px): the groove's half width, the bevel's outer edge. */
const GROOVE = 1.5;
const BEVEL = 4;

/** A map's pixels: its color (sRGB), its roughness in green and metalness in blue (three.js's), its heights (0..255, for its normal map). */
export interface Pixels {
  color: Uint8Array;
  orm: Uint8Array;
  heights: Float32Array;
}

const blank = (): Pixels => ({ color: new Uint8Array(CLINIC_SIZE * CLINIC_SIZE * 4), orm: new Uint8Array(CLINIC_SIZE * CLINIC_SIZE * 4), heights: new Float32Array(CLINIC_SIZE * CLINIC_SIZE) });

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Writes one pixel: its color (0..255 each), roughness and metalness (0..1), height (0..1). */
function put(p: Pixels, i: number, rgb: readonly [number, number, number], rough: number, metal: number, height: number) {
  p.color.set([Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2]), 255], i * 4);
  p.orm.set([255, Math.round(rough * 255), Math.round(metal * 255), 255], i * 4);
  p.heights[i] = height * 255;
}

/** How far a pixel lies from the nearest groove of a grid of `step` px (wrapping), along x and y each counted only where `rows`/`columns` say a seam runs. */
const toSeam = (at: number, step: number) => Math.min(at % step, step - (at % step));

/** The groove's profile: 0 in it, rising over the bevel to 1 on the face. */
const profile = (distance: number) => smooth(GROOVE, BEVEL, distance);

/**
 * The wall panels: white enamel (a cool white, never pure), a faint orange peel in its gloss; the
 * grooves between them dark where the light does not reach in, the bevels either side catching it.
 */
export function panelPixels(seed: number): Pixels {
  const p = blank();
  const r = new Randomizer(seed);
  for (let y = 0; y < CLINIC_SIZE; y++) {
    for (let x = 0; x < CLINIC_SIZE; x++) {
      const i = y * CLINIC_SIZE + x;
      const face = profile(Math.min(toSeam(x, PANEL), toSeam(y, CLINIC_SIZE)));
      const peel = r.range(-1, 1);
      const shade = 0.55 + 0.45 * face;
      put(p, i, [222 * shade + peel * 2, 226 * shade + peel * 2, 231 * shade + peel * 2], 0.62 - 0.3 * face + peel * 0.02, 0, face);
    }
  }
  return p;
}

/** The same enamel baked onto a thing of its own (a couch's frame, a pedestal, the trolley) in one coat: the orange peel in its gloss, no seam. */
export function coatPixels(seed: number): Pixels {
  const p = blank();
  const r = new Randomizer(seed);
  for (let i = 0; i < CLINIC_SIZE * CLINIC_SIZE; i++) {
    const peel = r.range(-1, 1);
    put(p, i, [222 + peel * 2, 226 + peel * 2, 231 + peel * 2], 0.32 + peel * 0.02, 0, 1);
  }
  return p;
}

/**
 * The floor: a resin in sheets of a meter, each a shade of its own in a cool grey, flecked light
 * and dark through its depth, polished (its gloss a little uneven from sheet to sheet), the welds
 * between them a fine, darker, matt line.
 */
export function floorPixels(seed: number): Pixels {
  const p = blank();
  const r = new Randomizer(seed);
  const tones = Array.from({ length: 4 }, () => [r.range(-6, 6), r.range(0.16, 0.26)] as const);
  for (let y = 0; y < CLINIC_SIZE; y++) {
    for (let x = 0; x < CLINIC_SIZE; x++) {
      const i = y * CLINIC_SIZE + x;
      const [tone, gloss] = tones[Math.floor(y / TILE) * 2 + Math.floor(x / TILE)];
      const face = smooth(0.4, 1.4, Math.min(toSeam(x, TILE), toSeam(y, TILE)));
      const roll = r.nextFloat();
      const fleck = roll < 0.03 ? 22 : roll < 0.07 ? -18 : 0;
      const grey = (120 + tone + fleck) * face + 70 * (1 - face);
      put(p, i, [grey, grey + 4 * face, grey + 10 * face], gloss * face + 0.85 * (1 - face), 0, face);
    }
  }
  return p;
}

/**
 * The blanket's wool: a twill, its ribs running on the diagonal four threads a step, each thread
 * a shade of its own; matt. Its color is the material's (the Ministry's navy); the map holds the
 * weave's light and shade.
 */
export function woolPixels(seed: number): Pixels {
  const p = blank();
  const r = new Randomizer(seed);
  const threads = Array.from({ length: CLINIC_SIZE }, () => r.range(-10, 10));
  for (let y = 0; y < CLINIC_SIZE; y++) {
    for (let x = 0; x < CLINIC_SIZE; x++) {
      const i = y * CLINIC_SIZE + x;
      const rib = 0.5 + 0.5 * cos(((x + y) % 8) * (Math.PI / 4));
      const lum = 216 + 16 * rib + threads[(x + 2 * y) % CLINIC_SIZE] + r.range(-8, 8);
      put(p, i, [lum, lum, lum], 0.92, 0, rib);
    }
  }
  return p;
}

/**
 * Brushed stainless steel (the couches' rails, the racks, the lamps' housings): streaks along u, each
 * row of the brush a shade of its own, a little rougher across the grain than a mirror.
 */
export function brushedPixels(seed: number): Pixels {
  const p = blank();
  const r = new Randomizer(seed);
  const rows = Array.from({ length: CLINIC_SIZE }, () => r.range(-11, 11));
  for (let y = 0; y < CLINIC_SIZE; y++) {
    for (let x = 0; x < CLINIC_SIZE; x++) {
      const i = y * CLINIC_SIZE + x;
      const streak = rows[y] + r.range(-4, 4);
      put(p, i, [196 + streak, 200 + streak, 205 + streak], 0.3 + streak / 200, 1, 0.5 + streak / 60);
    }
  }
  return p;
}

/** A misted pane's map: its opacity in green (three.js's alpha map) and its roughness in green (its orm). */
export interface Mist {
  alpha: Uint8Array;
  orm: Uint8Array;
}

/** How much of a lid is misted at (u, v) of its shell (u around it from rim to rim, v along it): thick along both rims down at the pad and at its ends, clear over the middle. */
export const mistAt = (u: number, v: number) => Math.max(smooth(0.3, 0.02, Math.min(u, 1 - u)), 0.6 * smooth(0.14, 0, Math.min(v, 1 - v)));

/** A clear pane's opacity (its reflection and the lamps' highlights still show on it), a misted one's at full mist. */
export const CLEAR = 0.07;
export const MISTED = 0.34;

/**
 * The lids' glass: clear and smooth (CLEAR) over the sleeper's face, misted towards the rims
 * (mistAt) where the breath under it condenses on the cold pane, and beaded there with drops of
 * one to three millimeters, each a little clearer than the mist round it and rimmed where it
 * catches the light.
 */
export function mistPixels(seed: number): Mist {
  const size = CLINIC_SIZE;
  const alpha = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(size * size * 4);
  const mist = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) mist[y * size + x] = mistAt(x / (size - 1), y / (size - 1));
  const rough = Float32Array.from(mist, (m) => 0.03 + 0.5 * m);
  const opacity = Float32Array.from(mist, (m) => CLEAR + (MISTED - CLEAR) * m);
  // the drops, where the mist is: none on the clear glass
  const r = new Randomizer(seed);
  for (let k = 0; k < 700; k++) {
    const cx = r.range(0, size);
    const cy = r.range(0, size);
    const radius = r.range(0.45, 1.3);
    if (r.nextFloat() > mist[Math.floor(cy) * size + Math.floor(cx)]) continue;
    // a drop of water in the mist
    for (let y = Math.floor(cy - radius - 1); y <= cy + radius + 1; y++) {
      for (let x = Math.floor(cx - radius - 1); x <= cx + radius + 1; x++) {
        const d = hypot(x - cx, y - cy) / radius;
        if (d > 1.2) continue;
        const i = ((y + size) % size) * size + ((x + size) % size);
        // the drop itself clear and smooth, its rim bright
        const inside = smooth(1, 0.7, d);
        const rim = exp(-((d - 1) * (d - 1)) * 40);
        rough[i] = rough[i] * (1 - inside) + 0.05 * inside;
        opacity[i] = Math.min(1, opacity[i] * (1 - 0.2 * inside) + 0.03 * rim);
      }
    }
  }
  for (let i = 0; i < size * size; i++) {
    const a = Math.round(opacity[i] * 255);
    alpha.set([a, a, a, 255], i * 4);
    orm.set([255, Math.round(rough[i] * 255), 0, 255], i * 4);
  }
  return { alpha, orm };
}

/** A map as a texture repeating over its part, sharp at a slant. */
function dataTexture(data: Uint8Array, srgb: boolean): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, CLINIC_SIZE, CLINIC_SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** The maps of `pixels` as textures, its heights a normal map of `slope`. */
function textures(pixels: Pixels, slope: number) {
  return { map: dataTexture(pixels.color, true), orm: dataTexture(pixels.orm, false), normal: dataTexture(new Uint8Array(normalPixels(pixels.heights, CLINIC_SIZE, slope, 1)), false) };
}

let mirror: THREE.CubeTexture | null = null;

/**
 * What the deck's polished floor, its enamel and the lids' glass mirror: the deck as a blur of
 * its own light, the ceiling dark between the bright bars of its lamps, the walls pale, the floor
 * grey. Painted once on canvases where the page can draw (blank otherwise).
 */
export function deckMirror(): THREE.CubeTexture {
  if (mirror) return mirror;
  if (typeof document === 'undefined') return new THREE.CubeTexture();
  const face = (paint: (g: CanvasRenderingContext2D) => void) => {
    const element = document.createElement('canvas');
    element.width = element.height = 64;
    const g = element.getContext('2d')!;
    paint(g);
    return element;
  };
  const wall = (g: CanvasRenderingContext2D) => {
    const fall = g.createLinearGradient(0, 0, 0, 64);
    fall.addColorStop(0, '#9aa2ac');
    fall.addColorStop(0.45, '#c4cad0');
    fall.addColorStop(0.5, '#1c2a4a');
    fall.addColorStop(0.56, '#c4cad0');
    fall.addColorStop(1, '#3c4048');
    g.fillStyle = fall;
    g.fillRect(0, 0, 64, 64);
  };
  const ceiling = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#4a5058';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#ffffff';
    for (const x of [18, 44]) g.fillRect(x, 0, 3, 64);
  };
  const floor = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#30343a';
    g.fillRect(0, 0, 64, 64);
  };
  // +x, -x, +y, -y, +z, -z
  mirror = new THREE.CubeTexture([face(wall), face(wall), face(ceiling), face(floor), face(wall), face(wall)]);
  mirror.colorSpace = THREE.SRGBColorSpace;
  mirror.needsUpdate = true;
  return mirror;
}

const kept = new Map<string, THREE.Material>();
const keep = <M extends THREE.Material>(key: string, make: () => M) => {
  let material = kept.get(key) as M | undefined;
  if (!material) kept.set(key, (material = make()));
  return material;
};

/** How strongly the enamel mirrors the deck: faintly, since the mirror lights it evenly from all round and the ward is dim between its lamps. */
const ENAMEL_MIRROR = 0.18;

/** The wall panels' enamel in `tint` (see panelPixels). */
export function enamel(seed: number, tint = 0xffffff): THREE.MeshStandardMaterial {
  return keep(`enamel:${seed}:${tint}`, () => {
    const t = textures(panelPixels(seed), 3);
    return new THREE.MeshStandardMaterial({ color: tint, map: t.map, roughnessMap: t.orm, normalMap: t.normal, roughness: 1, metalness: 0, envMap: deckMirror(), envMapIntensity: ENAMEL_MIRROR });
  });
}

/** The seamless enamel of the ward's furniture in `tint` (see coatPixels). */
export function coat(seed: number, tint: number): THREE.MeshStandardMaterial {
  return keep(`coat:${seed}:${tint}`, () => {
    const t = textures(coatPixels(seed), 1);
    return new THREE.MeshStandardMaterial({ color: tint, map: t.map, roughnessMap: t.orm, roughness: 1, metalness: 0, envMap: deckMirror(), envMapIntensity: ENAMEL_MIRROR });
  });
}

/** The floor's polished resin (see floorPixels). */
export function resin(seed: number): THREE.MeshStandardMaterial {
  return keep(`resin:${seed}`, () => {
    const t = textures(floorPixels(seed), 2);
    return new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.orm, normalMap: t.normal, roughness: 1, metalness: 0, envMap: deckMirror(), envMapIntensity: 0.3 });
  });
}

/** The blankets' wool in `color` (see woolPixels). */
export function wool(seed: number, color: number): THREE.MeshStandardMaterial {
  return keep(`wool:${seed}:${color}`, () => {
    const t = textures(woolPixels(seed), 0.6);
    return new THREE.MeshStandardMaterial({ color, map: t.map, roughnessMap: t.orm, normalMap: t.normal, normalScale: new THREE.Vector2(0.2, 0.2), roughness: 1, metalness: 0 });
  });
}

/** The couches' pads: the wool's weave under a smooth, wipe-clean skin of vinyl in `color`. */
export function cushion(seed: number, color: number): THREE.MeshStandardMaterial {
  return keep(`cushion:${seed}:${color}`, () => {
    const t = textures(woolPixels(seed), 2);
    return new THREE.MeshStandardMaterial({ color, map: t.map, roughnessMap: t.orm, normalMap: t.normal, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.5, metalness: 0, envMap: deckMirror(), envMapIntensity: 0.3 });
  });
}

/** Brushed stainless steel (see brushedPixels). */
export function stainless(seed: number): THREE.MeshStandardMaterial {
  return keep(`stainless:${seed}`, () => {
    const t = textures(brushedPixels(seed), 1);
    return new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.orm, metalnessMap: t.orm, normalMap: t.normal, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 1, metalness: 1, envMap: deckMirror(), envMapIntensity: 0.45 });
  });
}

/** The lids' glass (see mistPixels): seen from both sides, drawn after what lies under it. */
export function lidGlass(seed: number): THREE.MeshPhysicalMaterial {
  return keep(`glass:${seed}`, () => {
    const { alpha, orm } = mistPixels(seed);
    return new THREE.MeshPhysicalMaterial({
      color: 0xf2f8ff,
      alphaMap: dataTexture(alpha, false),
      roughnessMap: dataTexture(orm, false),
      roughness: 1,
      metalness: 0,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMap: deckMirror(),
      envMapIntensity: 0.6,
      specularIntensity: 1,
      ior: 1.5,
    });
  });
}

/**
 * A blanket laid over what lies on a pad (its frame: x across, z along, y up from the pad's top):
 * `width` across and `length` along, centered on its origin, its top over the body where `rise`
 * (units over the pad) says, never lower than its own thickness, and its edges hanging down over
 * the pad's sides and its foot end `hang` units; a grid `step` units fine, its normals smooth, its
 * texture laid at WOOL_TILE.
 */
export function drape(width: number, length: number, rise: (x: number, z: number) => number, hang: number, step = 1): THREE.BufferGeometry {
  const thick = 0.5;
  const geometry = new THREE.PlaneGeometry(width + 2 * hang, length + hang, Math.ceil((width + 2 * hang) / step), Math.ceil((length + hang) / step));
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    // the plane laid down facing up (its y running against z): from the foot's hang to the head's edge
    const px = position.getX(i);
    const z = -position.getY(i) - hang / 2;
    const x = Math.max(-width / 2, Math.min(width / 2, px));
    const top = Math.max(thick, rise(x, Math.max(-length / 2, z)) + thick);
    // past the pad's edges the cloth falls, as far down as it reaches out, a little off the pad
    const out = Math.max(0, Math.abs(px) - width / 2) + Math.max(0, -length / 2 - z);
    const side = Math.min(Math.abs(px), width / 2 + 0.4) * Math.sign(px);
    position.setXYZ(i, side, Math.max(top - out, thick - hang), Math.max(z, -length / 2 - 0.4));
    uv.setXY(i, px / WOOL_TILE, z / WOOL_TILE);
  }
  geometry.computeVertexNormals();
  return geometry;
}
