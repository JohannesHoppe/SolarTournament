import * as THREE from 'three';

/**
 * How a lamp's shadow is read from its map: nineteen taps, the middle and fixed rings round it, each
 * filtered over four texels by the hardware, so an edge fades evenly. three.js takes five taps
 * turned by a noise from pixel to pixel, which a wide shadow close to the eye (a bowl on a table)
 * shows as a screen of dots. Where the middle and the outer ring's six agree, the rest is not read:
 * most of a room lies wholly in the light or wholly in the shade.
 */
const RINGS: readonly (readonly [count: number, radius: number, turned: number])[] = [
  [6, 1, 0],
  [6, 1, 0.5],
  [6, 0.5, 0.25],
];
/** The taps besides the middle one (shares of the shadow's radius); on a hexagon's corners and between them, its cosines and sines written out. */
export const LAMP_TAPS: readonly (readonly [number, number])[] = RINGS.flatMap(([count, radius, turned]) =>
  Array.from({ length: count }, (_, k) => {
    // a square root's worth of trigonometry: the corners of a hexagon, a point `turned` of the way to the next one, back onto the ring
    const corner = (n: number): [number, number] => ([[1, 0], [0.5, Math.sqrt(0.75)], [-0.5, Math.sqrt(0.75)], [-1, 0], [-0.5, -Math.sqrt(0.75)], [0.5, -Math.sqrt(0.75)]] as [number, number][])[n % 6];
    const [a, b] = [corner(k), corner(k + 1)];
    const [x, y] = [a[0] + (b[0] - a[0]) * turned, a[1] + (b[1] - a[1]) * turned];
    const scale = radius / Math.sqrt(x * x + y * y);
    return [x * scale, y * scale] as const;
  }),
);
/** The taps that decide whether the rest is read. */
const FIRST = 6;

const READ = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
		const vec2 LAMP_TAPS[ ${LAMP_TAPS.length} ] = vec2[ ${LAMP_TAPS.length} ]( ${LAMP_TAPS.map(([x, y]) => `vec2( ${x.toFixed(5)}, ${y.toFixed(5)} )`).join(', ')} );

		float getLampShadow( sampler2DShadow shadowMap, vec2 mapSize, float intensity, float bias, float radius, vec4 coord ) {
			vec3 at = coord.xyz / coord.w;
			at.z += bias;
			if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) return 1.0;
			vec2 wide = radius / mapSize;
			float lit = texture( shadowMap, at );
			for ( int i = 0; i < ${FIRST}; i ++ ) lit += texture( shadowMap, vec3( at.xy + LAMP_TAPS[ i ] * wide, at.z ) );
			if ( lit < 0.001 ) return 1.0 - intensity;
			if ( lit > ${(FIRST + 1 - 0.001).toFixed(3)} ) return 1.0;
			for ( int i = ${FIRST}; i < ${LAMP_TAPS.length}; i ++ ) lit += texture( shadowMap, vec3( at.xy + LAMP_TAPS[ i ] * wide, at.z ) );
			return mix( 1.0, lit / ${(LAMP_TAPS.length + 1).toFixed(1)}, intensity );
		}
	#else
		#define getLampShadow getShadow
	#endif
#endif
`;

const chunks = THREE.ShaderChunk as Record<string, string>;
const CALL = 'getShadow( spotShadowMap[ i ]';
// once for three.js, however often this module is loaded (the dev server loads a changed one anew)
if (!chunks.shadowmap_pars_fragment.includes('getLampShadow')) {
  for (const chunk of ['lights_fragment_begin', 'shadowmask_pars_fragment']) {
    if (!chunks[chunk].includes(CALL)) throw new Error(`three.js's ${chunk} reads a spotlight's shadow otherwise`);
    chunks[chunk] = chunks[chunk].replace(CALL, 'getLampShadow( spotShadowMap[ i ]');
  }
  chunks.shadowmap_pars_fragment += READ;
}
