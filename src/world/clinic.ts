import * as THREE from 'three';
import { Randomizer } from '../random';
import { glintHeld } from '../view/skylight';
import { normalPixels } from '../view/surfaces';
import { cos, exp, hypot, sin } from '../detmath';
import { LAMP_GLINT } from './cladding';
import { Noise } from './noise';

/**
 * What the Ministry's Host deck (see world/couches) is lined and fitted with: the state's own,
 * built new, and run at full load ever since by a crew too small for it: wiped every shift, never
 * mended. The walls in panels of white enamel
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

/** Where the surfaces are worn. */
const wear = new Noise(9141);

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
 * grooves between them dark where the light does not reach in, the bevels either side catching it;
 * each panel held by a row of screws along its edges, their heads bitten; its gloss uneven where it
 * was wiped in arcs, a run of rust under a screw here and there, chips knocked down to the primer.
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
      const wiped = 0.05 * wear.fractal(x / 60, y / 14, seed, 3);
      put(p, i, [222 * shade + peel * 2, 226 * shade + peel * 2, 231 * shade + peel * 2], 0.62 - 0.3 * face + peel * 0.02 + wiped * face, 0, face);
    }
  }
  const at = (x: number, y: number) => ((y + CLINIC_SIZE) % CLINIC_SIZE) * CLINIC_SIZE + ((x + CLINIC_SIZE) % CLINIC_SIZE);
  /** Dulls and tints one pixel: `share` of the way to `rgb`, that much rougher. */
  const stain = (i: number, rgb: readonly [number, number, number], share: number) => {
    for (let c = 0; c < 3; c++) p.color[i * 4 + c] += (rgb[c] - p.color[i * 4 + c]) * share;
    p.orm[i * 4 + 1] += (215 - p.orm[i * 4 + 1]) * share;
  };
  for (let column = 0; column < 2; column++) {
    for (const side of [10, PANEL - 10]) {
      for (let y = 14; y < CLINIC_SIZE; y += 38) {
        const x = column * PANEL + side;
        // a screw's head in its countersink, its slot at an angle of its own
        const [c, s] = [cos(y + x), sin(y + x)];
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const d = hypot(dx, dy);
            if (d > 2.3) continue;
            const slot = Math.abs(dx * s - dy * c) < 0.5 && d < 1.6;
            p.heights[at(x + dx, y + dy)] = (d > 1.9 ? 0.6 : slot ? 0.3 : 0.85) * 255;
            stain(at(x + dx, y + dy), slot || d > 1.9 ? [70, 70, 72] : [168, 170, 172], 0.8);
          }
        // rust run down from one in five
        if (r.nextFloat() > 0.2) continue;
        const long = r.range(18, 60);
        for (let k = 2; k < long; k++) for (let dx = -1; dx <= 1; dx++) stain(at(x + dx + Math.round(wear.sample(k / 9, x, y)), y - k), [132, 92, 60], (0.42 * (1 - k / long)) / (1 + Math.abs(dx)));
      }
    }
  }
  for (let k = 0; k < 9; k++) {
    // chips to the grey primer, their edge dark
    const [x, y, size] = [r.nextInt() % CLINIC_SIZE, r.nextInt() % CLINIC_SIZE, r.range(1, 3.4)];
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = hypot(dx, dy) + wear.sample(dx + x, dy + y, 3);
        if (d < size) (stain(at(x + dx, y + dy), d < size - 1 ? [118, 122, 126] : [84, 84, 86], 0.85), (p.heights[at(x + dx, y + dy)] *= 0.8));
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
  // what years of beds pushed past and hands wiped over it leave: dull smears, dark scuffs, chips to the primer
  const darken = (x: number, y: number, by: number, dull: number) => {
    if (y < 6 || y >= CLINIC_SIZE - 2) return;
    const i = y * CLINIC_SIZE + ((x + CLINIC_SIZE) % CLINIC_SIZE);
    for (let c = 0; c < 3; c++) p.color[i * 4 + c] = Math.round(p.color[i * 4 + c] * (1 - by * (1 + 0.12 * c)));
    p.orm[i * 4 + 1] = Math.min(230, p.orm[i * 4 + 1] + dull);
  };
  for (let y = 6; y < CLINIC_SIZE; y++)
    for (let x = 0; x < CLINIC_SIZE; x++) {
      const smear = smooth(0.05, 0.5, wear.fractal(x / 70, y / 26, seed + 3, 4));
      if (smear > 0) darken(x, y, 0.16 * smear, 45 * smear);
    }
  for (let k = 0; k < 26; k++) {
    const [x, y, long, lean] = [r.nextInt() % CLINIC_SIZE, r.nextInt() % CLINIC_SIZE, r.range(10, 70), r.range(-0.12, 0.12)];
    const deep = r.range(0.15, 0.45);
    for (let step = 0; step < long; step++) darken(Math.floor(x + step), Math.floor(y + lean * step), deep * (1 - step / long), 60);
  }
  for (let k = 0; k < 14; k++) {
    const [x, y, size] = [r.nextInt() % CLINIC_SIZE, r.nextInt() % CLINIC_SIZE, r.range(0.8, 2.8)];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (hypot(dx, dy) + wear.sample(dx + x, dy + y, 5) < size) darken(x + dx, y + dy, 0.5, 90);
  }
  return p;
}

/**
 * The floor: a resin in sheets of a meter, each a shade of its own in a cool grey, flecked light
 * and dark through its depth, polished (its gloss a little uneven from sheet to sheet), the welds
 * between them a fine, darker, matt line; scratched by the trolleys' wheels, in long bows and
 * short skids, its polish worn to dull lanes where they run, so a lamp's reflection breaks up in it.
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
      const worn = Math.max(0, wear.fractal(x / 90, y / 30, seed + 5, 4) - 0.12) * 0.55;
      put(p, i, [grey, grey + 4 * face, grey + 10 * face], Math.min(0.85, gloss + (face ? worn : 0)) * face + 0.85 * (1 - face), 0, face);
    }
  }
  for (let k = 0; k < 70; k++) {
    let [x, y, a] = [r.range(0, CLINIC_SIZE), r.range(0, CLINIC_SIZE), r.range(0, Math.PI * 2)];
    const [long, bend, dark] = [r.range(8, 90), r.range(-0.02, 0.02), r.nextFloat() < 0.4];
    for (let step = 0; step < long; step++) {
      const i = (Math.floor(y + CLINIC_SIZE) % CLINIC_SIZE) * CLINIC_SIZE + (Math.floor(x + CLINIC_SIZE) % CLINIC_SIZE);
      // a scratch is pale and dull, a skid of rubber dark
      for (let c = 0; c < 3; c++) p.color[i * 4 + c] = Math.min(255, p.color[i * 4 + c] * (dark ? 0.72 : 1.16));
      p.orm[i * 4 + 1] = Math.min(255, p.orm[i * 4 + 1] + (dark ? 90 : 60));
      x += cos(a);
      y += sin(a);
      a += bend;
      if (x < 0 || y < 0 || x >= CLINIC_SIZE || y >= CLINIC_SIZE) break;
    }
  }
  return p;
}

/**
 * The blanket's wool: a twill, its ribs running on the diagonal four threads a step, each thread
 * a shade of its own; matt. Its color is the material's (a washed-out blue-grey); the map holds the
 * weave's light and shade.
 */
export function woolPixels(seed: number): Pixels {
  const p = blank();
  const r = new Randomizer(seed);
  const threads = Array.from({ length: CLINIC_SIZE }, () => r.range(-4, 4));
  for (let y = 0; y < CLINIC_SIZE; y++) {
    for (let x = 0; x < CLINIC_SIZE; x++) {
      const i = y * CLINIC_SIZE + x;
      const rib = 0.5 + 0.5 * cos(((x + y) % 8) * (Math.PI / 4));
      const lum = 220 + 5 * rib + threads[(x + 2 * y) % CLINIC_SIZE] + r.range(-8, 8);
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
  const rows = Array.from({ length: CLINIC_SIZE }, () => r.range(-6, 6));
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
  // a room in person shows itself in its place (see view/mirror)
  mirror.userData.standIn = true;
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
    return glintHeld(new THREE.MeshStandardMaterial({ color: tint, map: t.map, roughnessMap: t.orm, normalMap: t.normal, roughness: 1, metalness: 0, envMap: deckMirror(), envMapIntensity: ENAMEL_MIRROR }), LAMP_GLINT);
  });
}

/** The seamless enamel of the ward's furniture in `tint` (see coatPixels). */
export function coat(seed: number, tint: number): THREE.MeshStandardMaterial {
  return keep(`coat:${seed}:${tint}`, () => {
    const t = textures(coatPixels(seed), 1);
    return glintHeld(new THREE.MeshStandardMaterial({ color: tint, map: t.map, roughnessMap: t.orm, roughness: 1, metalness: 0, envMap: deckMirror(), envMapIntensity: ENAMEL_MIRROR }), LAMP_GLINT);
  });
}

/** The lacquer on what the rich sell, in `tint`: spotless, only its shine a little uneven (see coatPixels). */
export function lacquer(seed: number, tint: number): THREE.MeshStandardMaterial {
  return keep(`lacquer:${seed}:${tint}`, () => {
    const t = textures(coatPixels(seed), 1);
    return glintHeld(new THREE.MeshStandardMaterial({ color: tint, roughnessMap: t.orm, roughness: 0.8, metalness: 0, envMap: deckMirror(), envMapIntensity: ENAMEL_MIRROR * 1.6 }), LAMP_GLINT);
  });
}

/** The floor's polished resin (see floorPixels). */
export function resin(seed: number): THREE.MeshStandardMaterial {
  return keep(`resin:${seed}`, () => {
    const t = textures(floorPixels(seed), 2);
    return glintHeld(new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.orm, normalMap: t.normal, roughness: 1, metalness: 0, envMap: deckMirror(), envMapIntensity: 0.3 }), LAMP_GLINT);
  });
}

/** The blankets' wool in `color` (see woolPixels), its ribs standing up by `relief`: less where it is felted with age. */
export function wool(seed: number, color: number, relief = 0.2): THREE.MeshStandardMaterial {
  return keep(`wool:${seed}:${color}:${relief}`, () => {
    const t = textures(woolPixels(seed), 0.6);
    return new THREE.MeshStandardMaterial({ color, map: t.map, roughnessMap: t.orm, normalMap: t.normal, normalScale: new THREE.Vector2(relief, relief), roughness: 1, metalness: 0 });
  });
}

/** The couches' pads: the wool's weave under a smooth, wipe-clean skin of vinyl in `color`. */
export function cushion(seed: number, color: number): THREE.MeshStandardMaterial {
  return keep(`cushion:${seed}:${color}`, () => {
    const t = textures(woolPixels(seed), 2);
    return glintHeld(new THREE.MeshStandardMaterial({ color, map: t.map, roughnessMap: t.orm, normalMap: t.normal, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.5, metalness: 0, envMap: deckMirror(), envMapIntensity: 0.3 }), LAMP_GLINT);
  });
}

/** Brushed stainless steel (see brushedPixels). */
export function stainless(seed: number): THREE.MeshStandardMaterial {
  return keep(`stainless:${seed}`, () => {
    const t = textures(brushedPixels(seed), 1);
    return glintHeld(new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.orm, metalnessMap: t.orm, normalMap: t.normal, normalScale: new THREE.Vector2(0.12, 0.12), roughness: 1, metalness: 1, envMap: deckMirror(), envMapIntensity: 0.45 }), LAMP_GLINT);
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

/** How wide a blanket's hem is turned back on itself (units, 8 cm), how thick the wool is (6 mm), and how far its edges wander (3 cm): laid by hand, never cut along a rule. */
const HEM = 1.6;
const WOOL_THICK = 0.12;
/** How far a blanket's edge lies over what it lies on (units, 4 mm): the wool pressed flat there, and clear of the pad's bend under it. */
const WOOL_EDGE = 0.08;
const WANDER = 0.6;
const edges = new Noise(9142);

/**
 * A blanket laid over what lies on a pad (its frame: x across, z along, y up from the pad's top):
 * `width` across and `length` along, centered on its origin, on the body where `rise` (units over
 * the pad) says, a cloth's thickness over it and nowhere more; all four of its edges end on what
 * they lie on, wandering a little; a grid `step` units fine, its normals smooth, its texture laid
 * at WOOL_TILE; its hem at the head turned back on itself, twice as thick over `HEM` units.
 */
export function drape(width: number, length: number, rise: (x: number, z: number) => number, step = 1): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, length, Math.ceil(width / step), Math.ceil(length / step));
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    // the plane laid down facing up (its y running against z)
    const [px, pz] = [position.getX(i), -position.getY(i)];
    const [across, along] = [px / (width / 2), pz / (length / 2)];
    // the edges drawn in here and there, the more the nearer to them
    const x = px - Math.sign(px) * WANDER * across * across * smooth(-0.4, 0.4, edges.fractal(pz * 0.14, Math.sign(px) * 5, 1.3, 2));
    const z = pz - (along > 0 ? WANDER * along * along * smooth(-0.4, 0.4, edges.fractal(px * 0.16, 9.1, 4.7, 2)) : 0);
    const edge = Math.abs(across) > 0.999 || Math.abs(along) > 0.999;
    const doubled = smooth(length / 2 - HEM, length / 2 - HEM + step, pz);
    position.setXYZ(i, x, Math.max(0, rise(x, z)) + (edge ? WOOL_EDGE : WOOL_THICK * (1 + doubled)), z);
    uv.setXY(i, px / WOOL_TILE, pz / WOOL_TILE);
  }
  geometry.computeVertexNormals();
  return geometry;
}
