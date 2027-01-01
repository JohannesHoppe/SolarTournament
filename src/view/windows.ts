import * as THREE from 'three';
import { hazeUniforms } from './haze';
import { GLASS_GLINT } from './glass';
import { SHIP_MIRROR_GLSL } from './shipmirror';
import { paneSky } from './surfaces';

/**
 * Lit windows of a building with a room behind each pane, without modelling one: the pane's
 * shader follows the line of sight through the glass into a box as deep as the room and finds
 * its back wall, side walls, floor or ceiling, so the room shifts behind its frame as a ship
 * passes by. Each room has a lamp under its ceiling, a tone of its own, furniture dark against the
 * light, now and then a blind half down or somebody standing there; the glass is dirty towards
 * its edges, and mirrors the place outside as glass does, the ships flying past in it, hardly at all seen head
 * on and like a mirror along the wall, so a dark pane shows the planet or the ground. From afar, a few pixels wide, a pane is a plain light in its room's tone. One draw
 * call for a building. A pane can also be the mouth of a tunnel running back into the rock: its
 * walls ribbed, a ring of lamps every few meters lighting them, its end in the dark.
 */

/** A window: its middle, half its width and height (units), the way it faces (level or leaning, on a round hull; never straight up or down), whether its room is lit, and in which light (warm or cold as it comes, unless it says); or a tunnel's mouth, its far end TUNNEL_DEEP halves of its width back. */
export interface Pane {
  at: THREE.Vector3;
  half: readonly [number, number];
  facing: THREE.Vector3;
  lit: boolean;
  cold?: boolean;
  tunnel?: boolean;
}

/** The window filling a leaning quarter of a wall: its corners against the clock from outside, from its foot; as wide as its narrower edge. */
export function paneIn([a, b, c, d]: readonly THREE.Vector3[], lit: boolean, cold?: boolean): Pane {
  const foot = b.clone().sub(a);
  const up = d.clone().add(c).sub(a).sub(b).multiplyScalar(0.5);
  return { at: a.clone().add(b).add(c).add(d).multiplyScalar(0.25), half: [Math.min(foot.length(), c.distanceTo(d)) / 2, up.length() / 2], facing: foot.cross(up).normalize(), lit, cold };
}

const TUNNEL_DEEP = 14;

const VERTEX = /* glsl */ `
  attribute vec3 facing;
  attribute vec4 room;
  attribute float cold;
  varying float vCold;
  varying vec2 vPane;
  varying vec3 vSight;
  varying vec4 vRoom;
  varying vec3 vPaneSight;
  varying vec3 vPaneOut;
  void windowsight() {
    vec3 out_ = normalize( facing );
    vec3 along = normalize( cross( vec3( 0.0, 1.0, 0.0 ), out_ ) );
    vec3 upward = cross( out_, along );
    vec3 eye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;
    vec3 sight = position - eye;
    // the line of sight in the pane's own frame, in halves of its width and height
    vSight = vec3( dot( sight, along ) / room.x, dot( sight, upward ) / room.y, -dot( sight, out_ ) / room.x );
    vPane = uv * 2.0 - 1.0;
    vRoom = room;
    vCold = cold;
    vPaneSight = mat3( modelMatrix ) * sight;
    vPaneOut = mat3( modelMatrix ) * out_;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec2 vPane;
  varying vec3 vSight;
  varying vec4 vRoom;
  varying float vCold;
  varying vec3 vPaneSight;
  varying vec3 vPaneOut;
  uniform samplerCube paneSky;
  ${SHIP_MIRROR_GLSL}
  float windowHash( float n ) { return fract( sin( n * 91.17 ) * 43758.5453 ); }
  // how far along the line of sight the walls lie, wide halves of the pane from its middle; a pixel at the pane's rim is reckoned past it (smoothed edges), and is taken at the rim: beyond it the walls would lie before the pane, and their light without a bound
  vec2 wallsAt( vec2 pane, vec2 way, vec2 wide ) { return ( wide - pane * sign( way ) ) / ( abs( way ) + vec2( 1e-5 ) ); }
  // smooth noise of the hashes, finer and finer: walls hewn and patched, no pattern of squares
  float tunnelNoise( vec2 p ) {
    vec2 i = floor( p );
    vec2 f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    float n = i.x + 57.0 * i.y;
    return mix( mix( windowHash( n ), windowHash( n + 1.0 ), f.x ), mix( windowHash( n + 57.0 ), windowHash( n + 58.0 ), f.x ), f.y );
  }
  // how far a hewn wall stands out: noise folded into ridges with hollows between them
  float hewnHeight( vec2 p ) { return abs( 2.0 * tunnelNoise( p + 0.7 * tunnelNoise( p.yx * 0.5 ) ) - 1.0 ); }
  vec3 tunnelMouth() {
    vec2 pane = clamp( vPane, -1.0, 1.0 );
    vec3 way = vec3( vSight.xy, max( vSight.z, 1e-3 ) );
    vec2 side = wallsAt( pane, way.xy, vec2( 1.0 ) );
    float back = ${TUNNEL_DEEP.toFixed(1)} / way.z;
    float reach = min( back, min( side.x, side.y ) );
    vec3 hit = vec3( pane, 0.0 ) + way * reach;
    // a ring of lamps every 1.6 halves of the width, lighting the walls round it, the farther in the dimmer
    float ring = abs( fract( hit.z / 1.6 ) - 0.5 ) * 2.0;
    float fade = exp( -hit.z * 0.16 );
    float glow = mix( 0.12, 1.0, ring * ring * ring );
    float floor_ = reach == side.y && way.y < 0.0 ? 1.0 : 0.0;
    // rough walls, ribs beside the lamps, rails along the floor
    vec2 spot = vec2( hit.z, reach == side.x ? hit.y : hit.x ) + vRoom.z;
    float rough = 0.5 + 0.2 * tunnelNoise( spot * 6.0 ) + 0.2 * tunnelNoise( spot * 19.0 ) + 0.15 * tunnelNoise( spot * 67.0 ) + 0.15 * tunnelNoise( spot * 230.0 );
    // broken out of the rock, not cast: slanting faces, each lit by how it leans towards the lamps, as far as a pixel is small enough to show them
    vec2 lean = vec2( 0.09, 0.05 );
    float relief = 0.0;
    float share = 1.0;
    for ( float often = 11.0; often < 200.0; often *= 2.7 ) {
      vec2 q = spot * often;
      relief += share * ( hewnHeight( q ) - hewnHeight( q + lean * 3.0 ) ) * ( 1.0 - smoothstep( 0.25, 0.8, max( fwidth( q.x ), fwidth( q.y ) ) ) );
      share *= 0.75;
    }
    rough *= mix( clamp( 1.0 + 2.6 * relief, 0.25, 1.9 ), 1.0, floor_ );
    float rib = step( 0.8, ring ) * step( ring, 0.93 );
    vec3 wall = vec3( 0.2, 0.17, 0.14 ) * rough * ( 1.0 - 0.6 * rib );
    wall *= mix( 1.0, 0.45 + 1.1 * step( abs( abs( hit.x ) - 0.3 ), 0.03 ), floor_ );
    vec3 light = wall * glow * fade * vec3( 1.0, 0.72, 0.42 ) * 1.6;
    // the lamps themselves, under the ceiling and down the walls to half their height
    float lamp = step( 0.965, ring ) * ( 1.0 - floor_ ) * step( -0.1, hit.y ) * step( 0.35, fract( ( hit.x + hit.y ) * 4.0 ) );
    light += lamp * fade * vec3( 1.0, 0.72, 0.42 ) * 1.8;
    if ( reach == back ) light = vec3( 0.004 );
    return light * vRoom.w;
  }
  vec3 windowRoom() {
    if ( vCold > 1.5 ) return tunnelMouth();
    vec2 pane = clamp( vPane, -1.0, 1.0 );
    float seed = vRoom.z;
    float deep = 2.4 + 1.6 * windowHash( seed );
    vec3 way = vec3( vSight.xy, max( vSight.z, 1e-3 ) );
    vec2 side = wallsAt( pane, way.xy, vec2( 1.7, 1.25 ) );
    float back = deep / way.z;
    float reach = min( back, min( side.x, side.y ) );
    vec3 hit = vec3( pane, 0.0 ) + way * reach;
    // the lamp under the ceiling, in the room's middle
    float lamp = 1.0 / ( 0.5 + 0.55 * dot( hit - vec3( 0.0, 1.1, deep * 0.55 ), hit - vec3( 0.0, 1.1, deep * 0.55 ) ) );
    vec3 tone = mix( vec3( 1.0, 0.72, 0.42 ), vec3( 0.72, 0.86, 1.0 ), vCold < 0.0 ? step( 0.55, windowHash( seed + 3.0 ) ) : vCold );
    // no two rooms are lit alike: a warm one from a clear lamp to an amber one, bright or dim
    tone *= mix( vec3( 1.0 ), vec3( 1.0, 0.74, 0.5 ), windowHash( seed + 12.0 ) * step( tone.b, tone.r ) );
    float bright = 0.5 + 0.8 * windowHash( seed + 14.0 );
    vec3 wall = vec3( 0.55 );
    if ( reach == back ) {
      // shelves and lockers along the back wall
      vec2 cell = vec2( floor( hit.x * 3.0 ), floor( hit.y * 2.5 ) );
      wall *= 0.35 + 0.65 * windowHash( seed + cell.x * 7.0 + cell.y * 13.0 );
      // somebody standing before it
      float someone = step( 0.7, windowHash( seed + 5.0 ) );
      float spot = windowHash( seed + 6.0 ) * 2.0 - 1.0;
      float body = min( length( ( hit.xy - vec2( spot, 0.25 ) ) * vec2( 6.0, 5.0 ) ), length( max( abs( hit.xy - vec2( spot, -0.6 ) ) - vec2( 0.14, 0.55 ), 0.0 ) ) * 14.0 );
      wall *= mix( 1.0, smoothstep( 0.7, 1.0, body ), someone );
    } else if ( reach == side.y ) {
      wall *= way.y > 0.0 ? 0.9 : 0.4;
      // the lamp itself
      if ( way.y > 0.0 ) wall += 7.0 * (1.0 - smoothstep(0.35, 0.5, max( abs( hit.x ) * 0.7, abs( hit.z - deep * 0.55 ) * 1.6 ) ));
    } else wall *= 0.6 + 0.3 * step( 0.5, fract( hit.z * 2.0 ) );
    // a blind half down
    float blind = step( 0.72, windowHash( seed + 9.0 ) ) * step( 1.0 - 1.5 * windowHash( seed + 10.0 ), vPane.y );
    vec3 light = mix( wall * lamp * tone * 1.7 * bright, tone * ( 0.16 + 0.1 * step( 0.5, fract( vPane.y * 6.0 ) ) ), blind );
    light *= vRoom.w;
    // dirt towards the frame, and the frame with a bar down its middle
    light *= 1.0 - 0.45 * pow( max( abs( pane.x ), abs( pane.y ) ), 6.0 );
    float frame = step( 0.93, max( abs( vPane.x ), abs( vPane.y ) * 0.985 ) ) + step( abs( vPane.x ), 0.035 );
    vec3 near = mix( light, vec3( 0.012 ), min( frame, 1.0 ) );
    // a pane a few pixels wide has no room to show: it is its lamp's light, seen from afar
    vec2 pixel = fwidth( vPane );
    vec3 seen = mix( near, tone * 0.62 * bright * vRoom.w, smoothstep( 0.1, 0.4, max( pixel.x, pixel.y ) ) );
    // what the glass throws back of the place outside, by the angle it is seen at; the sun in it held
    vec3 sight = normalize( vPaneSight );
    vec3 out_ = normalize( vPaneOut );
    float glancing = 1.0 - clamp( - dot( sight, out_ ), 0.0, 1.0 );
    float share = 0.04 + 0.96 * glancing * glancing * glancing * glancing * glancing;
    vec3 thrown = reflect( sight, out_ );
    vec3 sky = textureCube( paneSky, thrown ).rgb;
    if ( mirrorShipCount > 0 && share > 0.06 ) sky = mirroredShips( cameraPosition + vPaneSight, thrown, 0.08, sky );
    return mix( seen, min( sky, vec3( ${GLASS_GLINT.toFixed(1)} ) ), share * ( 1.0 - min( frame, 1.0 ) ) );
  }
`;

let material: THREE.MeshBasicMaterial | null = null;
function paneMaterial(): THREE.MeshBasicMaterial {
  if (material) return material;
  const made = new THREE.MeshBasicMaterial({ toneMapped: false });
  made.onBeforeCompile = (shader) => {
    hazeUniforms(shader, made);
    shader.uniforms.paneSky = paneSky;
    shader.vertexShader = shader.vertexShader.replace('void main() {', `${VERTEX}\nvoid main() {\n  windowsight();`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${FRAGMENT}\nvoid main() {`).replace('#include <map_fragment>', 'diffuseColor.rgb = windowRoom();');
  };
  made.customProgramCacheKey = () => 'panes';
  return (material = made);
}

/** The windows of a building as one mesh, in the building's frame; `bright`: how bright its lit rooms are, for a town that has to glow from afar. */
export function litWindows(panes: readonly Pane[], bright = 1): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const facings: number[] = [];
  const rooms: number[] = [];
  const colds: number[] = [];
  const index: number[] = [];
  const along = new THREE.Vector3();
  const upward = new THREE.Vector3();
  panes.forEach(({ at, half: [wide, high], facing, lit, cold, tunnel }, k) => {
    along.crossVectors(THREE.Object3D.DEFAULT_UP, facing).normalize();
    upward.crossVectors(facing, along).normalize();
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const a = (u * 2 - 1) * wide;
      const b = (v * 2 - 1) * high;
      positions.push(at.x + along.x * a + upward.x * b, at.y + upward.y * b, at.z + along.z * a + upward.z * b);
      uvs.push(u, v);
      facings.push(facing.x, facing.y, facing.z);
      rooms.push(wide, high, k + 1, lit ? bright : 0.03);
      colds.push(tunnel ? 2 : cold === undefined ? -1 : cold ? 1 : 0);
    }
    index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  });
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('facing', new THREE.Float32BufferAttribute(facings, 3));
  geometry.setAttribute('room', new THREE.Float32BufferAttribute(rooms, 4));
  geometry.setAttribute('cold', new THREE.Float32BufferAttribute(colds, 1));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, paneMaterial());
  mesh.userData.shadowless = true;
  return mesh;
}
