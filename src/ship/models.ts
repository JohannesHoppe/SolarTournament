import * as THREE from 'three';
import { heldGlint } from '../view/skylight';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUv, hullFinish, hullSurface, lacquer, logoPaint, shine, type Wear } from '../view/surfaces';
import { hazeUniforms } from '../view/haze';
import { stencilColors } from '../view/logos';
import { mendedCoat, platedCoat, plateFore, plateFragment, PLATE_STEPS, PLATE_VERTEX, PLATE_VERTEX_MAIN } from './plating';
import { letteringTexture, numberAspect, numberTexture } from '../view/lettering';
import { NOZZLE_LENGTH, QUAD_SIZE, quadsOf, thrustersOf, type QuadLayout } from './thrusters';
import type { BellRing, Nozzle } from '../view/flame';
import { atan2, cos, hypot, sin } from '../detmath';
import { rotateY } from '../detthree';
import { Randomizer } from '../random';
import { COLA_RED } from '../game/satire-ads';
import { at, bell, bellInside, BLADE, body, type End, faired, hoop, loft, mirror, OCTAGON, paint, paintAlong, pair, pipe, rounded, type Section, shaded, sooty, RECTANGLE } from './lofts';
import { coarsened, levelled, thinned } from './detail';
import { HURT, antenna, clad, type Cladding, coolantTubes, dented, patched, plumbing, rudders, sooted, straps, stretch } from './armor';
import { crown, medallion, moulding, ring } from './regalia';

/**
 * The two interceptors, built in code as low-poly hulls (a few hundred triangles each), shaded
 * smooth around their bodies and hard at their edges. From the model files they keep only what
 * the game reads: the collider box (so the shared hit radius stays as it is), the drive flame
 * and the glows at the nozzles. The
 * human interceptor follows the original model: a fuselage with a canopy, two tall fins on
 * struts, a gun under the nose, two drives. The alien interceptor is a slim dart with a tall
 * dorsal blade, swept side blades and the glowing veins of its life support.
 */

/** A nozzle's throat and mouth, half their size (units): 35 cm across at the housing, flaring to 60 cm. */
const THROAT = 3.5;
const MOUTH = 6;
const AHEAD = new THREE.Vector3(0, 0, -1);

/** How far a thruster's bell reaches back into its housing (units, 10 cm), and how thick its wall is (5 cm). */
const NOZZLE_ROOT = 2;
const NOZZLE_WALL = 1;
/** A thruster housing's bevel: its edges are cut off at this share of its half size. */
const HOUSING: Section = [[-1, -0.75], [-0.75, -1], [0.75, -1], [1, -0.75], [1, 0.75], [0.75, 1], [-0.75, 1], [-1, 0.75]];

/**
 * The maneuvering thrusters of a hull (see ship/thrusters): at each of the layout's four corners
 * a housing with beveled edges, two bands of `collar` around it clear of the nozzles' roots, its
 * four nozzles flaring out of it (open bells, sooty inside); `housings` and `nozzles` in their paint.
 */
function thrusterQuads(layout: QuadLayout, housing: number, collar: number, nozzle: number): { housings: THREE.BufferGeometry[]; nozzles: THREE.BufferGeometry[] } {
  const around = (q: THREE.Vector3, z: number, half: number, grow: number, color: number) =>
    paint(loft(HOUSING, { z: z + half, w: QUAD_SIZE + grow, h: QUAD_SIZE + grow, x: q.x, y: q.y }, { z: z - half, w: QUAD_SIZE + grow, h: QUAD_SIZE + grow, x: q.x, y: q.y }), color);
  const housings = quadsOf(layout).flatMap((q) => [around(q, q.z, QUAD_SIZE, 0, housing), around(q, q.z - 9, 2, 1.5, collar), around(q, q.z + 9, 2, 1.5, collar)]);
  const nozzles: THREE.BufferGeometry[] = [];
  const turn = new THREE.Quaternion();
  for (const { mouth, exhaust } of thrustersOf(layout).nozzles) {
    // a bell along -z from inside the housing's face, turned the way its gas leaves
    const throat = mouth.clone().addScaledVector(exhaust, -NOZZLE_LENGTH);
    turn.setFromUnitVectors(AHEAD, exhaust);
    for (const part of bell(OCTAGON, [{ z: NOZZLE_ROOT, w: THROAT, h: THROAT }, { z: -NOZZLE_LENGTH, w: MOUTH, h: MOUTH }], [nozzle, nozzle], NOZZLE_WALL)) {
      nozzles.push(part.applyQuaternion(turn).translate(throat.x, throat.y, throat.z));
    }
  }
  return { housings, nozzles };
}

/**
 * Where each hull's maneuvering thrusters sit, its right-hand clusters (see ship/thrusters): fore
 * on the flank of the fuselage behind the nose, aft far back and, where the hull reaches out
 * there, far out, so the couples that turn the ship have long levers; all near the height of the
 * ship's center, so a push moves it without turning it.
 */
export const THRUSTER_LAYOUTS: Record<'human' | 'alien' | 'sovereign', QuadLayout> = {
  // the fuselage's flank behind the canopy; the outside of the drive nacelles
  human: { fore: new THREE.Vector3(58, 0, -150), aft: new THREE.Vector3(124, 2, 200) },
  // the dart's flank ahead of its widest and near its stern, above the drive pods
  alien: { fore: new THREE.Vector3(48, -5, -120), aft: new THREE.Vector3(52, -8, 330) },
  // the arrowhead's flank behind the canards; the outside of the gold wing tips
  sovereign: { fore: new THREE.Vector3(53, 0, -100), aft: new THREE.Vector3(294, 8, 200) },
};

/** A new root for a hull: the model file's collider, drive flame and glows, where they were. */
function keepEngine(original: THREE.Object3D): THREE.Group {
  const root = new THREE.Group();
  const source = original.clone(true);
  source.updateMatrixWorld(true);
  const kept: THREE.Object3D[] = [];
  source.traverse((o) => {
    const name = o.name.toLowerCase();
    if (o.userData.collider || name.startsWith('drive') || name.includes('glow')) kept.push(o);
  });
  for (const o of kept) root.attach(o);
  return root;
}

/** The sheen of every hull: what its plates mirror (see shine), and how strongly. */
const SHEEN = 1.1;
/** A hull's surface repeats every this many units (20 m), so a panel is a few meters wide. */
export const TILE = 400;
/** How deep the seams, rivets, scales and ribs look: the strength of the surface's normal map (see hullSurface). */
const RELIEF = 1;
/**
 * Facets meeting at less than this angle (radians, 60°) are shaded as one curved surface, so a
 * light's highlight slides across a body as it turns instead of flashing facet by facet; the
 * octagonal bodies round off, while the corners of boxes (90°), caps and blade edges stay hard.
 */
const CREASE = Math.PI / 3;
/**
 * The clear lacquer over the paint: its strength (0..1) and roughness. Smooth enough that the
 * sun, a drive's light or the hangar's lamps show as a small, crisp glint sliding over the
 * rounded bodies; half strength, an old coat, so the glint stays a glint and a flat panel only
 * flashes in the moment it mirrors the sun. Where the paint has rusted, chipped or been
 * scratched, the lacquer is gone or dull (the red channel of the surface's map, see wornSurface).
 */
const LACQUER = 0.5;
const LACQUER_ROUGHNESS = 0.15;
/** What is left of the lacquer on scrap, on surplus bolted on and under Pim's brush: matte, so what is kept and what the elite owns shines beside it. */
const WORN_LACQUER = 0.1;
/**
 * The brightest the lacquer mirrors a light, per unit of the sun's intensity (linear, before
 * the lacquer's strength; the bloom starts at 0.88). Out there no air dims the sun, and a
 * smooth panel at its mirror angle throws it back nearly whole: the glint blinds, with a wide
 * halo, the brighter the nearer the sun (the corona's nearly three times the belt's). Uncapped it would be
 * hundreds of times brighter and the bloom would swallow the whole ship. The lacquer's
 * reflection of the sky (see shine) stays as it is.
 */
const GLINT_PER_SUN = 1.25;
const glintPeak = { value: GLINT_PER_SUN * 3.2 };

/** The glint's cap for a sun of this intensity (see GLINT_PER_SUN); set with each arena's sun. */
export function setGlint(sunIntensity: number) {
  glintPeak.value = GLINT_PER_SUN * sunIntensity;
}

/** How much stronger the lacquer is on the plating's fresh plates than on the old (see ship/plating): a new coat, whole, not yet dulled. */
const FRESH_COAT = 1.6;

/**
 * The steel under the paint (linear), where it chipped off or was scratched through: the surface
 * marks such spots as metal (see flakes in view/surfaces), and the hull shows them in this color
 * instead of its paint's, a pale bare metal that catches the light, never a dark hole.
 */
const BARE_STEEL = new THREE.Color(0xb4b8be);

/**
 * The hull's shader: caps the lights' mirror image in the lacquer and in the metal beneath it at
 * the glint's peak, keeping its hue (see heldGlint); shows bare steel wherever the surface's metalness rises well above its paint's
 * (`userData.paint`, the wear's metalness), so that paint chipped down to the metal reads as
 * metal (scaled by the part's finish, so soot stays black), and rust in its own brown on every paint; takes from each part's finish (see
 * paint) how much lacquer, polish and metal it has; takes the haze as every material does (see
 * view/haze); and on a coat the plating renews (`userData.fresh`, see ship/plating) shows the
 * fresh plates of its step (`userData.platingStep`) in their own surface.
 */
function hullShader(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms) {
  hazeUniforms(shader, this);
  shader.uniforms.glintPeak = glintPeak;
  shader.uniforms.glintShare = { value: this.userData.glint };
  shader.uniforms.paintMetal = { value: this.userData.paint };
  const steel = `vec3( ${BARE_STEEL.r.toFixed(4)}, ${BARE_STEEL.g.toFixed(4)}, ${BARE_STEEL.b.toFixed(4)} )`;
  const fresh = freshLines(this, shader);
  shader.fragmentShader = [
    ['#include <lights_fragment_end>', `#include <lights_fragment_end>${heldGlint('( glintPeak * glintShare )')}`],
    ['#include <map_fragment>', fresh.map],
    ['#include <color_fragment>', `#include <color_fragment>${fresh.color}`],
    ['#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${fresh.roughness}`],
    [
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>${fresh.metalness}
	// rust is brown whatever the paint was
	float rusted = smoothstep( 0.6, 0.85, 1.0 - sampledDiffuseColor.b / max( sampledDiffuseColor.r, 0.001 ) ) * ( 1.0 - smoothstep( 0.3, 0.5, metalnessFactor ) ) * vColor.a;
	diffuseColor.rgb = mix( diffuseColor.rgb, sampledDiffuseColor.rgb, rusted );
	diffuseColor.rgb = mix( diffuseColor.rgb, ${steel} * sampledDiffuseColor.rgb, smoothstep( paintMetal + 0.15, paintMetal + 0.4, metalnessFactor ) * vColor.a );
	// the part's finish (see paint): soot is dull, neither polished nor metal
	roughnessFactor = mix( 1.0, roughnessFactor, vColor.a );
	metalnessFactor *= vColor.a;`,
    ],
    [
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>${fresh.lights}
	#ifdef USE_CLEARCOAT
		material.clearcoat *= vColor.a;
	#endif
	#ifdef USE_IRIDESCENCE
		material.iridescence *= vColor.a;
	#endif`,
    ],
  ].reduce((source, [from, to]) => swap(source, from, to), `uniform float glintPeak;\nuniform float glintShare;\nuniform float paintMetal;\n${fresh.head}${shader.fragmentShader}`);
}

/** Replaces `from` in a shader's source by `to`, and fails where the source lacks it: a line that silently fell out would still compile. */
function swap(source: string, from: string, to: string) {
  if (!source.includes(from)) throw new Error(`hull shader: no ${from}`);
  return source.replace(from, to);
}

/**
 * The hull shader's lines for the plating's fresh plates (see ship/plating) on a coat the plating
 * renews (`userData.fresh`), each written in right after the chunk it follows: their own color and
 * finish, the paint a shade darker and richer, the film over the alien's scales stronger than on
 * the old ones. A stock hull (step 0) branches past them on its uniform, fetching nothing of them
 * and binding none of their textures. Another material gets the chunks as three.js writes them.
 */
function freshLines(material: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms) {
  const fresh: FreshLook | undefined = material.userData.fresh;
  if (!fresh) return { head: '', map: '#include <map_fragment>', color: '', roughness: '', metalness: '', lights: '' };
  const step: number = material.userData.platingStep;
  Object.assign(shader.uniforms, {
    plateMap: { value: step > 0 ? fresh.plates : null },
    plateThreshold: { value: PLATE_STEPS[step] },
    freshMap: { value: step > 0 ? fresh.map : null },
    freshOrm: { value: step > 0 ? fresh.orm : null },
  });
  shader.vertexShader = PLATE_VERTEX + swap(shader.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>${PLATE_VERTEX_MAIN}`);
  const between = (pair: [number, number]) => `mix( ${pair[0].toFixed(3)}, ${pair[1].toFixed(3)}, fresh )`;
  return {
    head: `${plateFragment(TILE)}uniform sampler2D freshMap;\nuniform sampler2D freshOrm;\n`,
    map: `float fresh = 0.0;
	vec4 freshTexel = vec4( 0.0 );
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	if ( plateThreshold >= 0.0 ) {
		fresh = plateFresh( vMapUv );
		freshTexel = texture2D( freshOrm, vMapUv );
		sampledDiffuseColor = mix( sampledDiffuseColor, texture2D( freshMap, vMapUv ), fresh );
	}
	diffuseColor *= sampledDiffuseColor;`,
    color: `
	float freshLuma = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
	diffuseColor.rgb = max( mix( vec3( freshLuma ), diffuseColor.rgb, ${between(fresh.saturation)} ), 0.0 ) * ${between(fresh.shade)};`,
    roughness: `
	roughnessFactor = mix( roughnessFactor, roughness * freshTexel.g, fresh );`,
    metalness: `
	metalnessFactor = mix( metalnessFactor, metalness * freshTexel.b, fresh );`,
    lights: `
	#ifdef USE_CLEARCOAT
		material.clearcoat = mix( material.clearcoat, min( 1.0, clearcoat * ${FRESH_COAT.toFixed(3)} ) * freshTexel.r, fresh );
	#endif
	#ifdef USE_IRIDESCENCE
		material.iridescence *= ${between(fresh.film)};
	#endif`,
  };
}

/**
 * A skin over a part (a radiator's glow, a band of paint) stands this far off it (units, 3 cm):
 * a hundred times what the depth buffer tells apart at the chase camera's distance, so the two
 * never fight for a pixel; faces closer than that, or crossing, flicker as the ship turns.
 */
const SKIN = 0.6;

/**
 * A band of paint around the top of a slab lofted (RECTANGLE) through `ends` (from the nose
 * back), `height` tall, from depth `from` to `to`: a skin over the slab's sides and top (see SKIN).
 */
function band(ends: End[], from: number, to: number, height: number): THREE.BufferGeometry {
  const end = (z: number): End => {
    const slab = at(ends, z);
    return { z, w: slab.w + SKIN, h: height / 2, x: slab.x, y: (slab.y ?? 0) + slab.h + SKIN - height / 2 };
  };
  return loft(RECTANGLE, end(to), end(from));
}

/**
 * The glowing skin of a radiator: the part lofted from `back` to `front`, a little larger all
 * round (see SKIN), its vertices as hot as `warmth` says at their place (0..1, the
 * glow's share there: hottest where the coolant comes in). A blade's skin stands SKIN off its
 * sloped faces measured across them (its section scaled so each face's line moves out by SKIN),
 * so it keeps its distance out to the blade's thin edges too.
 */
function radiator(section: Section, back: End, front: End, warmth: (p: THREE.Vector3) => number): THREE.BufferGeometry {
  const grow = (end: End, dz: number): End => {
    if (section !== BLADE) return { ...end, z: end.z + dz, w: end.w + SKIN, h: end.h + SKIN };
    const scale = 1 + SKIN * hypot(1 / end.w, 1 / end.h);
    return { ...end, z: end.z + dz, w: end.w * scale, h: end.h * scale };
  };
  const geometry = loft(section, grow(back, SKIN), grow(front, -SKIN));
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) colors.fill(warmth(p.fromBufferAttribute(position, i)), i * 3, i * 3 + 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * A coat of a hull: its painted `parts`, their `wear` drawn from `seed` (see hullSurface), what
 * of the material differs from the hull's lacquered paint (`look`), the color its surface's
 * glowing map glows in, if any (`glow`), and how large a tile of its surface is, if not TILE (`tile`, units).
 */
type Coat = { parts: THREE.BufferGeometry[] | ((hurt: number) => THREE.BufferGeometry[]); /** The parts a coarser level (1, 2; see ship/detail) is made of, where leaving out small ones is not enough. */ coarse?: (level: number) => THREE.BufferGeometry[]; wear: Wear; seed: number; look?: THREE.MeshPhysicalMaterialParameters; glow?: THREE.Color; fresh?: Fresh; glint?: number; tile?: number };

/**
 * The plates the hangar's plating puts on a coat (see ship/plating): their `wear`, drawn from the
 * coat's seed in the coat's relief, so the same plates and seams lie where the coat's do (the
 * plate map is laid out from them), and for the old plates and the fresh ones how bright
 * (`shade`) and how rich in color (`saturation`) their paint is against the coat's own, and how
 * strong the film over them is as a share of the coat's (`film`, the alien's scales).
 */
type Fresh = { wear: Omit<Wear, 'relief'>; shade: [number, number]; saturation: [number, number]; film: [number, number] };
/** What the hull's shader takes of a coat's fresh plates (see hullShader). */
type FreshLook = Fresh & { plates: THREE.Texture; map: THREE.Texture; orm: THREE.Texture };

/**
 * A coat as one mesh (its `parts` by how hurt the hull is, where the plating mends it, see ship/armor, HURT): the paint's color times its surface's, worn down to bare steel where it
 * chipped (see hullShader), its relief a normal map, mirroring the sky where it is smooth, under
 * a clear lacquer, the sun in it no brighter than `glint` of the common peak. The texture coordinates follow the facets (see boxUv), the normals the creases.
 */
function coat({ parts, coarse, wear, seed, look, glow, fresh, glint = 1, tile = TILE }: Coat): THREE.Mesh {
  const surface = hullSurface(seed, wear, !!glow);
  const make = () => lacquer(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map: surface.map,
      roughnessMap: surface.orm,
      metalnessMap: surface.orm,
      roughness: 1,
      metalness: 1,
      normalMap: surface.normal,
      normalScale: new THREE.Vector2(RELIEF, RELIEF),
      side: THREE.DoubleSide,
      envMap: shine(),
      envMapIntensity: SHEEN,
      clearcoat: LACQUER,
      clearcoatMap: surface.orm,
      clearcoatRoughness: LACQUER_ROUGHNESS,
      ...(glow && surface.glow ? { emissive: glow, emissiveMap: surface.glow } : {}),
      ...look,
    }),
  );
  // a coat the plating renews has a material for every step, one program for all of them
  const materials = fresh ? Array.from({ length: PLATE_STEPS.length }, make) : [make()];
  const renewed = fresh && hullFinish(seed, { ...fresh.wear, relief: wear.relief });
  for (const material of materials) {
    material.userData.paint = wear.metalness;
    material.userData.glint = glint;
    // for the hangar's marks over the plating (see view/showcase)
    material.userData.relief = wear.relief;
    material.onBeforeCompile = hullShader;
    // the fresh plates' look is written into the program: one program for each look
    const key = fresh ? `hull:${fresh.shade}:${fresh.saturation}:${fresh.film}` : 'hull';
    material.customProgramCacheKey = () => key;
  }
  // a part that brings its texture coordinates keeps them (an ornament's bands round a nacelle)
  const build = (built: THREE.BufferGeometry[]) => {
    const shape = (drawn: readonly THREE.BufferGeometry[]) => {
      const geometry = mergeGeometries(drawn.map((part) => (part.attributes.uv ? part : boxUv(part, tile, 'readable'))));
      if (fresh) plateFore(geometry);
      return toCreasedNormals(geometry, CREASE);
    };
    // whole, and the coarser shapes it is drawn in from afar (see ship/detail)
    return levelled(shape(built), [1, 2].map((level) => shape(coarsened(coarse ? coarse(level) : built, level))));
  };
  if (fresh && renewed) {
    const { plates } = platedCoat(materials, seed, wear);
    for (const material of materials) material.userData.fresh = { ...fresh, plates, map: renewed.map, orm: renewed.orm } satisfies FreshLook;
  }
  if (typeof parts !== 'function') return new THREE.Mesh(build(parts), materials[0]);
  // a coat the plating mends: its shape at a step built the first time a ship wears it
  return new THREE.Mesh(mendedCoat(materials, (step) => build(parts(HURT[step]))), materials[0]);
}

/**
 * A hull on the model file's engine (see keepEngine): its `coats`, each one mesh (see coat), and
 * the `glow` parts, if any, lit in their color. Every mesh carries `name`. Its drives' `nozzles`
 * are kept for the jets of the drive flame's look (`userData.nozzles`, see view/flame). The
 * `trim` comes along hidden (see racingStripes), and so do the `radiators`, one mesh named
 * `radiator` that glows over them as the laser's heat rises (see Ship.radiate).
 */
function hull(original: THREE.Object3D, name: string, coats: Coat[], nozzles: Nozzle[], trim: THREE.Object3D, radiators: THREE.BufferGeometry[], glow?: { parts: THREE.BufferGeometry[]; color: THREE.Color }): THREE.Object3D {
  const root = keepEngine(original);
  root.userData.nozzles = nozzles;
  const meshes = coats.map(coat);
  if (glow) meshes.push(new THREE.Mesh(mergeGeometries(glow.parts), new THREE.MeshBasicMaterial({ color: glow.color, toneMapped: false })));
  for (const mesh of meshes) {
    mesh.name = name;
    root.add(mesh);
  }
  root.add(trim);
  const skin = new THREE.Mesh(
    mergeGeometries(radiators),
    new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }),
  );
  skin.name = 'radiator';
  skin.visible = false;
  root.add(skin);
  return root;
}

/** A racing stripe: its middle's offset from the centerline and its width (units). */
type Stripe = { x: number; width: number };
/**
 * The racing stripes of each step of the neon trim (see racingStripes): one narrow stripe down
 * the centerline (40 cm), one broad stripe (1.2 m), then twin stripes side by side, 1 m each with
 * 50 cm of hull between them.
 */
const STRIPES: Stripe[][] = [[{ x: 0, width: 8 }], [{ x: 0, width: 24 }], [-1, 1].map((side) => ({ x: side * 15, width: 20 }))];
/** The stripes follow the hull's top in samples this far apart along the ship and across a stripe (units), standing this far off it (5 cm: paint under a skin of light). */
const STRIPE_STEP = 8;
const STRIPE_COLUMN = 2;
const STRIPE_STAND = 1;
/** Where the top under a stripe drops or rises by more than this between neighbouring samples (units, 2 m), the stripe breaks off there instead of hanging down a wall. */
const STRIPE_JUMP = 40;
const stripeRay = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
const stripeHit = new THREE.Vector3();
/** How far outside a triangle's footprint a ray down is still tried on it (units): far beyond the rounding of the test, so no hit it would find is left out. */
const FOOTPRINT_SLACK = 1e-3;
/** A triangle of the hull's top with its footprint seen from above (x and z bounds). */
type TopTriangle = { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; x0: number; x1: number; z0: number; z1: number };

/** The triangles of `surfaces` in their order (each geometry's, by its index if it has one), with their footprints. */
function topTriangles(surfaces: THREE.BufferGeometry[]): TopTriangle[] {
  const triangles: TopTriangle[] = [];
  for (const geometry of surfaces) {
    const position = geometry.attributes.position;
    const index = geometry.index;
    const count = index ? index.count : position.count;
    const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i);
    for (let i = 0; i + 2 < count; i += 3) {
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
      triangles.push({ a, b, c, x0: Math.min(a.x, b.x, c.x), x1: Math.max(a.x, b.x, c.x), z0: Math.min(a.z, b.z, c.z), z1: Math.max(a.z, b.z, c.z) });
    }
  }
  return triangles;
}
/** How far short of a canopy and its frame the racing stripes stop, before and behind it (units, 40 cm). */
const CANOPY_MARGIN = 8;

/**
 * The neon trim, a look of the hangar (see Ship.outfit, view/neon): racing stripes along the top
 * of the hull from the nose back to the stern (depths `from` to `to`), laid on its surface as
 * paint is, over the spine wherever it rises: each sample the first of `surfaces`
 * (the hull's top parts, nothing standing tall on it) straight down, tried only on the triangles
 * across its depth (three.js's ray-triangle test, both faces), a hull's in a few milliseconds at load. Every step's stripes (STRIPES)
 * are one mesh, `trimLight`, each vertex knowing the step it belongs to (`tier`), where along the
 * ship it lies (`along`, 0 at the nose to 1 at the stern, so the chase light runs towards the
 * drives), where across its stripe (`across`, -1 to 1) and which stripe it is (`seed`, for its
 * buzz); in `trim`, hidden until a ship wears it. As on a race car the stripes skip the glass: they
 * stop CANOPY_MARGIN short of the `canopy` (its two ends) and its frame, and go on behind it. Laid by
 * hand (`wobble`, units), a stripe wanders that far off its line and back along the ship, and its
 * edges with it.
 */
function racingStripes(surfaces: THREE.BufferGeometry[], from: number, to: number, canopy: End[] | null, wobble = 0): THREE.Object3D {
  const glass = canopy ? [Math.min(...canopy.map((end) => end.z)) - CANOPY_MARGIN, Math.max(...canopy.map((end) => end.z)) + CANOPY_MARGIN] : null;
  const onGlass = (z: number) => !!glass && z >= glass[0] && z <= glass[1];
  const position: number[] = [];
  const attributes: Record<'tier' | 'along' | 'across' | 'seed', number[]> = { tier: [], along: [], across: [], seed: [] };
  const depths: number[] = [];
  for (let z = from; z < to; z += STRIPE_STEP) depths.push(z);
  depths.push(to);
  // every ray of a depth meets only the triangles across it: those are sorted out once a depth
  const triangles = topTriangles(surfaces);
  const across = depths.map((z) => triangles.filter((t) => z >= t.z0 - FOOTPRINT_SLACK && z <= t.z1 + FOOTPRINT_SLACK));
  // the first surface straight down from high above, both faces, the first of equally near ones
  const top = (x: number, d: number) => {
    stripeRay.origin.set(x, 1000, depths[d]);
    let y: number | null = null;
    for (const t of across[d]) {
      if (x < t.x0 - FOOTPRINT_SLACK || x > t.x1 + FOOTPRINT_SLACK || !stripeRay.intersectTriangle(t.a, t.b, t.c, false, stripeHit)) continue;
      if (y === null || stripeHit.y > y) y = stripeHit.y;
    }
    return y === null ? null : y + STRIPE_STAND;
  };
  let seed = 0;
  STRIPES.forEach((stripes, step) => {
    for (const stripe of stripes) {
      seed++;
      const columns = Math.ceil(stripe.width / STRIPE_COLUMN);
      // a hand's slow drift off the line, and the edges not quite parallel
      const drift = (z: number, c: number) => wobble * (0.6 * sin(z * 0.013 + seed) + 0.4 * sin(z * 0.041 + seed * 2.3) * (c / columns - 0.5));
      const xs = depths.map((z) => Array.from({ length: columns + 1 }, (_, c) => stripe.x - stripe.width / 2 + (c / columns) * stripe.width + drift(z, c)));
      const heights = depths.map((_, d) => xs[d].map((x) => top(x, d)));
      const corner = (d: number, c: number) => {
        position.push(xs[d][c], heights[d][c]!, depths[d]);
        attributes.tier.push(step + 1);
        attributes.along.push((depths[d] - from) / (to - from));
        attributes.across.push((2 * c) / columns - 1);
        attributes.seed.push(seed);
      };
      for (let d = 0; d + 1 < depths.length; d++) {
        if (onGlass(depths[d]) || onGlass(depths[d + 1])) continue;
        for (let c = 0; c < columns; c++) {
          const quad = [heights[d][c], heights[d + 1][c], heights[d + 1][c + 1], heights[d][c + 1]];
          if (quad.some((h) => h === null)) continue;
          const ys = quad as number[];
          if (Math.max(...ys) - Math.min(...ys) > STRIPE_JUMP) continue;
          for (const [e, f] of [[d, c], [d + 1, c], [d + 1, c + 1], [d, c], [d + 1, c + 1], [d, c + 1]]) corner(e, f);
        }
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  // for the hangar's marks over them (see view/showcase)
  geometry.computeVertexNormals();
  for (const [name, values] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 1));
  const trim = new THREE.Group();
  trim.name = 'trim';
  trim.visible = false;
  const light = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  light.name = 'trimLight';
  light.renderOrder = 2;
  trim.add(light);
  return trim;
}

/**
 * The bolt-ons of the hangar's steps (see Ship.outfit): what a depot's mechanic fits to an old
 * fighter, from whatever plating is in the racks, olive of another depot, bare steel, rusty brown,
 * welded and bolted on, cables run outside. Per step of the radiators a larger set of radiator
 * fins (`plates`, and `skins`, the glowing skin over them as the laser's heat rises, see radiator),
 * per step of the torpedo tubes a larger rack of tubes (`pods`). Each step's set is one coat
 * (`radiators1` … `radiators3`, `pods1` … `pods3`, with the fins' skins `radiatorExtra`), all in
 * `boltOns`, hidden until a ship wears them.
 */
type BoltOnSet = { plates: THREE.BufferGeometry[]; skins: THREE.BufferGeometry[] };
/** The bolt-ons' worn plating: several depots' surplus, welded on and scuffed. */
const BOLTED: Wear = { rust: 0.6, chips: 0.6, grime: 0.7, scratches: 0.7, seams: 0.8, stencils: ['SURPLUS', 'NO STEP', 'DEPOT 12'], roughness: 0.75, metalness: 0.3, relief: 'flush', dents: 0.5 };
/** The plating the racks have: an olive of another depot, bare steel, rust brown, gunmetal. */
const surplus = (i: number) => [0x5d6a3a, STEEL, RUST_BROWN, GUNMETAL][i % 4];
const RUST_BROWN = 0x6b4f33;

function boltOns(radiators: (step: number) => BoltOnSet, pods: (step: number) => THREE.BufferGeometry[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'boltOns';
  for (let step = 1; step <= 3; step++) {
    const set = radiators(step);
    const fins = new THREE.Group();
    fins.name = `radiators${step}`;
    fins.visible = false;
    const skin = new THREE.Mesh(mergeGeometries(set.skins), new THREE.MeshBasicMaterial());
    skin.name = 'radiatorExtra';
    fins.add(coat({ parts: set.plates, wear: BOLTED, seed: 7750, look: { clearcoat: WORN_LACQUER } }), skin);
    const rack = coat({ parts: pods(step), wear: BOLTED, seed: 7750, look: { clearcoat: WORN_LACQUER } });
    rack.name = `pods${step}`;
    rack.visible = false;
    group.add(fins, rack);
  }
  return group;
}

/**
 * Radiator fins bolted to a drive's nacelle or pod, both sides (`on`: where the fin's root sits on
 * it, at the stern end; `out`: the fin standing out sideways, else up): the first step one fin 30
 * cm thick, 1.5 m wide and 5 m long; the second one 2.2 m wide and 7 m long; the third two of
 * those side by side, 8 m long. Each on two brackets, ribbed along its length, in mismatched
 * plating; more fin is more area to radiate the laser's heat from.
 */
function radiatorFins(on: { x: number; y: number; z: number }, out: boolean): (step: number) => BoltOnSet {
  return (step) => {
    const span = step === 1 ? 30 : 44;
    const length = step === 1 ? 100 : step === 2 ? 140 : 160;
    const offsets = step === 3 ? [-12, 12] : [0];
    const plates: THREE.BufferGeometry[] = [];
    const skins: THREE.BufferGeometry[] = [];
    // a profile along the fin: `reach` out from the root (its middle), `side` across its thickness
    const profile = (z: number, reach: number, side: number, half: number, thick: number): End =>
      out ? { z, w: half, h: thick, x: on.x + 4 + reach, y: on.y + side } : { z, w: thick, h: half, x: on.x + side, y: on.y + 4 + reach };
    offsets.forEach((side, k) => {
      const back = profile(on.z - 6, span / 2, side, span / 2, 1.5);
      const front = { ...back, z: on.z - 6 - length };
      plates.push(...pair(paint(loft(RECTANGLE, back, front), surplus(step + k))));
      // the ribs along both faces, and the brackets that hold it to the hull
      for (const r of [0.2, 0.5, 0.8]) plates.push(...pair(paint(loft(RECTANGLE, profile(back.z, r * span, side, 1, 2.4), profile(front.z, r * span, side, 1, 2.4)), RUST_BROWN)));
      for (const z of [on.z - 20, on.z - length + 10]) plates.push(...pair(paint(loft(RECTANGLE, profile(z + 4, 0, side, 4, 3), profile(z - 4, 0, side, 4, 3)), GUNMETAL)));
      skins.push(...pair(radiator(RECTANGLE, back, front, (p) => 0.4 + 0.6 * THREE.MathUtils.smoothstep(p.z, front.z, back.z))));
    });
    return { plates, skins };
  };
}

/**
 * A rack of torpedo tubes on the hull, both sides (`on`: where the rack's first tube lies, its
 * middle, the depth of its muzzle and its length; `across`: how far apart the tubes stand): one
 * tube on the first step, two on the second, three on the third, 90 cm across, strapped to a
 * saddle plate, a cable run from each back into the hull. The tubes are one make, so they come in
 * one paint, gunmetal; only the saddle plate is whatever surplus the racks held.
 */
function tubeRack(on: { x: number; y: number; z: number; length: number }, across: number): (step: number) => THREE.BufferGeometry[] {
  return (step) => {
    const parts: THREE.BufferGeometry[] = [];
    const tubes = Array.from({ length: step }, (_, k) => on.x + k * across);
    const back = on.z + on.length;
    // the saddle plate under the rack
    const middle = (tubes[0] + tubes[tubes.length - 1]) / 2;
    const width = (tubes[tubes.length - 1] - tubes[0]) / 2 + 11;
    parts.push(...pair(paint(loft(RECTANGLE, { z: back - 10, w: width, h: 1.5, x: middle, y: on.y - 8 }, { z: on.z + 10, w: width, h: 1.5, x: middle, y: on.y - 8 }), surplus(step))));
    tubes.forEach((x) => {
      parts.push(...pair(paint(loft(OCTAGON, { z: back, w: 9, h: 9, x, y: on.y }, { z: on.z, w: 9, h: 9, x, y: on.y }), GUNMETAL)));
      // the muzzle's dark cap, two straps, the cable to the hull
      parts.push(...pair(sooty(loft(OCTAGON, { z: on.z + 0.5, w: 7, h: 7, x, y: on.y }, { z: on.z - 0.5, w: 7, h: 7, x, y: on.y }))));
      for (const z of [on.z + 20, back - 20]) parts.push(...pair(paint(loft(OCTAGON, { z: z + 2, w: 10, h: 10, x, y: on.y }, { z: z - 2, w: 10, h: 10, x, y: on.y }), RUST_BROWN)));
      parts.push(...pair(paint(loft(RECTANGLE, { z: back + 30, w: 0.8, h: 0.8, x: x - 4, y: on.y - 8 }, { z: back - 2, w: 0.8, h: 0.8, x, y: on.y - 3 }), GUNMETAL)));
    });
    return parts;
  };
}

/**
 * The parts of a hull the hangar points at (see view/showcase, highlight) that lie merged into its
 * coats, as hidden meshes of their own shape: its maneuvering thrusters' clusters (`markThrusters`,
 * from `layout`) and its drives' bells (`markBells`).
 */
function marks(layout: QuadLayout, bells: THREE.BufferGeometry[]): THREE.Object3D[] {
  // their shapes alone, so parts of any paint merge
  const bare = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((part) => new THREE.BufferGeometry().setAttribute('position', part.attributes.position).setAttribute('normal', part.attributes.normal)));
  const quads = thrusterQuads(layout, 0, 0, 0);
  return [
    ['markThrusters', bare([...quads.housings, ...quads.nozzles])],
    ['markBells', bare(bells)],
  ].map(([name, geometry]) => {
    const mesh = new THREE.Mesh(geometry as THREE.BufferGeometry, new THREE.MeshBasicMaterial());
    mesh.name = name as string;
    mesh.visible = false;
    return mesh;
  });
}

const OLIVE = 0x56663f;
const OLIVE_DARK = 0x3d4a2d;
const STEEL = 0x8c9198;
const GUNMETAL = 0x34383e;
/** The drives' bells, tinted by the heat of the burns as steel goes: straw and bronze halfway out, blued at the rim. */
const HEAT_TINT = 0x86663a;
const HEAT_BLUE = 0x3e4c7c;
/** The copper at a drive's throat, scorched. */
const SCORCHED = 0x5a3a28;
const STRIPE = 0xff9d00;
const GLASS = 0x0d1a2a;
/** The tail lights: a deep red, no brighter than it stays red (the picture's tone curve bleaches a brighter one to a flat pink). */
const TAIL_LIGHT = new THREE.Color(0.85, 0.035, 0.02);

/**
 * The human interceptor's wear: an old fighter of the depots, olive paint chipped down to the
 * metal, rust running from its rivets, grime, and the stencils of every depot it passed through.
 */
export const DEPOT: Wear = { rust: 1, chips: 1, grime: 0.95, scratches: 0.9, seams: 0.9, dents: 0.7, blotches: 0.8, stencils: ['07', 'NO STEP', 'FUEL', 'DEPOT 41-C', 'RESCUE', '2511'], roughness: 0.62, metalness: 0.25, flakes: true };
/** Its fins: the same paint and wear on ribbed plates in riveted frames. */
const DEPOT_FINS: Wear = { ...DEPOT, stencils: ['07', 'NO STEP'], relief: 'ribs' };
/**
 * The plates the hangar's plating puts on it (see ship/plating): spares of a new batch from the
 * depot, in the same olive but a shade darker and richer than the old sun-bleached paint, glossier,
 * hardly a chip, a speck of rust or a scratch yet, and here and there the depot's part number
 * stenciled crisp on a plate. Money went into the ship; it is still a depot's fighter.
 */
const SPARES: Wear = { rust: 0.02, chips: 0.05, grime: 0.12, scratches: 0.12, seams: 0.6, stencils: [], parts: ['P/N 41-0772', 'SPARE 3B', 'LOT 2583-K', 'P/N 07-118', 'DEPOT 9'], roughness: 0.32, metalness: 0.25, flakes: true };
const FRESH_PAINT: Fresh = { wear: SPARES, shade: [1, 0.5], saturation: [1, 1.4], film: [1, 1] };
const FRESH_FINS: Fresh = { ...FRESH_PAINT, wear: { ...SPARES, parts: ['P/N 41-0790', 'SPARE 3B'] } };

/** The cap at the end of a drive's nacelle, from its rim at the stern forward; open at the rim, where the bell comes out of it. */
const NACELLE_CAP: End = { z: 275, w: 26, h: 22, x: 87, y: 2 };
const NACELLE_END: End = { z: 250, w: 30, h: 26, x: 87, y: 2 };
/** A drive's bell, from its throat inside the nacelle's cap to its rim (units: 1.6 m across at the rim). */
const DRIVE_BELL: End[] = [{ z: 268, w: 23, h: 19, x: 87, y: 2 }, { z: 281, w: 26, h: 22, x: 87, y: 2 }, { z: 294, w: 33, h: 29, x: 87, y: 2 }];
/** The cooling rings around a bell: where they sit, half their depth and how far they stand off it (units: 25 cm deep, 9 cm proud). */
const BELL_RINGS = [279, 288];
const BELL_RING_HALF = 2.5;
const BELL_RING_STAND = 1.8;

/**
 * The two drives' bells at the stern, both drives of the human interceptor's make (the
 * Sovereign's too): open bells flaring from inside the nacelle's cap, painted `colors` from the
 * throat to the rim, banded by cooling rings in `rings` paint; a worn hull's (`hurt`, see ship/armor) with the
 * coolant's tubes down their outside, the left one knocked in while it is hurt.
 */
function driveBells(colors: number[], rings: number, hurt?: number): THREE.BufferGeometry[] {
  const parts = [...bell(OCTAGON, DRIVE_BELL, colors, 2.5), ...bellInside(OCTAGON, DRIVE_BELL, 2.5, SCORCHED, GUNMETAL)];
  for (const z of BELL_RINGS) parts.push(paint(hoop(OCTAGON, DRIVE_BELL, z, BELL_RING_HALF, BELL_RING_STAND), rings));
  if (hurt === undefined) return parts.flatMap(pair);
  parts.push(...coolantTubes(DRIVE_BELL, HEAT_TINT));
  // something struck the left one's rim; hammered out as the hull is mended
  return [...parts, ...parts.map((part) => dented(mirror(part), new THREE.Vector3(-105, 31, 294), 30, new THREE.Vector3(4, -8, -3).multiplyScalar(hurt)))];
}

/** The heights of the cooling ribs across the human interceptor's drive block, and where the vents sit on the bulkhead over it (units). */
const RIBS = [-18, -6, 6, 18];
const VENTS = [-36, -12, 12, 36];

/** The human interceptor's fuselage, from the nose back. */
const HUMAN_BODY: End[] = [{ z: -290, w: 12, h: 10, y: -8 }, { z: -170, w: 45, h: 40, y: 0 }, { z: 240, w: 70, h: 55, y: 5 }];
/** The human interceptor's right fin, from its leading edge back. */
const HUMAN_FIN: End[] = [{ z: -70, w: 8, h: 26, x: 262, y: 26 }, { z: 235, w: 15, h: 62, x: 250, y: 12 }];

/** The arms out to the fins (the right one): a spar, and the plate over it, from its leading edge back, reaching from inside the nacelle into the fin all along its edge. */
const STRUT: [End, End] = [{ z: 168, w: 74, h: 21, x: 150, y: 9 }, { z: 6, w: 66, h: 16, x: 170, y: 12 }];
const STRUT_PLATE: End[] = [{ z: 14, w: 99, h: 9, x: 159, y: 12 }, { z: 172, w: 96, h: 12, x: 156, y: 12 }];

/**
 * What holds the right fin on its arm and the drive's nacelle under it: a shoe along the fin's
 * inner face, bolted on, four braces from the arm to it, over and under the arm; and a pylon from the
 * arm down the nacelle's flank with two clamps round it.
 */
function mounts(dark: number): THREE.BufferGeometry[] {
  // the fin's inner face at depth `z`, where the shoe lies on it
  const face = (z: number) => {
    const fin = at(HUMAN_FIN, z);
    return fin.x! - fin.w;
  };
  const shoe = (z: number, h: number): End => ({ z, w: 9, h, x: face(z) - 4, y: 10 });
  const parts = [paint(loft(RECTANGLE, shoe(196, 27), shoe(-14, 17)), dark)];
  for (const z of [4, 52, 100, 148, 184]) for (const up of [-1, 1]) parts.push(paint(loft(OCTAGON, { z: z + 3.5, w: 3.5, h: 3.5, x: face(z) - 13, y: 10 + up * 13 }, { z: z - 3.5, w: 3.5, h: 3.5, x: face(z) - 13, y: 10 + up * 13 }), STEEL));
  for (const z of [44, 146]) {
    const foot = at(HUMAN_FIN, z);
    for (const [from, low, reach] of [[172, 2, -0.62], [202, 20, 0.66]] as const) {
      const end = new THREE.Vector3(face(z) + 2, foot.y! + reach * foot.h, z);
      parts.push(paint(pipe([new THREE.Vector3(from, low, z), end], 4.2), STEEL), paint(loft(RECTANGLE, { z: z + 10, w: 4, h: 7, x: end.x - 3, y: end.y }, { z: z - 10, w: 4, h: 7, x: end.x - 3, y: end.y }), GUNMETAL));
    }
  }
  const pylon = (z: number, h: number): End => ({ z, w: 15, h, x: at(HUMAN_NACELLE, z).x! + at(HUMAN_NACELLE, z).w, y: 4 - h / 2 });
  parts.push(paint(loft(RECTANGLE, pylon(170, 20), pylon(76, 15)), dark));
  for (const z of [92, 158]) parts.push(paint(hoop(OCTAGON, HUMAN_NACELLE, z, 6, 4), GUNMETAL));
  return parts;
}

/** The keel under the fuselage, from the nose back. */
const HUMAN_KEEL: End[] = [{ z: -150, w: 22, h: 8, y: -40 }, { z: 160, w: 34, h: 12, y: -50 }];

/** What an old fighter of the depots is painted in, part by part (see fighter): its hull, struts and spine, nacelles, keel, and the racks' surplus its odd plates come from. */
type Livery = { hull: number; dark: number; nacelles: [number, number]; keel: number; surplus: number[]; seed: number };

/**
 * What every old fighter of the depots' make has (the human interceptor, Lot 7731, the Magpie; see
 * ship/armor), in its `livery`: its fuselage forward to its nose (`nose`, its stations), nacelles
 * and struts clad plate by plate, the left nacelle off another ship; patches; and the stern, what
 * the pilot sees most of: two open bells, heat-tinted, banded by cooling rings and coolant tubes,
 * the left one knocked in, a drive block between the nacelles with its cooling ribs, and the
 * plumbing across it. `hurt` is how broken it still is (see ship/armor, HURT): the plating mends it. `left` false leaves the left flank bare (Lot 7731's).
 */
function fighter({ hull, dark, nacelles, keel, surplus, seed }: Livery, nose: End[], hurt: number, wear: Partial<Cladding> = {}, left = true): THREE.BufferGeometry[] {
  const skin = (section: Section, ends: End[], color: number, k: number, more: Partial<Cladding> = {}) => clad(section, ends, { seed: seed + k, color, surplus, hurt, ...wear, ...more });
  const strut = (k: number) => [paint(loft(BLADE, ...STRUT), dark), ...skin(RECTANGLE, STRUT_PLATE, k ? surplus[0] : hull, 5 + k, { short: 34, long: 62 }), ...mounts(dark)];
  const nacelle = (color: number, k: number) => sooted([...skin(OCTAGON, HUMAN_NACELLE, color, 3 + k, { short: 30, long: 70, gone: k ? 12 : 6 }), ...straps(HUMAN_NACELLE, k ? [96, 188, 214] : [150, 226], GUNMETAL)], 150, 262, 0.45);
  const bells = driveBells([GUNMETAL, HEAT_TINT, HEAT_BLUE], STEEL, hurt);
  return [
    ...sooted(skin(OCTAGON, [...nose, HUMAN_BODY[2]], hull, 1), 170, 262, 0.4),
    paint(loft(OCTAGON, ...HUMAN_CANOPY), GLASS),
    ...skin(RECTANGLE, HUMAN_KEEL, keel, 2),
    // gun under the nose
    paint(loft(OCTAGON, { z: -120, w: 9, h: 9, y: -52 }, { z: -300, w: 6, h: 6, y: -52 }), GUNMETAL),
    ...nacelle(nacelles[0], 0),
    ...nacelle(nacelles[1], 1).map(mirror),
    ...pair(paint(loft(OCTAGON, NACELLE_CAP, NACELLE_END, 'back'), GUNMETAL)),
    ...strut(0),
    ...(left ? strut(1).map(mirror) : []),
    // patches: on the flanks behind the canopy, on the shoulders over the drives, on the left nacelle
    ...patched(OCTAGON, HUMAN_BODY, { station: 1, side: 4, u: 0.2, v: 0.45, long: 46, high: 22, turn: 0.12, color: surplus[1] }),
    ...patched(OCTAGON, HUMAN_BODY, { station: 1, side: 6, u: 0.34, v: 0.5, long: 60, high: 20, turn: -0.09, color: surplus[2] }),
    ...patched(OCTAGON, HUMAN_BODY, { station: 1, side: 7, u: 0.62, v: 0.4, long: 34, high: 30, turn: 0.2, color: surplus[0] }),
    ...patched(OCTAGON, HUMAN_NACELLE, { station: 0, side: 4, u: 0.24, v: 0.5, long: 30, high: 14, turn: 0.16, color: surplus[2] }).map(mirror),
    ...bells,
    paint(loft(RECTANGLE, { z: 262, w: 40, h: 28, y: -2 }, { z: 200, w: 44, h: 32, y: 0 }), GUNMETAL),
    ...RIBS.map((y) => paint(loft(RECTANGLE, { z: 266, w: 46, h: 2.5, y }, { z: 214, w: 46, h: 2.5, y }), STEEL)),
    // the frame the fuselage ends in, its plates' edge
    paint(hoop(OCTAGON, HUMAN_BODY, 238, 3, 1.5), GUNMETAL),
    ...plumbing(hurt),
    antenna(new THREE.Vector3(-22, 56, 176), hurt === 1),
    ...Object.values(thrusterQuads(THRUSTER_LAYOUTS.human, GUNMETAL, dark, STEEL)).flat(),
  ];
}

/** The bulkhead over the drive block and the vents on it. */
const bulkhead = (color: number, vent: (part: THREE.BufferGeometry) => THREE.BufferGeometry): THREE.BufferGeometry[] => [
  paint(loft(RECTANGLE, { z: 244, w: 56, h: 6, y: 48 }, { z: 214, w: 50, h: 6, y: 46 }), color),
  ...VENTS.map((x) => vent(loft(RECTANGLE, { z: 246, w: 6, h: 2, x, y: 54 }, { z: 218, w: 6, h: 2, x, y: 52 }))),
];

/** The human interceptor's paint, and the paints of the depots its plates were taken from: its left nacelle comes off a rusty wreck. */
const FIGHTER: Livery = { hull: OLIVE, dark: OLIVE_DARK, nacelles: [STEEL, RUST_BROWN], keel: STEEL, surplus: [0x6f5a3e, 0x7b8087, 0x7a3f2c, 0x39424c, 0x8a8a6a], seed: 4100 };
/** The nose's stations of the interceptor's make. */
const HUMAN_NOSE = HUMAN_BODY.slice(0, 2);

/** The position lights at the fins' tops. */
const finLights = () => pair(loft(RECTANGLE, { z: 229, w: 2, h: 2.5, x: 250, y: 75 }, { z: 223, w: 2, h: 2.5, x: 250, y: 75 }));

/** The human interceptor, after the original: about 27 m across its fins and 30 m long; an old fighter, patched where it had to be. */
export function humanInterceptor(original: THREE.Object3D): THREE.Object3D {
  const parts = (hurt: number) => [
    ...fighter(FIGHTER, HUMAN_NOSE, hurt),
    paint(loft(RECTANGLE, ...HUMAN_SPINE), OLIVE_DARK),
    // tournament stripes around the fins' tops, 80 cm tall
    ...pair(paint(band(HUMAN_FIN, 66, 140, 14), STRIPE)),
    ...bulkhead(OLIVE_DARK, (vent) => paint(vent, GUNMETAL)),
  ];
  // the tall fins: slabs leaning out, the leading edge swept back, ribbed; their rudders behind them, the left one's middle torn off until the plating's first step
  const fins = (hurt: number) => [
    ...pair(paint(loft(RECTANGLE, HUMAN_FIN[1], HUMAN_FIN[0]), OLIVE)),
    ...rudders(HUMAN_FIN[1], [OLIVE, FIGHTER.surplus[0], OLIVE_DARK], [], hurt),
    ...rudders(HUMAN_FIN[1], [FIGHTER.surplus[2], hurt === 1 ? OLIVE : FIGHTER.surplus[1], OLIVE], hurt === 1 ? [1] : [], hurt).map(mirror),
  ];
  const lights: THREE.BufferGeometry[] = [
    // position lights at the fins' tops and on the stern
    ...finLights(),
    ...pair(loft(RECTANGLE, { z: 264, w: 4, h: 4, x: 30, y: 30 }, { z: 256, w: 4, h: 4, x: 30, y: 30 })),
  ];
  const trim = humanStripes();
  // the radiators: the drive block's cooling ribs, hottest at the back where the coolant comes
  // from the drives, and the vents on the bulkhead over them
  const radiators = [
    ...RIBS.map((y) => radiator(RECTANGLE, { z: 266, w: 46, h: 2.5, y }, { z: 214, w: 46, h: 2.5, y }, (p) => 0.55 + 0.45 * THREE.MathUtils.smoothstep(p.z, 214, 266))),
    ...VENTS.map((x) => radiator(RECTANGLE, { z: 246, w: 6, h: 2, x, y: 54 }, { z: 218, w: 6, h: 2, x, y: 52 }, () => 0.8)),
  ];
  const coats: Coat[] = [
    { parts, wear: DEPOT, seed: 41, fresh: FRESH_PAINT },
    { parts: fins, wear: DEPOT_FINS, seed: 42, fresh: FRESH_FINS },
  ];
  const root = hull(original, 'humanHull', coats, HUMAN_NOZZLES, trim, radiators, { parts: lights, color: TAIL_LIGHT });
  root.add(humanBoltOns(), ...marks(THRUSTER_LAYOUTS.human, driveBells([0, 0, 0], 0)));
  return root;
}

/** The human interceptor's bolt-ons (see boltOns): radiator fins standing on its nacelles, a rack of tubes on each strut's plate; the Magpie's too. */
const humanBoltOns = () => boltOns(radiatorFins({ x: HUMAN_NACELLE[1].x!, y: HUMAN_NACELLE[1].y! + HUMAN_NACELLE[1].h, z: HUMAN_NACELLE[1].z }, false), tubeRack({ x: 146, y: 32, z: 10, length: 110 }, 20));

/** The human interceptor's drive nacelle (the right one), from the nose back; the Sovereign's is slimmer. */
const HUMAN_NACELLE: End[] = [{ z: 60, w: 22, h: 20, x: 75, y: 4 }, { z: 250, w: 30, h: 26, x: 87, y: 2 }];
/** A bell's glowing shell (see view/flame) a hair off its surface: `grow` larger than the loft through `ends` (negative: inside it). */
const shell = (ends: End[], grow: number): BellRing[] => ends.map((end) => ({ z: end.z, w: end.w + grow, h: end.h + grow }));
/** How far a bell's glowing shells stand off its plates (units, 2 cm). */
const SHELL_GAP = 0.4;
/** The thickness of the human interceptor's bells' walls (units), as driveBells builds them. */
const BELL_WALL = 2.5;
/**
 * Where the jets of the human interceptor's drives start (see view/flame): the bells' mouths,
 * inside their rims, and their bells' shells inside the liner and over the outside; the
 * Sovereign's and the Magpie's too.
 */
const HUMAN_NOZZLES: Nozzle[] = [1, -1].map((side) => ({ x: side * DRIVE_BELL[2].x!, y: DRIVE_BELL[2].y!, z: DRIVE_BELL[2].z, r: 24, bell: [shell(DRIVE_BELL, -BELL_WALL - SHELL_GAP), shell(DRIVE_BELL, SHELL_GAP)] }));

/** The human interceptor's canopy and the spine behind it, along the top of its fuselage (the scrap hull's too). */
const HUMAN_CANOPY: [End, End] = [{ z: -40, w: 30, h: 14, y: 42 }, { z: -170, w: 18, h: 6, y: 34 }];
const HUMAN_SPINE: [End, End] = [{ z: 230, w: 12, h: 10, y: 62 }, { z: -40, w: 8, h: 4, y: 50 }];
/** The fuselage's top the racing stripes are laid on (see racingStripes): the body, then the canopy and the spine `top` puts on it. */
const fuselage = (body: End[], top: THREE.BufferGeometry[]) => [...body.slice(1).map((end, i) => loft(OCTAGON, end, body[i])), ...top];

/** The human interceptor's racing stripes: from the nose to the canopy, then along the spine to the bulkhead. */
const humanStripes = () => racingStripes(fuselage(HUMAN_BODY, [loft(RECTANGLE, ...HUMAN_SPINE)]), HUMAN_BODY[0].z + 20, HUMAN_BODY[2].z, HUMAN_CANOPY);

/**
 * Lot 7731 as the yard sold it (the campaign's ship, see campaign/campaign): the depot's paint
 * worn almost to the metal, rust everywhere, the yard's stencils on it, and lacking what the
 * yard took: no gun under the nose, no tournament stripes, and on its left flank neither strut
 * nor fin, the bare frame where its panels were.
 */
const SCRAP: Wear = { rust: 1, chips: 1, grime: 1, scratches: 1, seams: 1, dents: 1, blotches: 1, stencils: ['LOT 7731', 'AS IS', 'SCRAP', '7731', 'NO WARRANTY'], roughness: 0.8, metalness: 0.15, flakes: true };

/** Lot 7731's paint: the same olive gone dark, plates of whatever the yard had. */
const LOT: Livery = { ...FIGHTER, hull: OLIVE_DARK, nacelles: [STEEL, RUST_BROWN], seed: 7700 };

export function scrapInterceptor(original: THREE.Object3D): THREE.Object3D {
  const parts = (hurt: number) => [
    // only the right flank keeps its strut and plate; the left one shows the bare frame
    ...fighter(LOT, HUMAN_NOSE, hurt, { gone: 10, sprung: 9, odd: 16 }, false),
    paint(loft(RECTANGLE, ...HUMAN_SPINE), STEEL),
    pair(paint(loft(RECTANGLE, { z: 140, w: 4, h: 4, x: 120, y: 10 }, { z: 14, w: 4, h: 4, x: 190, y: 14 }), GUNMETAL))[1],
  ];
  const fins = (hurt: number) => [paint(loft(RECTANGLE, HUMAN_FIN[1], HUMAN_FIN[0]), OLIVE), ...rudders(HUMAN_FIN[1], [OLIVE_DARK, STEEL, OLIVE], hurt > HURT[2] ? [2] : [], hurt)];
  const lights = [...pair(loft(RECTANGLE, { z: 264, w: 4, h: 4, x: 30, y: 30 }, { z: 256, w: 4, h: 4, x: 30, y: 30 }))];
  const trim = magpieStripes();
  const radiators = RIBS.map((y) => radiator(RECTANGLE, { z: 266, w: 46, h: 2.5, y }, { z: 214, w: 46, h: 2.5, y }, (p) => 0.55 + 0.45 * THREE.MathUtils.smoothstep(p.z, 214, 266)));
  const coats: Coat[] = [
    { parts, wear: SCRAP, seed: 7731, look: { clearcoat: WORN_LACQUER } },
    { parts: fins, wear: { ...SCRAP, relief: 'ribs' }, seed: 7732, look: { clearcoat: WORN_LACQUER } },
  ];
  const root = hull(original, 'humanHull', coats, HUMAN_NOZZLES, trim, radiators, { parts: lights, color: TAIL_LIGHT });
  // the scrap hull's own paint and parts in a group of their own, which the Magpie's livery replaces
  const scrap = new THREE.Group();
  scrap.name = 'scrap';
  for (const mesh of root.children.filter((child) => child.name === 'humanHull')) scrap.attach(mesh);
  root.add(scrap);
  root.add(welds(THRUSTER_LAYOUTS.human));
  root.add(oldLivery());
  root.add(flankPanels());
  root.add(colaFin());
  root.add(magpieHull());
  root.add(humanBoltOns(), ...marks(THRUSTER_LAYOUTS.human, driveBells([0, 0, 0], 0)));
  return root;
}

/** What a dead interceptor in the Boneyard's racks has lost besides its canopy's glass: a panel of its fuselage, its left flank's strut, plate and fin's skin, or most of its fuselage's skin, a bell and its right fin (see deadInterceptor). */
export type Stripped = 'whole' | 'flank' | 'gutted';

/**
 * The stations along the human interceptor's fuselage (units, from the nose back) between which
 * its skin is lofted panel by panel, so a dead hull can lose panels one by one.
 */
const PANELS = [-290, -170, -100, -30, 60, 150, 240];
/**
 * What a dead hull's panels are (by PANELS, from the nose back): its faded olive, a panel
 * repainted in the red-brown primer of a repair never finished, bare steel where the paint
 * flaked off whole, or gone, its frame bared (see deadInterceptor).
 */
type Panel = 'olive' | 'primer' | 'bare' | 'open';
const DEAD_PANELS: Record<Stripped, Panel[]> = {
  whole: ['olive', 'olive', 'primer', 'olive', 'open', 'olive'],
  flank: ['olive', 'bare', 'olive', 'open', 'olive', 'primer'],
  gutted: ['primer', 'olive', 'open', 'open', 'bare', 'open'],
};

/**
 * A fuselage's panel taken off, from `z0` to `z1`: its frame bared, a hoop at either end and
 * longerons along four of its corners, round the dark core of what it carried (tanks, ducts,
 * cable looms), all in gunmetal and soot.
 */
function openPanel(z0: number, z1: number): THREE.BufferGeometry[] {
  const [a, b] = [at(HUMAN_BODY, z0), at(HUMAN_BODY, z1)];
  const shrink = (end: End, k: number): End => ({ ...end, w: end.w * k, h: end.h * k });
  const parts = [sooty(loft(OCTAGON, shrink(a, 0.62), shrink(b, 0.62)))];
  for (const end of [a, b]) parts.push(paint(loft(OCTAGON, { ...end, z: end.z - 3 }, { ...end, z: end.z + 3 }, 'both'), GUNMETAL));
  for (const [cx, cy] of [OCTAGON[1], OCTAGON[3], OCTAGON[5], OCTAGON[7]]) {
    const point = (end: End) => ({ z: end.z, w: 2, h: 2, x: (end.x ?? 0) + cx * end.w * 0.96, y: (end.y ?? 0) + cy * end.h * 0.96 });
    parts.push(paint(loft(RECTANGLE, point(a), point(b)), GUNMETAL));
  }
  // a cable loom hanging out of it, cut
  const loose = at(HUMAN_BODY, (z0 + z1) / 2);
  parts.push(paint(loft(OCTAGON, { z: loose.z, w: 2.5, h: 2.5, x: 10, y: (loose.y ?? 0) - loose.h * 0.4 }, { z: loose.z + 30, w: 2, h: 2, x: 22, y: (loose.y ?? 0) - loose.h - 20 }), RUST_BROWN, 0));
  return parts;
}

/**
 * The canopy's frame with its glass gone: its bows across the cockpit at either end and in the
 * middle, the rails along its sills and its spine, all of it the canopy's shape; the seat's back
 * and headrest showing inside it, in dark padding.
 */
function canopyFrame(): THREE.BufferGeometry[] {
  const [front, back] = [HUMAN_CANOPY[1], HUMAN_CANOPY[0]];
  const along = [front, back];
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [front.z + 4, (front.z + back.z) / 2, back.z - 4]) {
    const end = at(along, z);
    // a bow: the canopy's upper half of its octagon as a thin hoop
    const over = OCTAGON.filter(([, y]) => y >= -0.6);
    const upper = [...over.slice(1), over[0]];
    for (let i = 0; i + 1 < upper.length; i++) {
      const [p, q] = [upper[i], upper[i + 1]];
      const corner = ([cx, cy]: [number, number], dz: number) => ({ z: end.z + dz, w: 1.4, h: 1.4, x: cx * end.w, y: (end.y ?? 0) + cy * end.h });
      const [from, to] = [corner(p, 0), corner(q, 0)];
      parts.push(paint(loft(RECTANGLE, { ...from, z: from.z - 1.5 }, { ...to, z: to.z + 1.5 }), GUNMETAL));
    }
  }
  // the sills' rails and the frame's spine
  for (const [cx, cy] of [[-1, -0.6], [1, -0.6], [0, 1]] as const) {
    const point = (end: End) => ({ z: end.z, w: 1.4, h: 1.4, x: cx * end.w, y: (end.y ?? 0) + cy * end.h });
    parts.push(paint(loft(RECTANGLE, point(back), point(front)), GUNMETAL));
  }
  // the seat inside, its back leaning, its headrest, the stick's column before it
  parts.push(paint(loft(RECTANGLE, { z: -55, w: 8, h: 12, y: 36 }, { z: -62, w: 7, h: 11, y: 30 }), SEAT), paint(loft(RECTANGLE, { z: -56, w: 5, h: 4, y: 52 }, { z: -62, w: 5, h: 4, y: 50 }), SEAT), paint(loft(RECTANGLE, { z: -110, w: 1.2, h: 6, y: 34 }, { z: -112, w: 1.2, h: 6, y: 34 }), GUNMETAL));
  return parts;
}

/**
 * A fin stripped of its skin: its spars along the leading and trailing edges, its root and tip,
 * the ribs between them, as the hull's frame holds it (see HUMAN_FIN, the right one).
 */
function finFrame(): THREE.BufferGeometry[] {
  const [lead, trail] = [HUMAN_FIN[0], HUMAN_FIN[1]];
  const corner = (end: End, side: number): End => ({ z: end.z, w: 3, h: 3, x: end.x, y: (end.y ?? 0) + side * end.h });
  const parts = [paint(loft(RECTANGLE, corner(trail, 1), corner(lead, 1)), GUNMETAL), paint(loft(RECTANGLE, corner(trail, -1), corner(lead, -1)), GUNMETAL)];
  for (let k = 0; k <= 4; k++) {
    const end = at([lead, trail], lead.z + ((trail.z - lead.z) * k) / 4);
    parts.push(paint(loft(RECTANGLE, { ...corner(end, -1), z: end.z - 2 }, { ...corner(end, 1), z: end.z + 2 }), k % 2 ? RUST_BROWN : GUNMETAL));
  }
  return parts;
}

/**
 * A dead human interceptor as it lies in the Boneyard's racks (see world/boneyard): the hull as
 * it is built in code (nose towards -z, the hull's own units), plainer, its paint the rack's in
 * the parts' colors: the fuselage's panels in faded olive, primer, bare steel or taken off to
 * the frame (DEAD_PANELS), the canopy's glass long gone to another hull with only its frame and
 * the seat left, the spine and belly, both nacelles with their caps, the drive block and its
 * ribs, the bells open, heat-tinted and banded (the maneuvering thrusters left out: too small to see
 * from the aisle, and many triangles in every rack), the struts and plates
 * of its flanks, the twin fins with their faded tournament stripes; what `stripped` takes, gone
 * or bared. One geometry of positions, normals and colors.
 */
export function deadInterceptor(stripped: Stripped): THREE.BufferGeometry {
  const strut = paint(loft(BLADE, ...STRUT), DEAD_OLIVE_DARK);
  const plate = paint(loft(RECTANGLE, STRUT_PLATE[1], STRUT_PLATE[0]), DEAD_OLIVE);
  const fin = paint(loft(RECTANGLE, HUMAN_FIN[1], HUMAN_FIN[0]), DEAD_OLIVE);
  const stripe = paint(band(HUMAN_FIN, 66, 140, 14), DEAD_STRIPE);
  const panels = DEAD_PANELS[stripped].flatMap((kind, k): THREE.BufferGeometry[] => {
    const [z0, z1] = [PANELS[k], PANELS[k + 1]];
    if (kind === 'open') return openPanel(z0, z1);
    return [paint(loft(OCTAGON, at(HUMAN_BODY, z1), at(HUMAN_BODY, z0)), kind === 'olive' ? DEAD_OLIVE : kind === 'primer' ? PRIMER : STEEL, kind === 'bare' ? 1 : 0.6)];
  });
  const bells = driveBells([GUNMETAL, HEAT_TINT, HEAT_BLUE], STEEL);
  const parts = [
    ...panels,
    paint(loft(RECTANGLE, ...HUMAN_SPINE), STEEL),
    paint(loft(RECTANGLE, { z: 160, w: 34, h: 12, y: -50 }, { z: -150, w: 22, h: 8, y: -40 }), STEEL),
    ...pair(paint(loft(OCTAGON, HUMAN_NACELLE[1], HUMAN_NACELLE[0]), STEEL)),
    ...pair(paint(loft(OCTAGON, NACELLE_CAP, NACELLE_END, 'back'), GUNMETAL)),
    // the gutted hull has lost its left bell (driveBells' parts alternate, right and left)
    ...(stripped === 'gutted' ? bells.filter((_, k) => k % 2 === 0) : bells),
    paint(loft(RECTANGLE, { z: 262, w: 40, h: 28, y: -2 }, { z: 200, w: 44, h: 32, y: 0 }), GUNMETAL),
    ...RIBS.map((y) => paint(loft(RECTANGLE, { z: 266, w: 46, h: 2.5, y }, { z: 214, w: 46, h: 2.5, y }), STEEL)),
    paint(loft(RECTANGLE, { z: 244, w: 56, h: 6, y: 48 }, { z: 214, w: 50, h: 6, y: 46 }), DEAD_OLIVE_DARK),
    // the right flank always, its fin unless the gutted hull lost it; the left one's mirror, or its bared frame
    strut,
    plate,
    ...mounts(DEAD_OLIVE_DARK),
    ...(stripped === 'gutted' ? finFrame() : [fin, stripe]),
    ...(stripped === 'flank' ? finFrame().map(mirror) : [mirror(strut), mirror(plate), ...mounts(DEAD_OLIVE_DARK).map(mirror), mirror(fin), mirror(stripe)]),
  ];
  // the yard has hundreds of them: what is smaller than 30 cm is left out (see ship/detail)
  // but for the canopy's bars, thin as they are: the frame is what is left of the cockpit
  return toCreasedNormals(mergeGeometries([...coarsened(parts, 1), ...canopyFrame()]), CREASE);
}
/** A dead hull's olive, faded by decades in the sun: lighter and greyer than a flying hull's, its struts darker; the red-brown primer of a repair never finished; the tournament's orange of its fins faded to a dull ochre; its seat's dark padding. */
const DEAD_OLIVE = 0x7a8460;
const DEAD_OLIVE_DARK = 0x4f5a3c;
const PRIMER = 0x7a3a2a;
const DEAD_STRIPE = 0xa8742e;
const SEAT = 0x2a2420;

/**
 * Shows the campaign's hull in its last stage, the Magpie (see Perks.magpie), or as far as it is
 * fitted before it: the Magpie's hull in place of the scrap hull's paint and parts and of the
 * panels welded over its flank.
 */
export function showMagpie(root: THREE.Object3D, magpie: boolean) {
  const scrap = root.getObjectByName('scrap');
  const bird = root.getObjectByName('magpie');
  if (!scrap || !bird) return;
  scrap.visible = !magpie;
  bird.visible = magpie;
  const panels = root.getObjectByName('panels');
  if (panels && magpie) panels.visible = false;
  const fin = root.getObjectByName('colaFin');
  if (fin && magpie) fin.visible = false;
}

/** The Magpie's paint, hand-brushed: matte black and chalk white as the bird is colored, the flip paint's dark teal under its shimmer, the reactor vents' straw and blue. */
const MAGPIE_BLACK = 0x1c1d20;
const CHALK = 0xe6e1d4;
const FLIP = 0x163f48;
const STRAW = 0xc8ae62;
/** Pim's brushwork: a matte coat over the scrap hull's metal, every stroke showing, chipped and scratched where it was flown. */
const BRUSHED: Wear = { rust: 0.1, chips: 0.35, grime: 0.35, scratches: 0.5, seams: 0.6, stencils: ['S2', 'NO STEP', 'MAGPIE'], roughness: 0.86, metalness: 0.12, flakes: true, brushed: 1 };
/** The flip paint: a thin, glossy film of salvaged paint, shifting from blue to green with the angle (iridescence). */
const FLIPPED: Wear = { rust: 0, chips: 0.25, grime: 0.15, scratches: 0.3, seams: 0.2, stencils: [], roughness: 0.3, metalness: 0.6, relief: 'flush' };
/** The scout's long nose, rebuilt by Pim in front of the interceptor's (from the interceptor's nose forward). */
const MAGPIE_NOSE: End[] = [HUMAN_BODY[1], { z: -290, w: 24, h: 20, y: -4 }, { z: -420, w: 6, h: 5, y: -8 }];
/** The sleeper pod's hump behind the canopy, from the canopy back. */
const POD: [End, End] = [{ z: 150, w: 16, h: 8, y: 56 }, { z: -30, w: 24, h: 16, y: 50 }];
/** The short spine behind the pod. */
const MAGPIE_SPINE: [End, End] = [{ z: 230, w: 12, h: 10, y: 62 }, { z: 140, w: 10, h: 6, y: 58 }];
/**
 * The racing stripes of Lot 7731, laid on the Magpie's top (the only stage that flies in the Games,
 * see MAGPIE_LOOKS): from the scout's long nose to the canopy, then over the pod and the spine, under the
 * sensor mast, to the bulkhead; laid by Pim's hand, wandering up to MAGPIE_WOBBLE (units, 10 cm)
 * off their line.
 */
const MAGPIE_WOBBLE = 2;
const magpieStripes = () =>
  racingStripes(fuselage([MAGPIE_NOSE[2], MAGPIE_NOSE[1], HUMAN_BODY[1], HUMAN_BODY[2]], [loft(OCTAGON, ...POD), loft(RECTANGLE, ...MAGPIE_SPINE)]), MAGPIE_NOSE[2].z + 20, HUMAN_BODY[2].z, HUMAN_CANOPY, MAGPIE_WOBBLE);
/** Where the sensor mast stands on the pod (units along the ship), how tall it reaches over the pod's top (units). */
const MAST_Z = 60;
const MAST_TOP = 130;

/**
 * The Magpie (the campaign's hull from chapter 13 on, and the tournament's ship once the campaign
 * is done): the interceptor's proportions with the scout's long nose, the sleeper pod's hump
 * behind the canopy and the sensor mast on it, both struts and fins, the gun, two drive bells;
 * brushed in matte black with chalk white where the bird is white (the belly, the struts), a
 * film of flip paint along the fins' tops and the plates' leading edges, the reactor vents on
 * the bulkhead tinted straw and blue, a neon magpie in sun orange on each fin's outer face, the
 * Loose's knot small on each flank of the pod. The old livery and the welds stay where they are
 * (see oldLivery, welds). One group named `magpie`, hidden until the hull is the Magpie.
 */
/** The Magpie's paint: black, its struts and belly chalk white, a few plates of the scout's off-white and bare steel among them. */
const BIRD: Livery = { hull: MAGPIE_BLACK, dark: CHALK, nacelles: [MAGPIE_BLACK, MAGPIE_BLACK], keel: CHALK, surplus: [MAGPIE_BLACK, 0x55585e, CHALK, 0x2a3a40], seed: 7750 };

function magpieHull(): THREE.Group {
  const parts: THREE.BufferGeometry[] = [
    // the belly and both struts in chalk white, as the bird's belly and shoulders, the rest black
    ...fighter(BIRD, [MAGPIE_NOSE[2], MAGPIE_NOSE[1], MAGPIE_NOSE[0]], 0, { gone: 1, sprung: 0, odd: 5 }),
    // the pod's hump, and the spine behind it
    paint(loft(OCTAGON, POD[0], POD[1]), MAGPIE_BLACK),
    paint(loft(RECTANGLE, ...MAGPIE_SPINE), MAGPIE_BLACK),
    // the sensor mast: a post on the pod, a crossbar, the sensor's pod on top
    paint(loft(RECTANGLE, { z: MAST_Z + 6, w: 2.5, h: (MAST_TOP - 60) / 2, y: (MAST_TOP + 60) / 2 }, { z: MAST_Z - 6, w: 2, h: (MAST_TOP - 60) / 2, y: (MAST_TOP + 60) / 2 }), GUNMETAL),
    paint(loft(RECTANGLE, { z: MAST_Z + 2, w: 18, h: 1.5, y: MAST_TOP - 18 }, { z: MAST_Z - 2, w: 18, h: 1.5, y: MAST_TOP - 18 }), GUNMETAL),
    paint(loft(OCTAGON, { z: MAST_Z + 18, w: 5, h: 5, y: MAST_TOP }, { z: MAST_Z - 30, w: 3, h: 3, y: MAST_TOP }), CHALK),
    // the bulkhead over the drive block, its vents tinted straw to blue by the overdrive's dumps
    ...bulkhead(MAGPIE_BLACK, (vent) => paintAlong(vent, 218, STRAW, 246, HEAT_BLUE)),
  ];
  const fins = [...pair(paint(loft(RECTANGLE, HUMAN_FIN[1], HUMAN_FIN[0]), MAGPIE_BLACK)), ...rudders(HUMAN_FIN[1], [MAGPIE_BLACK, CHALK, MAGPIE_BLACK], [], 0), ...rudders(HUMAN_FIN[1], [CHALK, MAGPIE_BLACK, MAGPIE_BLACK], [], 0).map(mirror)];
  // the flip paint: along the fins' tops, and over the plates' leading edges
  const flip = [
    ...pair(paint(band(HUMAN_FIN, -62, 226, 12), FLIP)),
    ...pair(paint(loft(RECTANGLE, { ...STRUT_PLATE[0], z: STRUT_PLATE[0].z + 7, h: 9.5 + SKIN }, { ...STRUT_PLATE[0], z: STRUT_PLATE[0].z - SKIN, h: 9 + SKIN }), FLIP)),
  ];
  const lights = [
    ...finLights(),
    ...pair(loft(RECTANGLE, { z: 264, w: 4, h: 4, x: 30, y: 30 }, { z: 256, w: 4, h: 4, x: 30, y: 30 })),
  ];
  const bird = new THREE.Group().add(
    coat({ parts, wear: BRUSHED, seed: 7740, look: { clearcoat: WORN_LACQUER } }),
    coat({ parts: fins, wear: { ...BRUSHED, relief: 'ribs', stencils: ['NO STEP'] }, seed: 7741, look: { clearcoat: WORN_LACQUER } }),
    coat({ parts: flip, wear: FLIPPED, seed: 7742, look: { iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 650, envMapIntensity: 1.8 } }),
    new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({ color: TAIL_LIGHT, toneMapped: false })),
    magpieNeon(),
    looseKnot(),
  );
  bird.name = 'magpie';
  bird.visible = false;
  return bird;
}

/** The neon magpie on each fin's outer face: where it hangs (units: its middle along the ship and over the ship's middle, its length and height) and how bright its tube burns. */
const NEON_BIRD = { z: 148, y: 18, x: 269.5, length: 82, height: 52 };
const NEON_ORANGE = new THREE.Color(1, 0.62, 0.18).multiplyScalar(2.2);

/**
 * A canvas `width` by `height` drawn by `draw`, as a texture, or an empty one where nothing can be
 * drawn (the unit tests).
 */
function drawn(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const g = element.getContext('2d');
  if (!g) return new THREE.Texture();
  draw(g);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The magpie Pim bent from a neon tube, in sun orange: one line round its head and body, the beak
 * forward, the long tail back, a line along the wing and the legs; the tube's white core in its
 * own glow. Drawn with its head towards the nose on both fins (the left one is the right's mirror).
 */
function magpieNeon(): THREE.Mesh {
  const map = drawn(256, 160, (g) => {
    const tube = (width: number, color: string, blur: number) => {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.shadowColor = '#ff9d00';
      g.shadowBlur = blur;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      // the tail, long and narrow, out to the left; the back up to the head on the right
      g.moveTo(14, 112);
      g.lineTo(96, 86);
      g.quadraticCurveTo(140, 50, 186, 52);
      // the head, the beak forward, the throat and breast down to the belly
      g.quadraticCurveTo(204, 34, 222, 48);
      g.lineTo(246, 54);
      g.lineTo(220, 62);
      g.quadraticCurveTo(206, 100, 160, 104);
      g.lineTo(22, 120);
      g.stroke();
      // the wing along the back, its tip towards the tail
      g.beginPath();
      g.moveTo(178, 66);
      g.quadraticCurveTo(140, 70, 104, 92);
      g.stroke();
      // the legs
      g.beginPath();
      g.moveTo(166, 104);
      g.lineTo(158, 138);
      g.moveTo(178, 100);
      g.lineTo(176, 138);
      g.stroke();
    };
    tube(9, 'rgba(255, 140, 20, 0.9)', 18);
    tube(3.5, '#fff1d8', 6);
  });
  const { z, y, x, length, height } = NEON_BIRD;
  // the plane faces +x with its left edge (the tail) to the stern
  const plane = rotateY(new THREE.PlaneGeometry(length, height).toNonIndexed(), Math.PI / 2).translate(x, y, z);
  const sign = new THREE.Mesh(
    mergeGeometries([plane, mirror(plane)]),
    new THREE.MeshBasicMaterial({ map, color: NEON_ORANGE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  sign.name = 'magpieNeon';
  return sign;
}

/** The Loose's knot on each flank of the pod: where it sits (units, along the ship and over its middle) and its size. */
const KNOT = { z: 30, y: 52, size: 16 };

/** The Loose's sigil, a knot of three loops (a trefoil) in chalk white, small, on both flanks of the pod behind the canopy; paint, like the old livery. */
function looseKnot(): THREE.Mesh {
  const map = drawn(128, 128, (g) => {
    g.strokeStyle = '#ece6d6';
    g.lineWidth = 9;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    // a trefoil: (sin t + 2 sin 2t, cos t − 2 cos 2t)
    for (let k = 0; k <= 120; k++) {
      const a = (k / 120) * Math.PI * 2;
      const px = 64 + 17 * (sin(a) + 2 * sin(2 * a));
      const py = 64 - 17 * (cos(a) - 2 * cos(2 * a)) - 8;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  });
  const { z, y, size } = KNOT;
  const flank = at([POD[1], POD[0]], z).w + SKIN;
  const plane = rotateY(new THREE.PlaneGeometry(size, size).toNonIndexed(), Math.PI / 2).translate(flank, y, z);
  const knot = new THREE.Mesh(mergeGeometries([plane, mirror(plane)]), decalPaint(map, -1));
  knot.userData.decal = true;
  return knot;
}

/**
 * The armor panels welded over the bare left flank (see Perks.bareFlank): the right flank's strut
 * and plate mirrored onto the left, in an olive of another depot and a band of fresh weld round
 * the plate; one mesh named `panels`, hidden until they are fitted.
 */
const PANELLED: Wear = { rust: 0.3, chips: 0.5, grime: 0.6, scratches: 0.6, seams: 0.8, stencils: ['NAVY SURPLUS', 'PHOBOS'], roughness: 0.75, metalness: 0.3, relief: 'flush', dents: 0.3 };

function flankPanels(): THREE.Mesh {
  const parts = [
    pair(paint(loft(BLADE, ...STRUT), OLIVE))[1],
    pair(paint(loft(RECTANGLE, STRUT_PLATE[1], STRUT_PLATE[0]), OLIVE_DARK))[1],
    pair(paint(loft(RECTANGLE, { ...STRUT_PLATE[1], z: 175, h: 13 }, { ...STRUT_PLATE[1], z: 167, h: 13 }), HEAT_TINT))[1],
    ...mounts(OLIVE_DARK).map(mirror),
  ];
  const mesh = coat({ parts, wear: PANELLED, seed: 7736, look: { clearcoat: WORN_LACQUER } });
  mesh.name = 'panels';
  mesh.visible = false;
  return mesh;
}

/**
 * The left fin Colateral Cola's mechanics weld on at Sponsor Night (see Perks.fins): the right fin
 * mirrored, new from a sponsor's stores in the brand's red with its logo in white on both sides,
 * hardly worn yet; one mesh named `colaFin`, hidden while the hull has one fin.
 */
const COLA_FIN: Wear = { rust: 0, chips: 0.15, grime: 0.2, scratches: 0.25, seams: 0.5, stencils: ['TASTE THE WIN'], roughness: 0.45, metalness: 0.2, relief: 'ribs' };

/** Where the logo lies on the fin: its aft end along z, its middle's height and how high it is (units). */
const COLA_LOGO = { aft: 216, y: 18, height: 42 } as const;

function colaFin(): THREE.Mesh {
  const mesh = coat({ parts: [pair(paint(loft(RECTANGLE, HUMAN_FIN[1], HUMAN_FIN[0]), COLA_RED))[1]], wear: COLA_FIN, seed: 7737 });
  mesh.name = 'colaFin';
  mesh.visible = false;
  // the logo on the fin's outside and inside, read along the ship, in the fin's plane (at COLA_LOGO)
  const { material, aspect } = logoPaint('cola', stencilColors('#f4f2ec'), { metalness: 0.2, roughness: 0.45, envMap: shine(), envMapIntensity: SHEEN });
  const { aft, y, height } = COLA_LOGO;
  const span = { fore: aft - height * aspect, aft, bottom: y - height / 2, top: y + height / 2 };
  const logo = new THREE.Mesh(flankPaint(HUMAN_FIN, span, [[-1, 1], [-1, -1]]), material);
  logo.userData.decal = true;
  mesh.add(logo);
  return mesh;
}

/**
 * What lies under the depot's grey once Pim has ground it off (see Perks.stripped): the scout's
 * old livery on both flanks, the five stars of the united Earth's emblem, the mother ship's
 * registry and the scout's own, PAAA 01 and S2, between livery stripes (see view/lettering), weathered as paint
 * five centuries old is. Paint, like the Sovereign's number; one mesh named `livery`, hidden
 * until the paint comes off.
 */
export const SCOUT_LIVERY = { name: 'PAAA 01', registry: 'S2', fore: -150, aft: 90, y: 2, height: 30 };

function oldLivery(): THREE.Group {
  const { fore, aft, y, height } = SCOUT_LIVERY;
  const span = { fore, aft, bottom: y - height / 2, top: y + height / 2 };
  const paint = (map: THREE.Texture, lift: number) => new THREE.Mesh(flankPaint(HUMAN_BODY, span), decalPaint(map, lift));
  const livery = new THREE.Group().add(paint(liveryBand(7735), -1), paint(letteringTexture({ emblem: true, name: SCOUT_LIVERY.name, registry: SCOUT_LIVERY.registry }, 7734), -2));
  livery.name = 'livery';
  livery.traverse((part) => (part.userData.decal = true));
  livery.visible = false;
  return livery;
}

/** The band the old livery's letters lie on: off-white over a dark blue stripe, five centuries old, chipped to the metal here and there, its edges ragged. */
function liveryBand(seed: number): THREE.Texture {
  const width = 1024;
  const height = 128;
  return drawn(width, height, (g) => {
    g.fillStyle = '#d6cfbd';
    g.fillRect(0, height * 0.08, width, height * 0.74);
    g.fillStyle = '#1a2d55';
    g.fillRect(0, height * 0.82, width, height * 0.12);
    // chips down to the metal: the paint gone in flakes, more of them towards the ends
    const r = new Randomizer(seed);
    const next = () => r.nextFloat();
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 260; k++) {
      const x = next() * width;
      const end = Math.min(x, width - x) / width;
      if (next() > 0.35 + end * 2) continue;
      g.beginPath();
      g.ellipse(x, next() * height, 2 + next() * 14, 1 + next() * 6, next() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Paint laid on a hull as a decal of `map` (see oldLivery), `lift` steps of depth off the plates it lies on, so it never fights them for a pixel. */
const decalPaint = (map: THREE.Texture, lift: number) =>
  new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.05, roughness: 0.8, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: lift, polygonOffsetUnits: lift });

/**
 * Pim's welds (see Perks.patched): around each thruster housing, near both its ends, a band of
 * other steel welded on crooked to hold the cracked housing together, its beads still tinted by
 * the heat; clear of the nozzles, which leave the housing's faces between the bands. One mesh
 * named `patches`, hidden until the hull is welded.
 */
const WELDED: Wear = { rust: 0.15, chips: 0.3, grime: 0.5, scratches: 0.8, seams: 0.6, stencils: [], roughness: 0.7, metalness: 0.5, relief: 'flush', dents: 0.4 };

function welds(layout: QuadLayout): THREE.Mesh {
  const band = (q: THREE.Vector3, z: number, half: number, grow: number, tilt: number, color: number) =>
    paint(
      loft(
        HOUSING,
        { z: z + half, w: QUAD_SIZE + grow, h: QUAD_SIZE + grow, x: q.x + tilt, y: q.y - tilt },
        { z: z - half, w: QUAD_SIZE + grow, h: QUAD_SIZE + grow, x: q.x - tilt, y: q.y + tilt },
      ),
      color,
    );
  const parts = quadsOf(layout).flatMap((q, i) =>
    [-1, 1].flatMap((end) => {
      const z = q.z + end * (QUAD_SIZE - 2.5);
      // each band set on by hand, a little askew, and no two alike
      const tilt = 0.5 + 0.3 * ((i * 2 + end + 3) % 3);
      return [band(q, z, 1.6, 2, tilt, STEEL), band(q, z + 1.8, 0.35, 2.4, tilt, HEAT_TINT), band(q, z - 1.8, 0.35, 2.4, tilt, HEAT_TINT)];
    }),
  );
  const mesh = coat({ parts, wear: WELDED, seed: 7733 });
  mesh.name = 'patches';
  mesh.visible = false;
  return mesh;
}

const IVORY = 0xd9d3c3;
const GOLD = 0xc9a227;
const GOLD_DARK = 0x7a5f14;
/** Its bells' throats, sooted gold. */
const SOOT_GOLD = 0x2a2010;
/** The palest of its gold, where it is burnished: the star and every other ray round it. */
const GOLD_PALE = 0xe0c05c;
const AMBER_GLASS = 0x3a2608;

/** The Sovereign's delta wing, from its trailing edge to its leading edge (the right one; the left one mirrors it). */
const SOVEREIGN_WING: [End, End] = [{ z: 230, w: 120, h: 9, x: 150, y: 0 }, { z: -40, w: 30, h: 6, x: 70, y: 2 }];

/** The Sovereign's cross section: the fighters' octagon with its corners rounded off, a body cast whole. */
const CAST = rounded(OCTAGON, 0.38, 4);
/** The same from farther off (see ship/detail). */
const CAST_FAR = rounded(OCTAGON, 0.38, 1);
/** The Sovereign's arrowhead, from the nose back: one faired line from its needle to its stern, drawn in at the end. */
const SOVEREIGN_BODY: End[] = faired([{ z: -380, w: 2, h: 2, y: -4 }, { z: -120, w: 40, h: 26 }, { z: 130, w: 61, h: 39, y: 3 }, { z: 250, w: 60, h: 39, y: 4 }, { z: 266, w: 52, h: 33, y: 4 }], 26);
/** The gold tip of its nose reaches back to here (units). */
const NOSE_GOLD = -318;
/** Its canopy, amber glass, from its aft end forward. */
const SOVEREIGN_CANOPY: [End, End] = [{ z: 20, w: 24, h: 12, y: 30 }, { z: -150, w: 12, h: 5, y: 22 }];
/** Its gold drive nacelle (the right one), from the nose back. */
const SOVEREIGN_NACELLE: End[] = faired([{ z: 16, w: 3, h: 3, x: 68, y: 4 }, { z: 90, w: 22, h: 19, x: 74, y: 4 }, { z: 210, w: 30, h: 26, x: 85, y: 2 }, { z: 262, w: 27, h: 23, x: 87, y: 2 }], 22);
/** Its wing tips, blades of gold (the right one), from the leading edge back. */
const SOVEREIGN_TIP: End[] = faired([{ z: 96, w: 1.5, h: 2, x: 262, y: 6 }, { z: 170, w: 9, h: 18, x: 268, y: 10 }, { z: 240, w: 10, h: 32, x: 272, y: 14 }, { z: 288, w: 2, h: 22, x: 275, y: 26 }], 20);
/** Where the star stands at its stern (see ship/regalia). */
const SOVEREIGN_STAR = { y: 4, z: 267, w: 46, h: 29 };
/** One tile of its gold's ornament (units, 4 m: four bands of scrolls 1 m high), and how many bands run along a nacelle. */
const GOLD_TILE_LONG = 80;
const NACELLE_BANDS = 7;

/** Keeps the ornament off sculpted gold: it all takes one plain, polished point of the tile, halfway between two of its stars (see view/surfaces, goldRelief). */
function burnished(parts: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  for (const part of parts) part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 2).map((_, i) => (i % 2 ? 0.75 : 0)), 2));
  return parts;
}

/** Gives a part round a body's line through `ends` texture coordinates that run along it and round it, `bands` of the gold's ornament side by side. */
function banded(parts: THREE.BufferGeometry[], ends: End[], bands: number): THREE.BufferGeometry[] {
  for (const part of parts) {
    const { position } = part.attributes;
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i += 3) {
      let first = 0;
      for (let k = 0; k < 3; k++) {
        const middle = at(ends, position.getZ(i + k));
        let round = atan2((position.getY(i + k) - middle.y!) / middle.h, (position.getX(i + k) - middle.x!) / middle.w) / (2 * Math.PI);
        // a face over the seam takes its corners from the same side of it
        if (k === 0) first = round;
        else round -= Math.round(round - first);
        uv.set([position.getZ(i + k) / GOLD_TILE_LONG, (round * bands) / 4], (i + k) * 2);
      }
    }
    part.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  return parts;
}

/**
 * The Sovereign, the President's gift to a Host who has made both interceptors complete: a long
 * ivory arrowhead with a gold canopy, delta wings swept back to gold tips, forward canards. It wears
 * every look, the neon trim's racing stripes too. It keeps the human interceptor's drives, so its
 * flames burn where the model file has them.
 */
export function sovereign(original: THREE.Object3D): THREE.Object3D {
  // each level's cross section, and every how many of a faired body's stations it takes (see ship/detail)
  const cast = [CAST, CAST_FAR, OCTAGON];
  const every = [1, 2, 6];
  const smooth = (level: number, ends: End[]) => {
    // its stretches count as the body they make up, never one by one
    const thick = 2 * Math.max(...ends.map((end) => Math.max(end.w, end.h)));
    return body(cast[level], thinned(ends, every[level])).map((part) => Object.assign(part, { userData: { thick } }));
  };
  const ivory = (level: number): THREE.BufferGeometry[] => [
    // the arrowhead: a long needle swelling to the drives in one line, its tip gold (see gold)
    ...smooth(level, stretch(SOVEREIGN_BODY, NOSE_GOLD, SOVEREIGN_BODY[SOVEREIGN_BODY.length - 1].z)).map((part) => paint(part, IVORY)),
    // the canopy, amber glass in a gold frame (see gold)
    ...smooth(level, faired([SOVEREIGN_CANOPY[1], { z: -60, w: 22, h: 12, y: 27 }, { ...SOVEREIGN_CANOPY[0], w: 16, h: 9 }], 18)).map((part) => paint(part, AMBER_GLASS)),
    // delta wings swept back to gold tips
    ...pair(paint(loft(BLADE, ...SOVEREIGN_WING), IVORY)),
  ];
  const thrusters = thrusterQuads(THRUSTER_LAYOUTS.sovereign, GOLD, GOLD_DARK, GOLD_DARK);
  const frame = faired([{ z: -4, w: 3, h: 2, y: 36 }, { z: 60, w: 7, h: 6, y: 42 }, { z: 200, w: 9, h: 11, y: 46 }, { z: 262, w: 5, h: 5, y: 42 }], 24);
  const [trailing, leading] = SOVEREIGN_WING;
  // the wing's ribs fan out from its root like the rays of a sun, over it and under it
  const rays = [0.12, 0.34, 0.56, 0.78].flatMap((k) =>
    [1, -1].map((side) => {
      const on = (end: End, share: number) => new THREE.Vector3(end.x! - end.w + 2 * end.w * share, end.y! + side * (end.h * (1 - Math.abs(2 * share - 1)) + 0.4), end.z);
      return paint(pipe([on(leading, 0.3 + k * 0.5), on(trailing, k * 1.05)], 1, 6), GOLD);
    }),
  );
  // everything gold, chased in relief and brushed (see regalia for what is sculpted): the nose's tip,
  // the crest behind the canopy, mouldings along the shoulders and the wings' edges, the wing
  // tips, the canards near the nose, the drive nacelles, the crowns round the bells, the star at the stern
  const gilded = (level: number): THREE.BufferGeometry[] => [
    ...smooth(level, stretch(SOVEREIGN_BODY, SOVEREIGN_BODY[0].z, NOSE_GOLD)).map((part) => paint(part, GOLD)),
    ...burnished([ring(CAST, at(SOVEREIGN_BODY, NOSE_GOLD), 1.3, GOLD)]),
    ...banded(smooth(level, frame).map((part) => paint(part, GOLD)), frame, 2),
    ...burnished([0.8, -0.8].flatMap((up) => moulding(stretch(SOVEREIGN_BODY, NOSE_GOLD, 262), 0.83, up * 1.02, 1.5, GOLD))).flatMap(pair),
    ...burnished([ring(CAST, { ...SOVEREIGN_BODY[SOVEREIGN_BODY.length - 1], w: 53, h: 34 }, 2.6, GOLD)]),
    ring(CAST, at(SOVEREIGN_BODY, 246), 1.6, GOLD),
    ...burnished([ring(CAST, { z: -60, w: 22.6, h: 12.6, y: 27 }, 1, GOLD)]),
    ring(CAST, { z: -112, w: 17.6, h: 9.6, y: 24.6 }, 0.9, GOLD),
    ...burnished([paint(pipe([new THREE.Vector3(leading.x! + leading.w, leading.y!, leading.z), new THREE.Vector3(trailing.x! + trailing.w, trailing.y!, trailing.z)], 2.2, 8), GOLD)]).flatMap(pair),
    ...burnished([paint(pipe([new THREE.Vector3(trailing.x! - trailing.w * 0.4, trailing.y! + 1, trailing.z), new THREE.Vector3(trailing.x! + trailing.w, trailing.y!, trailing.z)], 2.6, 8), GOLD)]).flatMap(pair),
    ...burnished(rays).flatMap(pair),
    ...smooth(level, SOVEREIGN_TIP).map((part) => paint(part, GOLD)).flatMap(pair),
    ...pair(paint(loft(BLADE, { z: -170, w: 46, h: 5, x: 64, y: 4 }, { z: -250, w: 14, h: 3, x: 40, y: 4 }), GOLD)),
    ...banded(smooth(level, SOVEREIGN_NACELLE).map((part) => paint(part, GOLD)), SOVEREIGN_NACELLE, NACELLE_BANDS).flatMap(pair),
    ...burnished([120, 236].map((z) => ring(CAST, at(SOVEREIGN_NACELLE, z), 1.8, GOLD))).flatMap(pair),
    ...burnished([...bell(OCTAGON, DRIVE_BELL, [GOLD_DARK, GOLD, GOLD], 2.5, [SOOT_GOLD, GOLD_DARK]), ...bellInside(OCTAGON, DRIVE_BELL, 2.5, SCORCHED, GOLD_DARK), ring(OCTAGON, DRIVE_BELL[2], 2.2, GOLD), ...crown({ ...NACELLE_CAP, z: 246 }, 16, 40, GOLD)]).flatMap(pair),
    ...burnished(medallion(SOVEREIGN_STAR, GOLD, GOLD_PALE)),
    ...thrusters.housings,
    ...thrusters.nozzles,
  ];
  // it takes no trimmings (see hangar, shownLooks): its trim is empty
  const trim = Object.assign(new THREE.Group(), { name: 'trim', visible: false });
  // the delta wings are its radiators, hottest at their roots towards the trailing edge
  const radiators = pair(radiator(BLADE, SOVEREIGN_WING[0], SOVEREIGN_WING[1], (p) => THREE.MathUtils.smoothstep(p.z, -40, 230) * (1 - 0.6 * THREE.MathUtils.smoothstep(Math.abs(p.x), 90, 270))));
  const coats: Coat[] = [
    { parts: ivory(0), coarse: ivory, wear: GIFT, seed: 7, glint: SOVEREIGN_GLINT, look: { clearcoat: 0.9, envMapIntensity: 1.3 } },
    { parts: gilded(0), coarse: gilded, wear: GILDED, seed: 8, tile: GOLD_TILE_LONG, glint: SOVEREIGN_GLINT, look: { clearcoat: GOLD_LACQUER, envMapIntensity: 2.2 } },
  ];
  const root = hull(original, 'sovereignHull', coats, HUMAN_NOZZLES, trim, radiators);
  root.add(hullNumber(), ...marks(THRUSTER_LAYOUTS.sovereign, driveBells([0, 0, 0], 0)));
  return root;
}

/**
 * The Sovereign's hull number, where a fighter carries it: on both flanks of the arrowhead's
 * nose, between the fore clusters of the maneuvering thrusters (to z -86) and the wing roots
 * (from z -40), below the trim, upright and reading the right way round from either side. It is
 * a decal of its own, not a stencil in the plates' repeating surface, so it sits at this one place
 * on every Sovereign, whatever the plates' layout; the flank there carries no hatch (the hatches
 * of a tile lie well inside its rows of panels, the number on the seam between two rows, see
 * the plating's test). Its aft end and middle height (units), and its height: 1 m, as tall as
 * the flank leaves room for under the trim.
 */
export const SOVEREIGN_NUMBER = { text: '01', aft: -46, y: -3, height: 20 };
/** How far the number's paint stands off the plates (units, 1.5 cm), so the two never fight over a pixel. */
const NUMBER_LIFT = 0.3;

/** Where the hull number lies on the Sovereign's flanks (units): from its fore end to its aft end along z, and from its foot to its top. */
export function sovereignNumberSpan() {
  const { text, aft, y, height } = SOVEREIGN_NUMBER;
  return { fore: aft - height * numberAspect(text), aft, bottom: y - height / 2, top: y + height / 2 };
}

/**
 * The hull number on both flanks (see SOVEREIGN_NUMBER): a quad lying on each flat flank of the
 * arrowhead, in gold outlined dark, polished like the gold; paint, so it casts and takes shadows
 * with the plates but has no shape of its own (`decal`: the silhouette leaves it out).
 */
/**
 * Paint lying on the flat flanks of a body lofted through `body`, over `span` (along
 * z from its fore end to its aft end, from its foot to its top), reading the right way round from
 * either side: seen from outside, towards the nose on the right flank and towards the stern on
 * the left. Its texture runs across it once. `faces` are the flanks it lies on: the ship's side the
 * body is on, and whether outside (1) or on the face towards the ship's middle (-1); both sides'
 * outsides unless told.
 */
function flankPaint(body: End[], span: { fore: number; aft: number; bottom: number; top: number }, faces: readonly (readonly [side: number, out: number])[] = [[1, 1], [-1, 1]]): THREE.BufferGeometry {
  const { fore, aft, bottom, top } = span;
  const points: number[] = [];
  const uv: number[] = [];
  for (const [side, out] of faces) {
    const [left, right] = side * out > 0 ? [aft, fore] : [fore, aft];
    const corner = (z: number, y: number) => {
      const end = at(body, z);
      return [side * ((end.x ?? 0) + out * (end.w + NUMBER_LIFT)), y, z];
    };
    const quad = [corner(left, bottom), corner(right, bottom), corner(right, top), corner(left, top)];
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      points.push(...quad[i]);
      uv.push(...corners[i]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function hullNumber(): THREE.Mesh {
  const geometry = flankPaint(SOVEREIGN_BODY, sovereignNumberSpan());
  const material = new THREE.MeshStandardMaterial({
    map: numberTexture(SOVEREIGN_NUMBER.text, `#${new THREE.Color(GOLD).getHexString()}`, NUMBER_EDGE),
    // cut out along the digits' outline, drawn and shadowed with the opaque hull
    alphaTest: 0.5,
    metalness: 0.85,
    roughness: 0.36,
    envMap: shine(),
    envMapIntensity: SHEEN,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const number = new THREE.Mesh(geometry, material);
  number.name = 'hullNumber';
  number.userData.decal = true;
  return number;
}

/** The dark line around the Sovereign's gold number, so it reads on the light ivory. */
const NUMBER_EDGE = '#2e2208';

/**
 * The Sovereign's wear: a gift of the President, kept like new; a few scratches. Its plates are
 * flush, welded and bonded with thin, crisp panel lines, and not a rivet (a technique of the
 * age of steam): its only fasteners are flush bolts on a few hatches. Its number is painted on
 * apart (see SOVEREIGN_NUMBER).
 */
export const GIFT: Wear = { rust: 0, chips: 0.05, grime: 0.1, scratches: 0.2, seams: 0.3, stencils: [], roughness: 0.3, metalness: 0.6, relief: 'flush' };
/**
 * Its gold: polished metal, brushed along its length and engraved in bands of interlaced waves
 * and the regime's stars (see engraving in view/surfaces), barely touched. Gold needs no paint and
 * takes only a thin lacquer (GOLD_LACQUER), so its own shine shows.
 */
const GILDED: Wear = { rust: 0, chips: 0, grime: 0.06, scratches: 0.15, seams: 0.3, stencils: [], roughness: 0.36, metalness: 0.85, relief: 'engraved' };
const GOLD_LACQUER = 0.2;
/** How bright the sun shows in its polish (see coat): its long flat facets flash whole, so they are held as the battleship's walls are; at the common peak its nose drowns in white. */
const SOVEREIGN_GLINT = 0.35;

/**
 * The alien skin: a deep violet-black, light enough that its scales still show where the sun
 * does not reach, and a lighter sheen on its blades and needle.
 */
const VOID = 0x262030;
const VOID_SHEEN = 0x3c3452;
const VEIN = new THREE.Color(0.1, 1, 0.75).multiplyScalar(1.5);
/** The faint glow along a few scales' rims, the life support's finest vessels (linear; its map says where, see scales in view/surfaces). */
const CAPILLARY = new THREE.Color(0.1, 1, 0.75).multiplyScalar(0.25);
/**
 * The film over the alien skin: a thin layer that plays in colors as the angle changes, as oil on
 * water or a beetle's shell, between violet, green and gold (thicknesses in nanometers); the
 * picture's quality takes it off with the lacquer (see setLacquer). The skin mirrors the sky
 * twice as strongly as painted plates, so the film and the scales show on the side away from
 * the sun too.
 */
const FILM: THREE.MeshPhysicalMaterialParameters = { iridescence: 0.8, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 280, iridescenceThicknessMaximum: 620, envMapIntensity: 2 * SHEEN };

/** The alien interceptor's inner side blade, from its trailing edge to its leading edge (the right one). */
const ALIEN_FIN: [End, End] = [{ z: 200, w: 70, h: 10, x: 60, y: -30 }, { z: 0, w: 40, h: 6, x: 60, y: -20 }];

/** The alien interceptor's dart, from the needle back. */
const ALIEN_BODY: End[] = [{ z: -330, w: 6, h: 8, y: -10 }, { z: 60, w: 62, h: 52 }, { z: 400, w: 34, h: 40, y: -10 }];

/** The alien interceptor's side blade that carries a drive (the right one), from its trailing edge to its leading edge. */
const ALIEN_SIDE: [End, End] = [{ z: 380, w: 14, h: 26, x: 104, y: -44 }, { z: 40, w: 8, h: 10, x: 150, y: -60 }];
/** The bare horn under the alien's scales, where it healed. */
const HORN = 0x57504a;
/** The welts over its old wounds: from where to where along the dart (units), and how far round it (radians from its right side up). */
const WELTS: readonly (readonly [number, number, number])[] = [[120, 260, 0.55], [150, 230, 0.8], [240, 380, 2.2], [-140, 20, 2.45], [40, 130, 1.1]];

/**
 * A blade lofted from \`aft\` to \`fore\` with its top torn: from each notch's share of its length
 * on (\`from\`, towards the stern) it reaches only to \`top\` of its half height over its middle, the
 * break scorched black.
 */
function shorn(aft: End, fore: End, color: number, notches: readonly { from: number; top: number }[]): THREE.BufferGeometry[] {
  const ends: [End, End] = [fore, aft];
  const cuts = [{ from: 0, top: 1 }, ...notches];
  return cuts.flatMap(({ from, top }, k) => {
    const z = (share: number) => fore.z + (aft.z - fore.z) * share;
    const [front, back] = [at(ends, z(from)), at(ends, z(cuts[k + 1]?.from ?? 1))];
    // the tear slants: each stretch falls a little towards the stern
    const cut = (share: number): Section => {
      if (share >= 1) return BLADE;
      const wide = 1 - Math.abs(share);
      return share > 0 ? [[-1, 0], [0, -1], [1, 0], [wide, share], [-wide, share]] : [[-wide, share], [0, -1], [wide, share]];
    };
    const part = paint(loft(cut(top), back, front), color);
    return top >= 1 ? [part] : [shaded(part, (p) => (p.y > (front.y ?? 0) + (top - 0.12) * Math.min(front.h, back.h) ? 0.25 : 1))];
  });
}

/** The claws of horn round a drive pod's mouth on one side, curving in over the flame; the left pod has lost one and broken another until they grow back (`hurt`, see ship/armor, HURT). */
function claws(side: number, hurt: number): THREE.BufferGeometry[] {
  const mouth = ALIEN_POD[1];
  return [0.8, 2.3, 3.9, 5.5].flatMap((angle, k) => {
    if (side < 0 && k === 1 && hurt >= 0.5) return [];
    const on = (z: number, reach: number) => new THREE.Vector3(side * mouth.x! + cos(angle) * reach, mouth.y! + sin(angle) * reach, z);
    const long = k === 3 && side < 0 ? 40 - 26 * hurt : 40;
    // out over the rim, then curling in to a point
    const spine = Array.from({ length: 9 }, (_, i) => on(mouth.z - 34 + ((34 + long) * i) / 8, 17 + 9 * sin((i / 8) * 2.6) - 5 * (i / 8) * (i / 8)));
    const broken = long < 30;
    return paint(pipe(spine, (t) => (broken ? 4.4 - t : 4.6 * Math.sqrt(1 - t * t) + 0.15), 7), k % 2 ? HORN : VOID_SHEEN);
  });
}

/**
 * The alien interceptor: a slim dart, a tall dorsal blade and a keel, two swept blades at the
 * sides with the drives at their roots; the glowing veins are its life support, which keeps
 * the air rich in oxygen that its crew needs.
 */
export function alienInterceptor(original: THREE.Object3D): THREE.Object3D {
  const [low, high] = ALIEN_SIDE;
  // a notch grows back from its foot: `top` the share of its half height the torn blade reached
  const parts = (hurt: number) => {
    const torn = (notches: { from: number; top: number }[]) => (hurt ? notches.map(({ from, top }) => ({ from, top: 1 - (1 - top) * hurt })) : []);
    return [
      // the dart: a long, narrow body ending in a needle
      paint(loft(OCTAGON, ALIEN_BODY[2], ALIEN_BODY[1]), VOID),
      paint(loft(OCTAGON, ALIEN_BODY[1], ALIEN_BODY[0]), VOID_SHEEN),
      // the dorsal blade, tall and swept back, its top torn off behind, and the keel below
      ...shorn({ z: 330, w: 10, h: 80, y: 120 }, { z: -60, w: 12, h: 12, y: 40 }, VOID_SHEEN, torn([{ from: 0.62, top: 0.5 }, { from: 0.8, top: 0.2 }, { from: 0.9, top: 0.42 }])),
      paint(loft(BLADE, { z: 300, w: 8, h: 50, y: -90 }, { z: 40, w: 10, h: 10, y: -40 }), VOID),
      // side blades, swept, carrying the drives; the left one's end bitten off
      paint(loft(BLADE, low, high), VOID_SHEEN),
      ...shorn(low, high, VOID_SHEEN, torn([{ from: 0.55, top: 0.3 }, { from: 0.72, top: -0.1 }])).map(mirror),
      ...pair(paint(loft(BLADE, ...ALIEN_FIN), VOID)),
      // horn grown over old wounds in welts
      ...WELTS.map(([from, to, turn]) => {
        const on = (z: number, angle: number) => {
          const end = at(ALIEN_BODY, z);
          return new THREE.Vector3(cos(angle) * end.w * 0.98, (end.y ?? 0) + sin(angle) * end.h * 0.98, z);
        };
        return paint(pipe(Array.from({ length: 9 }, (_, k) => on(from + ((to - from) * k) / 8, turn + 0.12 * sin(k * 1.9) + k * 0.05)), 3.4, 5), HORN, 0.5);
      }),
      // the drive pods, open at the stern, black with soot inside, four claws of horn round each mouth, one broken off
      ...pair(paint(loft(OCTAGON, ALIEN_POD[1], ALIEN_POD[0], 'back'), VOID)),
      ...pair(sooty(loft(OCTAGON, ALIEN_LINER[1], ALIEN_LINER[0], 'back'))),
      ...[1, -1].flatMap((side) => claws(side, hurt)),
      ...Object.values(thrusterQuads(THRUSTER_LAYOUTS.alien, VOID_SHEEN, VOID, VOID)).flat(),
    ];
  };
  const veins: THREE.BufferGeometry[] = [
    // along the body and up the blade: the life support's glow
    loft(RECTANGLE, { z: 300, w: 2, h: 2, y: 43 }, { z: -200, w: 2, h: 2, y: 22 }),
    loft(RECTANGLE, { z: 172, w: 2, h: 2, y: 142 }, { z: -40, w: 2, h: 2, y: 66 }),
    ...pair(loft(RECTANGLE, { z: 360, w: 2, h: 2, x: 104, y: -18 }, { z: 60, w: 2, h: 2, x: 148, y: -50 })),
    ...pair(loft(RECTANGLE, { z: 150, w: 2, h: 2, x: 64, y: 20 }, { z: -220, w: 2, h: 2, x: 20, y: 4 })),
  ];
  // the racing stripes down the dart's top from the needle to the stern, the dorsal blade rising
  // out of them (it stands on the centerline, thin where it meets the body)
  const trim = racingStripes(fuselage(ALIEN_BODY, []), ALIEN_BODY[0].z + 30, ALIEN_BODY[2].z, null);
  // the inner side blades are its radiators, hottest at the body
  const radiators = pair(radiator(BLADE, ALIEN_FIN[0], ALIEN_FIN[1], (p) => 1 - 0.7 * THREE.MathUtils.smoothstep(Math.abs(p.x), 60, 130)));
  const root = hull(original, 'alienHull', [{ parts, wear: SCARRED, seed: 23, look: FILM, glow: CAPILLARY, fresh: GROWN }], ALIEN_NOZZLES, trim, radiators, { parts: veins, color: VEIN });
  // radiator fins standing out from the drive pods, a rack of tubes on each side blade's top
  root.add(boltOns(radiatorFins({ x: ALIEN_POD[1].x! + ALIEN_POD[1].w, y: ALIEN_POD[1].y!, z: ALIEN_POD[1].z }, true), tubeRack({ x: 118, y: -14, z: 200, length: 110 }, 18)));
  // its drives' ends, the pods' last stretch, for the hangar to point at
  root.add(...marks(THRUSTER_LAYOUTS.alien, pair(loft(OCTAGON, ALIEN_POD[1], at(ALIEN_POD, ALIEN_LINER[0].z), 'back'))));
  return root;
}

/** The alien interceptor's drive pod (the right one) at the root of its side blade, from the nose back. */
const ALIEN_POD: End[] = [{ z: 280, w: 16, h: 16, x: 104, y: -44 }, { z: 410, w: 18, h: 18, x: 104, y: -44 }];
/** The sooty liner at a pod's open end, from inside to the end. */
const ALIEN_LINER: End[] = [{ z: 385, w: 13, h: 13, x: 104, y: -44 }, { z: 410, w: 16, h: 16, x: 104, y: -44 }];
/** Where the jets of its drives start (see view/flame): the pods' open ends, with their shells inside the liner and over the pod's end. */
const ALIEN_NOZZLES: Nozzle[] = [1, -1].map((side) => ({
  x: side * ALIEN_POD[1].x!,
  y: ALIEN_POD[1].y!,
  z: ALIEN_POD[1].z,
  r: 14,
  bell: [shell(ALIEN_LINER, -SHELL_GAP), shell([at(ALIEN_POD, ALIEN_LINER[0].z), ALIEN_POD[1]], SHELL_GAP)],
}));

/**
 * The alien interceptor's wear: a grown skin of fine scales, scored by countless fights, never
 * rusting, but tarnished: scorched in patches, scales chipped down to the bare horn, their violet
 * faded towards grey, the film over them dull and barely a trace of its colors left (see GROWN). Every
 * alien interceptor wears it until the hangar's plating grows new scales on it.
 */
const SCARRED: Wear = { rust: 0, chips: 1, grime: 1, scratches: 1, dents: 0.5, seams: 0.7, stencils: [], roughness: 0.75, metalness: 0.35, relief: 'scales' };
/**
 * The scales the hangar's plating grows on it (see ship/plating): smooth, unscored, the film over
 * them whole and playing in its colors more strongly than the coat's own (FILM), where the old
 * scales keep barely a trace of it.
 */
const GROWN: Fresh = { wear: { rust: 0, chips: 0.02, grime: 0.05, scratches: 0.12, seams: 0.6, stencils: [], roughness: 0.25, metalness: 0.4 }, shade: [1.2, 1], saturation: [0.4, 1.35], film: [0.15, 1.25] };
