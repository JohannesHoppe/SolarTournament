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
 *   lamp is set for, and would burn out; past KNEE it gains less and less, up to KNEE + ROOM.
 *
 * And a face is no doll's: its life comes from what the figures' own maps hardly have.
 *
 * - The shade a figure throws on itself (`_shade`, reckoned into the files by tools/people/shade.ts):
 *   eye sockets, under the nose and the chin, the neck in its collar. In skin it is warm, since
 *   light creeps through it; and what faces the floor gets less light than what faces the lamps.
 * - The relief its photograph shows: a wrinkle, a pore, stubble and a seam are darker than what is
 *   beside them, so the picture's own light and dark tilt the surface, and deepen its creases.
 * - Skin is never one even tone: it is blotched, redder here and sallower there (BLOTCH), and
 *   oily in patches.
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
export const KNEE = 0.3;
export const ROOM = 0.45;
/** A glint on skin, leather or a button is no brighter than this. */
export const GLINT = 0.3;
/** How far the picture's light and dark tilts the surface, and how much of its creases' dark is laid on top. */
const RELIEF = 0.55;
const CREASE = 0.55;
/** The share of the lamps' light, and of the room's, that the figure's own shade takes. */
const SELF = [0.65, 0.85] as const;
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
const HEAD_VERTEX = 'attribute float _shade;\nvarying float vShade;\n';
const HEAD_FRAGMENT = /* glsl */ `varying float vShade;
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
/** The skin's blotches: `oily` from 0 to 1, for its gloss too. */
const BLOTCHED = /* glsl */ `
    float oily = 0.6 * blotched(vMapUv * ${f(BLOTCHES)}) + 0.4 * blotched(vMapUv * ${f(BLOTCHES * 2.7)} + 7.3);
    float flushed = blotched(vMapUv * ${f(BLOTCHES * 0.6)} + 31.7) - 0.5;
    diffuseColor.rgb *= 1.0 + ${f(BLOTCH)} * ((oily - 0.5) * 2.0 + flushed * vec3(0.6, -1.2, -1.0));`;
const colors = (skin: boolean) => /* glsl */ `#include <color_fragment>
  #ifdef USE_MAP
    float here = pictured(vMapUv, 0.0);
    diffuseColor.rgb *= mix(1.0, clamp(here / max(0.01, pictured(vMapUv, 3.5)), 0.45, 1.25), ${f(CREASE)});${skin ? BLOTCHED : ''}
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
    float lit = ${max3('reflectedLight.directDiffuse')};
    if (lit > ${f(KNEE)}) reflectedLight.directDiffuse *= (${f(KNEE)} + (lit - ${f(KNEE)}) / (1.0 + (lit - ${f(KNEE)}) / ${f(ROOM)})) / lit;
    float most = ${skin ? `${wet} ? 1.5 : ` : ''}${f(GLINT)};
    reflectedLight.directSpecular *= min(1.0, most / max(1e-4, ${max3('reflectedLight.directSpecular')}));
    float open = clamp(1.0 - vShade, 0.0, 1.0);
    vec3 own = ${skin ? 'pow(vec3(open), vec3(0.8, 1.15, 1.3))' : 'vec3(open)'};
    float up = 0.5 + 0.5 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    vec3 taken = mix(vec3(1.0), own, ${f(SELF[0])}) * mix(${f(UNDER)}, 1.0, up);
    reflectedLight.directDiffuse *= taken;
    reflectedLight.directSpecular *= open;
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), own, ${f(SELF[1])}) * mix(${f(UNDER)}, 1.0, up);
  }`;

/** Puts the rule into a person's shader (for a material with a hook of its own, see view/crowd): `skin` a head's. */
export function personShader(shader: { vertexShader: string; fragmentShader: string }, skin: boolean) {
  shader.vertexShader = HEAD_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = _shade;');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${HEAD_FRAGMENT}void main() {`)
    .replace('#include <color_fragment>', colors(skin))
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${skin ? `\n#ifdef USE_MAP\nroughnessFactor *= mix(1.2, 0.75, oily);\nif ${wet} roughnessFactor = ${f(WET)};\n#endif` : ''}`)
    .replace('#include <normal_fragment_maps>', TILT)
    .replace('#include <lights_fragment_end>', lamps(skin));
}

/** Whether a person's material is a head's, the map with the eyes in it. */
export const isHead = (material: THREE.Material) => /_head$/.test(material.name);
/** Whether a material is a person's skin, hair or cloth: lit, and no metal. */
export const isWorn = (material: THREE.Material): material is THREE.MeshStandardMaterial => material instanceof THREE.MeshStandardMaterial && material.metalness < 0.5;

/** Teaches a person's material the rule. A clone of it has to be taught again: three.js copies no hooks. */
export function wornLook<M extends THREE.Material>(material: M): M {
  if (!isWorn(material)) return material;
  const skin = isHead(material);
  if (/_strand$/.test(material.name)) {
    // single hairs combed over a bald head, each finer than a pixel: laid over the scalp softly,
    // never cut out whole or not at all, which leaves black crumbs of them
    material.transparent = true;
    material.alphaTest = 0;
    material.depthWrite = false;
  }
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    personShader(shader, skin);
  };
  material.customProgramCacheKey = () => (skin ? 'person-head' : 'person');
  return material;
}

/** Every part of a figure, as it is fetched. */
export function personLook<T extends THREE.Object3D>(figure: T): T {
  figure.traverse((part) => {
    if (part instanceof THREE.Mesh) for (const material of Array.isArray(part.material) ? part.material : [part.material]) wornLook(material);
  });
  return figure;
}
