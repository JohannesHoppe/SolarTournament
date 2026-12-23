import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import type { HullBox } from './boxes';
import { type Cut, evenRows, type Face, onFace, plate, platedStretch, quads, rect, sides, skin, strake } from './plates';
import { brandFinish } from './yacht';
import { joined } from './fittings';
import { ARMOR_TILE, GOLD_TILE, shine, tiledUv } from '../view/surfaces';
import { canvas, radialTexture, toTexture } from '../view/textures';
import { hazeUniforms } from '../view/haze';
import { litWindows, type Pane } from '../view/windows';

/**
 * The Ministry of War's cruiser at the Ninth (The Deal, chapter 18): Quill's ship, fresh from the
 * dock as what the state owns is, a warship of space 570 m long (LINES): the same above and below, with
 * no deck, no keel and no tower; a sharp bow a third of its length, a belt across its beam with
 * the armor sloping in from it to its two backs, a waist, and the drive block with three bells and
 * four swept radiators glowing a dull red (a warship sheds its heat by light alone out here). On each
 * back a low citadel with a slit of windows and three turrets, point defense and thrusters on
 * every side. Its armor is built of beveled plates (see world/plates) in the regime's navy blue, satin,
 * clean and whole, each a shade of its own; the Ministry's gold runs in a moulding along the belt's
 * edges from the stem to the stern, round the hangars' mouths and the bells. On each flank its name
 * and the Ministry's seal in gold under floodlights, two rows of lit ports, a hangar fore and aft
 * behind armored glass, and between them a cradle of two clamp arms, lit azure along their inner
 * faces and floodlit at their jaws, that catches a fighter (CLAMP_AT, mirrored to the other flank).
 * Running lights red to port, green to starboard, white along its backs. The black hole's disk glows
 * on it from below: a warm rim light along every edge turned to it, stronger where the hull is
 * seen at a slant (RIM). Built along x, the bow at -x, as the working hulls of world/barge are;
 * solid as boxes laid along its lines.
 */

/** The hull's half beam (units, 35 m) and half height (22 m) amidships, where the cradles are. */
const BEAM = 700;
const HEIGHT = 440;
/** The clamp cradle on the +z flank: where a fighter sits between its arms (units, in the cruiser's frame), 35 m off the flank; the other flank's mirrors it. */
export const CLAMP_AT = new THREE.Vector3(200, 0, BEAM + 700);
/** The arms' spread along the hull (units, 80 m apart: a fighter of 31 m across fits between them with room) and how far they reach out (units, 70 m). */
const ARM_SPREAD = 800;
const ARM_REACH = 1400;
/** A hangar's mouth (units, 40 m wide and 14.5 m high). */
const MOUTH = [800, 290] as const;
/** The regime's navy, the Ministry's gold, the clamps' azure (the HUD's: a lane to fly into). */
const NAVY = 0x26396e;
const GOLD = '#e8b552';
const AZURE = new THREE.Color(0, 0.38, 1).multiplyScalar(2.4);
/**
 * The black hole's disk as it lights the hull: the way to it from the cruiser (the disk lies below
 * and towards the hole, in the cruiser's frame as The Deal sets it out), its color (the disk's warm
 * white to orange) and how strong: the glow along an edge seen at a slant, the light on the paint
 * of what faces it; the disk is broad, so its light wraps round onto faces turned a little from it.
 */
const RIM = { towards: new THREE.Vector3(-0.55, -0.83, 0).normalize(), color: new THREE.Color(1, 0.62, 0.34), edge: 0.55, fill: 1.4, wrap: 0.45 } as const;
/**
 * The most the sun's glint on the hull shines (linear, before the tone mapping, a white wall in the
 * sun about 1): its flat armor is a mirror hundreds of meters long, and the sun caught in one at a low angle would
 * shine a thousand times as bright, the bloom washing the whole stern away in white. Held here it
 * flashes, the plates still readable around it.
 */
const GLINT = 4;
/** The plates' seed (see armorSurface). */
const PLATES = 81001;

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/**
 * Lays the disk's light on a material (see RIM): its paint lit warm where it faces the disk, and
 * a glow along the edges seen at a slant whose faces turn towards it; and holds the sun's glint in
 * its polish below GLINT. `fill` is how much of the disk's light the paint takes: little for gold,
 * a mirror, which the disk's orange would else turn into orange paint; `glint` the most the sun's glint shines, less on plates, whose narrow
 * bevels would else break into dashes of white from afar.
 */
export function rimLit<M extends THREE.MeshStandardMaterial>(material: M, fill: number = RIM.fill, glint = GLINT): M {
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.uniforms.rimTowards = { value: RIM.towards };
    shader.uniforms.rimColor = { value: RIM.color };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimTowards;\nuniform vec3 rimColor;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 rimL = normalize((viewMatrix * vec4(rimTowards, 0.0)).xyz);
          float facing = max((dot(normal, rimL) + ${RIM.wrap.toFixed(2)}) / ${(1 + RIM.wrap).toFixed(2)}, 0.0);
          float grazing = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
          totalEmissiveRadiance += rimColor * facing * (${RIM.edge.toFixed(2)} * grazing * grazing * grazing + ${fill.toFixed(2)} * diffuseColor.rgb);
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // dimmed as a whole: cut channel by channel, a glint on gold would turn white
        reflectedLight.directSpecular *= min(1.0, ${glint.toFixed(2)} / max(1e-4, max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b))));
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= min(1.0, ${glint.toFixed(2)} / max(1e-4, max(clearcoatSpecularDirect.r, max(clearcoatSpecularDirect.g, clearcoatSpecularDirect.b))));
        #endif`,
      );
  };
  material.customProgramCacheKey = () => `rim-lit:${fill}:${glint}`;
  return material;
}

/** Gold paint on the hull: `text` in letters `height` px high on a transparent canvas, with a darker edge, unweathered (blank where the page cannot draw). */
function paintedName(text: string): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(1024, 128);
  g.font = 'bold 92px Michroma, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = '#7a5418';
  g.strokeText(text, 512, 66, 1000);
  g.fillStyle = GOLD;
  g.fillText(text, 512, 66, 1000);
  const texture = toTexture(element);
  texture.anisotropy = 8;
  return texture;
}


/** The seal's texture, a side (texels). */
const SEAL_TEXELS = 1024;

/** The Ministry's seal (public/crest.svg) painted on, as the page fetches it (blank where it cannot): drawn on a canvas first, since a drawing without a size of its own reaches the GPU tiny or not at all. */
function seal(): THREE.Texture {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(SEAL_TEXELS);
  const texture = toTexture(element);
  texture.anisotropy = 8;
  const drawing = new Image();
  drawing.onload = () => {
    g.drawImage(drawing, 0, 0, SEAL_TEXELS, SEAL_TEXELS);
    texture.needsUpdate = true;
  };
  drawing.src = `${import.meta.env.BASE_URL}crest.svg`;
  return texture;
}

/** How deep a hangar reaches into the hull (units, 20 m), and how far the hull's structure lies under the plates' faces. */
const HANGAR_DEEP = 400;
const SKIN = 10;
/** The plates' texture on this hull (units a tile): its panels at half the battleship's size, so hatches and access panels read as a man's size. */
const PLATE_TILE = ARMOR_TILE / 2;
const CUT: Cut = { short: 240, long: 760, gap: 3, lift: SKIN, bevel: 3 };

/**
 * The hull's lines: its cross section at stations along it (units, x from the bow aft), the same
 * above and below and to both sides: a ship of space has no deck and no keel. A section has eight
 * corners, four a side: the back's edge (`back` out, at ±`high`) and the belt's edge (`beam` out,
 * at ±`belt`); the belt stands across the beam, over and under it the armor slopes in to the two
 * backs, and a beam from abeam glances off. A long, sharp bow; parallel sides where the cradles
 * are; a waist abaft them, where the tanks lie; the drive block, the widest part, drawn in again
 * round the bells.
 */
interface Station {
  x: number;
  beam: number;
  belt: number;
  high: number;
  back: number;
}
const station = (x: number, beam: number, belt: number, high: number, back: number): Station => ({ x, beam, belt, high, back });
const LINES: readonly Station[] = [
  station(-6400, 24, 14, 46, 8),
  station(-4800, 300, 110, 240, 90),
  station(-2700, 600, 185, 385, 250),
  station(-900, BEAM, 190, HEIGHT, 320),
  station(1350, BEAM, 190, HEIGHT, 320),
  station(2000, 520, 170, 340, 240),
  station(2700, 780, 200, 480, 400),
  station(4100, 780, 200, 480, 400),
  station(4700, 560, 160, 370, 280),
];
/** Which stretch of the hull (from its station on) carries what on its belt, and where along x its middle is: the name, the seal, the hangars, the cradle (none there but its back plate). */
const NAME = { from: 1, x: -3650, long: 1560 };
const SEAL = { from: 2, x: -2350, long: 340 };
const HANGARS = [{ from: 2, x: -1480 }, { from: 6, x: 3400 }] as const;
/** The strakes of the belt, with a strip left open between them on two decks for the ports, and the strips' heights (shares of the belt's half height). */
const BELT_ROWS = [[0, 0.19], [0.31, 0.69], [0.81, 1]] as const;
const DECKS = [-0.5, 0.5] as const;

/** The corners of a side of the hull at a station (`s` the side, 1 starboard), from the lower back up, drawn in by `under`. */
function corners(at: Station, s: number, under = 0): THREE.Vector3[] {
  const v = (y: number, z: number) => new THREE.Vector3(at.x, y, s * Math.max(0, z));
  return [v(under - at.high, at.back - under), v(-at.belt, at.beam - under), v(at.belt, at.beam - under), v(at.high - under, at.back - under)];
}

/** The faces of the hull's stretch from station `i` on the side `s`, seen from outside: the lower armor, the belt, the upper armor. */
function flank(i: number, s: number, under = 0): Face[] {
  const [fore, aft] = [corners(LINES[i], s, under), corners(LINES[i + 1], s, under)];
  return [0, 1, 2].map((k) => (s > 0 ? [fore[k], aft[k], aft[k + 1], fore[k + 1]] : [aft[k], fore[k], fore[k + 1], aft[k + 1]]));
}

/** The upper (`up`) or the lower back of the stretch from station `i`. */
function level(i: number, up: boolean, under = 0): Face {
  const [a, b, c, d] = [[i, 1], [i + 1, 1], [i + 1, -1], [i, -1]].map(([n, s]) => corners(LINES[n], s, under)[up ? 3 : 0]);
  return up ? [a, b, c, d] : [d, c, b, a];
}

/** A place on the belt: the frame there (x along the belt as seen from outside, y up, z out of the hull), its middle on the belt's face at hull's `x` in the stretch from station `from`, on the side `s`. */
function onBelt(from: number, x: number, s: number): THREE.Matrix4 {
  const [a, b] = [LINES[from], LINES[from + 1]];
  const beam = a.beam + ((b.beam - a.beam) * (x - a.x)) / (b.x - a.x);
  const out = new THREE.Vector3(a.beam - b.beam, 0, s * (b.x - a.x)).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  return new THREE.Matrix4().makeBasis(up.clone().cross(out), up, out).setPosition(x, 0, s * beam);
}

/** The stretches of the belt from station `i` on the side `s` that carry no strakes (shares of its length as seen from outside). */
function taken(i: number, s: number): [number, number][] {
  const [a, b] = [LINES[i].x, LINES[i + 1].x];
  const spans: [number, number][] = [];
  const span = (x: number, half: number) => spans.push([(x - half - a) / (b - a), (x + half - a) / (b - a)]);
  if (NAME.from === i) span(NAME.x, NAME.long / 2 + 30);
  if (SEAL.from === i) span(SEAL.x, SEAL.long / 2 + 15);
  for (const { from, x } of HANGARS) if (from === i) span(x, MOUTH[0] / 2 + 30);
  if (a < CLAMP_AT.x && b > CLAMP_AT.x) span(CLAMP_AT.x, ARM_SPREAD + 104);
  return s > 0 ? spans : spans.map(([p, q]) => [1 - q, 1 - p]);
}

/** A block on a back of the hull (the command citadel, a gunhouse) between a foot and a top, each from x0 to x1 and `half` to each side, at the heights y0 and y1 over the hull's axis: raked by how the two differ. */
type Tier = readonly [readonly [number, number, number], readonly [number, number, number], number, number];
/** A tier's walls and roof, on the upper back (`side` 1) or mirrored on the lower one (-1). */
function block([[a0, a1, a], [b0, b1, b], y0, y1]: Tier, side: number, under = 0): { walls: Face[]; roof: Face } {
  const ring = (x0: number, x1: number, half: number, y: number) => [[x0 + under, half - under], [x1 - under, half - under], [x1 - under, under - half], [x0 + under, under - half]].map(([x, z]) => new THREE.Vector3(x, y * side, z));
  const top = ring(b0, b1, b, y1 - under);
  // mirrored, a face turns its corners the other way round
  const seen = ([p, q, r, t]: Face): Face => (side > 0 ? [p, q, r, t] : [q, p, t, r]);
  return { walls: sides(ring(a0, a1, a, y0), top).map(seen), roof: seen([top[0], top[1], top[2], top[3]]) };
}
/** The command citadel on each back: a low, long wedge of armor grown out of the hull, raked on every side, a slit of windows round its upper tier. */
const CITADEL: readonly Tier[] = [
  [[-500, 1900, 270], [150, 1500, 170], 410, 540],
  [[260, 1350, 150], [480, 1220, 95], 540, 620],
];
/** The gunhouses, alike on both backs: where each turret sits (x, its foot's height) and which way it looks (-1 to the bow). */
const TURRETS = [[-2350, 390, -1], [-1250, 415, -1], [3400, 480, 1]] as const;
/** Every block on the hull with the back it sits on. */
const BLOCKS: readonly (readonly [Tier, number])[] = [1, -1].flatMap((side) => [...CITADEL, ...TURRETS.map(([x, y, ahead]): Tier => [ahead < 0 ? [x - 260, x + 240, 190] : [x - 240, x + 260, 190], ahead < 0 ? [x - 60, x + 200, 130] : [x - 200, x + 60, 130], y - 14, y + 105])].map((tier) => [tier, side] as const));
/** The drive's three bells: their middles (y, z) and the radius at the mouth. */
const BELLS = [[0, 0, 290], [-20, -400, 200], [-20, 400, 200]] as const;
/** The radiators: four fins swept aft from the drive block's belt, two a side, up and down by this angle; the root's and the tip's stretch along x, the reach (units, 48 m) and the thickness. */
const FIN = { up: 0.6, root: [2850, 4050], tip: [3850, 4500], reach: 950, thick: 26 } as const;

/** A fin's frame on the side `s`, upper or lower (`v` 1 or -1): x along the hull, y out along the fin. */
function finFrame(s: number, v: number): THREE.Matrix4 {
  const out = new THREE.Vector3(0, v * sin(FIN.up), s * cos(FIN.up));
  const x = new THREE.Vector3(1, 0, 0);
  return new THREE.Matrix4().makeBasis(x, out, x.clone().cross(out)).setPosition(0, v * 150, s * 740);
}

/** All the armor's plates, and the structure in the dark under them. */
function armor(): { plates: THREE.BufferGeometry[]; under: THREE.BufferGeometry } {
  const r = new Randomizer(PLATES);
  const plates: THREE.BufferGeometry[] = [];
  const bare: Face[] = [];
  for (let i = 0; i + 1 < LINES.length; i++) {
    for (const s of [-1, 1]) {
      const [lower, belt, upper] = flank(i, s);
      const rows = (face: Face) => evenRows(Math.max(1, Math.round(face[1].distanceTo(face[2]) / 150)));
      plates.push(...skin(r, lower, rows(lower), [], CUT, PLATE_TILE), ...skin(r, upper, rows(upper), [], CUT, PLATE_TILE));
      plates.push(...skin(r, belt, i ? BELT_ROWS : evenRows(1), taken(i, s), CUT, PLATE_TILE));
      const [low, mid, high] = flank(i, s, SKIN);
      bare.push(low, high);
      // the belt's structure, open where a hangar's mouth is
      const mouth = HANGARS.find(({ from }) => from === i);
      if (!mouth) bare.push(mid);
      else {
        const long = LINES[i + 1].x - LINES[i].x;
        const [p, q] = [-1, 1].map((k) => (mouth.x + (k * MOUTH[0]) / 2 - LINES[i].x) / long);
        const [u0, u1] = s > 0 ? [p, q] : [1 - q, 1 - p];
        const at = (u: number, v: number) => onFace(mid, u, v);
        const edge = (u: number, y: number) => at(u, 0.5).setY(y);
        const h = MOUTH[1] / 2;
        bare.push([at(0, 0), at(u0, 0), at(u0, 1), at(0, 1)], [at(u1, 0), at(1, 0), at(1, 1), at(u1, 1)], [at(u0, 0), at(u1, 0), edge(u1, -h), edge(u0, -h)], [edge(u0, h), edge(u1, h), at(u1, 1), at(u0, 1)]);
      }
    }
    for (const up of [true, false]) {
      const face = level(i, up);
      plates.push(...skin(r, face, evenRows(i ? 4 : 2), [], CUT, PLATE_TILE));
      bare.push(level(i, up, SKIN));
    }
  }
  // the smooth plates under the name and the seal
  for (const s of [-1, 1]) for (const { from, x, long } of [NAME, SEAL]) {
    const [, belt] = flank(from, s);
    const share = (at: number) => (at - LINES[from].x) / (LINES[from + 1].x - LINES[from].x);
    const [p, q] = [share(x - long / 2 - 26), share(x + long / 2 + 26)];
    const made = platedStretch(belt, s > 0 ? [p, 0, q, 1] : [1 - q, 0, 1 - p, 1], CUT, 1, [0.1, 0.1], PLATE_TILE * 4);
    if (made) plates.push(made);
  }
  // the stern's wall behind the bells
  const stern = [...corners(LINES[LINES.length - 1], 1), ...corners(LINES[LINES.length - 1], -1).reverse()];
  bare.push([stern[3], stern[0], stern[7], stern[4]], [stern[2], stern[1], stern[0], stern[3]], [stern[7], stern[6], stern[5], stern[4]]);
  // the citadels and the gunhouses, plated as the hull is
  const small = { ...CUT, short: 160, long: 420 };
  for (const [tier, side] of BLOCKS) {
    const { walls, roof } = block(tier, side);
    for (const wall of walls) plates.push(...skin(r, wall, evenRows(1), [], small, PLATE_TILE));
    plates.push(...skin(r, roof, evenRows(2), [], small, PLATE_TILE));
    const inner = block(tier, side, SKIN);
    bare.push(...inner.walls, inner.roof);
  }
  return { plates, under: quads(bare) };
}

/** What the hangars are made of, by material. */
type Bays = Record<'white' | 'steel' | 'lamps' | 'lines' | 'glass' | 'dark', THREE.BufferGeometry[]>;

/**
 * A hangar's inside behind its mouth, placed by `frame` (its middle on the belt's face, z out of the hull): white plated walls and
 * deck lit by rows of lamps under the ceiling, a blast door in the back wall, azure guide lines
 * on the deck; the mouth closed by armored glass between steel mullions.
 */
function hangar(frame: THREE.Matrix4, seed: number, all: Bays) {
  const into: Bays = { white: [], steel: [], lamps: [], lines: [], glass: [], dark: [] };
  const [x, s] = [0, 1];
  const [w, h] = [MOUTH[0] / 2, MOUTH[1] / 2];
  const back = -HANGAR_DEEP;
  const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
  const cut = { ...CUT, short: 130, long: 300, lift: 4, bevel: 2 };
  const r = new Randomizer(PLATES + seed);
  const lay = (at: THREE.Vector3, along: THREE.Vector3, up: THREE.Vector3, long: number, high: number) => {
    for (const k of [0, 1]) into.white.push(...strake(r, { at, along, up }, [-long, -high + k * high, long, -high + (k + 1) * high], [], cut, PLATE_TILE));
  };
  const mid = s * (back + HANGAR_DEEP / 2);
  lay(v(x, 0, s * (back + 1)), v(s, 0, 0), v(0, 1, 0), w, h);
  lay(v(x, -h, mid), v(1, 0, 0), v(0, 0, -1), w, HANGAR_DEEP / 2 - 10);
  lay(v(x, h, mid), v(1, 0, 0), v(0, 0, 1), w, HANGAR_DEEP / 2 - 10);
  lay(v(x - w, 0, mid), v(0, 0, -1), v(0, 1, 0), HANGAR_DEEP / 2 - 10, h);
  lay(v(x + w, 0, mid), v(0, 0, 1), v(0, 1, 0), HANGAR_DEEP / 2 - 10, h);
  // the blast door, in two leaves, in its frame
  for (const k of [-1, 1]) into.steel.push(new THREE.BoxGeometry(118, 210, 14).translate(x + k * 60, -h + 110, s * (back + 12)));
  for (const k of [-3, -1, 1, 3]) into.lamps.push(new THREE.BoxGeometry(120, 6, 14).translate(x + k * 100, h - 9, s * (back + 130)), new THREE.BoxGeometry(120, 6, 14).translate(x + k * 100, h - 9, s * (back + 280)));
  for (const k of [-1, 1]) into.lines.push(new THREE.BoxGeometry(5, 2, HANGAR_DEEP - 60).translate(x + k * 170, -h + 6, mid));
  // the glass and its mullions, a hand behind the frame
  into.glass.push(new THREE.PlaneGeometry(w * 2, h * 2).applyMatrix4(new THREE.Matrix4().makeScale(s, 1, s)).translate(x, 0, s * -30));
  for (const k of [-1, 0, 1]) into.steel.push(new THREE.BoxGeometry(6, h * 2, 12).translate(x + k * 200, 0, s * -30));
  // the dark behind the walls' gaps
  into.dark.push(new THREE.BoxGeometry(w * 2 + 8, h * 2 + 8, HANGAR_DEEP - SKIN + 8).toNonIndexed().translate(0, 0, mid - SKIN / 2 - 4));
  for (const key of Object.keys(into) as (keyof Bays)[]) for (const geometry of into[key]) all[key].push(geometry.applyMatrix4(frame));
}

/** The cruiser's model and its boxes, built at its first use (a drill takes the model and poses it). */
export function cruiser(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  /** A warship's paint: satin, so it shows the light along its plates and no picture of the sky. */
  const satin = (color: number) => {
    const material = paint(color);
    material.metalness = 0.25;
    material.envMapIntensity = 0.7;
    material.clearcoat = 0.4;
    material.clearcoatRoughness = 0.35;
    return material;
  };
  const steel = rimLit(satin(NAVY));
  const armored = rimLit(satin(NAVY), RIM.fill, 0.35);
  armored.vertexColors = true;
  // what the gaps between the plates show: the structure under them, in the dark
  const under = rimLit(new THREE.MeshStandardMaterial({ color: 0x151d38, roughness: 0.7, metalness: 0.4 }), 0.4);
  // its mouldings are thin: a broad, soft glint on them, where a sharp one would break into dashes from afar
  gold.roughness = 0.5;
  gold.clearcoat = 0;
  // a bell is a thin shell, seen from inside too
  gold.side = THREE.DoubleSide;
  rimLit(gold, 0.3, 0.2);
  // its bells and bands catch the sun as the yacht's do, but a bell's curve turned to it fills the picture: a softer mirror
  gold.envMapIntensity = 1;
  const glow = (color: THREE.Color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const plated = (geometry: THREE.BufferGeometry, w: number, h: number) => tiledUv(geometry.toNonIndexed(), w, h, ARMOR_TILE);
  const gilded = (geometry: THREE.BufferGeometry, w: number, h: number) => tiledUv(geometry.toNonIndexed(), w, h, GOLD_TILE);
  const hull: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const panes: Pane[] = [];
  /** A row of lit windows along a wall of a tier at the share `v` of its height, `high` units high, leaving its ends clear. */
  const row = (wall: Face, v: number, high: number) => {
    const [from, to] = [onFace(wall, 0.06, v), onFace(wall, 0.94, v)];
    const long = from.distanceTo(to);
    const facing = to.clone().sub(from).cross(onFace(wall, 0.5, 1).sub(onFace(wall, 0.5, 0))).normalize();
    const count = Math.round(long / 90);
    for (let n = 0; n < count; n++) panes.push({ at: from.clone().lerp(to, (n + 0.5) / count).addScaledVector(facing, 3), half: [long / count / 2 - 5, high / 2], facing, lit: true, cold: false });
  };

  const { plates, under: bare } = armor();
  root.add(new THREE.Mesh(bare, under));
  // the citadels' windows: one slit round the upper tier
  for (const side of [-1, 1]) for (const wall of block(CITADEL[1], side).walls) row(wall, 0.5, 26);
  // the turrets' twin barrels, each with its jacket
  for (const side of [-1, 1]) for (const [x, y, ahead] of TURRETS) for (const z of [-62, 62]) {
    hull.push(rotateZ(new THREE.CylinderGeometry(16, 20, 700, 12), Math.PI / 2).translate(x + ahead * 480, side * (y + 52), z), rotateZ(new THREE.CylinderGeometry(30, 34, 220, 12), Math.PI / 2).translate(x + ahead * 250, side * (y + 52), z));
  }
  // the point defense: small domes on the sloped armor, on all four sides of the hull
  for (const [i, share] of [[1, 0.6], [2, 0.5], [3, 0.12], [3, 0.88], [6, 0.8]] as const) for (const s of [-1, 1]) for (const k of [0, 2]) {
    const at = onFace(flank(i, s)[k], share, k ? 0.55 : 0.45);
    hull.push(new THREE.SphereGeometry(44, 16, 12).translate(at.x, at.y, at.z), rotateX(new THREE.CylinderGeometry(5, 5, 120, 8), (s * (k ? 1 : 2) * Math.PI) / 3).translate(at.x, at.y + (k ? 36 : -36), at.z + s * 56));
  }
  // the thrusters that turn it: a cluster of four nozzles on every corner of the hull, fore and aft
  for (const [i, share] of [[1, 0.25], [6, 0.92]] as const) for (const s of [-1, 1]) for (const k of [0, 2]) {
    const face = flank(i, s)[k];
    const out = face[1].clone().sub(face[0]).cross(face[3].clone().sub(face[0])).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const at = onFace(face, share + (u * 38) / face[0].distanceTo(face[1]), 0.5 + (v * 38) / face[0].distanceTo(face[3]));
      hull.push(new THREE.CylinderGeometry(20, 13, 26, 14, 1).applyQuaternion(turn).translate(at.x + out.x * 10, at.y + out.y * 10, at.z + out.z * 10));
    }
  }
  // two decks of lit ports in the belt's strips, clear of what else the belt carries
  for (let i = 1; i + 1 < LINES.length; i++) for (const s of [-1, 1]) {
    const [, belt] = flank(i, s);
    const long = belt[0].distanceTo(belt[1]);
    const facing = new THREE.Vector3(0, 0, 1).transformDirection(onBelt(i, LINES[i].x, s));
    const free = taken(i, s);
    const count = Math.floor(long / 130);
    for (let n = 1; n < count; n++) {
      const u = n / count;
      if (free.some(([p, q]) => u > p - 40 / long && u < q + 40 / long)) continue;
      for (const deck of DECKS) panes.push({ at: onFace(belt, u, (deck + 1) / 2).addScaledVector(facing, 2 - SKIN), half: [26, 9], facing, lit: true, cold: false });
    }
  }
  root.add(new THREE.Mesh(joined(hull.map((g) => plated(g, 300, 300))), steel));
  root.add(litWindows(panes, 2));

  // the Ministry's gold: a moulding along the belt's edges from the stem to the stern, round the citadels' upper tier, the hangars' mouths, the bells
  /** A round moulding of gold from `a` to `b`. */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, radius = 8) => {
    const long = a.distanceTo(b);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).divideScalar(long));
    trim.push(gilded(new THREE.CylinderGeometry(radius, radius, long + radius, 12), 2 * Math.PI * radius, long).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
  };
  for (let i = 0; i + 1 < LINES.length; i++) for (const s of [-1, 1]) for (const k of [1, 2]) rod(corners(LINES[i], s)[k], corners(LINES[i + 1], s)[k]);
  for (const side of [-1, 1]) for (const [a, b] of block(CITADEL[1], side).walls) rod(a, b, 5);
  for (const [y, z, radius] of BELLS) trim.push(gilded(rotateZ(new THREE.CylinderGeometry(radius * 0.6, radius, 380, 28, 1, true), Math.PI / 2).translate(4810, y, z), Math.PI * 380, 380));
  // a hangar's frame: a heavy beveled collar in the hull's paint, the gold round its inner edge
  const bays: Bays = { white: [], steel: [], lamps: [], lines: [], glass: [], dark: [] };
  const flat = { at: new THREE.Vector3(0, 0, -SKIN), along: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) };
  const look = { lift: SKIN + 14, bevel: 7, tone: 0.85, shift: [0.3, 0.3] as const };
  const [w, h] = [MOUTH[0] / 2, MOUTH[1] / 2];
  for (const s of [-1, 1]) for (const { from, x } of HANGARS) {
    const frame = onBelt(from, x, s);
    hangar(frame, x + s, bays);
    for (const [x0, y0, x1, y1] of [[-w - 28, h + 1, w + 28, h + 28], [-w - 28, -h - 28, w + 28, -h - 1], [-w - 28, -h - 1, -w - 1, h + 1], [w + 1, -h - 1, w + 28, h + 1]] as const) plates.push(plate(flat, rect(x0, y0, x1, y1), look, PLATE_TILE).applyMatrix4(frame));
    const at = (u: number, v: number) => new THREE.Vector3(u * w, v * h, 5).applyMatrix4(frame);
    for (const k of [-1, 1]) {
      rod(at(-1, k), at(1, k), 5);
      rod(at(k, -1), at(k, 1), 5);
    }
  }
  root.add(new THREE.Mesh(joined(plates), armored));
  root.add(new THREE.Mesh(joined(trim), gold));
  // the bells' throats, glowing low: the drive idles while the cruiser holds station
  for (const [y, z, radius] of BELLS) root.add(new THREE.Mesh(rotateY(new THREE.CircleGeometry(radius * 0.66, 28), Math.PI / 2).translate(4720, y, z), glow(new THREE.Color(1, 0.55, 0.25).multiplyScalar(1.1))));

  // the radiators: thin dark panels in a frame of the hull's paint, glowing a dull red with the reactor's heat, coolest at their tips
  const panels: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) for (const v of [-1, 1]) {
    const frame = finFrame(s, v);
    const edge = (x: number, y: number) => new THREE.Vector3(x, y, 0);
    const [a, b, c, d] = [edge(FIN.root[0], 0), edge(FIN.root[1], 0), edge(FIN.tip[1], FIN.reach), edge(FIN.tip[0], FIN.reach)];
    const face: Face = [a, b, c, d];
    const count = 7;
    for (let n = 0; n < count; n++) for (const out of [1, -1]) {
      const at = (u: number, t: number) => onFace(face, u, t).setZ(out * 5);
      const [p, q] = [(n + 0.06) / count, (n + 0.94) / count];
      const strip: Face = out > 0 ? [at(p, 0.02), at(q, 0.02), at(q, 0.97), at(p, 0.97)] : [at(q, 0.02), at(p, 0.02), at(p, 0.97), at(q, 0.97)];
      const panel = quads([strip]);
      panel.setAttribute('color', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1].flatMap((tip) => (tip ? [0.1, 0.01, 0.004] : [1, 0.12, 0.03])), 3));
      panels.push(panel.applyMatrix4(frame));
    }
    // its spars: along its edges and between the panels
    const spar = (p: THREE.Vector3, q: THREE.Vector3, thick: number) => {
      const long = p.distanceTo(q);
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).divideScalar(long));
      frames.push(new THREE.BoxGeometry(thick, long, FIN.thick).applyQuaternion(turn).translate((p.x + q.x) / 2, (p.y + q.y) / 2, 0).applyMatrix4(frame));
    };
    for (let n = 0; n <= count; n++) spar(onFace(face, n / count, 0), onFace(face, n / count, 1), n % count ? 14 : 44);
    spar(d, c, 36);
  }
  root.add(new THREE.Mesh(joined(frames.map((g) => plated(g, 400, 400))), steel));
  root.add(new THREE.Mesh(joined(panels), new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6, metalness: 0.4 })));
  const heat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.1, 0.1), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  root.add(new THREE.Mesh(joined(panels.map((g) => g.clone())), heat));

  // the hangars behind their mouths
  const white = satin(0xd9d6cf);
  white.vertexColors = true;
  white.emissive.set(0x8a7a62);
  white.emissiveMap = white.map;
  root.add(
    new THREE.Mesh(joined(bays.dark), new THREE.MeshBasicMaterial({ color: 0x1a1712, side: THREE.BackSide })),
    new THREE.Mesh(joined(bays.white), white),
    new THREE.Mesh(joined(bays.steel.map((g) => plated(g, 200, 200))), steel),
    new THREE.Mesh(joined(bays.lamps), glow(new THREE.Color(1, 0.93, 0.8).multiplyScalar(2.4))),
    new THREE.Mesh(joined(bays.lines), glow(AZURE)),
    new THREE.Mesh(joined(bays.glass), new THREE.MeshPhysicalMaterial({ color: 0x0c1220, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, envMap: shine(), envMapIntensity: 0.8 })),
  );

  // the clamp cradles, one on each flank: a padded back plate on the hull, two arms reaching out,
  // their jaws at the tips, the azure lights along the arms' inner faces
  const arms: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    arms.push(plated(new THREE.BoxGeometry(ARM_SPREAD * 2 + 200, 372, 60).translate(CLAMP_AT.x, 0, side * (BEAM + 30)), ARM_SPREAD * 2, HEIGHT));
    for (const along of [-1, 1]) {
      const x = CLAMP_AT.x + along * ARM_SPREAD;
      arms.push(plated(new THREE.BoxGeometry(120, 160, ARM_REACH).translate(x, 0, side * (BEAM + ARM_REACH / 2)), ARM_REACH, 160));
      arms.push(plated(new THREE.BoxGeometry(200, 220, 100).translate(x - along * 40, 0, side * (BEAM + ARM_REACH)), 200, 220));
      lights.push(new THREE.BoxGeometry(4, 10, ARM_REACH - 120).translate(x - along * 62, 50, side * (BEAM + ARM_REACH / 2)));
      lights.push(new THREE.BoxGeometry(4, 10, ARM_REACH - 120).translate(x - along * 62, -50, side * (BEAM + ARM_REACH / 2)));
    }
    // the back plate's lit guide frame: where a hull is drawn in
    lights.push(new THREE.BoxGeometry(ARM_SPREAD * 1.4, 8, 4).translate(CLAMP_AT.x, 150, side * (BEAM + 62)), new THREE.BoxGeometry(ARM_SPREAD * 1.4, 8, 4).translate(CLAMP_AT.x, -150, side * (BEAM + 62)));
  }
  root.add(new THREE.Mesh(joined(arms), steel));
  root.add(new THREE.Mesh(joined(lights), glow(AZURE)));

  // the name and the seal painted on both flanks, forward of the cradle, the right way round from outside; the floodlights' wash on them, on the hangars' mouths and on the stern
  const name = new THREE.MeshBasicMaterial({ map: paintedName('CLEMENCY'), transparent: true, depthWrite: false, color: new THREE.Color(1.25, 1.25, 1.25), toneMapped: false });
  const crest = new THREE.MeshBasicMaterial({ map: seal(), transparent: true, depthWrite: false, toneMapped: false });
  const wash = new THREE.MeshBasicMaterial({ map: radialWash(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  for (const s of [-1, 1]) {
    const lay = (from: number, x: number, wide: number, high: number, lift: number, material: THREE.Material) => root.add(new THREE.Mesh(new THREE.PlaneGeometry(wide, high).translate(0, 0, lift).applyMatrix4(onBelt(from, x, s)), material));
    lay(NAME.from, NAME.x, NAME.long, (NAME.long * 240) / 1900, 3, name);
    lay(SEAL.from, SEAL.x, SEAL.long, SEAL.long, 3, crest);
    for (const [from, x, wide, high] of [[NAME.from, NAME.x, 1700, 280], [SEAL.from, SEAL.x, 420, 360], ...HANGARS.map(({ from, x }) => [from, x, 1000, 370] as const)] as const) lay(from, x, wide, high, 4, wash);
  }

  // the running lights: red at the bow to port (-z), green to starboard, white along the spine and at the stern
  const lamp = (color: string, at: readonly [number, number, number], size: number) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot(color), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sprite.position.set(...at);
    sprite.scale.setScalar(size);
    root.add(sprite);
  };
  lamp('#ff3a2a', [-4800, 0, -330], 110);
  lamp('#3aff7a', [-4800, 0, 330], 110);
  for (const side of [-1, 1]) for (const [x, y] of [[-6400, 60], [-3400, 370], [850, 640], [4500, 440]] as const) lamp('#ffffff', [x, side * y, 0], 90);
  for (const s of [-1, 1]) for (const v of [-1, 1]) lamp(s > 0 ? '#3aff7a' : '#ff3a2a', new THREE.Vector3(FIN.tip[1], FIN.reach + 30, 0).applyMatrix4(finFrame(s, v)).toArray(), 90);
  // the floodlights at the jaws of the clamps, white over the azure
  for (const side of [-1, 1]) for (const along of [-1, 1]) lamp('#e8f2ff', [CLAMP_AT.x + along * ARM_SPREAD, 140, side * (BEAM + ARM_REACH)], 200);

  // what collides: the hull as slices of its lines (each the belt's beam and, narrower, the full height), the citadels, the turrets, the fins, the cradles' back plates and arms, the bells
  const boxes: HullBox[] = [];
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, turn = new THREE.Quaternion()) => boxes.push({ center: new THREE.Vector3(x, y, z), half: new THREE.Vector3(hx, hy, hz), turn });
  for (let i = 0; i + 1 < LINES.length; i++) {
    const [a, b] = [LINES[i], LINES[i + 1]];
    const slices = a.beam === b.beam ? 1 : 3;
    for (let n = 0; n < slices; n++) {
      const at = (key: keyof Station) => a[key] + ((b[key] - a[key]) * (n + 0.5)) / slices;
      const half = (b.x - a.x) / slices / 2;
      box(at('x'), 0, 0, half, at('belt') + 40, at('beam'));
      box(at('x'), 0, 0, half, at('high'), (at('back') + at('beam')) / 2 - 40);
    }
  }
  for (const side of [-1, 1]) {
    for (const [[a0, a1, a], [b0, b1], y0, y1] of CITADEL) box((a0 + a1 + b0 + b1) / 4, (side * (y0 + y1)) / 2, 0, (a1 - a0 + b1 - b0) / 4, (y1 - y0) / 2, a - 40);
    for (const [x, y, ahead] of TURRETS) {
      box(x, side * (y + 45), 0, 220, 58, 160);
      box(x + ahead * 480, side * (y + 52), 0, 350, 26, 85);
    }
  }
  for (const s of [-1, 1]) for (const v of [-1, 1]) {
    const frame = finFrame(s, v);
    const turn = new THREE.Quaternion().setFromRotationMatrix(frame);
    for (let n = 0; n < 3; n++) {
      const t = (n + 0.5) / 3;
      const [x0, x1] = [0, 1].map((k) => FIN.root[k] + (FIN.tip[k] - FIN.root[k]) * t);
      const middle = new THREE.Vector3((x0 + x1) / 2, FIN.reach * t, 0).applyMatrix4(frame);
      box(middle.x, middle.y, middle.z, (x1 - x0) / 2, FIN.reach / 6, FIN.thick / 2, turn);
    }
  }
  box(4850, 0, 0, 150, 280, 560);
  for (const side of [-1, 1]) {
    box(CLAMP_AT.x, 0, side * (BEAM + 30), ARM_SPREAD + 100, 186, 30);
    for (const along of [-1, 1]) box(CLAMP_AT.x + along * ARM_SPREAD, 0, side * (BEAM + ARM_REACH / 2), 100, 110, ARM_REACH / 2 + 50);
  }
  built = { root, boxes };
  return built;
}

/** A floodlight's wash on the hull: a warm pool fading to nothing at its edge (blank where the page cannot draw). */
function radialWash(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  return radialTexture([[0, 'rgba(120, 104, 80, 1)'], [0.55, 'rgba(60, 52, 42, 0.6)'], [1, 'rgba(0, 0, 0, 0)']]);
}

/** A running light's glow: a white-hot point in `color`'s halo (blank where the page cannot draw). */
function glowDot(color: string): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  return radialTexture([[0, '#ffffff'], [0.06, '#ffffff'], [0.14, `${color}70`], [0.35, `${color}1c`], [1, `${color}00`]], 128);
}
