import * as THREE from 'three';
import { hazeUniforms } from './haze';

/**
 * The sky's light on metal. three.js gives an ambient or a sky light to a material's paint only,
 * never to its metal: a hull of worn plating would be black wherever the sun does not reach, up to
 * the edge of its shadow. Worn metal scatters the light around it as paint does, in its own color,
 * so a metal without a reflection map of its own takes the scene's sky here, and its shade is as
 * dark as the place's sky is. Nothing has to glow by itself to show its shape.
 */
export const METAL_IN_SKYLIGHT = /* glsl */ `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse ) && ! defined( USE_ENVMAP )
	reflectedLight.indirectSpecular += irradiance * RECIPROCAL_PI * diffuseColor.rgb * metalnessFactor;
#endif
`;

/** Puts it into every lit material's shader, once for the page. */
export function installSkylight() {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  if (!chunks.lights_fragment_end.includes(METAL_IN_SKYLIGHT)) chunks.lights_fragment_end += METAL_IN_SKYLIGHT;
}

/**
 * Holds the sun's glint in a polish at `most` (linear, before the tone mapping, a white wall in the
 * sun about 1): flat armor is a mirror hundreds of meters long, and the sun caught in it at a low
 * angle would shine a thousand times as bright, the bloom washing the whole ship away in white.
 * Dimmed as a whole: cut channel by channel, a glint on gold would turn white. GLSL to follow
 * three.js's lights.
 */
export const heldGlint = (most: number) => {
  const held = (light: string) => `${light} *= min( 1.0, ${most.toFixed(2)} / max( 1e-4, max( ${light}.r, max( ${light}.g, ${light}.b ) ) ) );`;
  return /* glsl */ `
  ${held('reflectedLight.directSpecular')}
  #ifdef USE_CLEARCOAT
    ${held('clearcoatSpecularDirect')}
  #endif`;
};

/** A material whose sun's glint never shines brighter than `most` (see heldGlint). */
export function glintHeld<M extends THREE.Material>(material: M, most: number): M {
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${heldGlint(most)}`);
  };
  material.customProgramCacheKey = () => `glint-held:${most}`;
  return material;
}
