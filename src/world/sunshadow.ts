import * as THREE from 'three';

/**
 * The sun's shadow map in two tiles side by side: the whole reach of the map in the right one,
 * and round the eye a square of NEAR_SHARE of that reach in the left one, as many pixels for a
 * ninth of the width, so what flies close by throws a shadow with the outline of a ship. Both
 * look along the sun's rays from the same place, so a point's place in the near tile follows
 * from its place in the far one by a scale and an offset (`near`), and the near tile holds
 * whatever stands between the sun and it, however far off. Every edge is hard by the sun's
 * size: from the Belt outwards it is all but a point, and a shadow 100 m behind a hull is
 * blurred by less than half a meter.
 *
 * three.js draws the tiles as two viewports of one map and hands the materials the far tile's
 * matrix; the shader's pieces patched below read the near tile first and blend into the far one
 * towards its edge.
 */
export const NEAR_SHARE = 0.114;
/** The near tile's middle lies this share of its width ahead of the eye: more of what is seen lies in it than of what lies behind. */
export const NEAR_AHEAD = 0.3;
/** How far a point is moved off its surface against acne, as a share of a tile's width; along the surface's own normal, so it holds on a ground the sun only grazes. */
const OFF_SURFACE = 1 / 3500;
/** The shadow camera's depth range over the map's reach (see Space.shadowAround). */
export const DEPTH_OVER_REACH = 2 - 1 / 140;

/** Scale, unused, offset x and y from the far tile's place (0 to 1) to the near tile's; a typed array, since three.js then hands every material this very one, never a copy. */
const near = new Float32Array(4);

export class SunShadow extends THREE.LightShadow<THREE.OrthographicCamera> {
  readonly isDirectionalLightShadow = true;
  /** Every how many frames the far tile is drawn; the near one, whose ships' own shadows lie on them, in every frame. */
  farEvery = 1;
  /** The middle of the near tile (world). */
  readonly focus = new THREE.Vector3();
  private frame = 0;
  /** Whether the drawing at hand takes in the far tile. */
  private whole = true;
  private readonly nearCamera = new THREE.OrthographicCamera();
  private readonly nearMatrix = new THREE.Matrix4();
  private readonly nearFrustum = new THREE.Frustum();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly off = new THREE.Vector3();
  /** three.js's own workings of a shadow of several tiles (see its LightShadow), untyped there. */
  private readonly tiles = this as unknown as {
    _frameExtents: THREE.Vector2;
    _viewports: THREE.Vector4[];
    _frustum: THREE.Frustum;
    _updateMatrix(camera: THREE.Camera, matrix: THREE.Matrix4, frustum: THREE.Frustum, viewport: THREE.Vector4): void;
  };

  constructor() {
    super(new THREE.OrthographicCamera(-5, 5, 5, -5, 0.5, 500));
    this.tiles._frameExtents.set(2, 1);
    this.tiles._viewports = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1)];
  }

  /** The near tile is drawn first, so a frame that leaves the far one as it is draws one tile. */
  getCamera(tile = 0) {
    return tile === 0 ? this.nearCamera : this.camera;
  }

  override getFrustum(tile = 0) {
    return tile === 0 ? this.nearFrustum : this.tiles._frustum;
  }

  /**
   * How many tiles this drawing of the map takes: three.js asks once each time, the map made and
   * its tiles not yet laid (then comes `updateMatrices`), so this is where it is decided.
   */
  override getViewportCount() {
    const map = this.map as THREE.WebGLRenderTarget | null;
    // a map just made has nothing in its far tile yet, and one of another width nothing that fits
    this.whole = this.frame >= this.farEvery || !map || this.fresh !== map || this.drawn !== this.camera.right;
    this.frame = this.whole ? 1 : this.frame + 1;
    this.fresh = map;
    this.drawn = this.camera.right;
    if (map) {
      // three.js clears the map before the first tile: only the near one, where the far one stays
      map.scissorTest = !this.whole;
      map.scissor.set(0, 0, this.mapSize.x, this.mapSize.y);
    }
    return this.whole ? 2 : 1;
  }

  override updateMatrices(light: THREE.Light) {
    if (this.whole) {
      const camera = this.camera;
      camera.position.setFromMatrixPosition(light.matrixWorld);
      camera.lookAt(this.off.setFromMatrixPosition((light as THREE.DirectionalLight).target.matrixWorld));
      camera.updateMatrixWorld();
      this.tiles._updateMatrix(camera, this.matrix, this.tiles._frustum, this.tiles._viewports[1]);
    }
    this.placeNear();
  }

  /** The map last drawn, to tell a new one. */
  private fresh: unknown = null;
  /** The width the far tile was last drawn at (units): another one (into a room and out) draws it at once. */
  private drawn = 0;

  /** Lays the near tile round `focus`, beside the far camera as it was last drawn, in whole pixels of its own so that edges stay where they are as it follows the eye. */
  private placeNear() {
    const { camera, nearCamera, right, up, off } = this;
    const reach = camera.right - camera.left;
    const width = reach * NEAR_SHARE;
    const texel = width / this.mapSize.x;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    // in whole pixels of the world, not of the far camera's place, which moves in larger steps
    const x = Math.round(this.focus.dot(right) / texel) * texel - camera.position.dot(right);
    const y = Math.round(this.focus.dot(up) / texel) * texel - camera.position.dot(up);
    nearCamera.position.copy(camera.position).add(off.copy(right).multiplyScalar(x)).add(off.copy(up).multiplyScalar(y));
    nearCamera.quaternion.copy(camera.quaternion);
    Object.assign(nearCamera, { left: -width / 2, right: width / 2, top: width / 2, bottom: -width / 2, near: camera.near, far: camera.far });
    nearCamera.coordinateSystem = camera.coordinateSystem;
    nearCamera.updateProjectionMatrix();
    nearCamera.updateMatrixWorld();
    this.tiles._updateMatrix(nearCamera, this.nearMatrix, this.nearFrustum, this.tiles._viewports[0]);
    const scale = 1 / NEAR_SHARE;
    near[0] = near[1] = scale;
    near[2] = 0.5 - scale * (0.5 + x / reach);
    near[3] = 0.5 - scale * (0.5 + y / reach);
  }

  /** Where a point of the far tile (0 to 1 across it) lies in the near one, as the shader reckons it. */
  static inNear(x: number, y: number): [number, number] {
    return [x * near[0] + near[2], y * near[1] + near[3]];
  }

  /** The matrix that takes a point of the world into the map, its near tile the left half. */
  get matrixNear(): THREE.Matrix4 {
    return this.nearMatrix;
  }
}

/** A light's shadow read from both tiles (a map wider than high), any other as three.js reads it. */
const TILED = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
		uniform vec4 sunShadowNear;

		// five taps on a disk turned by the pixel, each filtered over four texels, inside their own tile
		float shadowTile( sampler2DShadow shadowMap, vec2 mapSize, float tile, vec3 at, float radius ) {
			vec2 texel = 1.0 / mapSize;
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			float lit = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 tap = clamp( at.xy + vogelDiskSample( i, 5, phi ) * radius * texel, texel, 1.0 - texel );
				lit += texture( shadowMap, vec3( ( tap.x + tile ) * 0.5, tap.y, at.z ) );
			}
			return lit * 0.2;
		}

		float getDirectionalShadow( sampler2DShadow shadowMap, vec2 mapSize, float intensity, float bias, float radius, vec4 coord ) {
			// the place in the far tile, its depth in the same measure as its width
			vec3 at = vec3( coord.x * 2.0 - 1.0, coord.y, coord.z * ${DEPTH_OVER_REACH.toFixed(6)} );
			vec3 off = cross( dFdx( at ), dFdy( at ) );
			// three.js names the size of one tile: the map itself says whether it has two
			ivec2 whole = textureSize( shadowMap, 0 );
			if ( whole.x <= whole.y ) return getShadow( shadowMap, mapSize, intensity, bias, radius, coord );
			float size = length( off );
			off = size > 0.0 ? off * ( ( off.z > 0.0 ? - 1.0 : 1.0 ) * ${OFF_SURFACE.toExponential(6)} / size ) : vec3( 0.0 );
			if ( coord.z > 1.0 ) return 1.0;

			vec2 close = at.xy * sunShadowNear.xy + sunShadowNear.zw;
			vec2 rim = abs( close - 0.5 ) * 2.0;
			float away = smoothstep( 0.8, 0.96, max( rim.x, rim.y ) );
			float lit = 1.0;
			vec2 inside = abs( at.xy - 0.5 );
			if ( away > 0.0 && max( inside.x, inside.y ) < 0.5 ) {
				vec3 p = at + off;
				lit = shadowTile( shadowMap, mapSize, 1.0, vec3( p.xy, p.z / ${DEPTH_OVER_REACH.toFixed(6)} + bias ), radius );
			}
			if ( away < 1.0 ) {
				// a finer tile needs that much less of either offset
				float finer = 1.0 / sunShadowNear.x;
				float z = ( at.z + off.z * finer ) / ${DEPTH_OVER_REACH.toFixed(6)} + bias * finer;
				lit = mix( shadowTile( shadowMap, mapSize, 0.0, vec3( close + off.xy, z ), radius ), lit, away );
			}
			return mix( 1.0, lit, intensity );
		}
	#else
		#define getDirectionalShadow getShadow
	#endif
#endif
`;

const chunks = THREE.ShaderChunk as Record<string, string>;
/** The one call for a directional light's shadow in a piece of three.js's shader taken to the reading above; a three.js that writes it otherwise stops the game at its start, never quietly loses the shadows. */
function readTiles(chunk: string) {
  const call = 'getShadow( directionalShadowMap[ i ]';
  if (!chunks[chunk].includes(call)) throw new Error(`three.js's ${chunk} reads a directional shadow otherwise`);
  chunks[chunk] = chunks[chunk].replace(call, 'getDirectionalShadow( directionalShadowMap[ i ]');
}
// once for three.js, however often this module is loaded (the dev server loads a changed one anew)
if (!chunks.shadowmap_pars_fragment.includes('getDirectionalShadow')) {
  readTiles('lights_fragment_begin');
  readTiles('shadowmask_pars_fragment');
  chunks.shadowmap_pars_fragment += TILED;
}
const library = THREE.UniformsLib.lights as Record<string, THREE.IUniform>;
library.sunShadowNear = { value: near };
for (const shader of Object.values(THREE.ShaderLib)) if ('directionalShadowMatrix' in shader.uniforms) shader.uniforms.sunShadowNear = { value: near };
