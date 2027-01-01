import * as THREE from 'three';
import { hazeUniforms } from './haze';

/**
 * How a person's colors sit in the game's light. The figures' pictures are photographs lit for a
 * bright studio: clean skin, white shirts, dyes at full strength. In rooms lit by one worn lamp
 * they would look lit from within, a comic's figures cut out and stood before a real room. So
 * every person, whoever they are and however they are drawn (rigged, one of a crowd, coarse from
 * afar), takes their colors through one rule, after picture, points' colors and clothes' tint:
 *
 * - a color keeps COLOR of its distance from grey, and the strong ones far less: a dye, a print or
 *   a uniform fades towards what cloth and hair look like after years, skin hardly changes;
 * - all of it reflects LIGHT of what the picture says: worn, unwashed, never whiter than a sheet;
 * - the lamps' light on them has a shoulder: a head stands far nearer to a bulb than the floor the
 *   lamp is set for, and would burn out; past KNEE it gains less and less, up to KNEE + ROOM. It is
 *   reckoned from all the light that arrives there, whichever way the skin faces, so it dims a whole
 *   face alike and never brings its light side and its dark one nearer to each other.
 *
 * And a face is no doll's: its life comes from what the figures' own maps hardly have.
 *
 * - The shadows a face throws on itself. A lamp's shadow map is too coarse for them: its texels and
 *   its offset are as large as a nose or a lip. So every point knows from where light reaches it
 *   (`_open`, reckoned into the files by tools/people/shade.ts), and each lamp is held against that
 *   on its own: one overhead leaves the eye sockets, the lip under the nose, what is under the chin
 *   and the neck dark, one from the side the far cheek. The light of the room, which comes from
 *   all round, loses what the figure shuts out in all (`_shade`). In skin a shadow's edge is warm,
 *   since light creeps through it.
 * - The relief its photograph shows: a wrinkle, a pore, stubble and a seam are darker than what is
 *   beside them, so the picture's own light and dark tilt the surface, and deepen its creases.
 * - Skin is never one even tone: it is blotched, redder here and sallower there (BLOTCH), oily in
 *   patches, redder where the blood is near (nose, cheeks, ears), darker under the eyes, and it has
 *   its freckles, spots and moles, on everybody elsewhere.
 * - Eyes are wet: the only smooth thing in a face, each with the lamps' glint in it.
 *
 * Metal (a visor's gold, a boot's iron) is left as it is: its shine is its own.
 */
export const COLOR = 0.9;
/** The distance from grey (linear light: the largest channel less the smallest, over the root of the largest, so a dark print counts as strong too) from which on a color loses its strength. */
export const STRONG = 0.42;
/** A warm color (red over green over blue: skin, tan, leather, gold, fair hair) is nature's own and keeps its strength this many times longer. */
export const WARM = 3;
export const LIGHT = 0.86;
/** The lamps' light on a person (linear, before the tone mapping, a white wall fully lit about 1). */
export const KNEE = 0.45;
export const ROOM = 0.6;
/** What a face or cloth throws back of the light on it, about: the shoulder is reckoned for that. */
const TYPICAL = 0.4;
/** A glint on skin, leather or a button is no brighter than this. */
export const GLINT = 0.3;
/** How far the picture's light and dark tilts the surface, and how much of its creases' dark is laid on top. */
const RELIEF = 0.55;
const CREASE = 0.4;
/** The share of the room's light that the figure's own shade takes; of the lamps' where a figure's points do not know from where light reaches them (seen from afar). */
const SELF = [0.65, 0.95] as const;
/** How a lamp goes out behind the figure's own edge: over which cosines, from beyond the free cone's edge to within it. */
const EDGE = [0.16, 0.1] as const;
/** What a surface facing the floor gets of what one facing up does. */
const UNDER = 0.72;
/** Where every avatar's map has its eyeball (u and v from and to), and how smooth it is. */
const EYE = [0.2, 0.34, 0.85, 1] as const;
const WET = 0.12;

/** How far a blotch of the skin leaves its tone, and how many lie across the map (one about 1.5 cm). */
const BLOTCH = 0.13;
const BLOTCHES = 34;

const f = (n: number) => n.toFixed(4);
const max3 = (v: string) => `max(${v}.r, max(${v}.g, ${v}.b))`;

/** The rule on a color (linear), as the shader has it. */
export function muted([r, g, b]: readonly [number, number, number]): [number, number, number] {
  const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const apart = Math.max(r, g, b) - Math.min(r, g, b);
  const warm = r >= g ? Math.min(1, Math.max(0, (g - b) / Math.max(apart, 1e-4) / 0.2)) : 0;
  const chroma = apart / Math.sqrt(Math.max(r, g, b, 1e-4)) / (STRONG * (1 + (WARM - 1) * warm));
  const keep = COLOR / Math.sqrt(1 + chroma * chroma * chroma);
  const one = (c: number) => LIGHT * (grey + (c - grey) * keep);
  return [one(r), one(g), one(b)];
}
/** The lamps' light `x` on a person, held by the shoulder. */
export const shouldered = (x: number) => (x <= KNEE ? x : KNEE + (x - KNEE) / (1 + (x - KNEE) / ROOM));

const LUMA = 'vec3(0.2126, 0.7152, 0.0722)';
/** Before the shader's own: the figure's shade as its points carry it (a figure without any has 0, open). */
const HEAD_VERTEX = 'attribute float _shade;\nattribute vec4 _open;\nvarying float vShade;\nvarying vec4 vOpen;\n';
const OPEN_VERTEX = /* glsl */ `#include <begin_vertex>
  vShade = _shade;
  vec3 free = _open.xyz;
  #ifdef USE_SKINNING
    free = (skinMatrix * vec4(free, 0.0)).xyz;
  #endif
  #ifdef USE_INSTANCING
    free = mat3(instanceMatrix) * free;
  #endif
  vOpen = vec4(normalMatrix * free, _open.w);`;
const HEAD_FRAGMENT = /* glsl */ `varying float vShade;
varying vec4 vOpen;
uniform float ownSkin;
float arriving = 0.0;
#ifdef USE_MAP
float blotchAt(vec2 cell) { return fract(sin(dot(mod(cell, 289.0), vec2(12.9898, 78.233))) * 43758.5453); }
float blotched(vec2 at) {
  vec2 cell = floor(at);
  vec2 within = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(blotchAt(cell), blotchAt(cell + vec2(1.0, 0.0)), within.x), mix(blotchAt(cell + vec2(0.0, 1.0)), blotchAt(cell + vec2(1.0, 1.0)), within.x), within.y);
}
float pictured(vec2 at, float blur) { return dot(texture2D(map, at, blur).rgb, ${LUMA}); }
#endif
`;
/** Each lamp held against the directions from where light reaches the point. */
const reached = (skin: boolean) => /* glsl */ `${HEAD_FRAGMENT}#include <lights_physical_pars_fragment>
void RE_Direct_Person(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float open = 1.0 - ${f(SELF[0])} * clamp(vShade, 0.0, 1.0);
  if (dot(vOpen.xyz, vOpen.xyz) > 0.01) open = smoothstep(vOpen.w - ${f(EDGE[0])}, vOpen.w + ${f(EDGE[1])}, dot(normalize(vOpen.xyz), directLight.direction));
  arriving += ${max3('directLight.color')};
  IncidentLight own = directLight;
  own.color *= ${skin ? 'pow(vec3(open), vec3(0.75, 1.15, 1.3))' : 'open'};
  RE_Direct_Physical(own, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Person`;
/** Where every avatar's map has what is redder or darker than the skin round it: the middle (u, v), how far it reaches, and what it takes of red, green and blue. */
const ZONES: readonly (readonly [u: number, v: number, reach: number, red: number, green: number, blue: number])[] = [
  [0.5, 0.345, 0.03, -0.02, 0.2, 0.18],
  [0.405, 0.36, 0.055, 0, 0.13, 0.11],
  [0.595, 0.36, 0.055, 0, 0.13, 0.11],
  [0.25, 0.35, 0.05, 0, 0.2, 0.18],
  [0.75, 0.35, 0.05, 0, 0.2, 0.18],
  [0.43, 0.303, 0.026, 0.2, 0.2, 0.12],
  [0.57, 0.303, 0.026, 0.2, 0.2, 0.12],
];
/** Spots of pigment: how many lie across the map, how many of the places have one, how large (share of a place) and how dark. */
const SPOTS = [
  [120, 0.3, 0.26, 0.2],
  [48, 0.1, 0.2, 0.42],
] as const;
const PIGMENT = /* glsl */ `
    if (vMapUv.y < 0.6) {
      // skin alone, no hair: warm, and neither grey nor black
      float tone = clamp((diffuseColor.r - diffuseColor.b) / max(diffuseColor.r, 1e-3) * 4.0 - 1.0, 0.0, 1.0) * smoothstep(0.03, 0.12, diffuseColor.r);
      ${ZONES.map(([u, v, reach, ...taken]) => `diffuseColor.rgb *= 1.0 - tone * exp(-dot(vMapUv - vec2(${f(u)}, ${f(v)}), vMapUv - vec2(${f(u)}, ${f(v)})) * ${f(1 / (reach * reach))}) * vec3(${taken.map(f).join(', ')});`).join('\n      ')}
      ${SPOTS.map(([across, share, large, dark], k) => `{
        vec2 place = vMapUv * ${f(across)} + ownSkin * ${f(17.3 + 5 * k)};
        vec2 cell = floor(place);
        vec2 middle = 0.3 + 0.4 * vec2(blotchAt(cell + 3.1), blotchAt(cell + 11.7));
        float size = ${f(large)} * (0.5 + 0.5 * blotchAt(cell + 23.9));
        float spot = step(blotchAt(cell + 41.3), ${f(share)}) * (1.0 - smoothstep(size * 0.45, size, distance(place - cell, middle)));
        diffuseColor.rgb *= 1.0 - tone * spot * ${f(dark)} * vec3(0.75, 1.0, 1.15);
      }`).join('\n      ')}
    }`;
/** The skin's blotches: `oily` from 0 to 1, for its gloss too. */
const BLOTCHED = /* glsl */ `
    float oily = 0.6 * blotched(vMapUv * ${f(BLOTCHES)}) + 0.4 * blotched(vMapUv * ${f(BLOTCHES * 2.7)} + 7.3);
    float flushed = blotched(vMapUv * ${f(BLOTCHES * 0.6)} + 31.7) - 0.5;
    diffuseColor.rgb *= 1.0 + ${f(BLOTCH)} * ((oily - 0.5) * 2.0 + flushed * vec3(0.6, -1.2, -1.0));`;
const colors = (skin: boolean) => /* glsl */ `#include <color_fragment>
  #ifdef USE_MAP
    float here = pictured(vMapUv, 0.0);
    diffuseColor.rgb *= mix(1.0, clamp(here / max(0.01, pictured(vMapUv, 3.5)), 0.45, 1.25), ${f(CREASE)});${skin ? BLOTCHED + PIGMENT : ''}
  #endif
  {
    vec3 worn = diffuseColor.rgb;
    float grey = dot(worn, ${LUMA});
    float apart = ${max3('worn')} - min(worn.r, min(worn.g, worn.b));
    float warm = step(worn.g, worn.r) * clamp((worn.g - worn.b) / max(apart, 1e-4) / 0.2, 0.0, 1.0);
    float chroma = apart / sqrt(max(${max3('worn')}, 1e-4)) / (${f(STRONG)} * mix(1.0, ${f(WARM)}, warm));
    diffuseColor.rgb = ${f(LIGHT)} * mix(vec3(grey), worn, ${f(COLOR)} / sqrt(1.0 + chroma * chroma * chroma));
  }`;
const TILT = /* glsl */ `#include <normal_fragment_maps>
  #if defined(USE_MAP) && defined(USE_NORMALMAP_TANGENTSPACE)
  {
    vec2 texel = 1.0 / vec2(textureSize(map, 0));
    vec2 slope = vec2(pictured(vMapUv + vec2(texel.x, 0.0), 0.0) - pictured(vMapUv - vec2(texel.x, 0.0), 0.0), pictured(vMapUv + vec2(0.0, texel.y), 0.0) - pictured(vMapUv - vec2(0.0, texel.y), 0.0)) / (here + 0.04);
    slope = clamp(slope, -1.0, 1.0) * ${f(RELIEF)};
    normal = normalize(normal - tbn[0] * slope.x - tbn[1] * slope.y);
  }
  #endif`;
const wet = `(vMapUv.x > ${f(EYE[0])} && vMapUv.x < ${f(EYE[1])} && vMapUv.y > ${f(EYE[2])} && vMapUv.y < ${f(EYE[3])})`;
const lamps = (skin: boolean) => /* glsl */ `#include <lights_fragment_end>
  {
    float lit = arriving * ${f(TYPICAL / Math.PI)};
    if (lit > ${f(KNEE)}) reflectedLight.directDiffuse *= (${f(KNEE)} + (lit - ${f(KNEE)}) / (1.0 + (lit - ${f(KNEE)}) / ${f(ROOM)})) / lit;
    float most = ${skin ? `${wet} ? 1.5 : ` : ''}${f(GLINT)};
    reflectedLight.directSpecular *= min(1.0, most / max(1e-4, ${max3('reflectedLight.directSpecular')}));
    float open = clamp(1.0 - vShade, 0.0, 1.0);
    vec3 own = ${skin ? 'pow(vec3(open), vec3(0.8, 1.15, 1.3))' : 'vec3(open)'};
    float up = 0.5 + 0.5 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), own, ${f(SELF[1])}) * mix(${f(UNDER)}, 1.0, up);
  }`;

/** Puts the rule into a person's shader (for a material with a hook of its own, see view/crowd): `skin` a head's, `name` whose. */
export function personShader(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }, skin: boolean, name = '') {
  // whose skin it is: every name has its spots elsewhere
  shader.uniforms.ownSkin = { value: [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 101, 7) };
  shader.vertexShader = HEAD_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', OPEN_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <color_fragment>', colors(skin))
    .replace('#include <lights_physical_pars_fragment>', reached(skin))
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${skin ? `\n#ifdef USE_MAP\nroughnessFactor *= mix(1.2, 0.75, oily);\nif ${wet} roughnessFactor = ${f(WET)};\n#endif` : ''}`)
    .replace('#include <normal_fragment_maps>', TILT)
    .replace('#include <lights_fragment_end>', lamps(skin));
}

/** Whether a person's material is a head's, the map with the eyes in it. */
export const isHead = (material: THREE.Material) => /_head$/.test(material.name);
/** Whether a person's material is loose hair, laid on in strips cut out by their map. */
export const isHair = (material: THREE.Material) => /_opacity$/.test(material.name);
/** A strip of hair takes the light by the way it lies on the head, whichever of its sides is seen: turned with the side, strips wound the other way would stand black among the rest. */
export const OWN_NORMAL = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
/** Whether a material is a person's skin, hair or cloth: lit, and no metal. */
export const isWorn = (material: THREE.Material): material is THREE.MeshStandardMaterial => material instanceof THREE.MeshStandardMaterial && material.metalness < 0.5;

/** Teaches a person's material the rule. A clone of it has to be taught again: three.js copies no hooks. */
export function wornLook<M extends THREE.Material>(material: M): M {
  if (!isWorn(material)) return material;
  const skin = isHead(material);
  const hair = isHair(material);
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    personShader(shader, skin, material.name);
    if (hair) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', OWN_NORMAL);
  };
  material.customProgramCacheKey = () => (skin ? 'person-head' : hair ? 'person-hair' : 'person');
  return material;
}

/** How bright the lit rings in the hostesses' eyes are: a glimmer in the iris, never a lamp in the face. */
const IRIS = 0.22;

/**
 * The thin ends of loose hair, laid over it as what they are, half see-through: its strips are cut
 * where their map is half clear, so that they hide each other in the right order, and cut hard
 * alone every hairline and every tip would end in teeth.
 */
function thinEnds(hair: THREE.Mesh, material: THREE.Material): THREE.Mesh {
  const soft = hair.clone(false);
  soft.name = `${hair.name}_ends`;
  soft.material = wornLook(Object.assign(material.clone(), { alphaTest: 0.02, alphaToCoverage: false, transparent: true, depthWrite: false, forceSinglePass: true }));
  return soft;
}

/** Every part of a figure, as it is fetched. */
export function personLook<T extends THREE.Object3D>(figure: T): T {
  const ends: [THREE.Object3D, THREE.Mesh][] = [];
  figure.traverse((part) => {
    if (part instanceof THREE.Mesh) for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
      if (material instanceof THREE.MeshStandardMaterial && material.name.endsWith('_iris')) material.emissiveIntensity = IRIS;
      // loose hair lets the light through: cast by its strips as if they were sheets, shadows would lie on the head as black bands; what a fringe does keep out stands in the figure's own shade
      if (isHair(material)) {
        part.userData.shadowless = true;
        // the strands' edges eased over a pixel's samples, where the picture has any: cut hard they stand as teeth
        material.alphaToCoverage = true;
        if (part.parent && !Array.isArray(part.material)) ends.push([part.parent, thinEnds(part, material)]);
      }
      wornLook(material);
    }
  });
  for (const [parent, soft] of ends) parent.add(soft);
  return figure;
}
