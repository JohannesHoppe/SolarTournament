import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { hazeUniforms } from '../view/haze';
import { flatGrid, reliefGround, withCollider } from './boneyard';
import type { Stand } from './footing';
import { BEACON_HALF, type Landmark, LANDMARKS, SIGN_HALF, throatLand, throatLandRelief, throatSeaRelief, WRECK_HALF } from './throat';
import { pixelTexture } from '../view/textures';
import { Noise } from './noise';
import { DETAIL_RES, tileNoise } from './rocks';
import { SEA, seaHeight, TITAN_AIR } from './titan';
import type { Air } from './air';

/**
 * How Kraken Mare on Titan looks (where things are in world/titan): the sea of liquid methane,
 * dark and glassy, still but for a slow swell of ripples, the field's piece it collides as (and
 * the Throat's, the race world in world/throat, over its banks and bluffs of dark sand); the
 * top of the orange haze as a sheet at the deck, curving away as Titan does; the haze's light.
 */

/** The haze's light (see view/haze): a dull orange right under the deck, a deep brown towards the sea. */
export const TITAN_DECK_LIGHT = new THREE.Color(0.55, 0.3, 0.1);
export const TITAN_DEEP_LIGHT = new THREE.Color(0.12, 0.06, 0.025);

/** The sea's grid: cells of SEA_CELL (units, 100 m), its ripples a normal map tiled every RIPPLE_TILE (units, 40 m). */
const SEA_CELL = 2000;
const RIPPLE_TILE = 800;

/** The sea of the field in its box's frame (`half` its half extents): dark, glossy liquid methane, rippled a little by the slow wind. */
export function seaPiece(half: THREE.Vector3): THREE.Group {
  return withCollider(new THREE.Group().add(seaSheet(half, (x, z) => half.y + seaHeight(x, z) - SEA)), half);
}

/** The bright haze the sea mirrors (linear light), and the long swells that carry the ripples, as read from the ripples' map at two larger scales (units a tile: RIPPLE_TILE times 9 and 61); from farther than the ripples can be told apart its glance is that of a calm sheet, so the sea lies as one dark mirror brightening towards the horizon, never grainy as sand. */
const SEA_MIRROR = `
  {
    vec2 swell = texture2D( normalMap, vNormalMapUv / 9.0 ).xy + texture2D( normalMap, vNormalMapUv.yx / 61.0 ).xy - 1.0;
    float calm = smoothstep( 6000.0, 60000.0, length( vViewPosition ) );
    vec3 surface = normalize( mix( normal, normalize( vNormal ), calm ) + ( 1.0 - 0.75 * calm ) * ( viewMatrix * vec4( 0.22 * swell.x, 0.0, 0.22 * swell.y, 0.0 ) ).xyz );
    float facing = clamp( dot( surface, normalize( vViewPosition ) ), 0.0, 1.0 );
    // a liquid mirrors a few hundredths of the light straight from above and nearly all of it at a glance
    float mirrored = 0.03 + 0.97 * pow( 1.0 - facing, 5.0 );
    // the sky overhead is the brightest under the deck
    float up = inverseTransformDirection( reflect( -normalize( vViewPosition ), surface ), viewMatrix ).y;
    totalEmissiveRadiance += mirrored * mix( vec3( 0.3, 0.15, 0.045 ), vec3( 0.6, 0.33, 0.11 ), clamp( up, 0.0, 1.0 ) );
  }`;

/** A sheet of the sea over a box `half` its half extents, its surface at `surface` (the box's coordinates). */
function seaSheet(half: THREE.Vector3, surface: (x: number, z: number) => number): THREE.Mesh {
  const geometry = flatGrid(half, SEA_CELL);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    position.setY(i, surface(position.getX(i), position.getZ(i)));
    uv.setXY(i, position.getX(i) / RIPPLE_TILE, position.getZ(i) / RIPPLE_TILE);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0x0e0a07, roughness: 0.12, metalness: 0.7, normalMap: rippleTexture(), normalScale: new THREE.Vector2(0.25, 0.25) });
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', SEA_MIRROR);
  };
  material.customProgramCacheKey = () => 'methane';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  // nothing it would shade is ever seen: under it lies only the bed under the water
  mesh.userData.shadowless = true;
  return mesh;
}

/** Titan's dark shores (tholin sand, organic dust settled out of the haze): their tint, and the glow of the haze's own orange light that keeps them from going black under it. */
const SHORE_TINT = 0xb08a62;
const SHORE_GLOW = 0x5a3a1c;
/** The shores' grid (units, 25 m): fine enough to draw the banks' slopes. */
const SHORE_CELL = 500;

/** What stands on the shores (see world/footing), its sand blown up against it: the sign's pylon, the beacon tower's base, the tug's wreck. */
function shoreStands(): Stand[] {
  const feet: Partial<Record<Landmark['kind'], Pick<Stand, 'prints' | 'bank'>>> = {
    sign: { prints: [[-SIGN_HALF.x, -SIGN_HALF.z, SIGN_HALF.x, SIGN_HALF.z]], bank: { high: 60 } },
    tower: { prints: [[-BEACON_HALF.x, -BEACON_HALF.z, BEACON_HALF.x, BEACON_HALF.z]], bank: { high: 50 } },
    wreck: { prints: [[-WRECK_HALF.x * 0.6, -WRECK_HALF.z * 0.85, WRECK_HALF.x * 0.6, WRECK_HALF.z * 0.85]], bank: { high: 110 } },
  };
  return LANDMARKS.flatMap(({ kind, position: { x, y, z }, orientation }) => {
    const foot = feet[kind];
    return foot ? [{ prints: foot.prints, bank: foot.bank, lamps: [], x, z, rise: y - throatLand(x, z), turn: orientation }] : [];
  });
}

/** The race world's ground in the Throat (see world/throat): its banks, bluffs and the bed under the water on the shores' grid, and the sea's sheet over the water. */
export function throatGround(half: THREE.Vector3): THREE.Group {
  return reliefGround(half, throatLandRelief, SHORE_TINT, SHORE_GLOW, { soil: 'sand', cell: SHORE_CELL, stands: shoreStands() }).add(seaSheet(half, throatSeaRelief));
}

/** The ripples of the sea as a normal map: soft swells from a tiling noise. */
function rippleTexture(): THREE.CanvasTexture {
  const noise = new Noise(9009);
  const height = (x: number, y: number) => noise.fractal(x / 16, 0.3, y / 16, 3);
  // the slope of the swells as a normal: x and y tilted, z up
  return pixelTexture(128, (x, y, rgb) => {
    rgb[0] = 0.5 - (height(x + 1, y) - height(x - 1, y)) * 0.8;
    rgb[1] = 0.5 - (height(x, y + 1) - height(x, y - 1)) * 0.8;
    rgb[2] = 1;
  }, true);
}

/**
 * Under the deck, a sphere BACKDROP around the eye (units, 15 km), drawn behind everything,
 * catches every view the haze would otherwise leave open to the sky: only the haze's light along
 * it shows (see view/haze), so every view ends in the orange. Over the deck it catches the views
 * down into the haze, from where they meet the deck on, so what lies under the deck (the sea's
 * sheet, the land beyond it) and what does not end in the same orange behind the deck's clouds.
 */
const BACKDROP = 300000;
const backdropVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    gl_Position.z = gl_Position.w * 0.999999;
  }
`;
const backdropFragment = /* glsl */ `
  varying vec3 vWorld;
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    #ifdef USE_FOG
      vec3 view = normalize(vWorld - cameraPosition);
      vec3 eye = cameraPosition;
      vec3 rel = eye - hazeCenter;
      float off = length(rel);
      if (off > hazeRadius) {
        // over the deck: the view enters the haze where it meets the deck's sphere, or never
        // (the cancelling forms of the quadratic kept out: the deck's radius is thousands of km)
        float b = dot(rel, view);
        float c = (off - hazeRadius) * (off + hazeRadius);
        float disc = b * b - c;
        if (b >= 0.0 || disc < 0.0) discard;
        eye += view * (c / (sqrt(disc) - b));
      }
      // the haze out to the sphere itself, not to the flat face the point lies on: a face's chord
      // falls short of the sphere by up to 1.5 % of its radius, and the haze summed would show its facets
      gl_FragColor.rgb = hazeAlong(eye, eye + view * ${BACKDROP.toFixed(1)}).rgb;
    #else
      discard;
    #endif
  }
`;

/** The haze all around the eye under the deck (see BACKDROP), following the camera. */
export function hazeBackdrop(): THREE.Mesh {
  const backdrop = new THREE.Mesh(new THREE.SphereGeometry(BACKDROP, 32, 16), new THREE.ShaderMaterial({ vertexShader: backdropVertex, fragmentShader: backdropFragment, fog: true, side: THREE.BackSide, depthWrite: false }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1;
  backdrop.onBeforeRender = (_, __, camera) => {
    backdrop.position.copy(camera.position);
    backdrop.updateMatrixWorld();
  };
  return backdrop;
}

/** The haze's deck: a sheet RINGS rings and SPOKES spokes out to DECK_REACH (units, 30 km), curving down as Titan's deck does, seen through at about four parts in five. */
const RINGS = 60;
const SPOKES = 96;
const DECK_REACH = 600000;
const DECK_OPACITY = 0.78;
/** The deck's color, a dim orange, and its cloud tops: soft billows from a tiling noise, one tile every CLOUD_TILE (units, 2 km). */
const DECK_COLOR = new THREE.Color(0.34, 0.16, 0.05);
const CLOUD_TILE = 40000;

/** The haze's cloud tops: soft billows, brighter crests over darker troughs, from noise that repeats with the tile, so the tiles meet without a seam. */
function cloudTexture(): THREE.CanvasTexture {
  return pixelTexture(DETAIL_RES, (x, y, rgb) => rgb.fill(0.75 + 0.45 * (0.5 * tileNoise(x, y, 8, 9010) + 0.25 * tileNoise(x, y, 16, 9011) + 0.125 * tileNoise(x, y, 32, 9012) + 0.0625 * tileNoise(x, y, 64, 9013))));
}

/** The top of an air's haze, a sheet at its deck (Titan's, see TITAN_AIR; Venus's acid clouds) in its `color`, a dull orange for Titan, the same seen from over and under it. */
export function hazeDeck(air: Air = TITAN_AIR, color = DECK_COLOR): THREE.Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  positions.push(0, 0, 0);
  for (let ring = 1; ring <= RINGS; ring++) {
    // rings farther apart the farther out, the curve's drop computed small, never from the sphere's far middle
    const r = DECK_REACH * (ring / RINGS) * (ring / RINGS);
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const angle = (spoke / SPOKES) * Math.PI * 2;
      positions.push(r * cos(angle), -(r * r) / (2 * air.radius), r * sin(angle));
    }
  }
  for (let spoke = 0; spoke < SPOKES; spoke++) index.push(0, 1 + ((spoke + 1) % SPOKES), 1 + spoke);
  for (let ring = 1; ring < RINGS; ring++) {
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const a = 1 + (ring - 1) * SPOKES + spoke;
      const b = 1 + (ring - 1) * SPOKES + ((spoke + 1) % SPOKES);
      index.push(a, b, a + SPOKES, b, b + SPOKES, a + SPOKES);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // the cloud tops laid on from above, one tile every CLOUD_TILE
  const uv: number[] = [];
  for (let i = 0; i < positions.length; i += 3) uv.push(positions[i] / CLOUD_TILE, positions[i + 2] / CLOUD_TILE);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const deck = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: cloudTexture(), color, transparent: true, opacity: DECK_OPACITY, side: THREE.DoubleSide, depthWrite: false }));
  deck.userData.shadowless = true;
  deck.position.y = air.center.y + air.radius;
  return deck;
}
