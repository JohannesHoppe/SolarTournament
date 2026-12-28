import * as THREE from 'three';

/**
 * A light costs only the pixels it reaches. The lit shaders of three.js reckon every light of the
 * scene in every pixel: a lamp's whole reflection off the surface, and then times nothing where the
 * pixel lies past its reach or outside its cone, or where the light is off, as most of the ships'
 * drive lights are most of the time. The shader knows by then that none of the light arrives
 * (`directLight.visible`), so it skips the reflection there; the picture is the same to the bit.
 * Set once, before the first shader is compiled, for every lit material.
 */
const RECKONED = 'RE_Direct( directLight,';

/** `chunk` (three.js's `lights_fragment_begin`) with every light's reflection reckoned only where its light arrives. */
export const reachedOnly = (chunk: string) => chunk.replaceAll(`\t\t${RECKONED}`, `\t\tif ( directLight.visible ) ${RECKONED}`);

/**
 * The `decay` of a light that is a ball of fire and no point (view/blastlight): it falls off by the
 * square of the distance as any other, but within WIDE of its reach it grows no brighter, for one
 * stands inside its glow there. A point's light grows without bound, and burns steel, ice and frost
 * close by out to flat white.
 */
export const WIDE_LIGHT = -2;
const WIDE = 0.14;
const FALLOFF = 'float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );';
/** `chunk` (three.js's `lights_pars_begin`) with the falloff of a wide light. */
export const wideLights = (chunk: string) => chunk.replace(FALLOFF, `float distanceFalloff = decayExponent < 0.0 ? 1.0 / ( lightDistance * lightDistance + pow2( ${WIDE.toFixed(2)} * cutoffDistance ) ) : 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );`);

THREE.ShaderChunk.lights_pars_begin = wideLights(THREE.ShaderChunk.lights_pars_begin);
THREE.ShaderChunk.lights_fragment_begin = reachedOnly(THREE.ShaderChunk.lights_fragment_begin);
