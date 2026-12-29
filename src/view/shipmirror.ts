import * as THREE from 'three';
import { hazeUniforms } from './haze';
import type { ShipType } from '../assets';

/**
 * The ships in everything polished. What a place mirrors stands still (see view/mirror); a ship
 * moves, so the shader follows each mirrored line of sight itself: where it meets one of the ships
 * near the eye, that ship is seen there, from the side the mirror sees it from, as large and as far
 * off as it is, lit by the sun, with the glow of its burning drive. So a pilot flying along a
 * polished flank sees its own ship in it, and a rival passing it low.
 *
 * What a ship looks like from anywhere is drawn once per kind of ship, from VIEWS × VIEWS
 * directions spread over the sphere, onto two sheets: its paint, and how its skin faces. Looks only.
 */

/** Directions along one edge of the sheet (the sphere folded out onto a square), and a view's width on it (px). */
const VIEWS = 8;
const CELL = 96;
/** A view takes in this much of the ship's reach, so its neighbors never bleed into it. */
const MARGIN = 1.12;
const KINDS: readonly ShipType[] = ['human', 'alien', 'sovereign', 'magpie'];
/** The most ships mirrored at once, the nearest to the eye, and how far off the farthest may be (units, 2 km). */
export const MIRRORED_SHIPS = 6;
const FARTHEST = 40000;
/** Where its drive's glow stands in the mirror: this share of its reach behind its middle, its core this share of it wide. */
const STERN = 0.8;
const GLOW = 0.16;

const vec4s = () => Array.from({ length: MIRRORED_SHIPS }, () => new THREE.Vector4());
/** The ships the shaders mirror: middle and reach, how each is turned, its drive's light and its kind, its box's half extents as shares of its reach; how many; the sun they stand in. */
export const SHIP_MIRROR = {
  mirrorShipAt: { value: vec4s() },
  mirrorShipTurn: { value: vec4s() },
  mirrorShipLook: { value: vec4s() },
  mirrorShipHalf: { value: Array.from({ length: MIRRORED_SHIPS }, () => new THREE.Vector3()) },
  mirrorShipNeon: { value: Array.from({ length: MIRRORED_SHIPS }, () => new THREE.Color(0)) },
  mirrorShipCount: { value: 0 },
  mirrorSun: { value: new THREE.Vector3(1, 0, 0) },
  mirrorSunLight: { value: new THREE.Color() },
  mirrorSkyLight: { value: new THREE.Color() },
  mirrorShipViews: { value: null as THREE.Texture | null },
};

/** The direction the middle of view (i, j) looks from, in the ship's frame: the square folded into an octahedron and blown up into the sphere. */
export function viewDirection(i: number, j: number, out = new THREE.Vector3()): THREE.Vector3 {
  const x = ((i + 0.5) / VIEWS) * 2 - 1;
  const y = ((j + 0.5) / VIEWS) * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z >= 0) return out.set(x, y, z).normalize();
  return out.set((1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1), z).normalize();
}

/** The axes across a view from `direction`, as the shader takes them: right, up. */
export function viewAxes(direction: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3) {
  if (Math.abs(direction.y) > 0.99) right.set(1, 0, 0);
  else right.set(direction.z, 0, -direction.x).normalize();
  up.crossVectors(direction, right).normalize();
  right.crossVectors(up, direction);
}

/**
 * mirroredShips(at, way, rough, behind): what is seen from `at` (world) along `way` where `behind`
 * is seen without any ship, the mirror `rough`. A ship is left out of a mirror within its own
 * box: a hull never mirrors itself.
 */
export const SHIP_MIRROR_GLSL = /* glsl */ `
#ifndef SHIP_MIRROR
#define SHIP_MIRROR
uniform vec4 mirrorShipAt[ ${MIRRORED_SHIPS} ];
uniform vec4 mirrorShipTurn[ ${MIRRORED_SHIPS} ];
uniform vec4 mirrorShipLook[ ${MIRRORED_SHIPS} ];
uniform vec3 mirrorShipNeon[ ${MIRRORED_SHIPS} ];
uniform vec3 mirrorShipHalf[ ${MIRRORED_SHIPS} ];
uniform int mirrorShipCount;
uniform vec3 mirrorSun;
uniform vec3 mirrorSunLight;
uniform vec3 mirrorSkyLight;
uniform highp sampler2DArray mirrorShipViews;
vec3 mirrorTurned( vec4 q, vec3 v ) {
	return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v );
}
vec3 mirroredShips( vec3 at, vec3 way, float rough, vec3 behind ) {
	vec3 seen = behind;
	float sharp = 1.0 - smoothstep( 0.3, 0.6, rough );
	if ( sharp <= 0.0 ) return seen;
	float eyeWay = length( at - cameraPosition );
	for ( int i = 0; i < ${MIRRORED_SHIPS}; i ++ ) {
		if ( i >= mirrorShipCount ) break;
		vec3 off = mirrorShipAt[ i ].xyz - at;
		float reach = mirrorShipAt[ i ].w;
		float along = dot( off, way );
		float square = dot( off, off );
		// how wide the mirror's blur is where the ship flies
		float blur = rough * rough * max( 0.0, along );
		if ( along > - reach && square - along * along < reach * reach ) {
			vec4 back = vec4( - mirrorShipTurn[ i ].xyz, mirrorShipTurn[ i ].w );
			vec3 from = mirrorTurned( back, - off ) / reach;
			if ( all( lessThan( abs( from ), mirrorShipHalf[ i ] ) ) ) continue;
			vec3 line = mirrorTurned( back, way );
			// the view nearest to the side the mirror sees
			vec3 side = - line / ( abs( line.x ) + abs( line.y ) + abs( line.z ) );
			vec2 fold = side.z >= 0.0 ? side.xy : ( 1.0 - abs( side.yx ) ) * vec2( side.x < 0.0 ? -1.0 : 1.0, side.y < 0.0 ? -1.0 : 1.0 );
			vec2 cell = clamp( floor( ( fold * 0.5 + 0.5 ) * ${VIEWS.toFixed(1)} ), 0.0, ${(VIEWS - 1).toFixed(1)} );
			vec2 middle = ( cell + 0.5 ) / ${VIEWS.toFixed(1)} * 2.0 - 1.0;
			vec3 facing = vec3( middle, 1.0 - abs( middle.x ) - abs( middle.y ) );
			if ( facing.z < 0.0 ) facing.xy = ( 1.0 - abs( middle.yx ) ) * vec2( middle.x < 0.0 ? -1.0 : 1.0, middle.y < 0.0 ? -1.0 : 1.0 );
			facing = normalize( facing );
			vec3 right = abs( facing.y ) > 0.99 ? vec3( 1.0, 0.0, 0.0 ) : normalize( vec3( facing.z, 0.0, - facing.x ) );
			vec3 up = normalize( cross( facing, right ) );
			right = cross( up, facing );
			// where the line of sight crosses the plane that view was drawn on
			float ahead = - dot( from, facing ) / dot( line, facing );
			vec3 hit = from + line * ahead;
			vec2 onView = vec2( dot( hit, right ), dot( hit, up ) ) / ${MARGIN.toFixed(3)};
			if ( ahead > 0.0 && max( abs( onView.x ), abs( onView.y ) ) < 1.0 ) {
				float texel = ${(2 * MARGIN).toFixed(3)} * reach / ${CELL.toFixed(1)};
				float level = clamp( log2( max( 1.0, ( blur + 0.0008 * ( eyeWay + along ) ) / texel ) ), 0.0, 4.0 );
				vec2 sheet = ( cell + 0.5 + 0.5 * onView ) / ${VIEWS.toFixed(1)};
				vec4 paint = textureLod( mirrorShipViews, vec3( sheet, 2.0 * mirrorShipLook[ i ].w ), level );
				if ( paint.a > 0.01 ) {
					vec4 skinned = textureLod( mirrorShipViews, vec3( sheet, 2.0 * mirrorShipLook[ i ].w + 1.0 ), level );
					vec3 lean = skinned.xyz / paint.a * 2.0 - 1.0;
					vec3 skin = mirrorTurned( mirrorShipTurn[ i ], normalize( right * lean.x + up * lean.y + facing * lean.z ) );
					vec3 lit = paint.rgb * ( mirrorSunLight * max( 0.0, dot( skin, mirrorSun ) ) * RECIPROCAL_PI + mirrorSkyLight ) + mirrorShipNeon[ i ] * skinned.a;
					seen = mix( seen, lit + seen * ( 1.0 - paint.a ), sharp );
				}
			}
		}
		// its drive's glow, nearest to the line of sight behind its stern
		vec3 stern = off + mirrorTurned( mirrorShipTurn[ i ], vec3( 0.0, 0.0, ${STERN.toFixed(2)} * reach ) );
		float past = length( stern - way * max( 0.0, dot( stern, way ) ) );
		float core = ${GLOW.toFixed(2)} * reach;
		float wide = core + blur;
		seen += sharp * mirrorShipLook[ i ].rgb * ( core * core ) / ( wide * wide ) * exp( - past * past / ( wide * wide ) );
	}
	return seen;
}
#endif
`;

/** Where three.js reads a mirror's picture, the ships before it. */
const MIRROR_READ = 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );';
const WITH_SHIPS = `${MIRROR_READ}
			if ( mirrorShipCount > 0 ) envMapColor.rgb = mirroredShips( cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz, reflectVec, roughness, envMapColor.rgb );`;

/** Puts the ships into every mirror's shader, once for the page; their uniforms come with the haze's (see hazeUniforms). */
export function installShipMirror() {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  const pars = chunks.envmap_physical_pars_fragment;
  if (pars.includes('mirroredShips')) return;
  if (!pars.includes(MIRROR_READ)) throw new Error('three.js reads its mirrors otherwise: the ships cannot be put into them');
  chunks.envmap_physical_pars_fragment = `#ifdef USE_ENVMAP\n${SHIP_MIRROR_GLSL}\n#endif\n${pars.replace(MIRROR_READ, WITH_SHIPS)}`;
}

/** A ship as the mirrors take it. */
export interface MirroredShip {
  readonly type: ShipType;
  readonly alive: boolean;
  readonly root: THREE.Object3D;
  readonly radius: number;
  /** Its drive's light in a mirror: how hard it burns (0 to about 1) and its color. */
  readonly driveLight: { burn: number; color: THREE.Color };
  /** The light of its neon trim's stripes, black without any. */
  readonly neonLight: THREE.Color;
  /** What it wears, as far as its kind has two looks: the campaign's hull is scrap or the Magpie. */
  readonly perks?: { readonly magpie: boolean };
}

/** Draws the ships' views and tells the shaders each frame which ships fly near the eye. */
export class ShipMirror {
  private sheets: THREE.WebGLArrayRenderTarget | null = null;
  /** The kinds drawn, and whether as the Magpie. */
  private readonly drawn = new Map<ShipType, boolean>();
  /** How far each kind reaches from its middle (units), and its box's half extents as shares of that. */
  private readonly reach = new Map<ShipType, number>();
  private readonly half = new Map<ShipType, THREE.Vector3>();
  private readonly near: { ship: MirroredShip; far: number }[] = [];
  /** The entries `near` is filled from, kept from frame to frame. */
  private readonly entries: { ship: MirroredShip; far: number }[] = [];
  private readonly position = new THREE.Vector3();

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  /** No ship in any mirror: a menu, a room in person, a rung that spares them. */
  clear() {
    SHIP_MIRROR.mirrorShipCount.value = 0;
  }

  /** The ships near `eye` this frame, in the light of `sun`, the sky giving `sky`. */
  update(ships: readonly MirroredShip[], eye: THREE.Vector3, direction: THREE.Vector3, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight | null) {
    const { near } = this;
    near.length = 0;
    for (const ship of ships) {
      if (!ship.alive) continue;
      const far = ship.root.getWorldPosition(this.position).distanceTo(eye);
      if (far >= FARTHEST) continue;
      const entry = (this.entries[near.length] ??= { ship, far });
      entry.ship = ship;
      entry.far = far;
      near.push(entry);
    }
    near.sort((a, b) => a.far - b.far);
    near.length = Math.min(near.length, MIRRORED_SHIPS);
    // the farthest first: a nearer one is drawn over it
    near.reverse();
    let count = 0;
    for (const { ship } of near) {
      // a fresh clone's hull blinks: its views wait for a frame that shows it
      if (this.drawn.get(ship.type) !== !!ship.perks?.magpie && !this.draw(ship)) continue;
      const i = count++;
      const { mirrorShipAt, mirrorShipTurn, mirrorShipLook } = SHIP_MIRROR;
      const { x, y, z } = ship.root.position;
      mirrorShipAt.value[i].set(x, y, z, this.reach.get(ship.type)!);
      SHIP_MIRROR.mirrorShipHalf.value[i].copy(this.half.get(ship.type)!);
      const turn = ship.root.quaternion;
      mirrorShipTurn.value[i].set(turn.x, turn.y, turn.z, turn.w);
      const { burn, color } = ship.driveLight;
      mirrorShipLook.value[i].set(color.r * burn, color.g * burn, color.b * burn, KINDS.indexOf(ship.type));
      SHIP_MIRROR.mirrorShipNeon.value[i].copy(ship.neonLight);
    }
    SHIP_MIRROR.mirrorShipCount.value = count;
    SHIP_MIRROR.mirrorSun.value.copy(direction);
    SHIP_MIRROR.mirrorSunLight.value.copy(sun.color).multiplyScalar(sun.intensity);
    if (sky) SHIP_MIRROR.mirrorSkyLight.value.copy(sky.color).add(sky.groundColor).multiplyScalar(0.5 * sky.intensity * (1 / Math.PI));
  }

  /** Every ship is drawn anew the next time it is needed: the pictures are lost. */
  forget() {
    this.drawn.clear();
  }

  /** Draws one kind of ship from every direction onto its two sheets, as one picture each; false while its hull is hidden. */
  private draw(ship: MirroredShip): boolean {
    const { renderer } = this;
    const size = VIEWS * CELL;
    this.sheets ??= new THREE.WebGLArrayRenderTarget(size, size, KINDS.length * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    SHIP_MIRROR.mirrorShipViews.value = this.sheets.texture;
    ship.root.updateMatrixWorld(true);
    const home = ship.root.matrixWorld.clone().invert();
    const skins: { geometry: THREE.BufferGeometry; paint: THREE.MeshBasicMaterial; matrix: THREE.Matrix4 }[] = [];
    let reach = ship.radius;
    const box = new THREE.Box3();
    // the hull as it is seen from outside, even while its own pilot looks out of it and it is hidden
    for (const child of ship.root.children) child.traverseVisible((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial) || part.material.transparent) return;
      const { color, map, vertexColors, side } = part.material;
      const matrix = home.clone().multiply(part.matrixWorld);
      skins.push({ geometry: part.geometry, paint: new THREE.MeshBasicMaterial({ color, map, vertexColors, side }), matrix });
      part.geometry.computeBoundingBox();
      box.union(part.geometry.boundingBox!.clone().applyMatrix4(matrix));
    });
    if (!skins.length) return false;
    this.drawn.set(ship.type, !!ship.perks?.magpie);
    if (!box.isEmpty()) reach = Math.max(box.min.length(), box.max.length());
    this.reach.set(ship.type, reach);
    this.half.set(ship.type, new THREE.Vector3(Math.max(-box.min.x, box.max.x), Math.max(-box.min.y, box.max.y), Math.max(-box.min.z, box.max.z)).multiplyScalar(1.03 / reach));
    // its neon's stripes, whichever of them it wears: marked on the second sheet, glowing in the ship's own tint
    const stripes: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[] = [];
    ship.root.traverse((part) => {
      if (part instanceof THREE.Mesh && part.name === 'trimLight') stripes.push({ geometry: part.geometry, matrix: home.clone().multiply(part.matrixWorld) });
    });
    // the ship once for every view, turned to it, side by side on the sheet
    const scene = new THREE.Scene();
    const views: THREE.Matrix4[] = [];
    const [direction, right, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const scale = 1 / (reach * MARGIN);
    for (let j = 0; j < VIEWS; j++) for (let i = 0; i < VIEWS; i++) {
      viewAxes(viewDirection(i, j, direction), right, up);
      views.push(new THREE.Matrix4().set(
        right.x * scale, right.y * scale, right.z * scale, 2 * i + 1,
        up.x * scale, up.y * scale, up.z * scale, 2 * j + 1,
        direction.x * scale, direction.y * scale, direction.z * scale, 0,
        0, 0, 0, 1,
      ));
    }
    const facing = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    // the second sheet's alpha holds the stripes alone
    facing.onBeforeCompile = (shader) => {
      hazeUniforms(shader, facing);
      shader.fragmentShader = shader.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a = 0.0;\n}');
    };
    // the stripes face as the hull under them does, just before it
    const mark = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const stand = (geometry: THREE.BufferGeometry, paint: THREE.Material, matrix: THREE.Matrix4) => {
      const copy = new THREE.InstancedMesh(geometry, paint, views.length);
      views.forEach((view, k) => copy.setMatrixAt(k, view.clone().multiply(matrix)));
      copy.frustumCulled = false;
      scene.add(copy);
      return copy;
    };
    const copies = skins.map(({ geometry, paint, matrix }) => stand(geometry, paint, matrix));
    const marks = stripes.map(({ geometry, matrix }) => stand(geometry, mark, matrix));
    const camera = new THREE.OrthographicCamera(0, 2 * VIEWS, 2 * VIEWS, 0, 0, 4);
    camera.position.z = 2;
    const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate };
    renderer.setClearColor(0, 0);
    renderer.shadowMap.autoUpdate = false;
    const layer = KINDS.indexOf(ship.type) * 2;
    for (const sheet of [0, 1]) {
      if (sheet) for (const copy of copies) copy.material = facing;
      for (const copy of marks) copy.visible = !!sheet;
      renderer.setRenderTarget(this.sheets, layer + sheet);
      renderer.clear();
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.color, before.alpha);
    renderer.shadowMap.autoUpdate = before.shadows;
    for (const copy of [...copies, ...marks]) copy.dispose();
    for (const { paint } of skins) paint.dispose();
    facing.dispose();
    mark.dispose();
    return true;
  }
}
