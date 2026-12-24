import * as THREE from 'three';

/**
 * The camera's lens and film, drawn in the output pass (see view/grade), no pass of their own:
 * looking into the sun, its light is thrown to and fro between the lens's glasses, a chain of pale
 * ghosts lying across the picture through its middle, a thin ring and a fine streak through the sun
 * itself, all of it gone the moment a rock or a ship covers the sun. The shader looks for itself
 * how much of the sun is seen: a few reads of the picture round it. three.js compiles the output
 * pass as GLSL ES 1.00, which knows no remainder of integers (`%`). In a mist of ice grains (`mist`) the grains
 * scatter the light: a pale veil, brightest towards the sun, and round it the halo of light bent
 * through six-sided crystals, 22 degrees out, red on its inner edge, a mock sun on either side. `film` lays a fine grain over
 * the picture, strongest in its middle tones, and darkens its corners.
 */
export const LENS_UNIFORMS = () => ({
  /** The sun on the picture (0 to 1 across and up) and how strongly the lens answers it, 0 for none. */
  lensSun: { value: new THREE.Vector3() },
  lensColor: { value: new THREE.Color(1, 1, 1) },
  lensAspect: { value: 1 },
  /** How thick the mist of ice round the camera is (0 to 1), the sun's direction as the camera sees it, and the picture's half extents at a distance of 1. */
  mist: { value: 0 },
  mistSun: { value: new THREE.Vector3(0, 0, -1) },
  mistUp: { value: new THREE.Vector3(0, 1, 0) },
  mistFrame: { value: new THREE.Vector2(1, 1) },
  /** How strong the film's grain and its dark corners are, 0 for none, and its running number. */
  film: { value: 0 },
  filmFrame: { value: 0 },
});

export const LENS_PARS = /* glsl */ `
uniform vec3 lensSun;
uniform vec3 lensColor;
uniform float lensAspect;
uniform float mist;
uniform vec3 mistSun;
uniform vec3 mistUp;
uniform vec2 mistFrame;
uniform float film;
uniform float filmFrame;
// a ghost of the lens's opening, six blades, its rim a little brighter than its middle
float lensGhost( vec2 at, vec2 middle, float size ) {
	vec2 d = abs( ( at - middle ) / size );
	float blades = max( d.x * 0.866 + d.y * 0.5, d.y );
	return smoothstep( 1.0, 0.94, blades ) * ( 0.45 + 0.55 * smoothstep( 0.5, 1.0, blades ) );
}
float filmHash( vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}
`;

/** On the picture's light, before the tone mapping. */
export const LENS_LIGHT = /* glsl */ `
if ( mist > 0.0 ) {
	vec3 along = normalize( vec3( ( vUv * 2.0 - 1.0 ) * mistFrame, - 1.0 ) );
	float away = degrees( acos( clamp( dot( along, mistSun ), - 1.0, 1.0 ) ) );
	// little inside the ring, its inner edge a breath of red, and a long pale fade outwards
	vec3 past = vec3( away ) - vec3( 21.3, 21.8, 22.2 );
	vec3 halo = smoothstep( vec3( - 1.1 ), vec3( 1.1 ), past ) * exp( - max( past, 0.0 ) / 3.2 );
	// the mock suns, on the ring at the sun's own height
	float level = degrees( asin( clamp( dot( along, mistUp ), - 1.0, 1.0 ) ) - asin( clamp( dot( mistSun, mistUp ), - 1.0, 1.0 ) ) );
	halo *= 0.6 + 2.2 * exp( - level * level / 5.0 );
	float veil = 0.006 + 0.07 * exp( - away / 9.0 ) + 0.02 * exp( - away / 40.0 );
	gl_FragColor.rgb = gl_FragColor.rgb * ( 1.0 - 0.12 * mist ) + mist * lensColor * ( vec3( veil ) + 0.075 * halo );
}
if ( lensSun.z > 0.0 ) {
	// how much of the sun is seen: its disk is far brighter than anything that could stand before it
	float seen = 0.0;
	for ( int i = 0; i < 8; i ++ ) {
		float turn = float( i ) * 0.7854;
		vec2 at = lensSun.xy + vec2( cos( turn ) / lensAspect, sin( turn ) ) * ( mod( float( i ), 2.0 ) < 0.5 ? 0.002 : 0.006 );
		vec3 there = texture2D( tDiffuse, clamp( at, 0.001, 0.999 ) ).rgb;
		seen += 0.125 * smoothstep( 0.8, 1.6, max( there.r, max( there.g, there.b ) ) );
	}
	if ( seen > 0.0 ) {
		vec2 wide = vec2( lensAspect, 1.0 );
		vec2 here = ( vUv - 0.5 ) * wide;
		vec2 sunAt = ( lensSun.xy - 0.5 ) * wide;
		vec3 thrown = vec3( 0.0 );
		thrown += vec3( 0.30, 0.55, 1.00 ) * 0.050 * lensGhost( here, sunAt * 0.52, 0.030 );
		thrown += vec3( 1.00, 0.62, 0.25 ) * 0.060 * lensGhost( here, sunAt * 0.24, 0.016 );
		thrown += vec3( 0.35, 1.00, 0.70 ) * 0.028 * lensGhost( here, sunAt * -0.22, 0.062 );
		thrown += vec3( 1.00, 0.45, 0.30 ) * 0.045 * lensGhost( here, sunAt * -0.46, 0.024 );
		thrown += vec3( 0.40, 0.50, 1.00 ) * 0.024 * lensGhost( here, sunAt * -0.85, 0.110 );
		vec2 off = here - sunAt;
		float away = length( off );
		// a thin ring round the sun, its colors spread
		vec3 band = ( vec3( away ) - vec3( 0.232, 0.224, 0.216 ) ) / 0.005;
		vec3 ring = exp( - band * band );
		thrown += 0.035 * ring;
		// the streak across, and the short spikes of the opening's blades
		thrown += vec3( 0.55, 0.75, 1.0 ) * 0.40 * exp( - abs( off.y ) * 420.0 ) * exp( - abs( off.x ) * 3.2 );
		float turned = atan( off.y, off.x + 0.00001 );
		float spike = pow( abs( cos( turned * 3.0 + 0.4 ) ), 90.0 );
		thrown += 0.35 * spike * exp( - away * 13.0 );
		gl_FragColor.rgb += lensSun.z * seen * lensColor * thrown;
	}
}
`;

/** On the graded picture, before the screen's encoding. */
export const FILM_LIGHT = /* glsl */ `
if ( film > 0.0 ) {
	float corner = dot( vUv - 0.5, vUv - 0.5 );
	gl_FragColor.rgb *= 1.0 - film * 0.9 * smoothstep( 0.12, 0.62, corner );
	float bright = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
	float grain = filmHash( gl_FragCoord.xy + 71.0 * filmFrame ) + filmHash( gl_FragCoord.yx + 37.0 * filmFrame + 11.0 ) - 1.0;
	gl_FragColor.rgb += film * grain * 0.16 * sqrt( max( bright, 0.0 ) ) * ( 1.0 - 0.6 * min( bright, 1.0 ) );
	gl_FragColor.rgb = max( gl_FragColor.rgb, 0.0 );
}
`;

const scratch = new THREE.Vector3();
/** Where the sun stands on the picture and how strongly the lens answers it, into `out`: none behind the camera, fading as it leaves the picture's edge. */
export function lensSunOf(camera: THREE.PerspectiveCamera, direction: THREE.Vector3, strength: number, out: THREE.Vector3): THREE.Vector3 {
  scratch.copy(direction).transformDirection(camera.matrixWorldInverse);
  if (scratch.z > -0.05) return out.set(0, 0, 0);
  const height = -scratch.z / camera.projectionMatrix.elements[5];
  const width = -scratch.z / camera.projectionMatrix.elements[0];
  const [x, y] = [scratch.x / width, scratch.y / height];
  const inside = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(y)), 0.85, 1);
  return out.set(0.5 + 0.5 * x, 0.5 + 0.5 * y, strength * inside);
}

/** The mist's uniforms for `camera` in a mist as thick as `thick` (0 to 1), the sun in `direction`. */
export function setMist(uniforms: Record<string, THREE.IUniform>, camera: THREE.PerspectiveCamera, direction: THREE.Vector3, thick: number) {
  uniforms.mist.value = thick;
  if (!thick) return;
  uniforms.mistSun.value.copy(direction).transformDirection(camera.matrixWorldInverse);
  uniforms.mistUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  const { elements } = camera.projectionMatrix;
  uniforms.mistFrame.value.set(1 / elements[0], 1 / elements[5]);
}
