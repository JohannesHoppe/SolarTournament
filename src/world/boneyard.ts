import * as THREE from 'three';
import './sunshadow';
import { hazeUniforms } from '../view/haze';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { linearOf } from '../srgb';
import { groundStones } from './stones';
import { type Strewn, strewnChunks } from './strewn';
import { banks, FOOT_DETAILS, footingOn, footings, footStray, type Footprint, type Stand } from './footing';
import { ICE_BOLD, ROCK_NORMAL, ROCK_UNIFORMS, rockRead, SOIL_SHADE, SOIL_NORMAL, SOIL_UNIFORMS, raggedShadows, type SoilKind, soilRead, soilTexture } from './soil';
import type { Relief, TemplateSet } from './asteroids';
import { paneGlass } from '../view/glass';
import { boxUv, hazardSurface, industrialSurface, signTexture, STATION_TILE, stationSurface, surfaced, unindexed, tiledUv, wornSurface } from '../view/surfaces';
import { letteringTexture, PAINT_ASPECT } from '../view/lettering';
import { litWindows, type Pane } from '../view/windows';
import { wrappedSign } from './fittings';
import { DEPOT, deadInterceptor, type Stripped } from '../ship/models';
import { mergeVertices, rotateX, rotateY, rotateZ, setFromEuler } from '../detthree';
import { acos, atan2, cos, exp, hypot, sin } from '../detmath';
import { BAY_BACK, boneyardRacks, BAY_HALF_WIDTH, BAY_HEIGHT, BAY_MOUTH, CAB_RADIUS, CRATER_CREST, DOME_RADIUS, GROUND, HAB_LIFT, HAB_RADIUS, TOWER_RADIUS, VAULT_RADIUS, CRATER_HEIGHT, CRATER_RADIUS, DEPOT_LAYOUT, DEPOT_PARTS, DEPOT_TYPE, EROSION_TYPES, type DepotPart, PAD, PAD_RADIUS, PSYCHE_BELOW, PSYCHE_CENTER, PSYCHE_RADIUS, RACK_BOXES, RACK_PARTS, RACK_DEPTH, RACK_GAP, RACK_HEIGHT, RACK_LENGTH, ROW_SPACING, TANK_RADIUS, YARD_SEED, VESTA_GROUND_TYPE, OCCATOR_TYPE, WALL_TYPE, PHOBOS_TYPE, CALLISTO_TYPE, POST_TYPE, EUROPA_TYPE, STATION_TYPE, IO_TYPE, GANYMEDE_TYPE, TITAN_TYPE, ENCELADUS_TYPE, IAPETUS_TYPE, MIRANDA_TYPE, TRITON_TYPE, MEMORIAL_TYPE, PLUTO_TYPE, MOON_TYPE, BALLROOM_TYPE, MERCURY_TYPE, CAMP_TYPE, CITY_TYPES, CRACK_TYPE, THROAT_TYPE, BATTLE_TYPES, STRAIT_TYPES, ICE_TYPES, SPIRE_TYPES, LINEAE_TYPE, RACK_RELIEFS } from './yard';
import { bottle, colliderOnly, hall, platform } from './highball';
import { battleGround, clonePad, cruiserHalf, cruiserTower, cruiserTurret, iceSpire } from './hulk';
import { seaPiece, SHORE_TINT, throatGround } from './kraken';
import { SPIRE_BOXES, SPIRE_FORMS } from './battlefield';
import { EROSION_BOXES, EROSIONS } from './throat';
import { ICE_BOXES, ICE_FORMS } from './crack';
import { FROST_VALUES, frosted } from './frost';
import { beaconTower, drillingRig, erodedRock, sponsorSign, tugWreck } from './strait';
import { mercuryGround } from './caloris';
import { enceladusGround } from './plumes';
import { iapetusGround } from './twofaces';
import { mirandaGround } from './verona';
import { memorialStation, tritonGround } from './geysers';
import { plutoGround } from './heart';
import { ballroom, moonGround } from './ballroom';
import { ganymedeGround } from './yards';
import { ioGround } from './flux';
import { crackGround, europaGround, icePlates, lineaeGround } from './lineae';
import { phobosGround } from './stickney';
import { callistoGround } from './valhalla';
import { listeningPost, minersCamp, scienceStation } from './outposts';
import { wallPiece } from './solarwall';
import { occatorGround } from './occator';
import { vestaGround } from './rheasilvia';
import { groundLitter } from './litter';
import { JOB_SITES, LANE_LAMPS, RACK_FLOODS } from './yardwork';
import { groundPhoto } from './groundphoto';
import { drawnOn, gridFrom, gridOf, StrayLOD, tiledGround, RELIEF_CELL } from './groundlod';
import { LAND_FROM } from './horizon';
import { dustPatchTexture, groundTraces, PATCH_GLSL, type TracePlan, type TraceSite } from './traces';

/**
 * How the Boneyard on Psyche looks (the campaign's first place; where things stand in
 * world/yard): racks of dead fighters, forty thousand hulls in the yard, of which the field holds
 * the rows around the yard office, and Psyche below, a metal world 222 km across. The racks are
 * field pieces of their own kind ('rack'), solid, colliding as their box.
 */

/** The dead fighters' paint repeats every HULL_TILE units (10 m), as on a flying hull. */
const HULL_TILE = 200;
/** Fighters a tier of a rack holds, its tiers and how far apart (units, 15 m). */
const SLOTS = 6;
const TIERS = 3;
const TIER_HEIGHT = 300;
/** The cap of Psyche that is built (rad): out to the field's horizon (some 2.8° around the point beneath it) and a little beyond. */
const PSYCHE_CAP = acos(PSYCHE_RADIUS / (PSYCHE_RADIUS + PSYCHE_BELOW)) + 0.04;
/** Psyche lies far beyond most of what flies: it is drawn at this depth (clip space, a share of the way to the far plane), in front of the stars. */
const BEHIND_ALL = 0.99999;
/** Turns a shape lying in the xy plane flat onto the floor (a quarter turn about x), and a plane facing +z out along -x (a quarter turn about y). */
const FLAT = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
const FACING_OUT = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);

/** The stencils on the yard's steel (the racks' girders, the depot's frames): Rask's yard's own. */
const YARD_STENCILS = ['RACK 12', 'AS IS', 'NO STEP', 'YARD 3'];

export const block = (x: number, y: number, z: number, cx = 0, cy = 0, cz = 0) => new THREE.BoxGeometry(x, y, z).translate(cx, cy, cz).toNonIndexed();

/** The dead interceptors as the racks hold them (see ship/models, deadInterceptor), built once: with a panel or two off, stripped of a flank's skin, or gutted. */
let dead: Record<Stripped, THREE.BufferGeometry> | null = null;
/** A hull's nose turned from -z to +z (a half turn about y, no trigonometry): one cradle's fighter nose out on one side of the rack, the next one's on the other. */
const NOSE_ABOUT = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1);
/** How far over a cradle's middle a dead hull lies (units): its belly on the cradle. */
const HULL_RIDE = 66;

/**
 * A dead human interceptor on a cradle, as the hangar would build it (see ship/models,
 * deadInterceptor), 30 m long and 27 m across its fins: across the rack, its nose out over the
 * aisle on one side or the other as it was rolled in, so from either aisle a row of noses,
 * open canopies and twin fins stands over the bells of the next; lying slightly askew, some with
 * a flank's skin stripped, some gutted.
 */
function fighter(r: Randomizer, x: number, y: number, z: number, into: THREE.BufferGeometry[]) {
  dead ??= { whole: deadInterceptor('whole'), flank: deadInterceptor('flank'), gutted: deadInterceptor('gutted') };
  const roll = r.nextFloat();
  const hull = dead[roll < 0.25 ? 'flank' : roll < 0.45 ? 'gutted' : 'whole'].clone();
  if (r.nextFloat() < 0.5) hull.applyMatrix4(NOSE_ABOUT);
  const turn = new THREE.Matrix4().makeRotationFromQuaternion(setFromEuler(new THREE.Quaternion(), r.range(-0.05, 0.05), r.range(-0.08, 0.08), r.range(-0.06, 0.06)));
  into.push(hull.applyMatrix4(turn).translate(x, y + HULL_RIDE, z));
}

export const noUv = (geometry: THREE.BufferGeometry) => {
  if (geometry.hasAttribute('uv')) geometry.deleteAttribute('uv');
  return geometry;
};

/**
 * The racks: girders (posts at both ends and at every cradle, rails along top and bottom and at
 * every tier, cross braces), three tiers of cradles and the fighters on them; a full rack, one with gaps, an
 * empty frame. Each within its collider box (RACK_BOXES), which is its collision shape. With them
 * every other piece of kind 'rack' (see world/yard). Each is built when the field first places it, or
 * ahead of an online tournament (AsteroidField.prepare), standing in by its collider box till then.
 */
export function rackSet(): TemplateSet {
  let looks: { steel: THREE.MeshStandardMaterial; paint: THREE.MeshStandardMaterial; grey: THREE.MeshStandardMaterial; depot: ReturnType<typeof depotLooks> } | null = null;
  const shared = () =>
    (looks ??= {
      steel: new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(YARD_SEED, YARD_STENCILS), 2), color: 0x8a8f96 }),
      // the dead fighters' depot paint, worn, over each part's own color (ship/models deadInterceptor:
      // faded olive, steel nacelles, gunmetal bells, the canopy's dark glass); some repainted in
      // the Navy's grey-blue over it
      paint: new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(YARD_SEED + 1, DEPOT), 2), vertexColors: true }),
      grey: new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(YARD_SEED + 2, DEPOT), 2), vertexColors: true, color: 0xa8b4c4 }),
      depot: depotLooks(),
    });
  const build = (type: number): THREE.Object3D => {
    const half = RACK_BOXES[type];
    if (type === VESTA_GROUND_TYPE) return vestaGround(half);
    if (type === OCCATOR_TYPE) return occatorGround(half);
    if (type === WALL_TYPE) return wallPiece(half);
    if (type === PHOBOS_TYPE) return phobosGround(half);
    if (type === CALLISTO_TYPE) return callistoGround(half);
    if (type === POST_TYPE) return listeningPost(half);
    if (type === EUROPA_TYPE) return europaGround(half);
    if (type === STATION_TYPE) return scienceStation(half);
    if (type === IO_TYPE) return ioGround(half);
    if (type === GANYMEDE_TYPE) return ganymedeGround(half);
    if (type === TITAN_TYPE) return seaPiece(half);
    if (type === ENCELADUS_TYPE) return enceladusGround(half);
    if (type === IAPETUS_TYPE) return iapetusGround(half);
    if (type === MIRANDA_TYPE) return mirandaGround(half);
    if (type === TRITON_TYPE) return tritonGround(half);
    if (type === MEMORIAL_TYPE) return memorialStation(half);
    if (type === PLUTO_TYPE) return plutoGround(half);
    if (type === MOON_TYPE) return moonGround(half);
    if (type === BALLROOM_TYPE) return ballroom(half);
    if (type === MERCURY_TYPE) return mercuryGround(half);
    if (type === CAMP_TYPE) return minersCamp(half);
    if (type === CITY_TYPES.platform) return platform(half);
    if (type === CITY_TYPES.hall) return hall(half);
    if (type === CITY_TYPES.bottle) return bottle(half);
    if (type === CITY_TYPES.neck || type === CITY_TYPES.slab || type === CITY_TYPES.hull) return colliderOnly(half);
    if (type === CRACK_TYPE) return crackGround(half);
    if (type === THROAT_TYPE) return throatGround(half);
    if (type === BATTLE_TYPES.ground) return battleGround(half);
    if (type === BATTLE_TYPES.bow || type === BATTLE_TYPES.stern) return cruiserHalf(half, type === BATTLE_TYPES.bow);
    if (type === BATTLE_TYPES.roof || type === BATTLE_TYPES.wall) return colliderOnly(half);
    if (type === BATTLE_TYPES.tower) return cruiserTower(half);
    if (type === BATTLE_TYPES.turret) return cruiserTurret(half);
    const spire = SPIRE_TYPES.indexOf(type);
    if (spire >= 0) return iceSpire(SPIRE_FORMS[spire], SPIRE_BOXES[spire]);
    if (type === BATTLE_TYPES.pad) return clonePad(half);
    if (type === STRAIT_TYPES.rig) return drillingRig(half);
    if (type === STRAIT_TYPES.sign) return sponsorSign(half);
    const eroded = EROSION_TYPES.indexOf(type);
    if (eroded >= 0) return erodedRock(EROSIONS[eroded].form, EROSION_BOXES[eroded], SHORE_TINT);
    if (type === STRAIT_TYPES.tower) return beaconTower(half);
    if (type === STRAIT_TYPES.wreck) return tugWreck(half);
    const fallen = ICE_TYPES.indexOf(type);
    if (fallen >= 0) return icePlates(ICE_FORMS[fallen], ICE_BOXES[fallen]);
    if (type === LINEAE_TYPE) return lineaeGround(half);
    // the domes, the gatehouse and the reactor are drawn by the ground they stand on (see world/occator)
    if (type > OCCATOR_TYPE) return colliderOnly(half);
    const { steel, paint, grey, depot } = shared();
    if (type >= DEPOT_TYPE) return depotPart(DEPOT_PARTS[type - DEPOT_TYPE], half, steel, depot);
    const r = new Randomizer(YARD_SEED + 10 + type);
    const girders: THREE.BufferGeometry[] = [];
    const hulls: THREE.BufferGeometry[] = [];
    const greys: THREE.BufferGeometry[] = [];
    const slot = RACK_LENGTH / SLOTS;
    for (const y of [-half.y + 20, half.y - 20]) for (const z of [-half.z + 20, half.z - 20]) girders.push(block(RACK_LENGTH, 40, 40, 0, y, z));
    for (let k = 0; k <= SLOTS; k++) {
      const x = -half.x + k * slot;
      for (const z of [-half.z + 20, half.z - 20]) girders.push(block(40, RACK_HEIGHT, 40, x, 0, z));
      girders.push(block(30, 30, RACK_DEPTH, x, half.y - 20, 0), block(30, 30, RACK_DEPTH, x, -half.y + 20, 0));
    }
    for (let tier = 0; tier < TIERS; tier++) {
      const y = -half.y + 40 + tier * TIER_HEIGHT;
      // the tier's rails along the rack
      if (tier > 0) for (const z of [-half.z + 20, half.z - 20]) girders.push(block(RACK_LENGTH, 30, 30, 0, y, z));
      for (let k = 0; k < SLOTS; k++) {
        const x = -half.x + (k + 0.5) * slot;
        // a cradle across the rack, and the fighter on it unless the slot stands empty
        girders.push(block(slot * 0.6, 30, RACK_DEPTH * 0.8, x, y, 0));
        const filled = type === 0 ? r.nextFloat() > 0.08 : type === 1 ? r.nextFloat() > 0.5 : false;
        if (filled) fighter(r, x, y, 0, r.nextFloat() < 0.4 ? greys : hulls);
      }
    }
    const group = new THREE.Group();
    group.add(new THREE.Mesh(boxUv(mergeGeometries(girders.map(noUv)), 400), steel));
    if (hulls.length) group.add(new THREE.Mesh(boxUv(mergeGeometries(hulls), HULL_TILE), paint));
    if (greys.length) group.add(new THREE.Mesh(boxUv(mergeGeometries(greys), HULL_TILE), grey));
    // the racks of a kind stand by the dozen: drawn as instances (see world/alike)
    group.userData.alike = true;
    return withCollider(group, half);
  };
  const near = RACK_BOXES.map((half) => withCollider(new THREE.Group(), half));
  RACK_PARTS.forEach((parts, type) => (near[type].userData.parts = parts));
  const builds = RACK_BOXES.map((_, type) => () => build(type));
  return { near, far: [], box: true, reliefs: RACK_RELIEFS, builds };
}

/** The depot's plating: one tile of it every this far (units, 8 m), the scale of its plates of 0.5 to 2 m (see stationSurface). */
export const PLATING_TILE = STATION_TILE;

/** The yard's grime over everything, at a scale of its own: one tile every MACRO_TILE units (150 m), so the plating's tile never shows as a pattern. */
export const MACRO_TILE = 3000;

/**
 * The grime of decades over the whole depot, drawn once: broad patches darkened by soot and
 * dirt, bleached ones where the sun stood longest, long rust smears running down; multiplied over
 * every module's plating at MACRO_TILE (see platingOf).
 */
function grimeTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const size = 512;
  const [element, g] = sheet(size);
  g.fillStyle = '#e8e6e2';
  g.fillRect(0, 0, size, size);
  const r = new Randomizer(YARD_SEED + 60);
  const blot = (x: number, y: number, radius: number, color: string) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const gradient = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        gradient.addColorStop(0, color);
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = gradient;
        g.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
      }
    }
  };
  for (let k = 0; k < 40; k++) blot(r.range(0, size), r.range(0, size), r.range(30, 140), `rgba(40, 34, 28, ${r.range(0.15, 0.45)})`);
  for (let k = 0; k < 14; k++) blot(r.range(0, size), r.range(0, size), r.range(40, 120), `rgba(255, 250, 238, ${r.range(0.2, 0.4)})`);
  for (let k = 0; k < 30; k++) {
    const x = r.range(0, size);
    const y = r.range(0, size);
    const length = r.range(60, 260);
    const streak = g.createLinearGradient(0, y, 0, y + length);
    streak.addColorStop(0, `rgba(120, 58, 24, ${r.range(0.25, 0.5)})`);
    streak.addColorStop(1, 'rgba(120, 58, 24, 0)');
    g.fillStyle = streak;
    g.fillRect(x, y, r.range(4, 18), length);
  }
  const texture = tiled(element, 1);
  texture.channel = 1;
  return texture;
}

/** Patches and damage over the plating, at a scale of their own: one tile every PATCH_TILE units (40 m). */
const PATCH_TILE = 800;

/**
 * What decades of small impacts left on the depot, drawn once with transparency: plates welded
 * over holes as a stopgap, in another steel or paint, a bead of weld all round with the heat's
 * straw and blue beside it, a few welded crooked or over another patch; and holes nobody
 * bothered with, torn open, their edges bent inward and bright, dark inside. Laid over every
 * module's plating at PATCH_TILE (see platingOf).
 */
function patchTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const size = 1024;
  const [element, g] = sheet(size);
  const r = new Randomizer(YARD_SEED + 61);
  const steels = ['#8d8a83', '#6f6a5f', '#9a8f7a', '#7a4a36', '#5e6670', '#a39f95'];
  for (let k = 0; k < 26; k++) {
    const w = r.range(30, 150);
    const h = r.range(24, 110);
    const x = r.range(w, size - w);
    const y = r.range(h, size - h);
    const tilt = r.range(-0.25, 0.25);
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    // the heat's tint around the bead
    g.strokeStyle = 'rgba(150, 120, 70, 0.35)';
    g.lineWidth = 9;
    g.strokeRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8);
    g.strokeStyle = 'rgba(70, 90, 140, 0.3)';
    g.lineWidth = 4;
    g.strokeRect(-w / 2 - 7, -h / 2 - 7, w + 14, h + 14);
    // the plate itself, a little grimy, its corners cut
    g.fillStyle = steels[r.nextInt() % steels.length];
    g.beginPath();
    const cut = Math.min(w, h) * 0.15;
    g.moveTo(-w / 2 + cut, -h / 2);
    g.lineTo(w / 2 - cut, -h / 2);
    g.lineTo(w / 2, -h / 2 + cut);
    g.lineTo(w / 2, h / 2 - cut);
    g.lineTo(w / 2 - cut, h / 2);
    g.lineTo(-w / 2 + cut, h / 2);
    g.lineTo(-w / 2, h / 2 - cut);
    g.lineTo(-w / 2, -h / 2 + cut);
    g.closePath();
    g.fill();
    for (let s = 0; s < 6; s++) {
      g.fillStyle = `rgba(30, 26, 22, ${r.range(0.05, 0.2)})`;
      g.fillRect(r.range(-w / 2, w / 2 - 10), r.range(-h / 2, h / 2 - 10), r.range(8, w / 2), r.range(4, h / 3));
    }
    // the weld bead: a ragged, bright-and-dark seam along the edge
    g.lineWidth = 3;
    g.setLineDash([3, 2]);
    g.strokeStyle = 'rgba(205, 198, 182, 0.9)';
    g.stroke();
    g.setLineDash([2, 3]);
    g.strokeStyle = 'rgba(40, 36, 30, 0.8)';
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }
  for (let k = 0; k < 18; k++) {
    // a hole left as it is: torn, its petals bent in and scoured bright, dark inside
    const x = r.range(20, size - 20);
    const y = r.range(20, size - 20);
    const radius = r.range(4, 18);
    const petals = 7 + (r.nextInt() % 5);
    g.fillStyle = 'rgba(60, 52, 44, 0.45)';
    g.beginPath();
    g.arc(x, y, radius * 2.2, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    for (let p = 0; p <= petals * 2; p++) {
      const a = (p / (petals * 2)) * Math.PI * 2;
      const reach = radius * (p % 2 ? r.range(1.1, 1.6) : r.range(0.6, 0.9));
      if (p === 0) g.moveTo(x + reach * cos(a), y + reach * sin(a));
      else g.lineTo(x + reach * cos(a), y + reach * sin(a));
    }
    g.closePath();
    g.fillStyle = 'rgba(190, 184, 170, 0.95)';
    g.fill();
    g.fillStyle = 'rgba(6, 6, 7, 1)';
    g.beginPath();
    g.arc(x, y, radius * 0.7, 0, Math.PI * 2);
    g.fill();
  }
  return tiled(element, 4);
}

/** Each module's paint: its own surface (seed, stencils) and base tint, so no two modules share a pattern. */
const MODULE_PAINT: Record<'hall' | 'hab' | 'tower' | 'printer' | 'crusher' | 'tank', { seed: number; tint: number; texts: readonly string[] }> = {
  hall: { seed: YARD_SEED + 21, tint: 0xd9cfba, texts: ['BAY 3', 'NO SMOKING', 'CLAMP 3-A', 'DANGER', 'MIND THE GAP'] },
  hab: { seed: YARD_SEED + 22, tint: 0xb9bd9c, texts: ['HAB 2', 'COUCHES 1-40', 'AIRLOCK', 'O2 LOW?', 'PSYCHE 4'] },
  tower: { seed: YARD_SEED + 23, tint: 0xaab5c0, texts: ['OFFICE', 'RASK SALVAGE', 'NO ENTRY', 'YARD 3'] },
  printer: { seed: YARD_SEED + 24, tint: 0xc7a184, texts: ['PRINTER HALL', 'BIOHAZARD', 'FEED 07', 'RACK 7700-7799'] },
  crusher: { seed: YARD_SEED + 25, tint: 0xb8a070, texts: ['CRUSHER', 'KEEP CLEAR', 'DANGER'] },
  tank: { seed: YARD_SEED + 26, tint: 0xd6d2c8, texts: ['O2', 'H2O', 'FUEL', 'NO SMOKING'] },
};
const PAINT_OF: Partial<Record<DepotPart, keyof typeof MODULE_PAINT>> = {
  hallLeft: 'hall',
  hallRight: 'hall',
  hallBack: 'hall',
  hallRoof: 'hall',
  habLeft: 'hab',
  habRight: 'hab',
  tower: 'tower',
  cab: 'tower',
  printer: 'printer',
  crusher: 'crusher',
  tankA: 'tank',
  tankB: 'tank',
  tankC: 'tank',
};

const platings = new Map<string, THREE.MeshStandardMaterial>();
let grime: THREE.Texture | null = null;
/** The photograph every ground of a world is laid with, once on the graphics card. */
let photo: THREE.Texture | null = null;
let patches: THREE.Texture | null = null;

/**
 * A module's plating in three layers that never line up: its own station surface (see
 * stationSurface) in its tint every PLATING_TILE, the patches and holes of patchTexture every
 * PATCH_TILE, the yard's grime multiplied over both every MACRO_TILE (both read with the
 * geometry's second texture coordinates, see macroUv).
 */
function platingOf(part: DepotPart): THREE.MeshStandardMaterial {
  const name = PAINT_OF[part] ?? 'hall';
  return patchedPlating(name, MODULE_PAINT[name]);
}

/** A plating's color as it takes a lamp's light: drawn towards an even grey, so its darkest patches do not drop out. */
export const soften = (color: string) => `mix( vec3( 0.14 ), ${color}, 0.55 )`;

/** A plating's paint (see patchedPlating). */
export interface PlatingPaint {
  seed: number;
  tint: number;
  texts: readonly string[];
  even?: number;
  tone?: number;
  worn?: number;
}

/** The plating of platingOf in a paint of its own (`key` names it), for whatever else is built of the yards' modules (a hauler). `even` (0..1) draws its plates towards one tone, for a small building whose plates would read as bricks: `tone` (linear light, 0.2 unless given), which its tint then colors; `worn` (0..1) how much of the welded patches and the grime it shows. Its geometry needs both texture coordinates (see macroUv). */
export function patchedPlating(key: string, paint: PlatingPaint): THREE.MeshStandardMaterial {
  const kept = platings.get(key);
  if (kept) return kept;
  const hull = stationSurface(paint.seed, paint.texts);
  grime ??= grimeTexture();
  patches ??= patchTexture();
  // the grime rides in the AO slot only for its texture coordinates of channel 1; it darkens the color itself, not the ambient light
  // both sides: a vault and a dome are seen from inside too
  const material = new THREE.MeshStandardMaterial({ map: hull.map, roughnessMap: hull.orm, metalnessMap: hull.orm, roughness: 1, metalness: 1, normalMap: hull.normal, color: paint.tint, aoMap: grime, aoMapIntensity: 0, side: THREE.DoubleSide });
  const patchMap = patches;
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.uniforms.patchMap = { value: patchMap };
    shader.uniforms.even = { value: paint.even ?? 0 };
    shader.uniforms.tone = { value: paint.tone ?? 0.2 };
    shader.uniforms.worn = { value: paint.worn ?? 1 };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D patchMap;\nuniform float even;\nuniform float tone;\nuniform float worn;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  // the plates' tone read from a level of the map a few texels wide: their seams and rivets stay, their colors meet
  vec3 plates = textureLod( map, vMapUv, 3.0 ).rgb;
  diffuseColor.rgb *= mix( vec3( 1.0 ), ( vec3( tone ) + 0.02 ) / ( plates + 0.02 ), even );
  vec4 mended = texture2D( patchMap, vAoMapUv * ${(MACRO_TILE / PATCH_TILE).toFixed(3)} + 0.31 );
  diffuseColor.rgb = mix( diffuseColor.rgb, mended.rgb, mended.a * worn );
  diffuseColor.rgb *= mix( vec3( 1.0 ), texture2D( aoMap, vAoMapUv ).rgb, worn );`,
      );
  };
  platings.set(key, material);
  return material;
}

/** A round part `radius` through its middle and `along` from end to end (units), its plates laid round it, a whole number of tiles; laid from the box's sides (boxUv) they would tear where the sides meet on the curve. */
export const wrapped = (part: THREE.BufferGeometry, radius: number, along: number) => unindexed(tiledUv(part, Math.max(1, Math.round((2 * Math.PI * radius) / PLATING_TILE)) * PLATING_TILE, along, PLATING_TILE));

/** The second texture coordinates the patches and the grime are read with: the first ones (one unit every `tile`) at MACRO_TILE, shifted by `shift` so neighbouring parts differ. */
export function macroUv(geometry: THREE.BufferGeometry, shift: number, tile = PLATING_TILE): THREE.BufferGeometry {
  const uv = geometry.getAttribute('uv');
  const uv1 = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    uv1[i * 2] = (uv.getX(i) * tile) / MACRO_TILE + shift;
    uv1[i * 2 + 1] = (uv.getY(i) * tile) / MACRO_TILE + shift * 0.61;
  }
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return geometry;
}


/**
 * Rask's office as the yard sees it through the cab's glass, drawn once around the cab's inside:
 * its plated wall lit warm by the lamp over the desk and dimmer away from it, ribs every few
 * meters, the ceiling's dark band with the lamp's glow under it, filing cabinets, a safe and the
 * crane's console in silhouette along the wall, a screen glowing green on the console. Light of
 * its own; no figures.
 */
function cabRoom(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [w, h] = [1024, 256];
  const element = document.createElement('canvas');
  [element.width, element.height] = [w, h];
  const g = element.getContext('2d')!;
  const r = new Randomizer(YARD_SEED + 70);
  // the wall, warm where the lamp is, three lamps' worth round the cab
  g.fillStyle = '#1c1611';
  g.fillRect(0, 0, w, h);
  for (const cx of [170, 512, 854]) {
    const light = g.createRadialGradient(cx, h * 0.35, 10, cx, h * 0.45, 260);
    light.addColorStop(0, 'rgba(255, 196, 128, 0.85)');
    light.addColorStop(0.45, 'rgba(170, 120, 72, 0.45)');
    light.addColorStop(1, 'rgba(60, 40, 24, 0)');
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
  }
  // plates and ribs
  g.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let x = 0; x < w; x += 48) g.fillRect(x, 0, 6, h);
  for (const y of [70, 130, 190]) g.fillRect(0, y, w, 2);
  // the ceiling's band and the lamps' shades and glow under them
  g.fillStyle = '#0c0a08';
  g.fillRect(0, 0, w, 34);
  for (const cx of [170, 512, 854]) {
    g.fillStyle = '#2a241e';
    g.fillRect(cx - 26, 34, 52, 12);
    const bulb = g.createRadialGradient(cx, 50, 2, cx, 50, 34);
    bulb.addColorStop(0, 'rgba(255, 236, 200, 1)');
    bulb.addColorStop(1, 'rgba(255, 200, 140, 0)');
    g.fillStyle = bulb;
    g.fillRect(cx - 40, 40, 80, 50);
  }
  // furniture along the wall in silhouette: cabinets, a safe, the console with its screens
  g.fillStyle = '#120e0b';
  for (let x = 20; x < w - 60; ) {
    const kind = r.nextFloat();
    const width = kind < 0.5 ? 40 : kind < 0.75 ? 70 : 110;
    const height = kind < 0.5 ? r.range(80, 100) : kind < 0.75 ? 70 : 60;
    g.fillRect(x, h - height, width, height);
    if (kind >= 0.75) {
      g.fillStyle = 'rgba(88, 192, 144, 0.9)';
      g.fillRect(x + 14, h - height - 26, 30, 18);
      g.fillRect(x + 56, h - height - 26, 30, 18);
      g.fillStyle = '#120e0b';
    }
    x += width + r.range(30, 120);
  }
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** The depot's materials besides the platings and the racks' steel: the pad and its hazard ring, the lamps, the bay's painted number, cables. */
function depotLooks() {
  const steelSurface = industrialSurface(YARD_SEED, YARD_STENCILS);
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) });
  const pad = new THREE.MeshStandardMaterial({ ...surfaced(steelSurface, 1), color: 0x5d6068 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.62, 0.15).multiplyScalar(3), toneMapped: false });
  const flood = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(3), toneMapped: false });
  const beacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(3), toneMapped: false });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.9, 1).multiplyScalar(1.6), toneMapped: false });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.45, 0.15).multiplyScalar(2), toneMapped: false });
  // the bay's number painted over the hall's door in the yard's stencil, weathered (see view/lettering)
  const sign = new THREE.MeshStandardMaterial({ map: letteringTexture({ name: 'BAY 3' }, YARD_SEED + 7), transparent: true, opacity: 0.9, depthWrite: false, roughness: 0.85, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // cables of rubber gone grey and cracked
  const cable = new THREE.MeshStandardMaterial({ ...surfaced(steelSurface, 1), color: 0x2a2826, roughness: 1, metalness: 0 });
  // the cab's glass, grimy and mirroring the sky, the lit office behind it showing through
  const glass = paneGlass({ color: 0x1c2630, opacity: 0.5, roughness: 0.12, reflection: 0.9 });
  // the office behind the glass as the yard sees it: its lamp-lit back wall all round (see cabRoom)
  const room = new THREE.MeshBasicMaterial({ map: cabRoom(), side: THREE.BackSide });
  // RASK SALVAGE in orange neon over EVERY BOLT A BARGAIN, a tube of each gone dark: either face, one pass
  const neon = (text: string, dead: number[]) => new THREE.MeshBasicMaterial({ map: signTexture(text, '#ff9d00', dead), toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true });
  const raskSign = neon('RASK SALVAGE', [6]);
  const slogan = neon('EVERY BOLT A BARGAIN', [16]);
  return { hazard, pad, lamp, flood, beacon, light, glow, sign, cable, glass, room, raskSign, slogan };
}

/** A lattice within a box along its long axis: four rails at its corners, and on each of its four faces a brace from rail to rail every `step` units and a diagonal in every bay between two, leaning the other way from bay to bay. */
export function lattice(half: THREE.Vector3, step: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const along = half.y > half.x && half.y > half.z ? 'y' : half.x > half.z ? 'x' : 'z';
  const length = half[along] * 2;
  const rail = Math.min(half.x, half.y, half.z) * 0.25;
  const [a, b] = along === 'y' ? ['x', 'z'] : along === 'x' ? ['y', 'z'] : ['x', 'y'];
  const at = (u: number, w: number, s: number) => {
    const p = { x: 0, y: 0, z: 0 };
    p[a as 'x'] = u;
    p[b as 'x'] = w;
    p[along] = s;
    return p;
  };
  for (const u of [-1, 1]) {
    for (const w of [-1, 1]) {
      const p = at(u * (half[a as 'x'] - rail / 2), w * (half[b as 'x'] - rail / 2), 0);
      const s = { x: rail, y: rail, z: rail };
      s[along] = length;
      parts.push(block(s.x, s.y, s.z, p.x, p.y, p.z));
    }
  }
  const thin = rail * 0.6;
  const bays = Math.max(1, Math.round(length / step));
  const bay = length / bays;
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const brace = (u0: number, w0: number, s0: number, u1: number, w1: number, s1: number) => {
    from.copy(at(u0, w0, s0) as THREE.Vector3);
    to.copy(at(u1, w1, s1) as THREE.Vector3);
    const reach = from.distanceTo(to);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).divideScalar(reach));
    parts.push(block(reach, thin, thin, 0, 0, 0).applyQuaternion(turn).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2));
  };
  // the rails' middles: what the braces run between
  const [u, w] = [half[a as 'x'] - rail / 2, half[b as 'x'] - rail / 2];
  for (let k = 0; k <= bays; k++) {
    const s = -half[along] + Math.min(length - thin / 2, Math.max(thin / 2, k * bay));
    const lean = k % 2 ? 1 : -1;
    for (const side of [-1, 1]) {
      brace(-u, side * w, s, u, side * w, s);
      brace(side * u, -w, s, side * u, w, s);
      if (k === bays) continue;
      brace(-lean * u, side * w, s, lean * u, side * w, s + bay);
      brace(side * u, -lean * w, s, side * u, lean * w, s + bay);
    }
  }
  return parts;
}

/** A square canvas to draw a texture on, and the texture of one, repeating, in sRGB. */
function sheet(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = element.height = size;
  return [element, element.getContext('2d')!];
}
function tiled(element: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** An eighth of a turn about y, so a four-sided funnel stands square. */
const EIGHTH_TURN = new THREE.Matrix4().set(Math.SQRT1_2, 0, Math.SQRT1_2, 0, 0, 1, 0, 0, -Math.SQRT1_2, 0, Math.SQRT1_2, 0, 0, 0, 0, 1);

/** Turns a shape built along y to lie along x (a quarter turn, no trigonometry). */
const Y_TO_X = new THREE.Matrix4().set(0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

/**
 * A cable hanging between two points, sagging in Psyche's weak pull by `sag` units, or from a
 * point down by `sag` when `to` is null: ripped out of a hole, its end dangling.
 */
function cable(from: THREE.Vector3, to: THREE.Vector3 | null, sag: number, radius = 8): THREE.BufferGeometry {
  const end = to ?? from.clone().add(new THREE.Vector3(sag * 0.2, -sag, sag * 0.1));
  const middle = from.clone().lerp(end, 0.5);
  middle.y -= to ? sag : sag * 0.2;
  return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, middle, end), 12, radius, 5, false);
}

/** Cables torn out of a face (local x = `x`, facing ±x by `facing`) or slung along it: a few, dangling. */
function cablesOn(r: Randomizer, half: THREE.Vector3, count: number): THREE.BufferGeometry[] {
  const list: THREE.BufferGeometry[] = [];
  for (let k = 0; k < count; k++) {
    const side = r.nextFloat() < 0.5 ? -1 : 1;
    const z = side * (half.z + 6);
    const x = r.range(-half.x * 0.9, half.x * 0.9);
    const y = r.range(-half.y * 0.2, half.y * 0.9);
    if (r.nextFloat() < 0.5) list.push(cable(new THREE.Vector3(x, y, z), null, r.range(80, 260), r.range(4, 9)));
    else list.push(cable(new THREE.Vector3(x, y, z), new THREE.Vector3(x + r.range(-400, 400), y + r.range(-100, 100), z), r.range(40, 160), r.range(5, 10)));
  }
  return list;
}

/** Turns a shape built along y to lie along -x or z, and a ring lying in the xy plane to stand in the yz plane (quarter turns, no trigonometry). */
const Y_TO_MINUS_X = new THREE.Matrix4().set(0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
const Y_TO_Z = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const XY_TO_YZ = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
/** How high the habitation cylinders' saddles stand (units, 6 m; see HAB_LIFT in world/yard). */
const HAB_LIFT_DRAWN = HAB_LIFT;

/**
 * A round module's shell: an open cylinder of `radius` and `length` along `axis`, from
 * `thetaStart` round by `thetaLength` (all the way, or half of it for a vault), its plating at
 * its true scale, with the second texture coordinates for patches and grime.
 */
function roundShell(radius: number, length: number, axis: 'x' | 'y' | 'z', thetaStart: number, thetaLength: number, shift: number): THREE.BufferGeometry {
  const shell = new THREE.CylinderGeometry(radius, radius, length, 48, 1, true, thetaStart, thetaLength);
  const uv = shell.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * thetaLength * radius) / PLATING_TILE, (uv.getY(i) * length) / PLATING_TILE);
  const turned = axis === 'x' ? shell.applyMatrix4(Y_TO_X) : axis === 'z' ? shell.applyMatrix4(Y_TO_Z) : shell;
  return macroUv(turned, shift);
}

/** A shell as it is seen from inside it: its faces turned in, its plating turned about so a stencil reads there too. */
function lining(shell: THREE.BufferGeometry): THREE.BufferGeometry {
  const [index, uv, normal] = [shell.getIndex()!, shell.getAttribute('uv'), shell.getAttribute('normal')];
  for (let k = 0; k < index.count; k += 3) {
    const second = index.getX(k + 1);
    index.setX(k + 1, index.getX(k + 2));
    index.setX(k + 2, second);
  }
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, -uv.getX(i));
    normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  }
  return shell;
}

/** The hangar hall's own light, what its tubes throw and the tubes themselves, apart from every other lamp of the yard, so its night shift can turn it down. */
const hallLights: THREE.MeshBasicMaterial[] = [];
/** Turns the hall's light to `share` of the day's (see world/weldbay). */
export function lightHall(share: number) {
  // a tube turned down goes dark long before its light on the plates does: the eye takes it for a white bar else
  for (const material of hallLights) material.color.copy(material.userData.full as THREE.Color).multiplyScalar(material.userData.tube ? share * share : share);
}
function hallLit(material: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  material.userData.full = material.color.clone();
  hallLights.push(material);
  return material;
}

/** Texture coordinates for a curved part (a dome, a cap, a tube) from where its points lie, at the plating's scale: no pole pinched, no seam stretched. */
function planarUv(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geometry.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) + p.getZ(i) * 0.7) / PLATING_TILE;
    uv[i * 2 + 1] = (p.getY(i) + p.getZ(i) * 0.3) / PLATING_TILE;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/** A half ring standing in the yz plane at `x` over the ground at `base`: a vault's rib or a door's arch, `thick` units through. */
function arch(radius: number, thick: number, _width: number, x: number, base: number): THREE.BufferGeometry {
  return new THREE.TorusGeometry(radius, thick / 2, 6, 32, Math.PI).applyMatrix4(XY_TO_YZ).translate(x, base, 0);
}

/**
 * Moorings: for each pair, a cable from a point on a module down to an anchor on the ground,
 * pulled taut (Psyche's pull would never hold a module down by itself), the anchor a plate bolted
 * into the ground with a stake through it.
 */
function anchors(group: THREE.Group, looks: ReturnType<typeof depotLooks>, steel: THREE.Material, r: Randomizer, pairs: readonly (readonly [THREE.Vector3, THREE.Vector3])[]) {
  const cables: THREE.BufferGeometry[] = [];
  const plates: THREE.BufferGeometry[] = [];
  for (const [from, to] of pairs) {
    cables.push(noUv(cable(from, to, r.range(5, 20), 10)));
    plates.push(block(120, 30, 120, to.x, to.y + 15, to.z), block(30, 80, 30, to.x, to.y + 40, to.z));
  }
  group.add(new THREE.Mesh(mergeGeometries(cables), looks.cable));
  group.add(new THREE.Mesh(boxUv(mergeGeometries(plates.map(noUv)), 200), steel));
}

/**
 * One part of the depot within its collider box (see world/yard), round as a station in space is:
 * the hangar's vault (half a cylinder of plating with ribs, the door's arch in hazard paint with
 * lamps, the bay's number painted over it, light tubes in steel boxes under the shell), its closed end with
 * the control room's windows and the pad in front of it, pipes along its inner walls; the
 * habitation cylinders on their saddles, their ends domed, windows in rows, a tube over to the
 * vault; the office tower, a column with its lift, and the round, glazed cab of Rask's office on
 * top under a plated dome; the crane's boom with its hook; the printer dome with its radiator
 * fins glowing dull red; the crusher and its hopper; the tanks on their legs; the dish; the floodlight masts.
 * Everything is moored to anchors in the ground by cables, and cables hang out of it everywhere.
 */
function depotPart(part: DepotPart, half: THREE.Vector3, steel: THREE.Material, looks: ReturnType<typeof depotLooks>): THREE.Group {
  const r = new Randomizer(YARD_SEED + 100 + DEPOT_PARTS.indexOf(part));
  const group = new THREE.Group();
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material, tile = 400) => {
    if (parts.length) group.add(new THREE.Mesh(boxUv(mergeGeometries(parts.map((p) => noUv(p.index ? p.toNonIndexed() : p))), tile), material));
  };
  const shift = DEPOT_PARTS.indexOf(part) * 0.37;
  const center = DEPOT_LAYOUT[part].center;
  const local = (point: THREE.Vector3) => point.clone().sub(center);
  const hang = (count: number) => {
    const list = cablesOn(r, half, count);
    if (list.length) group.add(new THREE.Mesh(mergeGeometries(list.map(noUv)), looks.cable));
  };
  switch (DEPOT_LAYOUT[part].shape) {
    case 'ground':
      group.add(crater());
      break;
    case 'wall': {
      // inside the vault: pipes along the wall at hand height, and cables slung between them
      add([0.25, 0.45, 0.65].map((k) => block(half.x * 2, 24, 24, 0, -half.y + half.y * 2 * k, -Math.sign(center.z) * (half.z + 12))), steel);
      hang(4);
      break;
    }
    case 'vault': {
      // the shell over the bay: half a cylinder on the ground, from the door to past the end wall
      const length = half.x * 2;
      const base = -center.y + GROUND;
      group.add(new THREE.Mesh(roundShell(VAULT_RADIUS, length, 'x', Math.PI, Math.PI, shift).translate(0, base, 0), platingOf(part)));
      group.add(new THREE.Mesh(lining(roundShell(VAULT_RADIUS - 6, length, 'x', Math.PI, Math.PI, shift).translate(0, base, 0)), platingOf(part)));
      // ribs round the outside every 20 m, the door's arch in hazard paint, lamps along it
      const ribs: THREE.BufferGeometry[] = [];
      for (let x = -half.x + 50; x < half.x; x += 400) ribs.push(arch(VAULT_RADIUS + 20, 40, 60, x, base));
      add(ribs, steel);
      add([arch(VAULT_RADIUS - 10, 50, 40, -half.x - 20, base)], looks.hazard, 200);
      const lamps: THREE.BufferGeometry[] = [];
      for (let k = 1; k < 12; k++) {
        const a = (k / 12) * Math.PI;
        lamps.push(block(30, 30, 30, -half.x - 30, base + (VAULT_RADIUS - 60) * sin(a), (VAULT_RADIUS - 60) * cos(a)));
      }
      add(lamps, looks.lamp);
      // the bay's number painted over the door, light tubes under the shell, a beacon on top
      group.add(new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000 / PAINT_ASPECT).applyMatrix4(FACING_OUT).translate(-half.x - 25, base + VAULT_RADIUS * 0.82, 0), looks.sign));
      const panels: THREE.BufferGeometry[] = [];
      // each a box of sheet steel with two tubes under it, a tube here and there burnt out
      const boxes: THREE.BufferGeometry[] = [];
      for (let x = -half.x + 250; x < half.x; x += 400) {
        for (const z of [-0.4, 0.4]) {
          boxes.push(block(220, 14, 150, x, base + BAY_HEIGHT + 67, z * BAY_HALF_WIDTH));
          for (const side of [-1, 1]) if (r.nextFloat() > 0.2) panels.push(block(200, 8, 14, x, base + BAY_HEIGHT + 56, z * BAY_HALF_WIDTH + side * 40));
        }
      }
      add(boxes, steel);
      const tubes = hallLit(looks.light.clone());
      tubes.userData.tube = true;
      add(panels, tubes);
      add([block(50, 50, 50, half.x * 0.5, base + VAULT_RADIUS + 25, 0)], looks.beacon);
      anchors(group, looks, steel, r, [-1, 1].flatMap((side) => [-0.7, 0, 0.7].map((k) => [new THREE.Vector3(k * half.x, base + VAULT_RADIUS * 0.7, side * VAULT_RADIUS * 0.7), new THREE.Vector3(k * half.x, base, side * (VAULT_RADIUS + 700))] as const)));
      break;
    }
    case 'end': {
      // the vault's closed end: half a disc of plating, the control room's windows in it looking down on the pad
      const base = -center.y + GROUND;
      group.add(new THREE.Mesh(macroUv(planarUv(new THREE.CircleGeometry(VAULT_RADIUS, 48, 0, Math.PI).applyMatrix4(FACING_OUT).translate(0, base, 0)), shift), platingOf(part)));
      const strips: Pane[] = [];
      for (let z = -BAY_HALF_WIDTH + 100; z < BAY_HALF_WIDTH - 100; z += 220) strips.push({ at: new THREE.Vector3(-half.x - 8, base + BAY_HEIGHT * 0.75, z + 80), half: [80, 35], facing: new THREE.Vector3(-1, 0, 0), lit: r.nextFloat() > 0.25 });
      group.add(litWindows(strips, 2.2));
      pad(group, local(PAD).add(new THREE.Vector3(0, 10, 0)), looks);
      group.add(hallFloor(local(PAD), looks), hallLight(local(PAD), looks));
      hang(3);
      break;
    }
    case 'hab': {
      // a cylinder lying on its saddles, its ends domed, rows of windows along it, a tube over to the vault
      const radius = HAB_RADIUS;
      group.add(new THREE.Mesh(roundShell(radius, half.x * 2, 'x', 0, Math.PI * 2, shift), platingOf(part)));
      for (const end of [-1, 1]) {
        const cap = new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).applyMatrix4(end > 0 ? Y_TO_X : Y_TO_MINUS_X).translate(end * half.x, 0, 0);
        group.add(new THREE.Mesh(macroUv(planarUv(cap), shift), platingOf(part)));
      }
      const saddles: THREE.BufferGeometry[] = [];
      for (const x of [-0.6, 0, 0.6]) saddles.push(block(80, HAB_LIFT_DRAWN, radius * 1.4, x * half.x, -radius - HAB_LIFT_DRAWN / 2 + 40, 0), arch(radius + 12, 30, 80, x * half.x, 0));
      add(saddles, steel);
      const lit: Pane[] = [];
      for (const outward of [-1, 1]) for (let x = -half.x + 80; x < half.x - 40; x += 120) for (const a of [0.35, -0.35]) lit.push({ at: new THREE.Vector3(x, radius * sin(a), (radius * cos(a) + 8) * outward), half: [25, 15], facing: new THREE.Vector3(0, 0, outward), lit: r.nextFloat() < 0.45 });
      group.add(litWindows(lit));
      const tube = new THREE.CylinderGeometry(80, 80, 360, 12).applyMatrix4(Y_TO_Z).translate(0, -radius * 0.3, Math.sign(center.z) * -(radius + 160));
      group.add(new THREE.Mesh(macroUv(planarUv(tube), shift), platingOf(part)));
      anchors(group, looks, steel, r, [-0.8, 0.8].map((k) => [new THREE.Vector3(k * half.x, radius * 0.6, Math.sign(center.z) * radius * 0.6), new THREE.Vector3(k * half.x, -center.y + GROUND, Math.sign(center.z) * (radius + 600))] as const));
      hang(3);
      break;
    }
    case 'tower': {
      // a column with a lift running up its side, guyed to the ground on four sides
      group.add(new THREE.Mesh(roundShell(TOWER_RADIUS, half.y * 2, 'y', 0, Math.PI * 2, shift), platingOf(part)));
      add(lattice(new THREE.Vector3(80, half.y, 80), 200).map((g) => g.translate(-TOWER_RADIUS - 80, 0, 0)), steel);
      const rings: THREE.BufferGeometry[] = [];
      for (let y = -half.y + 200; y < half.y; y += 400) rings.push(new THREE.TorusGeometry(TOWER_RADIUS + 10, 14, 6, 32).applyMatrix4(FLAT).translate(0, y, 0));
      add(rings, steel);
      const lit: Pane[] = [];
      for (let y = -half.y + 200; y < half.y - 100; y += 160) if (r.nextFloat() < 0.35) {
        const a = r.range(0, Math.PI * 2);
        lit.push({ at: new THREE.Vector3((TOWER_RADIUS + 4) * cos(a), y, (TOWER_RADIUS + 4) * sin(a)), half: [15, 20], facing: new THREE.Vector3(cos(a), 0, sin(a)), lit: true });
      }
      group.add(litWindows(lit));
      anchors(group, looks, steel, r, [0, 1, 2, 3].map((k) => {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        return [new THREE.Vector3(TOWER_RADIUS * cos(a), half.y * 0.6, TOWER_RADIUS * sin(a)), new THREE.Vector3(1400 * cos(a), -half.y, 1400 * sin(a))] as const;
      }));
      hang(3);
      break;
    }
    case 'cab': {
      // Rask's office: a ring of glass under a plated dome, a floor below, an antenna and its beacon on top
      const floor = new THREE.CylinderGeometry(CAB_RADIUS, CAB_RADIUS * 0.8, half.y * 0.6, 32).translate(0, -half.y * 0.7, 0);
      group.add(new THREE.Mesh(macroUv(planarUv(floor), shift), platingOf(part)));
      // the office lit behind the glass: its back wall as the yard sees it through the glass, the
      // inside faces of the cab's far side only (behind the lift's wall of world/office, so never
      // in the way of the office's own window, which looks out the near side towards -x, the
      // yard); the glass mirroring the sky over it, framed by mullions every 10 m
      group.add(new THREE.Mesh(new THREE.CylinderGeometry(CAB_RADIUS - 40, CAB_RADIUS - 40, half.y * 0.9, 24, 1, true, -Math.PI / 6, (4 * Math.PI) / 3), looks.room));
      add([new THREE.CylinderGeometry(CAB_RADIUS - 6, CAB_RADIUS - 6, half.y * 0.9, 32, 1, true)], looks.glass);
      const mullions: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 32; k++) {
        // none stands before the middle of the office's window (world/office)
        const a = ((k + 0.5) / 32) * Math.PI * 2;
        mullions.push(block(16, half.y * 0.9, 16, (CAB_RADIUS - 4) * cos(a), 0, (CAB_RADIUS - 4) * sin(a)));
      }
      add(mullions, steel);
      add([new THREE.TorusGeometry(CAB_RADIUS - 2, 10, 6, 48).applyMatrix4(FLAT).translate(0, half.y * 0.45, 0), new THREE.TorusGeometry(CAB_RADIUS - 2, 10, 6, 48).applyMatrix4(FLAT).translate(0, -half.y * 0.45, 0)], steel);
      // his sign bent round the cab over the yard (docs/campaign/STORY.md), its slogan over it, hugging the cab
      group.add(new THREE.Mesh(wrappedSign(720, 180, CAB_RADIUS + 20, 3).translate(0, 200, 0), looks.raskSign));
      group.add(new THREE.Mesh(wrappedSign(640, 160, CAB_RADIUS + 20, 3).translate(0, 375, 0), looks.slogan));
      // the posts the signs hang on, behind them between the sign and the glass, never across the letters
      const post = Math.sqrt((CAB_RADIUS + 10) * (CAB_RADIUS + 10) - 200 * 200);
      add([-200, 200].map((z) => block(12, 360, 8, -post, 270, z)), steel);
      const roof = new THREE.SphereGeometry(CAB_RADIUS, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(0, half.y * 0.45, 0);
      group.add(new THREE.Mesh(macroUv(planarUv(roof), shift), platingOf(part)));
      add([block(20, 300, 20, CAB_RADIUS * 0.3, half.y + 300, 0), block(60, 60, 60, CAB_RADIUS * 0.3, half.y + 460, 0)], steel);
      add([block(40, 40, 40, CAB_RADIUS * 0.3, half.y + 510, 0)], looks.beacon);
      break;
    }
    case 'lattice': {
      // the crane over the yard: its boom on a mast on the cab's roof, held by ties from the mast's
      // head, a counterweight behind; the trolley and its hook hang on two cables far out
      const mast = half.x - 100;
      const foot = DEPOT_LAYOUT.cab.center.y - center.y + DEPOT_LAYOUT.cab.half.y * 0.45 + CAB_RADIUS * 0.45 - 30;
      const head = half.y + 420;
      const hook = -half.x + 400;
      add(lattice(half, 240), steel);
      add(lattice(new THREE.Vector3(50, (head - foot) / 2, 50), 160).map((g) => g.translate(mast, (head + foot) / 2, 0)), steel);
      add([block(200, 180, 180, half.x - 20, -20, 0), block(150, 60, 150, hook, -half.y - 30, 0), block(110, 130, 80, hook, -half.y - 700, 0), new THREE.TorusGeometry(50, 14, 6, 16, Math.PI * 1.4).translate(hook, -half.y - 810, 0)], steel);
      const top = new THREE.Vector3(mast, head, 0);
      const ropes = [-0.9, -0.2].map((k) => cable(top, new THREE.Vector3(half.x * k, half.y, 0), 0, 7));
      for (const dz of [-30, 30]) ropes.push(cable(new THREE.Vector3(hook, -half.y - 60, dz), new THREE.Vector3(hook, -half.y - 640, dz), 0, 5));
      group.add(new THREE.Mesh(mergeGeometries(ropes.map(noUv)), looks.cable));
      group.add(new THREE.Mesh(noUv(block(40, 40, 40, -half.x + 20, half.y + 30, 0)), looks.beacon));
      break;
    }
    case 'dome': {
      // the printer hall: a dome on the ground, ribbed, with its stacks glowing and anchors round its foot
      const base = -center.y + GROUND;
      const dome = new THREE.SphereGeometry(DOME_RADIUS, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, base, 0);
      group.add(new THREE.Mesh(macroUv(planarUv(dome), shift), platingOf(part)));
      const ribs: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 8; k++) ribs.push(arch(DOME_RADIUS + 15, 30, 50, 0, base).applyMatrix4(new THREE.Matrix4().set(cos(k * Math.PI / 8), 0, sin(k * Math.PI / 8), 0, 0, 1, 0, 0, -sin(k * Math.PI / 8), 0, cos(k * Math.PI / 8), 0, 0, 0, 0, 1)));
      add(ribs, steel);
      // the printers' waste heat goes out the only way it can in vacuum, as light: radiator fins on a
      // mast over the dome, their faces glowing a dull red; and the valves that vent the vats now and then
      const top = base + DOME_RADIUS;
      const fins: THREE.BufferGeometry[] = [block(80, 500, 80, 0, top + 200, 0)];
      const glowing: THREE.BufferGeometry[] = [];
      for (const side of [-1, 1]) {
        fins.push(block(1400, 20, 360, 0, top + 300 + side * 120, 0));
        glowing.push(block(1360, 4, 330, 0, top + 300 + side * 120 + 12, 0), block(1360, 4, 330, 0, top + 300 + side * 120 - 12, 0));
      }
      for (const [dx, dz] of [[-0.45, -0.3], [0.2, 0.5], [0.5, -0.35]]) fins.push(new THREE.CylinderGeometry(30, 40, 80, 8).translate(dx * DOME_RADIUS * 0.8, base + DOME_RADIUS * 0.75 + 40, dz * DOME_RADIUS * 0.8));
      add(fins, steel);
      add(glowing, looks.glow);
      anchors(group, looks, steel, r, [0, 1, 2, 3, 4, 5].map((k) => {
        const a = (k / 6) * Math.PI * 2;
        return [new THREE.Vector3(DOME_RADIUS * 0.75 * cos(a), base + DOME_RADIUS * 0.6, DOME_RADIUS * 0.75 * sin(a)), new THREE.Vector3((DOME_RADIUS + 500) * cos(a), base, (DOME_RADIUS + 500) * sin(a))] as const;
      }));
      break;
    }
    case 'crusher': {
      // the machine in its frame: a squat body, its jaw's housing sloping up to the hopper, a
      // flywheel as high as a house on either side with its belt guard, posts and braces round it,
      // and the chute at its foot where the shredded steel falls out
      const jaw = new THREE.CylinderGeometry(half.x * 0.62, half.x * 1.05, half.y, 4, 1, false).applyMatrix4(EIGHTH_TURN).toNonIndexed();
      const body = [block(half.x * 1.55, half.y * 0.8, half.z * 1.55, 0, -half.y * 0.6, 0), noUv(jaw).translate(0, half.y * 0.3, 0)];
      const chute = new THREE.BoxGeometry(half.x * 0.7, 60, half.z * 0.9).applyQuaternion(setFromEuler(new THREE.Quaternion(), 0.45, 0, 0)).translate(0, -half.y * 0.72, half.z * 0.8).toNonIndexed();
      group.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries([...body, chute].map(noUv)), PLATING_TILE), shift), platingOf(part)));
      const frame: THREE.BufferGeometry[] = [];
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) frame.push(block(50, half.y * 2, 50, x * (half.x - 30), 0, z * (half.z - 30)));
        for (const y of [-0.15, 0.95]) frame.push(block(40, 40, half.z * 2 - 60, x * (half.x - 30), half.y * y, 0), block(half.x * 2 - 60, 40, 40, 0, half.y * y, x * (half.z - 30)));
        // the flywheel: rim, hub and spokes
        const wheel = [new THREE.TorusGeometry(270, 38, 8, 28).toNonIndexed(), rotateX(new THREE.CylinderGeometry(60, 60, 110, 12), Math.PI / 2).toNonIndexed(), ...[0, 1, 2].map((k) => rotateZ(new THREE.BoxGeometry(520, 34, 30), (k * Math.PI) / 3).toNonIndexed())];
        for (const geometry of wheel) frame.push(rotateY(geometry, Math.PI / 2).translate(x * (half.x - 45), -half.y * 0.3, 0));
      }
      add(frame, steel);
      // the hopper: an open funnel of four sides on top, hazard stripes round its rim
      const hopper = new THREE.CylinderGeometry(half.x * 1.1, half.x * 0.5, 400, 4, 1, true).translate(0, half.y + 200, 0);
      hopper.applyMatrix4(EIGHTH_TURN);
      // its plating at its true size round its four sides and down its slope
      tiledUv(hopper, 4 * Math.SQRT2 * 0.8 * half.x, hypot(400, 0.6 * half.x), PLATING_TILE);
      group.add(new THREE.Mesh(macroUv(hopper, shift), platingOf(part)));
      add([block(half.x * 2.2, 40, 30, 0, half.y + 400, half.z * 1.1), block(half.x * 2.2, 40, 30, 0, half.y + 400, -half.z * 1.1)], looks.hazard, 200);
      hang(3);
      break;
    }
    case 'tank': {
      const ball = new THREE.SphereGeometry(TANK_RADIUS, 24, 16);
      const uv = ball.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * TANK_RADIUS) / PLATING_TILE, (uv.getY(i) * Math.PI * TANK_RADIUS) / PLATING_TILE);
      group.add(new THREE.Mesh(macroUv(ball, shift), platingOf(part)));
      const legs: THREE.BufferGeometry[] = [];
      for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) legs.push(block(30, 700, 30, sx * TANK_RADIUS * 0.6, -350, sz * TANK_RADIUS * 0.6));
      legs.push(new THREE.TorusGeometry(TANK_RADIUS + 6, 12, 6, 32).applyMatrix4(FLAT).toNonIndexed());
      add(legs, steel);
      break;
    }
    case 'dish': {
      add(lattice(half, 160), steel);
      // a thin bowl, seen from both sides
      group.add(new THREE.Mesh(new THREE.SphereGeometry(320, 24, 8, 0, Math.PI * 2, 0, 0.8).applyMatrix4(Y_TO_X).translate(-200, half.y, 0), Object.assign(steel.clone(), { side: THREE.DoubleSide })));
      add([block(40, 40, 40, 0, half.y + 60, 0)], looks.beacon);
      break;
    }
    case 'mast': {
      add(lattice(half, 200), steel);
      // a head of floodlights at the top, turned on the yard
      add([block(240, 40, 120, 0, half.y + 20, 0)], steel);
      add([block(220, 10, 100, 0, half.y - 6, 0)], looks.flood);
      add([block(30, 30, 30, 0, half.y + 60, 0)], looks.beacon);
      break;
    }
  }
  return withCollider(group, half);
}

/** The hangar hall's floor (units): from before its door to its end wall, as wide as its walls stand, its deck 80 cm over the crater's floor. */
const HALL_DECK = { front: 420, high: 16 } as const;
/** What the hall's tubes give (see GroundLamp's light, by the square of the way), and the lamps round its door. */
const TUBE_LIGHT = new THREE.Color(0.8, 0.88, 1).multiplyScalar(16_000);
const DOOR_LIGHT = new THREE.Color(1, 0.62, 0.25).multiplyScalar(6_000);

/** A vault's end, half a disc in the yz plane facing out of the door, in rings and spokes fine enough to take light at its corners. */
const halfDisc = (radius: number) => new THREE.RingGeometry(1, radius, 32, 10, 0, Math.PI).applyMatrix4(FACING_OUT);

/** The hall's deck of worn plate laid on the crater floor, a ramp of hazard paint before the door; `at` the pad's middle on the floor. */
function hallFloor(at: THREE.Vector3, looks: ReturnType<typeof depotLooks>): THREE.Group {
  const length = BAY_BACK - BAY_MOUTH + HALL_DECK.front;
  const deck = new THREE.Mesh(boxUv(block(length, 90, BAY_HALF_WIDTH * 2 - 8, at.x - HALL_DECK.front / 2, at.y + HALL_DECK.high - 45, at.z).toNonIndexed(), 400), looks.pad);
  const sill = new THREE.Mesh(boxUv(block(40, 4, BAY_HALF_WIDTH * 2 - 8, at.x - length / 2 - HALL_DECK.front / 2 + 24, at.y + HALL_DECK.high + 1, at.z).toNonIndexed(), 200), looks.hazard);
  return new THREE.Group().add(deck, sill);
}

/**
 * The light in the hangar hall: what its tubes and the lamps round its door throw on its deck, its
 * end wall and the inside of its vault, reckoned at each corner of a grid over them and laid on
 * as light on the steel's own texture, so the scene needs no lamp more.
 */
function hallLight(at: THREE.Vector3, looks: ReturnType<typeof depotLooks>): THREE.Mesh {
  const [x0, x1] = [at.x - (BAY_BACK - BAY_MOUTH) / 2, at.x + (BAY_BACK - BAY_MOUTH) / 2];
  const lamps = [
    ...[0.15, 0.4, 0.65, 0.9].flatMap((k) => [-0.4, 0.4].map((z) => ({ at: new THREE.Vector3(x0 + (x1 - x0) * k, at.y + BAY_HEIGHT + 40, at.z + z * BAY_HALF_WIDTH), light: TUBE_LIGHT }))),
    ...[2, 4, 6, 8, 10].map((k) => ({ at: new THREE.Vector3(x0 - 20, at.y + (VAULT_RADIUS - 60) * sin((k / 12) * Math.PI), at.z + (VAULT_RADIUS - 60) * cos((k / 12) * Math.PI)), light: DOOR_LIGHT })),
  ];
  const onPad = new THREE.CircleGeometry(PAD_RADIUS - 2, 40).applyMatrix4(FLAT).translate(at.x, at.y + 24, at.z);
  const deck = new THREE.PlaneGeometry(x1 - x0 + HALL_DECK.front, BAY_HALF_WIDTH * 2 - 10, 24, 20).applyMatrix4(FLAT).translate(at.x - HALL_DECK.front / 2, at.y + HALL_DECK.high + 1.5, at.z);
  const end = halfDisc(VAULT_RADIUS - 16).translate(x1 - 6, at.y, at.z);
  const vault = lining(roundShell(VAULT_RADIUS - 14, x1 - x0, 'x', Math.PI, Math.PI, 0)).translate(at.x, at.y, at.z);
  // the vault's coordinates for its grime: the deck and the end wall have none
  vault.deleteAttribute('uv1');
  const parts = [deck, onPad, end, vault].map((part) => noUv(part.index ? part.toNonIndexed() : part));
  const lit = boxUv(mergeGeometries(parts), 1600);
  const [position, normal] = [lit.getAttribute('position'), lit.getAttribute('normal')];
  const colors = new Float32Array(position.count * 3);
  const [p, n, way, sum] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    sum.setRGB(0, 0, 0);
    for (const lamp of lamps) {
      way.subVectors(lamp.at, p);
      const square = way.lengthSq();
      const facing = Math.max(0, n.dot(way)) / Math.sqrt(square);
      sum.r += (lamp.light.r * facing) / (square + 20_000);
      sum.g += (lamp.light.g * facing) / (square + 20_000);
      sum.b += (lamp.light.b * facing) / (square + 20_000);
    }
    sum.toArray(colors, i * 3);
  }
  lit.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sheet = new THREE.Mesh(lit, hallLit(new THREE.MeshBasicMaterial({ map: looks.pad.map, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
  sheet.userData.shadowless = true;
  return sheet;
}

/** The pad in the hangar hall, centered at `at` on the floor (local to the part it is drawn with): a disk ringed in hazard paint, its stencils half a turn about so they read for a ship facing the door, lamps round it, a row of lamps leading in from the door. */
function pad(group: THREE.Group, at: THREE.Vector3, looks: ReturnType<typeof depotLooks>) {
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS, 12, 48).scale(-1, 1, -1).translate(at.x, at.y + 6, at.z), looks.pad));
  const ring = new THREE.RingGeometry(PAD_RADIUS, PAD_RADIUS * 1.25, 48, 1).applyMatrix4(FLAT).translate(at.x, at.y + 13, at.z);
  const uv = ring.getAttribute('uv');
  const position = ring.getAttribute('position');
  for (let i = 0; i < uv.count; i++) {
    const angle = atan2(position.getZ(i) - at.z, position.getX(i) - at.x);
    const radial = hypot(position.getX(i) - at.x, position.getZ(i) - at.z);
    uv.setXY(i, (angle / (Math.PI * 2)) * 6, (radial - PAD_RADIUS) / (PAD_RADIUS * 0.25));
  }
  group.add(new THREE.Mesh(ring, looks.hazard));
  const lamps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 12; k++) {
    const angle = (k / 12) * Math.PI * 2;
    lamps.push(block(24, 16, 24, at.x + PAD_RADIUS * 1.35 * cos(angle), at.y + 8, at.z + PAD_RADIUS * 1.35 * sin(angle)));
  }
  for (let x = at.x - (BAY_BACK - BAY_MOUTH) / 2 + 80; x < at.x - PAD_RADIUS * 1.5; x += 160) for (const z of [-1, 1]) lamps.push(block(30, 12, 30, x, at.y + 6, z * BAY_HALF_WIDTH * 0.5));
  group.add(new THREE.Mesh(mergeGeometries(lamps), looks.lamp));
}

/** A piece's looks with its collider box (half extents `half`), the shape it collides as. */
export function withCollider(group: THREE.Group, half: THREE.Vector3): THREE.Group {
  const collider = new THREE.Mesh(new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2));
  collider.userData.collider = true;
  collider.visible = false;
  group.add(collider);
  return group;
}

/** How wide the photograph of a real surface (see world/groundphoto) is laid on Psyche's ground: at half its scale, 1.2 km a tile, its pixels 60 cm, tinted to Psyche's metal by the material. */
const GROUND_TILE = 24576;

/**
 * What groundMaterial's layers (the dust, the photograph twice over, the grime, measured in the
 * browser from their textures, and the patches of dust and bare rock) leave of the light on
 * average. A ground that takes the tone of the land beyond it (LAND_TONE, see reliefGround) shows
 * that tone on average: its layers divided by this, their contrast held to LAYERS_CONTRAST of
 * theirs and easing out to none over the rim's fade (see landTone), since the land beyond carries
 * none of it and the two meet without a seam.
 */
const LAYERS_MEAN = 0.05;
const LAYERS_CONTRAST = 0.4;

/** The ground's fine detail (dust, grit and pebbles): one tile every DUST_TILE units (20 m). */
export const DUST_TILE = 400;

/** The dust's own tone (sRGB bytes) under its grit and pebbles: what a patch of fine dust shows of it (see groundMaterial). */
const PLAIN_DUST = [138, 133, 124] as const;

/** The dust of the crater floor up close: grains of metal dust in many greys, grit, pebbles with their shadows on the side away from the sun's usual side. */
function dustTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const size = 512;
  const [element, g] = sheet(size);
  g.fillStyle = `rgb(${PLAIN_DUST.join(', ')})`;
  g.fillRect(0, 0, size, size);
  const r = new Randomizer(YARD_SEED + 72);
  for (let k = 0; k < 30000; k++) {
    const shade = r.range(-1, 1);
    g.fillStyle = shade > 0 ? `rgba(220, 212, 196, ${0.22 * shade})` : `rgba(20, 18, 15, ${-0.3 * shade})`;
    g.fillRect(r.range(0, size), r.range(0, size), 1, 1);
  }
  for (let k = 0; k < 700; k++) {
    const x = r.range(0, size);
    const y = r.range(0, size);
    const radius = 0.8 + 3.5 * r.nextFloat() * r.nextFloat();
    g.fillStyle = 'rgba(12, 11, 9, 0.45)';
    g.beginPath();
    g.ellipse(x + radius * 0.5, y + radius * 0.4, radius * 1.1, radius * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    const tone = Math.floor(r.range(70, 170));
    g.fillStyle = `rgb(${tone}, ${tone - 4}, ${tone - 10})`;
    g.beginPath();
    g.ellipse(x, y, radius, radius * 0.8, r.range(0, 3), 0, Math.PI * 2);
    g.fill();
  }
  return tiled(element, 8);
}

/** A crater of the yard's floor: its middle, radius (units) and depth; its rim raised a third of its depth. */
type Pit = { x: number; z: number; radius: number; depth: number };

/**
 * The pits of the crater floor, from the yard's seed: many small, few large (20 to 300 m
 * across), none where the racks and the depot stand (the yard was cleared there), fewer towards
 * the crater's wall.
 */
function pits(): Pit[] {
  const r = new Randomizer(YARD_SEED + 73);
  const list: Pit[] = [];
  const yard = (x: number, z: number, reach: number) => x > -YARD_CLEAR_X - reach && x < BAY_BACK + 9000 + reach && Math.abs(z) < YARD_CLEAR_Z + reach;
  while (list.length < 220) {
    const radius = 400 + 5600 * r.nextFloat() * r.nextFloat() * r.nextFloat();
    const angle = r.range(0, Math.PI * 2);
    const distance = Math.sqrt(r.nextFloat()) * (CRATER_RADIUS - radius);
    const x = cos(angle) * distance;
    const z = sin(angle) * distance;
    if (yard(x, z, radius)) continue;
    list.push({ x, z, radius, depth: radius * r.range(0.08, 0.16) });
  }
  return list;
}
/** The cleared yard (units): the racks' rows and the lane out to the depot. */
const YARD_CLEAR_X = 25000;
const YARD_CLEAR_Z = 23000;

/** How high the floor stands at (x, z) over its flat level: down in a pit's bowl, up on its rim. */
function relief(list: readonly Pit[], x: number, z: number): number {
  let height = 0;
  for (const pit of list) {
    // most pits lie too far off to matter: held to the square of the distance first
    const [dx, dz, reach] = [x - pit.x, z - pit.z, 1.8 * pit.radius];
    const square = dx * dx + dz * dz;
    if (square > reach * reach) continue;
    const d = Math.sqrt(square) / pit.radius;
    if (d < 1) height += pit.depth * (d * d - 1) + pit.depth * 0.33 * d * d * d * d;
    else height += pit.depth * 0.33 * exp(-((d - 1) * (d - 1)) / 0.08);
  }
  return height;
}

/** The cells of the crater floor's grid along each side. */
const FLOOR_CELLS = 320;
/** What a floodlight's head and the lit hall throw on the crater floor (see GroundLamp's light): strong lamps high up, their pools wide and soft. */
const FLOOD_POOL = new THREE.Color(1150, 960, 700);
const DOOR_POOL = new THREE.Color(420, 330, 220);

/** The depot's buildings on the crater floor, in the ground's frame over its flat middle: the hall by the feet of its vault, open towards the yard, its light falling out of the door; the habitation cylinders, the tower, the dome, the crusher, the tanks, the dish and every mast with its pool. */
function depotFeet() {
  const at = (part: DepotPart) => DEPOT_LAYOUT[part].center;
  const box = (part: DepotPart, x: number, z: number): Footprint => [at(part).x - x, at(part).z - z, at(part).x + x, at(part).z + z];
  const round = (part: DepotPart, radius: number): Footprint => [at(part).x, at(part).z, radius];
  const none = { lamps: [] };
  return [
    {
      prints: [
        [BAY_MOUTH, -VAULT_RADIUS - 40, BAY_BACK + 200, -VAULT_RADIUS + 60],
        [BAY_MOUTH, VAULT_RADIUS - 60, BAY_BACK + 200, VAULT_RADIUS + 40],
        [BAY_BACK, -VAULT_RADIUS, BAY_BACK + 200, VAULT_RADIUS],
        box('habLeft', 1000, HAB_RADIUS * 0.6),
        box('habRight', 1000, HAB_RADIUS * 0.6),
      ] as Footprint[],
      // the hall's floor swept clean
      bank: { high: 80, doors: [[BAY_MOUTH - 200, 60 - VAULT_RADIUS, BAY_BACK, VAULT_RADIUS - 60]] as Footprint[] },
      lamps: [{ at: new THREE.Vector3(BAY_MOUTH - 200, 800, 0), light: DOOR_POOL }],
    },
    { prints: [round('tower', TOWER_RADIUS)], bank: { high: 45 }, ...none },
    { prints: [round('printer', DOME_RADIUS)], bank: { high: 70 }, ...none },
    { prints: [box('crusher', DEPOT_LAYOUT.crusher.half.x, DEPOT_LAYOUT.crusher.half.z)], bank: { high: 90 }, ...none },
    { prints: (['tankA', 'tankB', 'tankC'] as const).map((tank) => round(tank, TANK_RADIUS * 0.6)), ...none },
    { prints: [box('dish', 80, 80)], ...none },
    ...DEPOT_PARTS.filter((part) => DEPOT_LAYOUT[part].shape === 'mast').map((mast) => ({ prints: [box(mast, 60, 60)], lamps: [{ at: new THREE.Vector3(at(mast).x, 1600, at(mast).z), light: FLOOD_POOL }] })),
  ];
}

/**
 * The crater the yard lies in, local to the ground's box: its floor (the box's top) out to
 * CRATER_RADIUS, pitted by smaller craters (see pits; the yard itself cleared and flat), and its
 * wall rising from there to the crest CRATER_HEIGHT high at CRATER_CREST and falling away outside,
 * lumpy; scenery beyond the yard, collided with as the flat floor. Its ground in three layers
 * that never line up: dust and pebbles every DUST_TILE, the photograph of a real surface
 * every GROUND_TILE (see world/groundphoto), the yard's grime every MACRO_TILE.
 */
/**
 * A world's ground in the three layers of the crater floor (dust and pebbles, the photograph of a
 * real surface, the grime), in `color`; over them patches of fine dust and of bare rock some
 * hundred meters to a kilometer across, as on the real bodies (see world/traces, dustPatches): in
 * the dust the pebbles and the photograph's relief smoothed away and the ground a little darker,
 * on bare rock the relief stronger and the ground a little brighter. Its geometries take their
 * texture coordinates from groundUv, a unit of them spanning DUST_TILE; a geometry laid on at
 * another scale names what a unit of its coordinates spans (`tile`, units), so the patches keep
 * their size on it.
 */
export function groundMaterial(color: number, metalness: number, tile = DUST_TILE, soil: SoilKind = 'dust'): THREE.MeshStandardMaterial {
  grime ??= grimeTexture();
  const middle = (photo ??= groundPhoto('2k'));
  const material = new THREE.MeshStandardMaterial({ map: dustTexture(), roughness: 0.9, metalness, color, aoMap: grime, aoMapIntensity: 0 });
  const dustPatches = dustPatchTexture();
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.uniforms.middleMap = { value: middle };
    shader.uniforms.dustPatchMap = { value: dustPatches };
    shader.uniforms.soilMap = { value: soilTexture(soil) };
    shader.fragmentShader = raggedShadows(shader.fragmentShader)
      .replace('void main() {', `uniform sampler2D middleMap;\nuniform sampler2D dustPatchMap;\n${SOIL_UNIFORMS}void main() {`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${SOIL_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SOIL_SHADE}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  vec3 middleValue = texture2D( middleMap, vAoMapUv * ${(MACRO_TILE / GROUND_TILE).toFixed(4)} ).rgb * 2.0;
  ${PATCH_GLSL.replace('GROUND_DUST_TILE', tile.toFixed(1)).replace('PLAIN_DUST', `vec3(${PLAIN_DUST.map((byte) => linearOf(byte).toFixed(4)).join(', ')})`)}
  diffuseColor.rgb *= middleValue;
  diffuseColor.rgb *= texture2D( aoMap, vAoMapUv ).rgb;
  #ifdef LAND_TONE
  vec2 layersIn = min( vRimAt - RIM_MIN, RIM_MAX - vRimAt );
  float layersRim = smoothstep( 0.0, RIM_FADE, min( layersIn.x, layersIn.y ) );
  diffuseColor.rgb = mix( vec3( 1.0 ), diffuseColor.rgb / ${LAYERS_MEAN.toFixed(3)}, ${LAYERS_CONTRAST.toFixed(2)} * layersRim );
  #endif${soilRead('groundAt')}
  diffuseColor.rgb *= soilOpen;`,
      );
  };
  // one program for each scale the patches are read at
  material.customProgramCacheKey = () => `ground:${tile}`;
  return material;
}

/** How steep a face (its normal's height under this) takes its layers from the side instead of from above: steeper than 60°. */
const SIDE_FROM = 0.5;
/**
 * The layers read from the side on a steep face (a rift's walls, a bluff, a scarp, which the grid
 * laid on from above would smear into streaks down the wall): along the wall and up it, by
 * whichever of x and z the face looks along more, at the same scales (DUST_TILE, and MACRO_TILE
 * for the photograph, the grime and the patches on the second coordinates, see macroUv). Over
 * them the face is bare rock (see rockRead in world/soil): dust and craters lie on level ground,
 * and what is too steep to hold them shows its beds.
 */
const sideLayers = () => `
  vec3 sideNormal = normalize(vSideNormal);
  bool fromSide = sideNormal.y < ${SIDE_FROM.toFixed(2)};
  vec2 sideUv = fromSide ? (abs(sideNormal.x) > abs(sideNormal.z) ? vSidePos.zy : vSidePos.xy) / ${DUST_TILE.toFixed(1)} : vMapUv;
  vec2 sideAoUv = fromSide ? vAoMapUv + (sideUv - vMapUv) * ${(DUST_TILE / MACRO_TILE).toFixed(5)} : vAoMapUv;
  diffuseColor *= texture2D( map, sideUv );`;
const SIDE_VARYINGS = 'varying vec3 vSidePos;\nvarying vec3 vSideNormal;\n';
/** The ground's layers' mean as a steep face's rock takes it: the ground's own color, a little warmer than grey, or white where its vertices carry the land's tone (see landTone). */
const ROCK_PLAIN = 'ROCK_PLAIN';
const ROCK_WHITE = `#ifdef LAND_TONE\n#define ROCK_PLAIN vec3( 1.0 )\n#else\n#define ROCK_PLAIN ( diffuse * vec3( ${[1.08, 1, 0.9].map((k) => (k * LAYERS_MEAN).toFixed(4)).join(', ')} ) )\n#endif\n`;
/** A body of a world's own rock or ice (`geometry`, its shades in its colors), in the ground's layers (see groundMaterial, steepSides), throwing and taking shadows; `finish` a last hand at its material. */
export function groundBody(geometry: THREE.BufferGeometry, tint: number, soil: SoilKind, finish = (material: THREE.MeshStandardMaterial) => material): THREE.Mesh {
  const material = finish(steepSides(groundMaterial(tint, 0.04, DUST_TILE, soil), soil));
  material.vertexColors = true;
  const mesh = new THREE.Mesh(macroUv(boxUv(geometry, DUST_TILE), 0.5, DUST_TILE), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** groundMaterial's `material` reading every layer at a steep face's own coordinates, its steep faces bare rock, or the ice's beds where its `soil` is ice. */
export function steepSides(material: THREE.MeshStandardMaterial, soil?: SoilKind): THREE.MeshStandardMaterial {
  const compile = material.onBeforeCompile;
  const bold = soil === 'ice' ? ICE_BOLD : 1;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.rockMap = { value: soilTexture('rock') };
    if (soil === 'ice') Object.assign(shader.uniforms, FROST_VALUES);
    shader.vertexShader = `${SIDE_VARYINGS}${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSidePos = position;\n  vSideNormal = normal;')}`;
    const sided = shader.fragmentShader
      .replaceAll('vAoMapUv', 'sideAoUv')
      .replaceAll('vMapUv', 'sideUv')
      .replace('#include <map_fragment>', sideLayers())
      .replace('  diffuseColor.rgb *= soilOpen;', `${rockRead('vSidePos', 'sideNormal', ROCK_PLAIN, bold)}\n  diffuseColor.rgb *= soilOpen;`)
      .replace(SOIL_NORMAL, SOIL_NORMAL + ROCK_NORMAL);
    shader.fragmentShader = `${ROCK_WHITE}${SIDE_VARYINGS}${ROCK_UNIFORMS}${soil === 'ice' ? frosted(sided) : sided}`;
  };
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}-sides:${bold}`;
  return material;
}

/** A ground's texture coordinates for groundMaterial: laid on from above, its dust every DUST_TILE, the photograph and the grime on the second set. */
export function groundUv(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geometry.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / DUST_TILE;
    uv[i * 2 + 1] = p.getZ(i) / DUST_TILE;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return macroUv(geometry, 0.5, DUST_TILE);
}

/** A grid of square cells lying flat (in x and z) over a box's footprint (`half` its half extents), in cells of `cell` (units). */
export function flatGrid(half: THREE.Vector3, cell: number): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(half.x * 2, half.z * 2, Math.round((half.x * 2) / cell), Math.round((half.z * 2) / cell));
  // laid flat: the plane's y into -z
  geometry.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1));
  return geometry;
}

/** What a place asks of its ground besides the relief and the tint (see reliefGround). */
/** A ground's tone at (x, z), written into `color`. */
export type Tone = (x: number, z: number, color: THREE.Color) => void;

export interface ReliefGroundOptions {
  cell?: number;
  shade?: Tone;
  traces?: TracePlan;
  /** What the ground's small relief is made of (see world/soil): dust unless a place's is ice. */
  soil?: SoilKind;
  /** Ice under old dust: only where the land's tone is bright does it lie bare and glitter (see world/frost). */
  dusty?: boolean;
  /** Ice on which fresh snow keeps falling: hardly any of it lies bare (see world/frost). */
  snowed?: boolean;
  /** The buildings standing on it, whose shade and lamps' pools it shows (see world/footing). */
  stands?: readonly Stand[];
}

/** Each vertex of `geometry` in its own tone (a color attribute): `tone` read at the world's (x, z) that `at` gives for the vertex's own x and z (the same unless the ground is built in other axes). */
export function vertexTones(geometry: THREE.BufferGeometry, tone: Tone, at: (x: number, z: number) => [number, number] = (x, z) => [x, z]) {
  const position = geometry.getAttribute('position');
  const color = new THREE.Color();
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [x, z] = at(position.getX(i), position.getZ(i));
    tone(x, z, color);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * The sun's light on a ground in the land's tone (see landTone): its shadow's strength scaled by
 * `rimShadow`, 1 inside and 0 at the rim (RIM_MIN to RIM_MAX in the geometry's own x and z),
 * easing over RIM_FADE (units).
 */
const RIM_SHADOW = `vec2 rimIn = min( vRimAt - RIM_MIN, RIM_MAX - vRimAt );
  float rimShadow = smoothstep( 0.0, RIM_FADE, min( rimIn.x, rimIn.y ) );`;
const SHADOW_STRENGTH = 'directionalLightShadow.shadowIntensity';

/**
 * A ground (`geometry` drawn with groundMaterial's `material`, white) in the tone of the land
 * beyond it, the paint of the land drawn behind all (see world/horizon): `tone` at every vertex,
 * read at the world's (x, z) that `at` gives, its layers' detail over it on average (LAND_TONE,
 * see LAYERS_MEAN). The land beyond takes no shadows, while the ground's own relief (a ridge, a
 * mountain range, a crater's steps) casts long ones under a low sun; so the sun's shadow on the
 * ground fades out over the last `fade` (units) inside its `rim` (in the geometry's own x and z,
 * as it is drawn), where the land beyond lies under it, and the two meet without a seam.
 */
export function landTone(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, tone: Tone, rim: THREE.Box2, fade: number, at?: (x: number, z: number) => [number, number]) {
  vertexTones(geometry, tone, at);
  material.vertexColors = true;
  const vec2 = (v: THREE.Vector2) => `vec2( ${v.x.toFixed(1)}, ${v.y.toFixed(1)} )`;
  material.defines = { ...material.defines, LAND_TONE: '', RIM_MIN: vec2(rim.min), RIM_MAX: vec2(rim.max), RIM_FADE: fade.toFixed(1) };
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vRimAt;\nvoid main() {\n  vRimAt = position.xz;');
    // three.js's lights may stand written out already, where the material's own patch reads the shadow at a ragged place (see world/soil, raggedShadows)
    const lights = shader.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
    if (!lights.includes(SHADOW_STRENGTH)) throw new Error("three.js's lights scale a directional shadow otherwise");
    shader.fragmentShader = lights.replace(SHADOW_STRENGTH, `${SHADOW_STRENGTH} * rimShadow`).replace('void main() {', `varying vec2 vRimAt;\nvoid main() {\n  ${RIM_SHADOW}`);
  };
}


/**
 * A ground whose top is a relief (see Relief), in its box's frame (`half` its half extents): the
 * relief on a grid of `cell` (units, 30 m unless a place needs it finer), in groundMaterial's
 * layers in `color`; the yards' set gives the field the same relief
 * (RACK_RELIEFS in world/yard), so it collides as this very ground; `shade` gives each vertex a tone of its own over the tint.
 * A `color` that is a Tone is the land's beyond the ground (the paint of moonBeyond in
 * world/horizon), which the ground takes on average at every vertex, its shadows fading out over
 * the band where the land beyond lies under its rim (see landTone), so the two meet without a
 * seam.
 * Drawn in tiles that thin out their grid with distance (see world/groundlod); the collisions
 * always take the relief itself. On an airless world `traces` lays the traces people left on it
 * (see world/traces), on the ground as it is drawn.
 */
export function reliefGround(half: THREE.Vector3, relief: Relief, color: number | Tone, { cell = RELIEF_CELL, shade, traces, soil, dusty, snowed, stands = [] }: ReliefGroundOptions = {}): THREE.Group {
  const land = typeof color === 'function' ? color : undefined;
  const geometry = flatGrid(half, cell);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, Math.min(half.y, relief(position.getX(i), position.getZ(i))));
  geometry.computeVertexNormals();
  const material = steepSides(groundMaterial(typeof color === 'number' ? color : 0xffffff, 0.04, DUST_TILE, soil), soil);
  if (dusty) material.defines = { ...material.defines, FROST_DIRTY: '' };
  if (snowed) material.defines = { ...material.defines, FROST_SNOW: '' };
  // a ground of more than one tone: the land's at every vertex (its layers' detail over it, see
  // LAYERS_MEAN), its shadows fading out where the land beyond lies under its rim (from LAND_FROM
  // of its half width on, see moonBeyond), or each vertex's own over the tint (Valhalla's bare ice)
  if (land) landTone(geometry, material, land, new THREE.Box2(new THREE.Vector2(-half.x, -half.z), new THREE.Vector2(half.x, half.z)), (1 - LAND_FROM) * Math.min(half.x, half.z));
  else if (shade) {
    vertexTones(geometry, shade);
    material.vertexColors = true;
  }
  // drawn in tiles, each in less detail the farther it lies (see world/groundlod)
  const { widthSegments, heightSegments } = geometry.parameters;
  const ground = tiledGround(groundUv(geometry), widthSegments, heightSegments, material);
  ground.traverse((object) => (object.receiveShadow = object.castShadow = object instanceof THREE.Mesh));
  // the traces among the tiles, each chunk following its tile's level; the grid the ground is drawn on marked for the hulls' scrape marks
  const grid = gridOf(geometry, widthSegments, heightSegments);
  if (traces) ground.add(groundTraces(traces, grid, true), groundLitter(traces.seed + 900, traces.sites, stands, grid));
  // each building's footing and bank in levels of detail by how far they stray (see world/footing)
  for (const stand of stands) {
    const lod = new StrayLOD();
    FOOT_DETAILS.forEach((_, detail) => {
      const level = new THREE.Group().add(footingOn(stand, grid, soil, detail));
      const banked = banks([stand], grid, detail);
      if (banked) {
        if (land || shade) vertexTones(banked, (land ?? shade)!);
        const mesh = new THREE.Mesh(groundUv(banked), material);
        mesh.castShadow = mesh.receiveShadow = true;
        level.add(mesh);
      }
      lod.addLevel(level, detail);
      lod.errors.push(detail ? Math.max(lod.errors[detail - 1], footStray(stand, grid, detail)) : 0);
    });
    lod.box.setFromObject(lod.levels[0].object);
    ground.add(lod);
  }
  drawnOn(ground, grid);
  const [tint, plain] = [new THREE.Color(), new THREE.Color(typeof color === 'number' ? color : 0xffffff)];
  ground.add(groundStones(grid, (traces?.seed ?? 0) + 500, land ?? ((x, z, out) => (shade?.(x, z, tint), out.copy(plain).multiply(tint).multiplyScalar(0.35))), traces?.sites ?? []));
  return withCollider(ground, half);
}

function crater(): THREE.Group {
  const half = DEPOT_LAYOUT.ground.half;
  const group = new THREE.Group();
  // Psyche's bright metal dust
  const material = groundMaterial(0xe6ddd0, 0.15);
  const list = pits();
  const reach = CRATER_RADIUS + 2000;
  const floor = new THREE.PlaneGeometry(reach * 2, reach * 2, FLOOR_CELLS, FLOOR_CELLS).applyMatrix4(FLAT);
  const position = floor.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, relief(list, position.getX(i), position.getZ(i)));
  floor.computeVertexNormals();
  floor.translate(0, half.y, 0);
  const grid = gridFrom({ x: reach, z: reach }, (x, z) => relief(list, x, z), (reach * 2) / FLOOR_CELLS);
  const feet = footings(depotFeet().map((building) => ({ ...building, grid })));
  feet.position.y = half.y;
  group.add(feet);
  // Psyche's dust banked up against the depot's walls
  const banked = banks(depotFeet().map((building) => ({ ...building, x: 0, z: 0, rise: 0, turn: new THREE.Quaternion() })), grid)!.translate(0, half.y, 0);
  const wall = new THREE.LatheGeometry(
    [
      new THREE.Vector2(CRATER_CREST + 60000, -2000),
      new THREE.Vector2(CRATER_CREST + 15000, CRATER_HEIGHT * 0.6),
      new THREE.Vector2(CRATER_CREST, CRATER_HEIGHT),
      new THREE.Vector2(CRATER_RADIUS + 9000, CRATER_HEIGHT * 0.55),
      new THREE.Vector2(CRATER_RADIUS + 2000, 300),
      new THREE.Vector2(CRATER_RADIUS, 0),
    ],
    160,
  ).translate(0, half.y, 0);
  // the wall lumpy: its height varies around the crater, smoothly
  const r = new Randomizer(YARD_SEED + 71);
  const bumps = Array.from({ length: 9 }, () => [r.range(0, Math.PI * 2), r.range(0.05, 0.25), 1 + Math.floor(r.range(0, 7))]);
  const wallPosition = wall.getAttribute('position');
  for (let i = 0; i < wallPosition.count; i++) {
    const y = wallPosition.getY(i) - half.y;
    if (y <= 0) continue;
    const angle = atan2(wallPosition.getZ(i), wallPosition.getX(i));
    let k = 1;
    for (const [phase, depth, waves] of bumps) k += depth * sin(waves * angle + phase);
    wallPosition.setY(i, half.y + y * k);
  }
  wall.computeVertexNormals();
  for (const geometry of [wall, banked]) {
    const mesh = new THREE.Mesh(groundUv(geometry), material);
    mesh.receiveShadow = true;
    mesh.castShadow = geometry === banked;
    group.add(mesh);
  }
  // the floor in tiles, each in less detail the farther it lies (see world/groundlod), the traces among them
  const ground = tiledGround(groundUv(floor), FLOOR_CELLS, FLOOR_CELLS, material);
  ground.traverse((object) => (object.receiveShadow = object instanceof THREE.Mesh));
  const drawn = gridOf(floor, FLOOR_CELLS, FLOOR_CELLS);
  ground.add(groundTraces(YARD_TRACES, drawn, true), boulders(list, half.y, material), groundLitter(YARD_SEED + 95, YARD_LITTER, yardStands(), drawn));
  return group.add(ground, laneLights(half.y));
}

/** The neon over the racks along the lane, seen by whoever comes up it: which rack (its column), which side, what it says, the tubes gone dark. */
const LANE_SIGNS = [
  { column: -2, side: 1, text: 'WE BUY THE DEAD', color: '#ff3cac', dead: [7] },
  { column: -1, side: -1, text: 'NO REFUNDS', color: '#39ff7a', dead: [] },
  { column: 1, side: 1, text: 'SPARE PARTS', color: '#4d91ff', dead: [2, 8] },
  { column: 2, side: -1, text: 'CLONES PAY CASH', color: '#ff9d00', dead: [11] },
] as const;

/** What lights the lane (what it throws on the ground is world/yardwork's): amber lamps on short posts down both its sides, one in six dead, floodlights on the racks beside it, Rask's neon over them. `floor` is the crater floor's height in the ground's frame. */
function laneLights(floor: number): THREE.Group {
  const looks = depotLooks();
  const group = new THREE.Group();
  const steel: THREE.BufferGeometry[] = LANE_LAMPS.flatMap(({ x, z }) => [block(8, 40, 8, x, floor + 18, z), block(24, 5, 24, x, floor + 41, z)]);
  const lamps = LANE_LAMPS.filter(({ lit }) => lit).map(({ x, z }) => block(16, 7, 16, x, floor + 35, z));
  const floods: THREE.BufferGeometry[] = [];
  const top = floor + RACK_HEIGHT;
  for (const { x, z } of RACK_FLOODS) {
    steel.push(block(160, 26, 44, x, top + 34, z), block(14, 40, 14, x - 50, top + 8, z), block(14, 40, 14, x + 50, top + 8, z));
    floods.push(block(146, 6, 34, x, top + 19, z));
  }
  for (const { column, side, text, color, dead } of LANE_SIGNS) {
    const x = column * (RACK_LENGTH + RACK_GAP) - RACK_LENGTH / 2;
    const z = side * ROW_SPACING;
    const [wide, high] = [1100, 275];
    group.add(new THREE.Mesh(new THREE.PlaneGeometry(wide, high).applyMatrix4(FACING_OUT).translate(x - 14, top + 60 + high / 2, z), new THREE.MeshBasicMaterial({ map: signTexture(text, color, [...dead]), toneMapped: false })));
    // its back is a sheet of steel: from behind nobody reads it the wrong way round
    steel.push(block(6, high, wide, x - 9, top + 60 + high / 2, z));
    for (const k of [-0.42, 0, 0.42]) steel.push(block(20, high + 120, 20, x + 4, top + high / 2, z + k * wide));
    steel.push(block(16, 16, wide, x + 4, top + 60, z), block(16, 16, wide, x + 4, top + 60 + high, z));
  }
  const girders = new THREE.MeshStandardMaterial({ map: looks.pad.map, roughnessMap: looks.pad.roughnessMap, metalnessMap: looks.pad.metalnessMap, color: 0x5d6068 });
  group.add(new THREE.Mesh(boxUv(mergeGeometries(steel.map((part) => (part.index ? part.toNonIndexed() : part))), 400), girders), new THREE.Mesh(mergeGeometries(lamps), looks.lamp), new THREE.Mesh(mergeGeometries(floods), looks.flood));
  return group;
}

/** The rubbish of the yard (see world/litter): round the depot, before the rack hands' jobs, and tipped out behind the last rows. */
const YARD_LITTER: TraceSite[] = [
  { x: BAY_BACK + 1800, z: 0, size: 4200, busy: 1, town: true },
  // tipped beside the lane where a clone starts
  { x: -18200, z: 2500, size: 900, busy: 0.3, town: true },
  { x: -14800, z: -2700, size: 900, busy: 0.3, town: true },
  { x: -4200, z: 2700, size: 900, busy: 0.25, town: true },
  ...JOB_SITES,
  ...[-1, 1].map((side) => ({ x: side * 9000, z: side * 4.6 * ROW_SPACING, size: 1800, busy: 0.7, town: true })),
];
/** What the litter keeps clear of: the depot's buildings, the hall's floor and the way in, the racks. */
const yardStands = () => [
  ...depotFeet().map(({ prints }) => ({ prints, lamps: [], x: 0, z: 0, rise: 0, turn: new THREE.Quaternion() })),
  { prints: [[BAY_MOUTH - 900, -600, BAY_BACK, 600] as const, ...boneyardRacks().filter(({ type }) => type < DEPOT_TYPE).map(({ position: { x, z } }) => [x - RACK_LENGTH / 2, z - RACK_DEPTH / 2, x + RACK_LENGTH / 2, z + RACK_DEPTH / 2] as const)], lamps: [], x: 0, z: 0, rise: 0, turn: new THREE.Quaternion() },
];

/**
 * What centuries of the yard's work left on the crater floor (see world/traces): the crawlers
 * hauling fighters to and from the racks down the lane and along the aisles between the rows,
 * driven over and over; the depot at the lane's end the busiest site, ships set down beside it;
 * the yard itself a site whose roads run out across the crater; and the rack hands' prints.
 */
const YARD_TRACES: TracePlan = {
  seed: YARD_SEED + 80,
  sites: [
    { x: (BAY_MOUTH + BAY_BACK) / 2 + 600, z: 0, size: 3000, busy: 1, pads: 3 },
    { x: 0, z: 0, size: 21000, busy: 0.7 },
    ...[-3, -1, 2, 3].map((row, k) => ({ x: (k - 1.5) * 2 * (RACK_LENGTH + RACK_GAP), z: (row - Math.sign(row) * 0.5) * ROW_SPACING, size: RACK_DEPTH, busy: 0.15 })),
  ],
  ways: [
    { kind: 'crawler', points: [-21000, 0, BAY_MOUTH, 0], passes: 4 },
    ...[-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((row) => ({ kind: 'crawler' as const, points: [-21000, row * ROW_SPACING, 21000, row * ROW_SPACING], passes: Math.abs(row) < 2 ? 2 : 1 })),
    ...[-2.5, 1.5].map((row) => ({ kind: 'rover' as const, points: [-20000, row * ROW_SPACING + 400, 20500, row * ROW_SPACING - 300], passes: 2 })),
  ],
  wilds: 4,
  landings: 2,
};

/** Boulders on the crater floor: how many, and their size from 0.5 to 6 m (units). */
const BOULDERS = 24000;
const BOULDER_MIN = 10;
const BOULDER_MAX = 120;
/** The chunks they are drawn in, along each side of the crater. */
const BOULDER_CHUNKS = 6;

/**
 * Boulders strewn over the crater floor, thrown out by its pits, and pushed to the yard's edges
 * where the yard was cleared: facetted lumps of Psyche's metal in a few shapes, many small and
 * few large, half sunk into the dust, more of them round each pit's rim. Scenery only (they are
 * smaller than anything that collides), in chunks that draw what shows (see world/strewn).
 */
function boulders(list: readonly Pit[], top: number, ground: THREE.Material): THREE.Group {
  const r = new Randomizer(YARD_SEED + 74);
  // welded, so a corner stays one point for all the faces that meet at it
  const shape = mergeVertices(new THREE.IcosahedronGeometry(1, 0).deleteAttribute('uv').deleteAttribute('normal'));
  const p = shape.getAttribute('position');
  // a lumpy shape: each corner pushed in or out a little, flattened towards its base
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * r.range(0.8, 1.2), p.getY(i) * r.range(0.5, 0.8), p.getZ(i) * r.range(0.8, 1.2));
  shape.computeVertexNormals();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) * 0.3 + 0.5;
    uv[i * 2 + 1] = p.getZ(i) * 0.3 + 0.5;
  }
  shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const material = (ground as THREE.MeshStandardMaterial).clone();
  material.aoMap = null;
  material.onBeforeCompile = (shader) => hazeUniforms(shader, material);
  material.color.set(0x8a837a);
  material.flatShading = true;
  const strewn: Strewn[] = [];
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const yardX = (x: number) => x > -YARD_CLEAR_X && x < BAY_BACK + 9000;
  for (let k = 0; k < BOULDERS; k++) {
    let x: number;
    let z: number;
    if (k % 3 === 0 && list.length) {
      // round a pit's rim
      const pit = list[r.nextInt() % list.length];
      const a = r.range(0, Math.PI * 2);
      const d = pit.radius * r.range(0.9, 1.6);
      x = pit.x + cos(a) * d;
      z = pit.z + sin(a) * d;
    } else {
      const a = r.range(0, Math.PI * 2);
      const d = Math.sqrt(r.nextFloat()) * CRATER_RADIUS;
      x = cos(a) * d;
      z = sin(a) * d;
    }
    // the yard itself was cleared: only a few small ones in it, pushed against the racks' feet
    const inYard = yardX(x) && Math.abs(z) < YARD_CLEAR_Z;
    const size = BOULDER_MIN + (BOULDER_MAX - BOULDER_MIN) * r.nextFloat() * r.nextFloat() * r.nextFloat() * (inYard ? 0.3 : 1);
    const left = inYard && r.nextFloat() < 0.7;
    if (!left) scale.set(size * r.range(0.8, 1.3), size * r.range(0.7, 1.1), size * r.range(0.8, 1.3));
    setFromEuler(rotation, r.range(-0.3, 0.3), r.range(0, Math.PI * 2), r.range(-0.3, 0.3));
    position.set(x, top + relief(list, x, z) + size * 0.25, z);
    if (!left) strewn.push({ matrix: new THREE.Matrix4().compose(position, rotation, scale), size: 2 * Math.max(scale.x, scale.y, scale.z) });
  }
  return strewnChunks(shape, material, strewn, CRATER_RADIUS, BOULDER_CHUNKS);
}

/**
 * Psyche beyond the crater's wall: a metal world, dark grey with a brownish cast, its craters
 * (dark floors, rims lit on one side) drawn on a canvas in code; drawn behind everything.
 */
export function psyche(): THREE.Group {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#4b4741';
  g.fillRect(0, 0, size * 2, size);
  const r = new Randomizer(YARD_SEED + 50);
  for (let k = 0; k < 900; k++) {
    const x = r.range(0, size * 2);
    const y = r.range(0, size);
    const radius = Math.min(80, 2 + 120 * r.nextFloat() * r.nextFloat() * r.nextFloat());
    g.fillStyle = `rgba(20, 18, 16, ${0.25 + 0.3 * r.nextFloat()})`;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = `rgba(150, 140, 125, ${0.15 + 0.25 * r.nextFloat()})`;
    g.lineWidth = Math.max(1, radius * 0.12);
    g.beginPath();
    g.arc(x, y, radius, Math.PI * 0.9, Math.PI * 1.9);
    g.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // only the cap the field sees, out to a little beyond its horizon, its map laid on from above
  // (a sphere's own mapping would pinch to a point right under the field)
  const geometry = new THREE.SphereGeometry(PSYCHE_RADIUS, 256, 48, 0, Math.PI * 2, 0, PSYCHE_CAP);
  const reach = PSYCHE_RADIUS * sin(PSYCHE_CAP);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) uv.setXY(i, 0.5 + position.getX(i) / (2 * reach), 0.5 + position.getZ(i) / (2 * reach));
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0.2, color: 0xd6cec2, transparent: true, depthWrite: false });
  // drawn behind everything else, in front of the sky, which it hides: whatever flies is drawn over it
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  gl_Position.z = gl_Position.w * ${BEHIND_ALL};`);
  };
  const body = new THREE.Mesh(geometry, material);
  body.position.copy(PSYCHE_CENTER);
  body.renderOrder = -2;
  body.frustumCulled = false;
  body.userData.shadowless = true;
  const group = new THREE.Group();
  group.add(body);
  return group;
}
