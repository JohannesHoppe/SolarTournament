import * as THREE from 'three';
import { SHIP_MIRROR_GLSL } from '../view/shipmirror';

/**
 * How a world's ice answers the light, laid over the ground's layers. Ice lies in two states side
 * by side: under frost it is white and dull, and its crystals glitter, each lit up for a moment
 * where its face mirrors the sun to the eye; blown or broken bare it is a dark, blue, polished
 * glass: one looks into it, at the cracks frozen in beneath its surface, and it mirrors what stands
 * over it, the giant planet, the sunlit land along the horizon and the sun itself, whose path on it
 * blinds whoever flies at it. All of it is light that falls on the ice: in shadow no glint and no
 * path, and the mirror only what is there to be mirrored. Looks only.
 */

/** The giant planet the ice mirrors (see mirrorGiant): where it stands (a unit vector) and the cosine of its half angle, and its light; none where that cosine is NO_GIANT. */
const NO_GIANT = 2;
const frostGiant = { value: new THREE.Vector4(0, 1, 0, NO_GIANT) };
const frostGiantLight = { value: new THREE.Color() };
/** The ice mirrors a planet at `at` from the field's middle, `size` its radius (units), in the light of `color`; none without. */
export function mirrorGiant(at?: THREE.Vector3, size = 0, color: THREE.ColorRepresentation = 0) {
  if (!at) {
    frostGiantLight.value.set(0);
    return void frostGiant.value.set(0, 1, 0, NO_GIANT);
  }
  const far = at.length();
  frostGiant.value.set(at.x / far, at.y / far, at.z / far, Math.sqrt(1 - (size / far) * (size / far)));
  frostGiantLight.value.set(color);
}
/** What a frosted shader reads (see frosted). */
export const FROST_VALUES = { frostGiant, frostGiantLight };

/** The grains' cells are as many pixels wide (up to twice that): a grain is a dot of a pixel or two at every distance, so near and far ice sparkle alike and none crawls. */
const GRAIN_PIXELS = 9;
/** The smallest cell (units, 40 cm). */
const GRAIN_CELL = 8;
/** How bright a grain's glint is and how the sun's path lies on bare ice, shares of the sun's light. */
const GRAIN_LIGHT = 8;
const BARE_LIGHT = 2;
/** How sharply a grain's face mirrors, and how sharply bare ice does (the exponents of their lobes). */
const GRAIN_SHARPNESS = 90;
const BARE_SHARPNESS = 260;
/** The patches of bare ice are some this wide (units, 45 m). */
const BARE_PATCH = 900;
/** From which height of the noise that lays them the ice is bare (0..1, the higher the fewer), and over how much of it a patch's rim runs out. */
const BARE_FROM = 0.36;
const BARE_RIM = 0.34;
/** The same where fresh snow keeps falling (the define FROST_SNOW): hardly any ice is bare. */
const SNOWED_FROM = 0.62;
/** On a wall they run down it, longer than wide by one over this. */
const RUN = 0.22;

/** Bare ice in the light: what little of it comes back out of its depth, nearly black with a trace of blue (a middling blue lies on the ground like patches of paint), and the grey-white of a crack in it. */
const DEEP = 'vec3( 0.017, 0.032, 0.046 )';
const CRACKED = 'vec3( 0.3, 0.37, 0.42 )';
/** How deep the cracks lie that one sees in it (units: 2 m, 7 m), and how far their tile spans (units, 260 m). */
const DEPTHS = [40, 140] as const;
const CRACK_TILE = 5200;

const FROST_PARS = /* glsl */ `
uniform vec4 frostGiant;
uniform vec3 frostGiantLight;
vec3 frostSmooth;
vec3 frostFacet[ 2 ];
float frostSpot[ 2 ];
float frostBare;
vec3 frostHash( vec3 p ) {
	p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
	p += dot( p, p.yxz + 33.33 );
	return fract( ( p.xxy + p.yxx ) * p.zyx );
}
float frostNoise( vec3 p ) {
	vec3 i = floor( p );
	vec3 f = p - i;
	f = f * f * ( 3.0 - 2.0 * f );
	vec2 o = vec2( 1.0, 0.0 );
	vec4 low = vec4( frostHash( i ).x, frostHash( i + o.xyy ).x, frostHash( i + o.yxy ).x, frostHash( i + o.xxy ).x );
	vec4 high = vec4( frostHash( i + o.yyx ).x, frostHash( i + o.xyx ).x, frostHash( i + o.yxx ).x, frostHash( i + 1.0 ).x );
	vec4 across = mix( low, high, f.z );
	return mix( mix( across.x, across.y, f.x ), mix( across.z, across.w, f.x ), f.y );
}
// turned out of the world's axes: no wall and no plain runs along the noise's lattice
const mat3 FROST_TURN = mat3( 0.36, 0.48, - 0.8, - 0.8, 0.6, 0.0, 0.48, 0.64, 0.6 );
`;

/** The grains of this pixel's cells at the two sizes nearest to what suits its distance, faded one into the other, and how bare the ice is here. */
const FROST_GRAINS = /* glsl */ `
	{
		vec3 frostUp = normalize( vSideNormal );
		float frostPixel = max( length( dFdx( vSidePos ) ), length( dFdy( vSidePos ) ) );
		float frostSize = max( log2( frostPixel * ${GRAIN_PIXELS.toFixed(1)} / ${GRAIN_CELL.toFixed(1)} ), 0.0 );
		for ( int k = 0; k < 2; k ++ ) {
			float level = floor( frostSize ) + float( k );
			float cellEdge = ${GRAIN_CELL.toFixed(1)} * exp2( level );
			vec3 cells = vSidePos / cellEdge;
			vec3 cell = floor( cells );
			vec3 off = cells - ( cell + 0.25 + 0.5 * frostHash( cell + level * 7.0 ) );
			off -= dot( off, frostUp ) * frostUp;
			float pixel = frostPixel / cellEdge;
			float share = k == 0 ? 1.0 - fract( frostSize ) : fract( frostSize );
			// most crystals are small and dull, a few flash
			float strong = frostHash( cell + 41.0 ).x;
			frostSpot[ k ] = ( 1.0 - smoothstep( 0.3 * pixel, 1.1 * pixel, length( off ) ) ) * share * strong * strong * strong;
			frostFacet[ k ] = normalize( normalMatrix * ( frostUp + ( frostHash( cell + 17.0 + level ) - 0.5 ) * 1.3 ) );
		}
		// the patches lie in space, not on a plane chosen by the slope: they run on over every edge, their rims drawn out, and drawn long downwards, so a wall is bared in runs from its lip to its foot and never in blots
		vec3 patchAt = FROST_TURN * ( vSidePos * vec3( 1.0, ${RUN.toFixed(2)}, 1.0 ) ) / ${BARE_PATCH.toFixed(1)};
		float patchFine = frostNoise( FROST_TURN * patchAt * 5.3 );
		patchAt += 0.7 * vec3( frostNoise( patchAt * 1.7 + 19.0 ), patchFine, frostNoise( patchAt * 1.7 + 47.0 ) );
		// what is too steep to hold frost is mostly bare
		#ifdef FROST_SNOW
			const float bareFrom = ${SNOWED_FROM.toFixed(2)};
		#else
			const float bareFrom = ${BARE_FROM.toFixed(2)};
		#endif
		frostBare = smoothstep( bareFrom, bareFrom + ${BARE_RIM.toFixed(2)}, 0.1 * (1.0 - smoothstep(0.3, 0.8, abs( frostUp.y ) )) + 0.65 * frostNoise( patchAt ) + 0.35 * patchFine );
		#ifdef FROST_DIRTY
			// dust lies on it: neither bare nor glittering there
			float clean = smoothstep( 0.25, 0.7, vColor.g );
			frostBare *= clean;
			frostSpot[ 0 ] *= clean;
			frostSpot[ 1 ] *= clean;
		#endif
		// polished: the ground's own shape, its small relief worn down
		frostSmooth = normalize( mix( normalize( normalMatrix * frostUp ), normal, 0.08 ) );
		vec3 frostSight = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
		vec3 frostInto = refract( - frostSight, frostUp, 0.76 );
		float cracks = 0.0;
		${DEPTHS.map((deep, k) => `{
			vec3 within = vSidePos + frostInto * ${deep.toFixed(1)} / max( 0.3, - dot( frostInto, frostUp ) );
			vec2 withinAt = abs( frostUp.y ) > 0.5 ? within.xz : ( abs( frostUp.x ) > abs( frostUp.z ) ? within.zy : within.xy );
			// two walls that face each other never show the same crack
			withinAt = frostUp.x + frostUp.z < 0.0 ? withinAt : vec2( 0.6 * withinAt.x + 0.8 * withinAt.y, 0.8 * withinAt.x - 0.6 * withinAt.y ) + 1900.0;
			cracks += ${(0.75 - 0.35 * k).toFixed(2)} * smoothstep( 0.36, 0.85, 1.0 - 2.0 * texture2D( soilMap, withinAt / ${(CRACK_TILE * (1 + 1.7 * k)).toFixed(1)}, 1.0 ).b );
		}`).join('\n		')}
		vec3 frostDeep = mix( ${DEEP}, ${CRACKED}, clamp( cracks, 0.0, 1.0 ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, frostDeep, 0.92 * frostBare );
	}
`;

/** Every light as for any material, and the grains' glints and the light's path on bare ice, brighter the flatter it falls. */
const FROST_DIRECT = /* glsl */ `
#define DAZZLES
void RE_Direct_Frost( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	float lit = smoothstep( 0.0, 0.12, dot( geometryNormal, directLight.direction ) );
	vec3 between = normalize( directLight.direction + geometryViewDir );
	float glint = 0.0;
	for ( int k = 0; k < 2; k ++ ) glint += frostSpot[ k ] * pow( saturate( dot( frostFacet[ k ], between ) ), ${GRAIN_SHARPNESS.toFixed(1)} );
	float graze = 0.06 + 0.94 * pow( 1.0 - saturate( dot( geometryViewDir, between ) ), 3.0 );
	glint *= 1.0 - 0.7 * frostBare;
	float bare = frostBare * graze * pow( saturate( dot( frostSmooth, between ) ), ${BARE_SHARPNESS.toFixed(1)} );
	reflectedLight.directSpecular += directLight.color * lit * vec3( 0.94, 0.98, 1.0 ) * ( ${GRAIN_LIGHT.toFixed(1)} * glint + ${BARE_LIGHT.toFixed(1)} * bare );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Frost
`;

/** What bare ice mirrors: the black sky, the giant with its belts, and along the horizon the land across from it, lit by the sun behind one's back. */
const FROST_MIRROR = /* glsl */ `
	{
		float facing = saturate( dot( geometryViewDir, frostSmooth ) );
		float mirrored = frostBare * ( 0.04 + 0.96 * pow( 1.0 - facing, 4.0 ) );
		vec3 back = inverseTransformDirection( reflect( - geometryViewDir, frostSmooth ), viewMatrix );
		vec3 seen = vec3( 0.0 );
		#if NUM_DIR_LIGHTS > 0
			vec3 sunward = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
			float opposite = 0.5 - 0.5 * dot( normalize( back.xz + 1e-4 ), normalize( sunward.xz + 1e-4 ) );
			seen += directionalLights[ 0 ].color * vec3( 0.045, 0.062, 0.08 ) * ( 0.15 + 0.85 * opposite ) * (1.0 - smoothstep(0.0, 0.6, back.y )) * smoothstep( -0.5, 0.1, back.y );
		#endif
		if ( frostGiant.w < 1.0 ) {
			float giant = dot( back, frostGiant.xyz );
			float edge = 1.0 - frostGiant.w;
			float belts = 0.72 + 0.28 * sin( ( back.y - frostGiant.y ) / sqrt( 2.0 * max( edge, 1e-6 ) ) * 14.0 );
			seen = mix( seen, frostGiantLight * belts, smoothstep( frostGiant.w - 0.35 * edge, frostGiant.w + 0.2 * edge, giant ) );
		}
		if ( mirrorShipCount > 0 && mirrored > 0.01 ) seen = mirroredShips( cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz, back, 0.12, seen );
		// what is mirrored takes the place of what comes out of the ice's depth: a dark hull shows dark
		reflectedLight.directDiffuse *= 1.0 - mirrored;
		reflectedLight.indirectDiffuse *= 1.0 - mirrored;
		reflectedLight.indirectSpecular += mirrored * seen;
	}
`;

/** A ground's fragment shader (see steepSides in world/boneyard, which hands on vSidePos and vSideNormal) made ice: its frost's glitter, bare ice's depth and mirror, the sun's path on it. The shader takes FROST_VALUES as uniforms. */
export const frosted = (fragment: string): string =>
  fragment
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${SHIP_MIRROR_GLSL}${FROST_PARS}${FROST_DIRECT}`)
    .replace('#include <lights_physical_fragment>', `${FROST_GRAINS}#include <lights_physical_fragment>`)
    .replace('#include <lights_fragment_end>', `${FROST_MIRROR}#include <lights_fragment_end>`);
