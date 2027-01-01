import * as THREE from 'three';
import { hazeUniforms } from './haze';

/**
 * The sky's light on metal. three.js gives an ambient or a sky light to a material's paint only,
 * never to its metal: a hull of worn plating would be black wherever the sun does not reach, up to
 * the edge of its shadow. Worn metal scatters the light around it as paint does, in its own color,
 * so a metal without a reflection map of its own takes the scene's sky here, and one with a map
 * the more of it the rougher it is: polished it shows its mirror, rough the sky. Its shade is as
 * dark as the place's sky is. Nothing has to glow by itself to show its shape.
 */
export const METAL_IN_SKYLIGHT = /* glsl */ `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
	#ifdef USE_ENVMAP
		float skyShare = smoothstep( 0.35, 0.7, material.roughness );
	#else
		float skyShare = 1.0;
	#endif
	reflectedLight.indirectSpecular += skyShare * irradiance * RECIPROCAL_PI * diffuseColor.rgb * metalnessFactor;
#endif
`;

/**
 * The brightest a surface throws the sun back as a glint, by how rough it is (linear, a white wall
 * in the sun about 1): polish flashes, plain steel shines, and dust, rock and worn paint never
 * outshine their own color, however flat the sun grazes them. three.js knows no such bound: a flat
 * face hundreds of meters long caught at a low angle blazes as a lamp. It holds for every lit
 * material by itself, so no new one has to ask for it; one that is to flash less says so
 * (glintHeld), and only what is meant to dazzle (ice, frost, a sea) opts out with `#define DAZZLES`.
 */
const POLISH_GLINT = 3;
const ROUGH_GLINT = 0.2;
const POLISHED = 0.15;
/**
 * What of that bound holds for paint, glass, cloth and skin under a room's lamps (the only
 * spotlights there are): what is polished there mirrors the room itself, its lamps in it
 * (RoomMirror in view/mirror), so a lamp's glint on top is the same lamp twice, and on a wall or
 * a pane it stands as a glowing ball where nothing hangs. Metal keeps its whole glint, the lacquer over it does not.
 * There the bound is approached softly, never cut: a glint cut off flat is a disc with an edge.
 */
const LAMP_ON_PAINT = 0.07;
const ROUGH = 0.65;
export const GLINT_BY_ROUGHNESS = /* glsl */ `
#if defined( STANDARD ) && ! defined( DAZZLES )
	{
		float glintBound = mix( ${POLISH_GLINT.toFixed(2)}, ${ROUGH_GLINT.toFixed(2)}, sqrt( smoothstep( ${POLISHED.toFixed(2)}, ${ROUGH.toFixed(2)}, material.roughness ) ) );
		#if NUM_SPOT_LIGHTS > 0
			glintBound *= mix( ${LAMP_ON_PAINT.toFixed(2)}, 1.0, metalnessFactor );
		#endif
		vec3 glintSeen = reflectedLight.directSpecular;
		float glintPeak = max( glintSeen.r, max( glintSeen.g, glintSeen.b ) );
		#if NUM_SPOT_LIGHTS > 0
			reflectedLight.directSpecular *= mix( glintBound / ( glintBound + glintPeak ), min( 1.0, glintBound / max( 1e-4, glintPeak ) ), metalnessFactor );
		#else
			reflectedLight.directSpecular *= min( 1.0, glintBound / max( 1e-4, glintPeak ) );
		#endif
		#ifdef USE_CLEARCOAT
			float coatBound = mix( ${POLISH_GLINT.toFixed(2)}, ${ROUGH_GLINT.toFixed(2)}, sqrt( smoothstep( ${POLISHED.toFixed(2)}, ${ROUGH.toFixed(2)}, material.clearcoatRoughness ) ) );
			float coatMost = max( clearcoatSpecularDirect.r, max( clearcoatSpecularDirect.g, clearcoatSpecularDirect.b ) );
			#if NUM_SPOT_LIGHTS > 0
				coatBound *= ${LAMP_ON_PAINT.toFixed(2)};
				clearcoatSpecularDirect *= coatBound / ( coatBound + coatMost );
			#else
				clearcoatSpecularDirect *= min( 1.0, coatBound / max( 1e-4, coatMost ) );
			#endif
		#endif
	}
#endif
`;

/**
 * The brightest a surface can be (linear, before the tone mapping; the sun's own face is far under
 * it): where a triangle is seen on its very edge, a relief's slope comes out as a division by
 * nothing, and one such pixel, endlessly bright, is blown up by the bloom to a white blot over
 * half the picture. What is no number, or beyond this, is no light.
 */
const BRIGHTEST = 1000;
export const NO_ENDLESS_LIGHT = /* glsl */ `
	if ( ! ( dot( abs( outgoingLight ), vec3( 1.0 ) ) < ${BRIGHTEST.toFixed(1)} ) ) outgoingLight = vec3( 0.0 );
`;

/** Puts the sky's light on metal and the bound of a glint into every lit material's shader, and the end of endless light into every one, once for the page. */
export function installSkylight() {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  if (!chunks.lights_fragment_end.includes(METAL_IN_SKYLIGHT)) chunks.lights_fragment_end += METAL_IN_SKYLIGHT + GLINT_BY_ROUGHNESS;
  if (!chunks.opaque_fragment.includes(NO_ENDLESS_LIGHT)) chunks.opaque_fragment = NO_ENDLESS_LIGHT + chunks.opaque_fragment;
}

/**
 * Holds the sun's glint in a polish at `most` (linear, before the tone mapping, a white wall in the
 * sun about 1): flat armor is a mirror hundreds of meters long, and the sun caught in it at a low
 * angle would shine a thousand times as bright, the bloom washing the whole ship away in white.
 * Dimmed as a whole: cut channel by channel, a glint on gold would turn white. GLSL to follow
 * three.js's lights.
 */
export const heldGlint = (most: number | string) => {
  const cap = typeof most === 'number' ? most.toFixed(2) : most;
  const held = (light: string) => `${light} *= min( 1.0, ${cap} / max( 1e-4, max( ${light}.r, max( ${light}.g, ${light}.b ) ) ) );`;
  return /* glsl */ `
  ${held('reflectedLight.directSpecular')}
  #ifdef USE_CLEARCOAT
    ${held('clearcoatSpecularDirect')}
  #endif`;
};

/**
 * A material whose sun's glint never shines brighter than `most` (see heldGlint), whatever its
 * shader does besides: the hook it has runs first. The cap is a uniform, so materials that differ
 * in it alone share a program.
 */
export function glintHeld<M extends THREE.Material>(material: M, most: number): M {
  const before = material.onBeforeCompile;
  const key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey() : '';
  const cap = { value: most };
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    hazeUniforms(shader, material);
    shader.uniforms.glintMost = cap;
    shader.fragmentShader = `uniform float glintMost;\n${shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${heldGlint('glintMost')}`)}`;
  };
  material.customProgramCacheKey = () => `glint-held:${key}`;
  return material;
}

/**
 * Lacquer polished to a mirror: a clear coat that throws back `share` of the light head on, where a
 * common one throws back a twenty-fifth, so whoever flies past the elite's armor sees themselves in it.
 */
export function mirrorPolished<M extends THREE.MeshPhysicalMaterial>(material: M, share: number): M {
  const before = material.onBeforeCompile;
  const key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey() : '';
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    hazeUniforms(shader, material);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n\tmaterial.clearcoatF0 = vec3( ${share.toFixed(3)} );\n#endif`);
  };
  material.customProgramCacheKey = () => `mirror-polished:${share}:${key}`;
  return material;
}
