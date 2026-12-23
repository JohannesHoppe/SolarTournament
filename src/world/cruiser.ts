import * as THREE from 'three';
import { rotateX, rotateY, rotateZ } from '../detthree';
import type { HullBox } from './boxes';
import { brandFinish } from './yacht';
import { joined } from './fittings';
import { ARMOR_TILE, GOLD_TILE, tiledUv } from '../view/surfaces';
import { canvas, radialTexture, toTexture } from '../view/textures';
import { hazeUniforms } from '../view/haze';
import { litWindows, type Pane } from '../view/windows';

/**
 * The Ministry of War's cruiser at the Ninth (The Deal, chapter 18): Quill's ship, fresh from the
 * dock as what the state owns is, a warship of the regime's navy blue lacquered over polished
 * plates with no rivet or scratch on them, the Ministry's gold in bands along its flanks, round its
 * bow and its drive bells; its name and the Ministry's seal painted on both flanks in gold, lit by
 * floodlights on the hull. A long hull (CRUISER_HALF on each side of its middle, 480 m, and a wedge of
 * a bow of 90 m), three turrets on its spine, a bridge tower aft in two tiers with its windows lit,
 * rows of lit ports along its flanks, three drive bells; on each flank a lit hangar mouth fore and
 * aft and a cradle of two clamp arms reaching out between them, lit azure along their inner faces
 * and floodlit at their jaws, that catch a fighter between them (CLAMP_AT, mirrored to the other
 * flank). Running lights at its bow (red to port, green to starboard) and white along its spine.
 * The black hole's disk glows on it from below: a warm rim light along every edge turned to it,
 * stronger where the hull is seen at a slant (RIM). Built along x, the bow at -x, as the working
 * hulls of world/barge are; solid as the boxes it is built of.
 */

/** The hull's half length (units, 240 m), its half beam (35 m) and half height (22 m). */
export const CRUISER_HALF = 4800;
const BEAM = 700;
const HEIGHT = 440;
/** The bow's wedge (units, 90 m long). */
const BOW = 1800;
/** The clamp cradle on the +z flank: where a fighter sits between its arms (units, in the cruiser's frame), 35 m off the flank; the other flank's mirrors it. */
export const CLAMP_AT = new THREE.Vector3(200, 0, BEAM + 700);
/** The arms' spread along the hull (units, 80 m apart: a fighter of 31 m across fits between them with room) and how far they reach out (units, 70 m). */
const ARM_SPREAD = 800;
const ARM_REACH = 1400;
/** The hangar mouths on each flank (units: their middles along x, 40 m wide and 16 m high). */
const HANGARS = [-3300, 2900] as const;
const MOUTH = [800, 320] as const;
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
 * sun about 1): its flat decks are mirrors 480 m long, and the sun caught in one at a low angle would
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
 * its polish below GLINT.
 */
export function rimLit<M extends THREE.MeshStandardMaterial>(material: M): M {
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
          totalEmissiveRadiance += rimColor * facing * (${RIM.edge.toFixed(2)} * grazing * grazing * grazing + ${RIM.fill.toFixed(2)} * diffuseColor.rgb);
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(${GLINT.toFixed(1)}));
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(${GLINT.toFixed(1)}));
        #endif`,
      );
  };
  material.customProgramCacheKey = () => 'rim-lit';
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

/** Where the seal and the name are painted on a flank, and how long each is (units); no port is cut there, and the seal stands clear of the gold bands. */
const SEAL = [-4300, 400] as const;
const NAME = [-1800, 1900] as const;
const PAINTED = [SEAL, NAME];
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

/** A hangar's lit inside as seen through its mouth from outside: a deck lit warm white, the lamps' rows across its ceiling, its far wall in shadow (blank where the page cannot draw). */
function hangarLight(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(256, 128);
  const fall = g.createLinearGradient(0, 0, 0, 128);
  fall.addColorStop(0, '#4a4030');
  fall.addColorStop(0.55, '#b8a88a');
  fall.addColorStop(1, '#fff2d6');
  g.fillStyle = fall;
  g.fillRect(0, 0, 256, 128);
  // the far wall, darker, and the lamps' rows under the ceiling
  g.fillStyle = 'rgba(20, 22, 30, 0.55)';
  g.fillRect(48, 22, 160, 54);
  g.fillStyle = '#fffaf0';
  for (let x = 16; x < 256; x += 32) g.fillRect(x, 8, 18, 4);
  // the deck's guide lines in azure
  g.fillStyle = '#4d91ff';
  g.fillRect(0, 112, 256, 3);
  return toTexture(element);
}

/** The cruiser's model and its boxes, built at its first use (a drill takes the model and poses it). */
export function cruiser(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const root = new THREE.Group();
  const { paint, gold } = brandFinish(PLATES);
  const steel = rimLit(paint(NAVY));
  rimLit(gold);
  // its bells and bands catch the sun as the yacht's do, but a bell's curve turned to it fills the picture: a softer mirror
  gold.envMapIntensity = 1;
  const glow = (color: THREE.Color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const plated = (geometry: THREE.BufferGeometry, w: number, h: number) => tiledUv(geometry.toNonIndexed(), w, h, ARMOR_TILE);
  const gilded = (geometry: THREE.BufferGeometry, w: number, h: number) => tiledUv(geometry.toNonIndexed(), w, h, GOLD_TILE);
  const hull: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const panes: Pane[] = [];
  /** A band of windows `long` units long round a middle, facing out along x or z. */
  const band = (x: number, y: number, z: number, long: number, high: number, facing: THREE.Vector3) => {
    const count = Math.round(long / 95);
    for (let k = 0; k < count; k++) {
      const along = ((k + 0.5) / count - 0.5) * long;
      panes.push({ at: new THREE.Vector3(x + (facing.x ? 0 : along), y, z + (facing.x ? along : 0)), half: [long / count / 2 - 4, high / 2], facing, lit: true, cold: false });
    }
  };

  // the hull, a spine along its back and a keel under it; the bow a four-sided wedge drawn to a point at -x
  hull.push(
    plated(new THREE.BoxGeometry(CRUISER_HALF * 2, HEIGHT * 2, BEAM * 2), CRUISER_HALF * 2, HEIGHT * 2),
    plated(new THREE.BoxGeometry(CRUISER_HALF * 1.6, 100, BEAM * 0.8).translate(200, HEIGHT + 50, 0), CRUISER_HALF * 1.6, BEAM),
    plated(new THREE.BoxGeometry(CRUISER_HALF * 1.4, 90, BEAM * 0.6).translate(400, -HEIGHT - 45, 0), CRUISER_HALF * 1.4, BEAM),
    plated(rotateX(rotateZ(new THREE.ConeGeometry(1, BOW, 4, 1), Math.PI / 2), Math.PI / 4).scale(1, HEIGHT * 1.41, BEAM * 1.41).translate(-CRUISER_HALF - BOW / 2, 0, 0), BOW, BEAM * 2),
  );
  // the bridge tower aft in two tiers, its windows lit warm along its front and its flanks
  hull.push(plated(new THREE.BoxGeometry(1100, 420, 460).translate(2700, HEIGHT + 310, 0), 1100, 420), plated(new THREE.BoxGeometry(600, 260, 340).translate(2900, HEIGHT + 650, 0), 600, 260));
  for (const [x, y, d] of [[2150 - 6, HEIGHT + 400, 380], [2600 - 6, HEIGHT + 720, 280]] as const) band(x, y, 0, d, 50, new THREE.Vector3(-1, 0, 0));
  for (const s of [-1, 1]) for (const [x, y, z] of [[2700, HEIGHT + 400, 230], [2900, HEIGHT + 720, 170]] as const) band(x, y, s * (z + 6), y > HEIGHT + 500 ? 500 : 900, 40, new THREE.Vector3(0, 0, s));
  // the mast over the bridge
  hull.push(new THREE.CylinderGeometry(14, 22, 500, 8).translate(2950, HEIGHT + 1030, 0));
  // three turrets on the spine, two forward of the bridge and one abaft it, each a low drum with twin barrels to the bow
  for (const x of [-3400, -2400, 4000]) {
    hull.push(plated(new THREE.CylinderGeometry(220, 260, 120, 16).translate(x, HEIGHT + 160, 0), Math.PI * 480, 120));
    // the forward turrets' barrels to the bow, the aft one's astern, clear of the bridge
    const ahead = x < 0 ? -1 : 1;
    for (const z of [-70, 70]) hull.push(rotateZ(new THREE.CylinderGeometry(26, 34, 700, 10), Math.PI / 2).translate(x + ahead * 450, HEIGHT + 175, z));
  }
  // rows of lit ports along each flank, two decks of them, broken where the hangars and the cradle are
  for (const s of [-1, 1]) {
    for (const y of [HEIGHT * 0.15, -HEIGHT * 0.25]) {
      for (let x = -CRUISER_HALF + 300; x < CRUISER_HALF - 300; x += 140) {
        if (HANGARS.some((h) => Math.abs(x - h) < MOUTH[0] / 2 + 150) || Math.abs(x - CLAMP_AT.x) < ARM_SPREAD + 200 || PAINTED.some(([at, long]) => Math.abs(x - at) < long / 2 + 40)) continue;
        panes.push({ at: new THREE.Vector3(x, y, s * (BEAM + 5)), half: [28, 13], facing: new THREE.Vector3(0, 0, s), lit: true, cold: false });
      }
    }
  }
  root.add(new THREE.Mesh(joined(hull), steel));
  root.add(litWindows(panes, 2.4));

  // the Ministry's gold: two bands the length of each flank, a ring round the bow's root, the bells, the turrets' rims, the hangars' frames
  for (const side of [-1, 1]) for (const y of [HEIGHT * 0.62, -HEIGHT * 0.55]) trim.push(gilded(new THREE.BoxGeometry(CRUISER_HALF * 2, y > 0 ? 36 : 18, 10).translate(0, y, side * (BEAM + 5)), CRUISER_HALF * 2, 36));
  trim.push(gilded(new THREE.BoxGeometry(50, HEIGHT * 2 + 30, BEAM * 2 + 30).translate(-CRUISER_HALF, 0, 0), BEAM * 2, HEIGHT * 2));
  for (const x of [-3400, -2400, 4000]) trim.push(gilded(new THREE.CylinderGeometry(264, 264, 16, 24, 1, true).translate(x, HEIGHT + 104, 0), Math.PI * 528, 16));
  const bells = [[0, 0], [-200, -360], [-200, 360]] as const;
  for (const [y, z] of bells) trim.push(gilded(rotateZ(new THREE.CylinderGeometry(150, 230, 400, 20, 1, true), Math.PI / 2).translate(CRUISER_HALF + 200, y, z), Math.PI * 380, 400));
  for (const s of [-1, 1])
    for (const x of HANGARS) {
      const [w, h] = MOUTH;
      trim.push(
        gilded(new THREE.BoxGeometry(w + 60, 30, 40).translate(x, h / 2 + 15, s * (BEAM + 20)), w, 30),
        gilded(new THREE.BoxGeometry(w + 60, 30, 40).translate(x, -h / 2 - 15, s * (BEAM + 20)), w, 30),
        gilded(new THREE.BoxGeometry(30, h, 40).translate(x - w / 2 - 15, 0, s * (BEAM + 20)), 30, h),
        gilded(new THREE.BoxGeometry(30, h, 40).translate(x + w / 2 + 15, 0, s * (BEAM + 20)), 30, h),
      );
    }
  root.add(new THREE.Mesh(joined(trim), gold));
  // the bells' throats, glowing low: the drive idles while the cruiser holds station
  for (const [y, z] of bells) root.add(new THREE.Mesh(rotateY(new THREE.CircleGeometry(220, 20), Math.PI / 2).translate(CRUISER_HALF + 395, y, z), glow(new THREE.Color(1, 0.55, 0.25).multiplyScalar(1.1))));

  // the hangar mouths: their lit insides seen through them, a little inside the gold frames
  const inside = new THREE.MeshBasicMaterial({ map: hangarLight(), toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85) });
  for (const s of [-1, 1]) for (const x of HANGARS) root.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(...MOUTH), s > 0 ? 0 : Math.PI).translate(x, 0, s * (BEAM + 3)), inside));

  // the clamp cradles, one on each flank: a padded back plate on the hull, two arms reaching out,
  // their jaws at the tips, the azure lights along the arms' inner faces
  const arms: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    arms.push(plated(new THREE.BoxGeometry(ARM_SPREAD * 2 + 200, HEIGHT * 1.1, 60).translate(CLAMP_AT.x, 0, side * (BEAM + 30)), ARM_SPREAD * 2, HEIGHT));
    for (const along of [-1, 1]) {
      const x = CLAMP_AT.x + along * ARM_SPREAD;
      arms.push(plated(new THREE.BoxGeometry(120, 160, ARM_REACH).translate(x, 0, side * (BEAM + ARM_REACH / 2)), ARM_REACH, 160));
      arms.push(plated(new THREE.BoxGeometry(200, 220, 100).translate(x - along * 40, 0, side * (BEAM + ARM_REACH)), 200, 220));
      lights.push(new THREE.BoxGeometry(4, 10, ARM_REACH - 120).translate(x - along * 62, 50, side * (BEAM + ARM_REACH / 2)));
      lights.push(new THREE.BoxGeometry(4, 10, ARM_REACH - 120).translate(x - along * 62, -50, side * (BEAM + ARM_REACH / 2)));
    }
    // the back plate's lit guide frame: where a hull is drawn in
    lights.push(new THREE.BoxGeometry(ARM_SPREAD * 1.4, 8, 4).translate(CLAMP_AT.x, HEIGHT * 0.45, side * (BEAM + 62)), new THREE.BoxGeometry(ARM_SPREAD * 1.4, 8, 4).translate(CLAMP_AT.x, -HEIGHT * 0.45, side * (BEAM + 62)));
  }
  root.add(new THREE.Mesh(joined(arms), steel));
  root.add(new THREE.Mesh(joined(lights), glow(AZURE)));

  // the name and the seal painted on both flanks, forward of the cradle, the right way round from outside; the floodlights' wash on them, on the hangars' mouths and on the stern
  const name = new THREE.MeshBasicMaterial({ map: paintedName('CLEMENCY'), transparent: true, depthWrite: false, color: new THREE.Color(1.25, 1.25, 1.25), toneMapped: false });
  const ministry = new THREE.MeshBasicMaterial({ map: paintedName('MINISTRY OF WAR'), transparent: true, depthWrite: false, color: new THREE.Color(1.1, 1.1, 1.1), toneMapped: false });
  const crest = new THREE.MeshBasicMaterial({ map: seal(), transparent: true, depthWrite: false, toneMapped: false });
  const wash = new THREE.MeshBasicMaterial({ map: radialWash(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  for (const side of [-1, 1]) {
    const out = (g: THREE.BufferGeometry, x: number, y: number, lift: number) => rotateY(g, side > 0 ? 0 : Math.PI).translate(x, y, side * (BEAM + lift));
    root.add(new THREE.Mesh(out(new THREE.PlaneGeometry(NAME[1], 240), NAME[0], 60, 3), name));
    root.add(new THREE.Mesh(out(new THREE.PlaneGeometry(1300, 162), NAME[0], -130, 3), ministry));
    root.add(new THREE.Mesh(out(new THREE.PlaneGeometry(SEAL[1], SEAL[1]), SEAL[0], HEIGHT * 0.035, 3), crest));
    for (const [x, w] of [[-1800, 2600], [-4300, 1000], [HANGARS[0], 1300], [HANGARS[1], 1500], [CRUISER_HALF - 600, 1100]] as const) root.add(new THREE.Mesh(out(new THREE.PlaneGeometry(w, 760), x, 0, 4), wash));
  }

  // the running lights: red at the bow to port (-z), green to starboard, white along the spine and at the stern
  const lamp = (color: string, at: readonly [number, number, number], size: number) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot(color), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sprite.position.set(...at);
    sprite.scale.setScalar(size);
    root.add(sprite);
  };
  lamp('#ff3a2a', [-CRUISER_HALF - 200, 0, -BEAM * 0.9], 260);
  lamp('#3aff7a', [-CRUISER_HALF - 200, 0, BEAM * 0.9], 260);
  for (const x of [-4000, -1000, 1800, 4600]) lamp('#ffffff', [x, HEIGHT + 120, 0], 160);
  lamp('#ffffff', [2950, HEIGHT + 1290, 0], 220);
  // the floodlights at the jaws of the clamps, white over the azure
  for (const side of [-1, 1]) for (const along of [-1, 1]) lamp('#e8f2ff', [CLAMP_AT.x + along * ARM_SPREAD, 140, side * (BEAM + ARM_REACH)], 200);

  // what collides: the hull and its bow, the tower, the turrets, the cradles' back plates and arms, the bells
  const boxes: HullBox[] = [];
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => boxes.push({ center: new THREE.Vector3(x, y, z), half: new THREE.Vector3(hx, hy, hz), turn: new THREE.Quaternion() });
  box(0, 0, 0, CRUISER_HALF, HEIGHT + 90, BEAM);
  box(-CRUISER_HALF - BOW * 0.3, 0, 0, BOW * 0.3, HEIGHT * 0.6, BEAM * 0.6);
  box(2700, HEIGHT + 310, 0, 550, 210, 230);
  box(2900, HEIGHT + 650, 0, 300, 130, 170);
  for (const x of [-3400, -2400, 4000]) box(x, HEIGHT + 160, 0, 260, 60, 260);
  box(CRUISER_HALF + 200, -100, 0, 200, 440, 600);
  for (const side of [-1, 1]) {
    box(CLAMP_AT.x, 0, side * (BEAM + 30), ARM_SPREAD + 100, HEIGHT * 0.55, 30);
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
  return radialTexture([[0, '#ffffff'], [0.12, color], [0.4, `${color}55`], [1, `${color}00`]], 64);
}
