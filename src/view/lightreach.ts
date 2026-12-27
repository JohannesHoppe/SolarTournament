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

THREE.ShaderChunk.lights_fragment_begin = reachedOnly(THREE.ShaderChunk.lights_fragment_begin);
