import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bakeImpostors, bakeReliefMaps, createImpostors, createRocks, createRockShapes, DETAIL, FAR_DETAIL, NEAR_DETAIL, rockPieceMaterial } from './world/rocks';
import { fractureSet } from './world/fracture';
import { debrisSet, hullSet } from './world/shapes';
import { rackSet } from './world/boneyard';
import { iceSet } from './world/iceset';
import { alienInterceptor, humanInterceptor, scrapInterceptor, sovereign } from './ship/models';
import type { TemplateKind, TemplateSet } from './world/asteroids';
import { synthesizeSounds } from './sound/sounds';
import { gasTexture, radialTexture, smokeTexture, sparkTexture } from './view/textures';
import { bakeMilkyWayTexture, bakeSky, faintStars, joinStars, MILKY_WAY_SIZES } from './world/milkyway';
import { decodeStars, type StarList } from './world/starfile';

/** The ships a Host can fly: the two interceptors, and the Sovereign once earned (see game/hangar). */
export type ShipType = 'human' | 'alien' | 'sovereign' | 'magpie';

export interface Assets {
  ships: Record<ShipType, THREE.Object3D>;
  /** The rock shapes for the belt beyond the arena (see world/belt): `near` close to its inner edge (the rocks' light far meshes), `impostor` (a billboard, see view/impostor) for the rest of it. */
  belt: { near: THREE.Mesh[]; impostor: THREE.Mesh[] };
  /** Every kind of shape the arenas' fields are built from (see world/shapes); the rocks also in less detail for afar, and as a billboard farther yet. */
  fieldSets: Record<TemplateKind, TemplateSet>;
  textures: {
    flameFrames: THREE.Texture[];
    smoke: THREE.Texture;
    spark: THREE.Texture;
    gas: THREE.Texture;
    glow: THREE.Texture;
  };
  sounds: Record<'laser' | 'explosion', AudioBuffer | null>;
  /** The planets' maps at the size every rung can afford (see PLANET_MAPS), and Saturn's ring as a strip from its inner to its outer edge. */
  planets: PlanetMaps;
  /** The real sky (see world/starmap): its stars, the Milky Way baked at the size every rung can afford, and how to bake it sharp. */
  sky: SkyFiles;
}

export interface SkyFiles {
  stars: StarList;
  glow: THREE.CubeTexture;
  sharp: () => Promise<THREE.CubeTexture>;
}

/** The planets drawn from real maps (see world/landmarks): Saturn, Jupiter (its key `giant`, as its map files are named), Earth below the Satellite Junkyard (see world/junkyard), its night and its day side each from a map of its own, and Mars over Phobos (see world/stickney). */
export type Planet = 'saturn' | 'giant' | 'earth' | 'earth-day' | 'mars';
export interface PlanetMaps {
  maps: Record<Planet, THREE.Texture>;
  ring: THREE.Texture;
}

/**
 * The planets' maps (`public/assets/planets/`, cylindrical, 2:1; Earth's only the region below
 * its arena, its day side's only the part of it the sun reaches): `<planet>-1k.jpg` loads with
 * the page, `<planet>-2k.jpg` (twice as wide) only once a rung sharp enough to show it
 * is reached (see loadPlanetMap, Landmarks.setDetail), so a phone on the cheaper rungs never
 * downloads it.
 */
const PLANET_MAPS = 'planets/';

const base = import.meta.env.BASE_URL + 'assets/';
const textureLoader = new THREE.TextureLoader();

/**
 * A planet's map or ring: color in sRGB, the longitude wrapping around, filtered at a slant
 * (Jupiter's cap is mostly seen at a grazing angle; the renderer caps it at what the GPU offers).
 */
async function planetTexture(file: string): Promise<THREE.Texture> {
  const texture = await textureLoader.loadAsync(base + PLANET_MAPS + file);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** A planet's sharp map (twice as wide as the page's), loaded when first asked for. */
export function loadPlanetMap(planet: Planet): Promise<THREE.Texture> {
  return planetTexture(`${planet}-2k.jpg`);
}

/** The real sky's stars (`public/assets/sky/stars.bin`, see world/starfile), from the Yale Bright Star Catalogue. */
async function loadStars(): Promise<StarList> {
  const answer = await fetch(base + 'sky/stars.bin');
  if (!answer.ok) throw new Error(`The stars did not load: HTTP ${answer.status}`);
  return decodeStars(await answer.arrayBuffer());
}

/** Share of the sprite's width over which the flame fades out towards each edge. */
const FLAME_EDGE_FADE = 0.25;

/**
 * The flame sprites burn almost up to their borders, so the quad would cut them off with a
 * visible edge: fade every side out smoothly.
 */
function softEdges(texture: THREE.Texture): THREE.Texture {
  const image = texture.image as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const fade = (t: number) => THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0, FLAME_EDGE_FADE);
  for (let y = 0; y < canvas.height; y++) {
    const fy = fade((y + 0.5) / canvas.height);
    for (let x = 0; x < canvas.width; x++) {
      pixels.data[(y * canvas.width + x) * 4 + 3] *= fy * fade((x + 0.5) / canvas.width);
    }
  }
  context.putImageData(pixels, 0, 0);
  const soft = new THREE.CanvasTexture(canvas);
  soft.colorSpace = texture.colorSpace;
  texture.dispose();
  return soft;
}

/** Applies the blending stored in the materials' userData and hides collider meshes. */
function prepareModel(root: THREE.Object3D) {
  root.traverse((object) => {
    if (object.userData.collider) object.visible = false;
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.Material;
    if (material.userData.blending) {
      material.transparent = true;
      material.depthWrite = false;
      material.side = THREE.DoubleSide;
      if (material.userData.blending === 'additive') {
        material.blending = THREE.AdditiveBlending;
        // added light sums the same in any order: one pass draws both faces
        material.forceSinglePass = true;
      }
    }
    if (material instanceof THREE.MeshStandardMaterial && material.normalMap) {
      // The normal maps were authored for a Y-down texture space.
      material.normalScale.set(1, -1);
    }
  });
  return root;
}

/**
 * The ships and their drive sprites are model files; rocks, particles and sounds are
 * generated in code. `reached` is told how much of it is done (0 to 1) after each part, and awaited:
 * the page gets its turn there.
 */
export async function loadAssets(audio: AudioContext, reached: (share: number) => Promise<void> = () => Promise.resolve()): Promise<Assets> {
  const gltf = new GLTFLoader();
  const textures = new THREE.TextureLoader();
  const model = async (file: string) => prepareModel((await gltf.loadAsync(base + 'models/' + file)).scene.children[0]);
  const texture = async (file: string) => {
    const t = await textures.loadAsync(base + 'textures/' + file);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  // every file is requested at once, and the rocks are generated while they are on their way
  const ships = Promise.all(['human-interceptor.glb', 'alien-interceptor.glb'].map(model));
  const flames = Promise.all(['driveflame.png', 'driveflametwo.png', 'driveflamethree.png', 'driveflamefour.png'].map(texture));
  const planetMaps = Promise.all([planetTexture('saturn-1k.jpg'), planetTexture('giant-1k.jpg'), planetTexture('saturn-ring.png'), planetTexture('earth-1k.jpg'), planetTexture('earth-day-1k.jpg'), planetTexture('mars-1k.jpg')]);
  // the Milky Way bakes in background workers too (see world/milkyway)
  const sky = Promise.all([loadStars(), bakeSky(MILKY_WAY_SIZES[0], true)]);
  // the rocks' relief maps bake in background workers while the rest is built here
  const reliefs = bakeReliefMaps();
  await reached(0.08);
  // full detail only to measure collisions from (see world/surface); drawn meshes stay light, their
  // relief coming from a baked relief map (see world/rocks, applyRockRelief) instead of triangles
  const asteroidsCollision = createRockShapes(DETAIL);
  await reached(0.18);
  // the billboards' views need no relief map, their materials read it (see world/rocks)
  bakeImpostors();
  await reached(0.28);
  // the hulls are built in code, while the workers still bake; the model files give collider, drive flame and glows
  const [human, alien] = await ships;
  const builtHuman = humanInterceptor(human);
  const builtAlien = alienInterceptor(alien);
  await reached(0.4);
  const ivory = sovereign(human);
  const magpie = scrapInterceptor(human);
  await reached(0.52);
  const debris = debrisSet();
  const hull = hullSet();
  await reached(0.65);
  await reliefs;
  await reached(0.72);
  const asteroidImpostors = createImpostors();
  const asteroidsNear = createRocks(NEAR_DETAIL, true);
  const asteroidsFar = createRocks(FAR_DETAIL);
  const flameFrames = (await flames).map(softEdges);
  flameFrames.forEach((t) => (t.flipY = false));
  // the drive glow: a round, soft, cool-blue light on black for additive blending, without
  // rays, so it neither turns into a star nor blows out under the bloom
  const glow = radialTexture([
    [0, '#6f93d6'],
    [0.12, '#3f63a8'],
    [0.4, '#1b2b52'],
    [0.75, '#060a14'],
    [1, '#000000'],
  ]);

  const [saturn, giant, ring, earth, earthDay, mars] = await planetMaps;
  // the ring is a strip across its radius: it never wraps, and its edges stay sharp. One texel
  // high, it is read along its length alone, so its plain mipmaps filter it by a pixel's footprint
  // along it; anisotropic filtering finds no footprint across it (its height never changes from
  // pixel to pixel), reads it far too sharp where a pixel spans many texels and turns the planet's
  // band of the ring's shadow and the sheet's far side into moiré
  ring.wrapS = THREE.ClampToEdgeWrapping;
  ring.anisotropy = 1;

  // a broken rock splits into pieces of itself, cut from the same shapes (see world/fracture)
  const fracture = fractureSet({ collision: DETAIL, near: NEAR_DETAIL, far: FAR_DETAIL }, rockPieceMaterial);
  const rock = { near: asteroidsNear, far: asteroidsFar, impostor: asteroidImpostors, collision: asteroidsCollision, fracture };
  const [catalogue, milkyWay] = await sky;
  const stars = joinStars(catalogue, milkyWay.faint ?? faintStars());
  await reached(0.88);
  const assets: Assets = {
    sky: { stars, glow: milkyWay.texture, sharp: () => bakeMilkyWayTexture(MILKY_WAY_SIZES.at(-1)!) },
    ships: { human: builtHuman, alien: builtAlien, sovereign: ivory, magpie },
    // the belt lies 6 km and more from a camera in the arena, far beyond where the field draws a rock in its full detail (see world/belt)
    belt: { near: asteroidsFar, impostor: asteroidImpostors },
    fieldSets: { rock, ice: iceSet(rock), debris, hull, rack: rackSet() },
    textures: { flameFrames, smoke: smokeTexture(), spark: sparkTexture(), gas: gasTexture(), glow },
    sounds: synthesizeSounds(audio),
    planets: { maps: { saturn, giant, earth, 'earth-day': earthDay, mars }, ring },
  };
  await reached(0.95);
  return assets;
}

/**
 * Bounding box of an object's collider mesh (or its visible meshes when it has none),
 * in the object's own coordinates without its scale.
 */
export function colliderBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = new THREE.Box3();
  let hasCollider = false;
  root.traverse((o) => (hasCollider ||= !!o.userData.collider));
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line) || (hasCollider && !o.userData.collider)) return;
    o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverseRoot, o.matrixWorld)));
  });
  return box;
}

/** Radius of the bounding sphere of an object's collider, including its scale (the largest of its axes). */
export function colliderRadius(root: THREE.Object3D): number {
  const radius = colliderBox(root).getBoundingSphere(new THREE.Sphere()).radius;
  const scale = new THREE.Vector3().setFromMatrixScale(root.matrixWorld);
  return radius * Math.max(scale.x, scale.y, scale.z);
}
