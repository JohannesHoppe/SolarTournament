import * as THREE from 'three';
import { tan } from '../detmath';
import './lampshadow';
import { type Housing, luminaire } from './luminaire';
import { lampShaft } from './shafts';

/**
 * The lamps of a room in person (Rask's office, Patience's galley, the Gullet, the Ballroom): each
 * a spotlight at a real lamp of the room (a bulb under its shade, a chandelier's crystals), its cone
 * aimed where the lamp throws its light, its edge soft (the penumbra), its light falling off with
 * the square of the distance as a real lamp's does; the best of them cast soft shadows, as many as
 * the picture's quality affords (see view/quality, `lampShadows`). What the room throws back is no
 * light of its own: it comes from the picture of the room its lamps light (view/mirror). Where no
 * lamp reaches it is dark. A neon sign's or a screen's glow is a dim point light of its color right
 * before it.
 * No light comes from where no lamp, glow or sign is to be seen (`src/campaign/roomlight.test.ts`):
 * a lamp whose set builds no body for it gets a housing (world/luminaire).
 */
export interface Lamp {
  /** The bulb (units, in the room's frame). */
  at: readonly [number, number, number];
  /** Where the cone's axis points (units, in the room's frame). */
  aim: readonly [number, number, number];
  color: number;
  /** How brightly it lights what lies at its aim (three.js's intensity of a light that does not fall off; the lamp's own intensity is this times the distance squared). */
  level: number;
  /** The cone's half angle (rad), and the share of it over which its edge fades (0 hard, 1 all of it). */
  angle: number;
  penumbra: number;
  /** How far its light reaches (units): it fades to nothing there. */
  reach: number;
  /** Its turn for a shadow among the room's lamps: rank 0 casts one whenever lamps cast any, rank 1 from two on, and so on; none never casts. */
  rank?: number;
  /** What the light comes out of, where the set builds no lamp there itself. */
  housing?: Housing;
  /** How soft its shadow's edge is (texels of its map; SHADOW_SOFTNESS unless a lamp is wider, a chandelier's ring of candles). */
  soft?: number;
  /** The share of its light that leaves under the shade's rim to every side, down from the bulb's own height, and so reaches the walls round it; a caged lamp's CAGE_WIDE unless it says otherwise. */
  wide?: number;
  /** The share that comes through a shade of cloth, up onto the ceiling too. */
  through?: number;
  /** How thick the air under it is with smoke and dust (see world/shafts, `air`); none, and its cone is not seen. */
  air?: number;
}

/** A neon sign's spill onto what is near it: where it glows (units, in the room's frame), its color, how bright and how far (units). */
export interface Spill {
  at: readonly [number, number, number];
  color: number;
  level: number;
  reach: number;
}

/**
 * How soft a lamp's shadow is: the radius (texels of its map) its edge is spread over by the
 * renderer's filter. A lamp's bulb is a few centimeters across and the shade's opening more, so its
 * shadow's edge widens with the distance from what casts it; a fixed spread of a few texels at the
 * map's size reads as that.
 */
export const SHADOW_SOFTNESS = 4;
/**
 * The shadow's offsets against its own surface (acne): along the surface's normal (units, 1.5 cm at
 * most; under a low lamp, whose map is the finer, only OFF_TEXELS of the map's texels at its aim, or
 * a bowl's shadow would come loose from its foot) and in the map's depth. The map's depth is a perspective's, finest near the lamp:
 * at a few meters a depth offset of a few ten-thousandths is meters, and a person's shadow would
 * come loose from the feet and vanish; so the depth offset is tiny and the normal's does the work.
 */
export const NORMAL_BIAS = 0.3;
const OFF_TEXELS = 2;
/** The map's edge the offset is reckoned for (px, see view/quality `lampMap`). */
const BIAS_MAP = 1024;
export const DEPTH_BIAS = -0.00002;
/** The nearest a lamp's shadow camera sees, as a share of the way to its aim (at least 2 units, 10 cm): nothing of the room lies that close to a bulb, and the map's depth is the finer for it. */
const SHADOW_NEAR = 0.1;

/** The half angle of the light under a shade's rim (rad): nearly level with the bulb; and how much of it the rim's edge fades. */
const RIM = 1.5;
const RIM_FADE = 0.25;
/** A dome of bare glass under a ceiling shines to every side: the share of a caged lamp's light that does. */
const CAGE_WIDE = 0.35;

/** Every lamp hung so far, with its turn for a shadow: the picture's quality decides which cast (see setLampShadows). */
const hung: { light: THREE.SpotLight; rank: number }[] = [];
/** How many lamps of a room cast shadows, and the edge of each one's map (px); kept for the lamps hung after. */
const budget = { count: 0, size: 0 };

/** The intensity of a lamp whose light falls off with the square of the distance and gives `level` at `distance`. */
export const intensityAt = (level: number, distance: number) => level * distance * distance;

/** Hangs `lamps` and `spills` in `root` (the room's group, in its frame): each lamp's spotlight with its target, and each sign's spill. Returns the spotlights. */
export function hangLamps(root: THREE.Object3D, lamps: readonly Lamp[], spills: readonly Spill[] = []): THREE.SpotLight[] {
  const spots = lamps.map((lamp) => {
    const at = new THREE.Vector3(...lamp.at);
    const aim = new THREE.Vector3(...lamp.aim);
    const spot = new THREE.SpotLight(lamp.color, intensityAt(lamp.level, at.distanceTo(aim)), lamp.reach, lamp.angle, lamp.penumbra, 2);
    spot.position.copy(at);
    spot.target.position.copy(aim);
    spot.shadow.radius = lamp.soft ?? SHADOW_SOFTNESS;
    spot.shadow.normalBias = Math.min(NORMAL_BIAS, (OFF_TEXELS * 2 * at.distanceTo(aim) * tan(Math.min(lamp.angle, 1.4))) / BIAS_MAP);
    spot.shadow.bias = DEPTH_BIAS;
    spot.shadow.camera.near = Math.max(2, SHADOW_NEAR * at.distanceTo(aim));
    // its map is drawn in turn with the room's others (see refreshLampShadows)
    spot.shadow.autoUpdate = false;
    root.add(spot, spot.target);
    const entry = { light: spot, rank: lamp.rank ?? Infinity };
    spot.userData.rank = entry.rank;
    hung.push(entry);
    shadowOf(entry);
    if (lamp.air) root.add(lampShaft({ at, aim, color: lamp.color, intensity: spot.intensity, angle: lamp.angle, air: lamp.air }));
    // neither casts shadows: the cone's do, and this light is faint
    const wide = lamp.wide ?? (lamp.housing?.look === 'cage' ? CAGE_WIDE : 0);
    if (wide) {
      const rim = new THREE.SpotLight(lamp.color, spot.intensity * wide, lamp.reach, RIM, RIM_FADE, 2);
      rim.position.copy(at);
      rim.target.position.set(at.x, 0, at.z);
      root.add(rim, rim.target);
    }
    if (lamp.through) {
      const cloth = new THREE.PointLight(lamp.color, spot.intensity * lamp.through, lamp.reach, 2);
      cloth.position.copy(at);
      root.add(cloth);
    }
    if (lamp.housing) root.add(luminaire(lamp.housing, at, aim, lamp.color));
    return spot;
  });
  for (const spill of spills) {
    const glow = new THREE.PointLight(spill.color, intensityAt(spill.level, spill.reach / 4), spill.reach, 2);
    glow.position.set(...spill.at);
    root.add(glow);
  }
  return spots;
}

/**
 * The picture's quality (see view/quality): the lamps of rank below `count` cast shadows into maps
 * `size` px on an edge, the others none. A change in how many cast compiles the lit shaders anew
 * (the renderer counts shadowed lights in them), so it comes with the other compiling knobs.
 */
export function setLampShadows(count: number, size: number) {
  budget.count = count;
  budget.size = size;
  for (const entry of hung) shadowOf(entry);
}

/** The lamp whose shadow map was drawn last (see refreshLampShadows). */
let turn = 0;

/**
 * Once a frame: the shadow map of one of the lamps casting shadows in `scene` is drawn anew, each
 * in its turn, and any without a map yet at once (what takes its shadows draws only with one).
 * The room stands still and its people move slowly (they stand about, talk with their hands): a
 * map drawn every second or third frame keeps up, and the frame draws one map, not three.
 */
export function refreshLampShadows(scene: THREE.Object3D) {
  const casting = hung.filter(({ light }) => light.castShadow && rootOf(light) === scene);
  if (!casting.length) return;
  for (const { light } of casting) if (!light.shadow.map) light.shadow.needsUpdate = true;
  turn = (turn + 1) % casting.length;
  casting[turn].light.shadow.needsUpdate = true;
}

const rootOf = (object: THREE.Object3D) => {
  let root = object;
  while (root.parent) root = root.parent;
  return root;
};

/** A lamp's shadow as the budget gives it. */
function shadowOf({ light, rank }: { light: THREE.SpotLight; rank: number }) {
  light.castShadow = rank < budget.count && budget.size > 0;
  if (!light.castShadow || light.shadow.mapSize.x === budget.size) return;
  light.shadow.mapSize.set(budget.size, budget.size);
  // the map is made anew at its new size with the next frame
  light.shadow.map?.dispose();
  light.shadow.map = null;
}

/**
 * Everything of a set and its people takes and throws the lamps' shadows, but what is light
 * itself (a bulb, a glow, a screen, neon) and what is see-through (glass, smoke): the light
 * passes those. What says of itself that it throws none (`userData.shadowless`: loose hair) only
 * takes them, its thin ends too, or they would shine on the head's dark side.
 */
export function shadowed(object: THREE.Object3D) {
  object.traverse((part) => {
    if (!(part as THREE.Mesh).isMesh) return;
    const mesh = part as THREE.Mesh;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const solid = materials.every((material) => !material.transparent && !(material as THREE.MeshBasicMaterial).isMeshBasicMaterial);
    mesh.castShadow = solid && !mesh.userData.shadowless;
    mesh.receiveShadow = solid || !!mesh.userData.shadowless;
  });
}
