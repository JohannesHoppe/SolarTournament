import * as THREE from 'three';
import { hazeUniforms } from '../view/haze';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { SUN_DIRECTION } from './space';
import { letteringTexture, PAINT_ASPECT, type Lettering } from '../view/lettering';
import type { Face } from './plates';

/**
 * What the hull of the world ship PAAA 01 carries besides its plating (see hullSet in
 * world/shapes): its name and registry painted on (see view/lettering), the rows of windows its
 * emergency power still lights (a few runs on failing circuits stutter), the red beacons
 * blinking slowly, the shattered biodomes on its back with their frozen gardens, and the frost
 * on the side turned away from the sun. All of it rides on the hull's pieces, so it moves with
 * a piece a comet shoves. Look only: the collisions are the pieces' boxes.
 */

/** How bright the windows burn on the emergency power. */
const WINDOW_LIGHT = 1.3;
/** A run of windows hangs on a failing circuit at this chance; the rest burn steady (or stay dark, see windowTexture). */
export const FAILING_SHARE = 0.15;
/**
 * The failing circuits: each stutters in bursts, when the sum of three slow waves at its own
 * phase runs above FAILING_THRESHOLD (a burst of a second or so every half minute), at
 * FAILING_RATE changes a second, dipping to FAILING_DIP of its light.
 */
const FAILING_THRESHOLD = 2.1;
const FAILING_RATE = 9;
const FAILING_DIP = 0.15;
/** Where motion is to be reduced, the failing circuits burn steady. */
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const failing: THREE.MeshBasicMaterial[] = [];

/** The materials of the windows: one for the steady runs, two failing circuits that stutter apart. */
export function windowMaterials(map: THREE.Texture): { steady: THREE.MeshBasicMaterial; failing: THREE.MeshBasicMaterial[] } {
  const make = () => new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(WINDOW_LIGHT), toneMapped: false });
  const circuits = [make(), make()];
  failing.push(...circuits);
  return { steady: make(), failing: circuits };
}

/** A hash of a whole number to 0..1, for the stutter of a failing circuit (look only). */
const flip = (n: number) => {
  const s = sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** A beacon blinks once every BEACON_PERIOD (s), its flash fading in and out over a fifth of it; its glow is BEACON_GLOW across (units, 12 m) and never smaller than BEACON_MIN_PIXELS. */
const BEACON_PERIOD = 2.4;
const BEACON_GLOW = 240;
const BEACON_MIN_PIXELS = 3;
/** The beacons' clock and the picture's height (device px), shared by every piece's beacons. */
const beaconUniforms = { time: { value: 0 }, viewport: { value: 1000 } };

/** The stutter of the failing windows and the beacons' blinking, at field time `time` (s). */
export function animateHull(time: number) {
  failing.forEach((material, i) => material.color.setScalar(circuitLight(time + i * 47, still)));
  beaconUniforms.time.value = time;
}

/** A failing circuit's light at its own time `t` (s): full but in a burst's dips; full for good where motion is to be reduced (`still`). */
export function circuitLight(t: number, still: boolean): number {
  if (still) return WINDOW_LIGHT;
  const burst = sin(t * 0.21) + sin(t * 0.53 + 1.3) + sin(t * 1.37 + 0.7) > FAILING_THRESHOLD;
  return WINDOW_LIGHT * (burst && flip(Math.floor(t * FAILING_RATE)) < 0.5 ? FAILING_DIP : 1);
}

/** The picture's height in device pixels: the beacons keep their glow's size in the world with it. */
export function sizeBeacons(height: number) {
  beaconUniforms.viewport.value = height;
}

const beaconVertex = /* glsl */ `
  attribute float phase;
  uniform float time;
  uniform float viewport;
  varying float vLight;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    float cycle = fract(time / ${BEACON_PERIOD.toFixed(2)} + phase);
    vLight = smoothstep(0.0, 0.06, cycle) * (1.0 - smoothstep(0.08, 0.2, cycle));
    gl_PointSize = max(${BEACON_MIN_PIXELS.toFixed(1)}, ${BEACON_GLOW.toFixed(1)} * projectionMatrix[1][1] * viewport * 0.5 / -view.z);
  }
`;

const beaconFragment = /* glsl */ `
  varying float vLight;
  void main() {
    vec2 at = gl_PointCoord - 0.5;
    float d = dot(at, at) * 4.0;
    float glow = (exp(-d * 5.0) * 0.5 + exp(-d * 60.0)) * (1.0 - smoothstep(0.8, 1.0, d));
    gl_FragColor = vec4(vec3(1.0, 0.1, 0.04) * glow * (0.08 + 1.6 * vLight), 1.0);
  }
`;

const beaconMaterial = new THREE.ShaderMaterial({
  uniforms: beaconUniforms,
  vertexShader: beaconVertex,
  fragmentShader: beaconFragment,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true,
  toneMapped: false,
});

/** Red beacons at `positions` (a piece's own units), each blinking at a phase of its own. */
export function beacons(positions: number[], r: Randomizer): THREE.Points {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(positions.filter((_, i) => i % 3 === 0).map(() => r.nextFloat()), 1));
  return new THREE.Points(geometry, beaconMaterial);
}

/**
 * Frost on the hull's side turned away from the sun: patches of white rime in its shadow, the
 * sun keeping its own side bare. Patched into the hull's materials (see hullSet); `frost` is 1
 * while the derelict is in play (see setHullFrost), 0 elsewhere, where the same sections stand.
 */
const frostUniforms = { frost: { value: 0 }, frostSun: { value: SUN_DIRECTION.clone() } };
/** The rime's color, and the faint cold glow it keeps in the shadow (as ice does). */
const RIME = 'vec3(0.86, 0.91, 0.98)';
const RIME_GLOW = 'vec3(0.015, 0.025, 0.045)';
/** At home: the hull where it was laid out (see frosted). */
const HOME = { value: new THREE.Matrix4() };
/** Every frosted material, and what surface it is (see frosted). */
const frostedPlating = new WeakMap<THREE.Material, HullSurface>();
/** Each welded body's way home and its copies of the frosted materials (see weldFrost). */
const welds = new Map<number, { home: { value: THREE.Matrix4 }; copies: Map<THREE.Material, THREE.Material> }>();

/**
 * Gives the pieces of welded body `weld` (the world ship, the junkyard's hub; see
 * Placement.weld) their own copies of the frosted materials, all of them sharing one matrix,
 * and returns that matrix for the field to set: the way from where the body is now back to
 * where it was laid out (see AsteroidField.weldMotion, inverted). The copies share their
 * shader with the originals; only the matrix differs.
 */
export function weldFrost(object: THREE.Object3D, weld: number): THREE.Matrix4 {
  let body = welds.get(weld);
  if (!body) welds.set(weld, (body = { home: { value: new THREE.Matrix4() }, copies: new Map() }));
  const { home, copies } = body;
  // laid out: at home
  home.value.identity();
  const own = (material: THREE.Material) => {
    const surface = frostedPlating.get(material);
    if (surface === undefined || !(material instanceof THREE.MeshStandardMaterial)) return material;
    let copy = copies.get(material);
    if (!copy) copies.set(material, (copy = frosted(material.clone(), surface, home)));
    return copy;
  };
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
  return home.value;
}

/** What a frosted surface is: the hull's plating, the paint of its livery's band, or something else, drawn as it is mapped. */
type HullSurface = 'plating' | 'paint' | null;
/** A piece of three.js's shader reading its map where the surface's tile lies (see frosted). */
const laidAside = (chunk: string) => chunk.replace(/texture2D\( (\w+), \w+( \+ \w+)? \)/g, 'textureGrad( $1, laid$2, laidX, laidY )');

/**
 * The hull's plating and its livery's paint repeat over kilometers: each of their tiles starts
 * elsewhere in the surface, most of them calmer than the rest, and the surface read once more at
 * five times its size gives the hull its large tones, so no pattern shows. On the 'plating' (see
 * ravagedSurface) the frost gathers in its
 * recesses on either side (their depth in the red of the roughness map), deepest in the shadow,
 * and the plating's tone varies in patches about a hundred meters across: plates replaced over
 * the centuries, soot of the battle. So neighboring stretches never look alike, and nothing that
 * large can shimmer.
 *
 * The patches lie where the hull was laid out: `home` takes a point of the hull from where its
 * body is now back there (see weldFrost), so they ride on the hull a comet shoves.
 */
export function frosted<M extends THREE.MeshStandardMaterial>(material: M, surface: HullSurface = null, home = HOME): M {
  if (surface) material.defines = { ...material.defines, LAID: '', ...(surface === 'plating' ? { PLATING: '' } : {}) };
  const aside = (chunk: 'map_fragment' | 'roughnessmap_fragment' | 'metalnessmap_fragment') => (surface ? laidAside(THREE.ShaderChunk[chunk]) : `#include <${chunk}>`);
  frostedPlating.set(material, surface);
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, frostUniforms, { frostHome: home });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 frostHome;\nvarying vec3 vFrostNormal;\nvarying vec3 vFrostAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFrostNormal = mat3(modelMatrix) * objectNormal;\nvFrostAt = (frostHome * modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float frost;
        uniform vec3 frostSun;
        varying vec3 vFrostNormal;
        varying vec3 vFrostAt;
        float rime;
        #ifdef LAID
          // where this tile of the hull reads its surface: each tile starts elsewhere in it, so
          // its craters never line up in a pattern; the steps are the plain coordinates', which
          // have no jump where two tiles meet
          vec2 laid, laidX, laidY;
        #endif`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef LAID
          vec2 tileAt = floor(vMapUv);
          laid = vMapUv + fract(vec2(dot(tileAt, vec2(0.7549, 0.5698)), dot(tileAt, vec2(0.3247, 0.8191))) * 7.13);
          laidX = dFdx(vMapUv);
          laidY = dFdy(vMapUv);
        #endif
        ${aside('map_fragment')}
        // patches tens of meters across, so they never shimmer, waves at odd angles and
        // frequencies so they never line up; thicker where the plating is dark (craters, seams)
        vec3 p = vFrostAt * 0.0011;
        float patches = 0.5 + 0.2 * sin(p.x * 1.7 + p.y * 0.6 + sin(p.z * 2.3 + p.y))
          + 0.17 * sin(p.y * 2.9 - p.z * 1.1 + sin(p.x * 1.3 + p.z))
          + 0.13 * sin((p.z - p.x) * 4.7 + sin(p.y * 3.1));
        patches += 0.25 * (0.5 - dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)));
        float shade = smoothstep(0.05, -0.4, dot(normalize(vFrostNormal), frostSun));
        rime = shade * (0.55 + 0.45 * smoothstep(0.25, 0.65, patches));
        #ifdef PLATING
          vec3 q = vFrostAt * 0.0027;
          float tone = 0.5 + 0.25 * sin(q.x * 0.9 + sin(q.y * 1.7 + q.z)) * sin(q.z * 1.3 + q.y * 0.7)
            + 0.25 * sin(q.x * 2.3 + q.z * 1.9 + 1.7 + sin(q.y * 2.1));
          diffuseColor.rgb *= mix(vec3(0.74, 0.72, 0.7), vec3(1.06), tone);
        #endif
        #ifdef LAID
          // most tiles calmer than the rest: their craters and stains fade towards the plates' own tone, so scars gather here and there
          float scarred = smoothstep(0.55, 1.0, fract(dot(tileAt, vec2(0.6180, 0.4142)) * 3.7));
          vec3 plain = textureGrad(map, laid, laidX * 10.0 + vec2(0.06, 0.0), laidY * 10.0 + vec2(0.0, 0.06)).rgb;
          vec3 marks = textureGrad(map, laid, laidX, laidY).rgb;
          diffuseColor.rgb *= mix((max(marks, plain * 0.82) + 0.01) / (marks + 0.01), vec3(1.0), scarred);
          // the same surface once more at five times its size, for its tone alone: armor sections, soot and scars seen from afar
          vec3 wide = texture2D(map, vMapUv * 0.19 + 0.37).rgb;
          vec3 mean = textureLod(map, vec2(0.5), 12.0).rgb;
          diffuseColor.rgb *= clamp(mix(vec3(1.0), wide / (mean + 0.01), 0.55), 0.35, 1.5);
        #endif
        #ifdef PLATING
          rime = max(rime, textureGrad(roughnessMap, laid, laidX, laidY).r * (0.45 + 0.55 * shade));
        #endif
        rime *= frost;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${RIME}, rime * 0.75);`,
      )
      .replace('#include <roughnessmap_fragment>', `${aside('roughnessmap_fragment')}\nroughnessFactor = mix(roughnessFactor, 0.85, rime);`)
      .replace('#include <metalnessmap_fragment>', `${aside('metalnessmap_fragment')}\nmetalnessFactor = mix(metalnessFactor, 0.0, rime);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${RIME_GLOW} * rime;`);
    if (surface) for (const chunk of ['bumpmap_pars_fragment', 'normal_fragment_maps'] as const) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, laidAside(THREE.ShaderChunk[chunk]));
  };
  material.customProgramCacheKey = () => `frosted-${surface}`;
  return material;
}

/** The frost on the hull's shadow side, on while the derelict is in play. */
export function setHullFrost(on: boolean) {
  frostUniforms.frost.value = on ? 1 : 0;
}

/** Painted parts: a decal over the plating, a hair off it so it never fights with it. */
const PAINT_LIFT = 0.5;

/** The paint of a hull's lettering as a decal's material: transparent, lit like the hull, its edges crisp up close; for a plane PAINT_ASPECT times as long as high. */
export function paintMaterial(lettering: Lettering, seed: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map: letteringTexture(lettering, seed),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    roughness: 0.8,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      // seen up close, a texel spans many pixels and filtering draws an edge of the paint as a
      // blurred staircase; there the edge is redrawn where its coverage crosses one half, a
      // pixel wide, smooth along the shape's true outline. Soft fading and the picture from
      // afar keep the coverage as filtered.
      float coverage = sampledDiffuseColor.a;
      float texels = length(fwidth(vMapUv * vec2(textureSize(map, 0))));
      float edge = smoothstep(0.15, 0.4, fwidth(coverage) / max(texels, 1e-4)) * smoothstep(1.0, 0.5, texels);
      float crisp = clamp((coverage - 0.5) / max(fwidth(coverage), 1e-4) + 0.5, 0.0, 1.0);
      diffuseColor.a = opacity * mix(coverage, crisp, edge);`,
    );
  };
  material.customProgramCacheKey = () => 'paint';
  return material;
}

/** A hull's lettering painted on one face of its armor (`face` from its foot up, against the clock from outside), `length` long round the middle, `up` (0..1) of the way up it, read along its foot. */
export function paintOn([a, b, c, d]: Face, lettering: Lettering, seed: number, length: number, up: number): THREE.Mesh {
  const foot = b.clone().sub(a).normalize();
  const out = foot.clone().cross(d.clone().sub(a)).normalize();
  const print = new THREE.Mesh(new THREE.PlaneGeometry(length, length / PAINT_ASPECT), paintMaterial(lettering, seed));
  print.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(foot, out.clone().cross(foot), out));
  // just proud of the armor's plates
  print.position.copy(a).add(b).multiplyScalar(0.5 * (1 - up)).addScaledVector(c.clone().add(d), 0.5 * up).addScaledVector(out, PAINT_OVER_PLATES);
  print.userData.shadowless = true;
  return print;
}
/** How far paint on a face of plated armor lies over its face (units, 1 m): over the plates, which stand 0.7 to 0.9 m proud. */
const PAINT_OVER_PLATES = 20;

/**
 * The paint of a stretch of hull as a decal on both flanks, each reading the right way from
 * outside: `length` long and an eighth of that high (see PAINT_ASPECT), centered on (x, y) of
 * the flanks at ±`z`. Transparent and lit like the hull; it casts no shadow of its own.
 */
export function paint(lettering: Lettering, seed: number, x: number, y: number, z: number, length: number): THREE.Mesh {
  // both flanks in one draw call
  const flanks = [1, -1].map((side) => {
    const plane = new THREE.PlaneGeometry(length, length / PAINT_ASPECT);
    if (side < 0) rotateY(plane, Math.PI);
    return plane.translate(x, y, side * (z + PAINT_LIFT));
  });
  const decal = new THREE.Mesh(mergeGeometries(flanks), paintMaterial(lettering, seed));
  decal.userData.shadowless = true;
  return decal;
}

/**
 * A biodome on the hull's back, shattered: a cupola of glass facets (a third of them blown
 * out) of `radius`, rising `rise` of it, on a ring at (x, y, z), and inside its garden, frozen when the dome broke:
 * soil, dead trees with their bare branches, shrubs, all rimed with frost. The glass goes to
 * `glass`, the ring to `parts`, the garden to `garden`.
 */
export function biodome(r: Randomizer, x: number, y: number, z: number, radius: number, rise: number, glass: THREE.BufferGeometry[], parts: THREE.BufferGeometry[], garden: THREE.BufferGeometry[]) {
  const shell = new THREE.IcosahedronGeometry(radius, 1); // a polyhedron is built non-indexed
  const from = shell.getAttribute('position');
  const kept: number[] = [];
  for (let f = 0; f < from.count; f += 3) {
    const top = from.getY(f) + from.getY(f + 1) + from.getY(f + 2);
    if (top <= 0 || r.nextFloat() < 0.33) continue;
    for (let k = 0; k < 3; k++) kept.push(from.getX(f + k), Math.max(0, from.getY(f + k)) * rise, from.getZ(f + k));
  }
  const pane = new THREE.BufferGeometry();
  pane.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
  pane.computeVertexNormals();
  glass.push(pane.translate(x, y, z));
  parts.push(new THREE.CylinderGeometry(radius * 1.04, radius * 1.1, radius * 0.08, 16, 1, true).translate(x, y + radius * 0.02, z).toNonIndexed());
  garden.push(new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, radius * 0.06, 12).translate(x, y + radius * 0.03, z).toNonIndexed());
  // dead trees: a trunk and its bare branches, leaning as they froze
  for (let t = 0; t < 5; t++) {
    const angle = r.range(0, Math.PI * 2);
    const out = r.range(0.1, 0.6) * radius;
    const height = r.range(0.5, 0.8) * radius * rise;
    const tree: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(radius * 0.015, radius * 0.03, height, 5).translate(0, height / 2, 0)];
    for (let b = 0; b < 4; b++) {
      const length = height * r.range(0.3, 0.5);
      tree.push(
        rotateY(rotateZ(new THREE.CylinderGeometry(radius * 0.006, radius * 0.012, length, 4).translate(0, length / 2, 0), r.range(0.5, 1.1)), r.range(0, Math.PI * 2))
          .translate(0, height * r.range(0.5, 0.95), 0),
      );
    }
    const trunk = rotateZ(mergeGeometries(tree.map((p) => p.toNonIndexed().deleteAttribute('uv'))), r.range(-0.15, 0.15)).translate(x + cos(angle) * out, y + radius * 0.06, z + sin(angle) * out);
    garden.push(trunk);
  }
  // shrubs, rimed lumps
  for (let s = 0; s < 10; s++) {
    const angle = r.range(0, Math.PI * 2);
    const out = r.range(0.2, 0.85) * radius;
    const size = r.range(0.04, 0.09) * radius;
    garden.push(new THREE.IcosahedronGeometry(size, 0).scale(1, 0.6, 1).translate(x + cos(angle) * out, y + radius * 0.06 + size * 0.4, z + sin(angle) * out));
  }
}

/** The glass of the domes: clear, faintly blue, glossy, seen from both sides. */
export const domeGlass = () =>
  new THREE.MeshStandardMaterial({ color: 0xbcd8ec, transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });

/** The frozen gardens: everything rimed white, a little blue, with the cold glow ice keeps in the shadow. */
export const rimed = () => new THREE.MeshStandardMaterial({ color: 0xdfe8f2, roughness: 0.85, metalness: 0, emissive: 0x0d1a2e, emissiveIntensity: 0.6 });
