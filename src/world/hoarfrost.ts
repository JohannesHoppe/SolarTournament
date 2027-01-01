import * as THREE from 'three';
import { hazeUniforms } from '../view/haze';

/**
 * Hoarfrost over a whole room (the Wren's cabin, world/wren): the last air of a holed hull, frozen
 * out on everything in it. A crust of feathered crystals in the shader, by where a surface lies and
 * which way it faces: thick on what faces up, thin on what faces down, in patches and ferns, so
 * what lies under it still shows through; its crystals catch the lamps. Looks only.
 */

const NOISE = /* glsl */ `
float hoarHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
// turned out of the axes, so no cell's edge ever runs along a box's
const mat3 HOAR_TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
float hoarNoise(vec3 p) {
  p = HOAR_TURN * p;
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hoarHash(i), hoarHash(i + vec3(1, 0, 0)), f.x), mix(hoarHash(i + vec3(0, 1, 0)), hoarHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hoarHash(i + vec3(0, 0, 1)), hoarHash(i + vec3(1, 0, 1)), f.x), mix(hoarHash(i + vec3(0, 1, 1)), hoarHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

/** The frost's cover here (0..1) and its feathers, laid over the color, the roughness and the metal under it. */
const COVER = /* glsl */ `#include <metalnessmap_fragment>
  float hoarUp = gl_FrontFacing ? vHoarUp : -vHoarUp;
  float hoarPatch = hoarNoise(vHoarAt * 0.16) * 0.6 + hoarNoise(vHoarAt * 0.45) * 0.4;
  float hoarFern = hoarNoise(vHoarAt * vec3(2.6, 0.9, 2.6)) * 0.55 + hoarNoise(vHoarAt * 6.5) * 0.45;
  float hoar = smoothstep(0.3, 0.75, hoarPatch * 0.7 + hoarFern * 0.35 + 0.3 * hoarUp + hoarAmount - 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.78, 0.86) * (0.72 + 0.4 * hoarFern), hoar * 0.86);
  roughnessFactor = mix(roughnessFactor, 0.78, hoar);
  metalnessFactor *= 1.0 - hoar;`;

/** The crust's relief, and single crystals turned their own way, that catch a lamp now and then as the eye moves. */
const RELIEF = /* glsl */ `#include <normal_fragment_maps>
  {
    vec3 grain = vec3(hoarNoise(vHoarAt * 7.0), hoarNoise(vHoarAt * 7.0 + 19.0), hoarNoise(vHoarAt * 7.0 + 37.0)) - 0.5;
    normal = normalize(normal + grain * 0.5 * hoar);
  }`;
const SPARK = /* glsl */ `#include <lights_fragment_end>
  {
    vec3 grainAt = HOAR_TURN * vHoarAt * 9.0;
    vec3 cell = floor(grainAt);
    float crystal = 1.0 - smoothstep(0.1, 0.45, length(grainAt - cell - 0.5));
    vec3 facet = normalize(vec3(hoarHash(cell), hoarHash(cell + 17.0), hoarHash(cell + 31.0)) - 0.5);
    float spark = pow(abs(dot(facet, normalize(vViewPosition))), 60.0) * step(0.8, hoarHash(cell + 5.0)) * hoar * crystal;
    reflectedLight.directSpecular += spark * 1.6 * reflectedLight.directDiffuse;
  }`;

/** Lays the frost into a compiled material's shader, `amount` as in hoary; `scale` units to one of the shape's own (a figure is built in meters). */
export function hoarShader(shader: THREE.WebGLProgramParametersWithUniforms, amount: number, scale = 1) {
  shader.uniforms.hoarAmount = { value: amount };
  shader.uniforms.hoarScale = { value: scale };
  shader.vertexShader = `varying vec3 vHoarAt;\nvarying float vHoarUp;\nuniform float hoarScale;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHoarAt = position * hoarScale;\n  vHoarUp = normal.y;')}`;
  shader.fragmentShader = `varying vec3 vHoarAt;\nvarying float vHoarUp;\nuniform float hoarAmount;\n${NOISE}${shader.fragmentShader
    .replace('#include <metalnessmap_fragment>', COVER)
    .replace('#include <normal_fragment_maps>', RELIEF)
    .replace('#include <lights_fragment_end>', SPARK)}`;
}

const frosted = new Map<string, THREE.Material>();

/** A material under the frost, `amount` more or less of it than a floor has (0: a floor nearly white, a ceiling nearly clear). */
export function hoary(under: THREE.MeshStandardMaterial, amount = 0): THREE.MeshStandardMaterial {
  const key = `${under.uuid}:${amount}`;
  let made = frosted.get(key) as THREE.MeshStandardMaterial | undefined;
  if (made) return made;
  const material = (made = under.clone());
  const before = under.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    hazeUniforms(shader, material);
    hoarShader(shader, amount);
  };
  material.customProgramCacheKey = () => `hoar:${under.customProgramCacheKey()}`;
  frosted.set(key, material);
  return material;
}

/** Lays the frost over everything lit under `root`; what shines by itself and what is glass stays clear. */
export function frostOver(root: THREE.Object3D, amount = 0) {
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const material: unknown = part.material;
    if (material instanceof THREE.MeshStandardMaterial && !material.transparent) part.material = hoary(material, part.userData.hoar ?? amount);
  });
}
