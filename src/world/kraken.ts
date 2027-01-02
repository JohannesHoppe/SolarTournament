import * as THREE from 'three';
import { SEA_RINGS, seaRings } from './searings';
import { cos, sin } from '../detmath';
import { SHIP_MIRROR_GLSL } from '../view/shipmirror';
import { hazeUniforms } from '../view/haze';
import { flatGrid, reliefGround, withCollider } from './boneyard';
import type { Stand } from './footing';
import { erodedBoxes } from './eroded';
import { BEACON_HALF, EROSION_BOXES, EROSION_STANDS, EROSIONS, type Landmark, LANDMARKS, SIGN_HALF, throatLand, throatLandRelief, throatSeaRelief, WRECK_HALF } from './throat';
import { pixelTexture } from '../view/textures';
import { Noise } from './noise';
import { DETAIL_RES, tileNoise } from './rocks';
import { drawnGround, type GroundGrid } from './groundlod';
import { SEA, seaHeight, TITAN_AIR } from './titan';
import type { Air } from './air';
import { mirrorVeils, VEIL_MIRROR, type VeilColors } from './veils';

/**
 * How Kraken Mare on Titan looks (where things are in world/titan): the sea of liquid methane,
 * dark and glassy, still but for a slow swell of ripples, the field's piece it collides as (and
 * the Throat's, the race world in world/throat, over its banks and bluffs of dark sand); the
 * top of the orange haze as a sheet at the deck, curving away as Titan does; the haze's light.
 */

/** The haze's light (see view/haze), a night lit by the curtains of light: a last ember of orange right under the deck, a brown black towards the sea. */
export const TITAN_DECK_LIGHT = new THREE.Color(0.085, 0.036, 0.011);
export const TITAN_DEEP_LIGHT = new THREE.Color(0.02, 0.01, 0.014);
/** The accent of Titan's swaths: the violet blue of its upper haze. */
export const TITAN_ACCENT = new THREE.Color(0.014, 0.024, 0.07);
/** The curtains of light in Titan's air (see world/veils), nitrogen's glow: a deep blue hem, a violet crown, cold against its orange. */
export const TITAN_VEILS: VeilColors = [new THREE.Color(0.1, 0.42, 1), new THREE.Color(0.62, 0.16, 0.95)];

/** The sea's grid: cells of SEA_CELL (units, 100 m), its ripples a normal map tiled every RIPPLE_TILE (units, 40 m). */
const SEA_CELL = 2000;
const RIPPLE_TILE = 800;

/** The sea of the field in its box's frame (`half` its half extents): dark, glossy liquid methane, rippled a little by the slow wind. */
export function seaPiece(half: THREE.Vector3): THREE.Group {
  return withCollider(new THREE.Group().add(seaSheet(half, (x, z) => half.y + seaHeight(x, z) - SEA)), half);
}

/** The haze's light a ray mirrored by the sea runs into, by its height `y` (GLSL): palest along the horizon. */
const skyLight = (y: string) => `hazeDeck * mix( vec3( 1.5, 1.6, 2.0 ), vec3( 0.55, 0.65, 0.95 ), sqrt( clamp( ${y}, 0.0, 1.0 ) ) )`;
/** How much of it the methane mirrors, by how squarely it is seen (GLSL). */
const mirroredShare = (facing: string) => `( 0.03 + 0.97 * pow( 1.0 - ${facing}, 4.0 ) )`;

/**
 * The sea beyond its own sheet, painted METHANE on the land beyond the ground (see world/strait):
 * where the paint is that dark, it mirrors the haze's light as the sheet does, calm as the sheet is
 * far off, so the two meet without an edge and the shoreline is drawn sharp between the paints.
 */
export const METHANE = new THREE.Color(0.05, 0.035, 0.02);
export function farSea(beyond: THREE.Group): THREE.Group {
  const done = new Set<THREE.Material>();
  beyond.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || done.has(object.material)) return;
    const material = object.material as THREE.MeshStandardMaterial;
    done.add(material);
    const compile = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float wet = 1.0 - smoothstep( 0.09, 0.13, vColor.r );
    float level = clamp( dot( normalize( vViewPosition ), ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), 0.0, 1.0 );
    diffuseColor.rgb *= 1.0 - 0.95 * wet;
    totalEmissiveRadiance += wet * ${mirroredShare('level')} * ${skyLight('level')};
  }`);
    };
    material.customProgramCacheKey = () => `${key}-farsea`;
  });
  return beyond;
}

/**
 * What the sea mirrors, by the eye's ray thrown back off its surface: the haze's light, brightest
 * overhead, and the shores beside it, found by following that ray over a map of the shores' heights
 * (`shores`, one texel a vertex of their grid, in the sheet's frame) in steps that grow with the
 * way, so the bluffs stand on their heads in the water, drawn out by its ripples, and pale in the
 * haze the farther they lie. The ripples drift slowly: two layers of one map across each other,
 * calmed with distance, where they are finer than a pixel. A race's rings shine in it too (see world/searings). `seaSteps` is in how many
 * steps the picture's quality lets a ray be followed.
 */
const SEA_MIRROR = `
  {
    float far = length( vViewPosition );
    float calm = smoothstep( 1500.0, 40000.0, far );
    vec2 swell = texture2D( normalMap, vSea.xz / 5200.0 + seaTime * vec2( 0.004, 0.0025 ) ).xy + texture2D( normalMap, vSea.zx / 1900.0 - seaTime * vec2( 0.006, 0.009 ) ).xy - 1.0;
    vec2 ripple = texture2D( normalMap, vSea.xz / 420.0 + seaTime * vec2( 0.021, 0.013 ) ).xy + texture2D( normalMap, vSea.zx / 310.0 - seaTime * vec2( 0.017, 0.024 ) ).xy - 1.0;
    vec2 lean = mix( 0.1, 0.05, calm ) * swell + 0.09 * ( 1.0 - smoothstep( 1500.0, 16000.0, far ) ) * ripple;
    vec3 surface = normalize( vec3( lean.x, 1.0, lean.y ) );
    vec3 sight = normalize( vSea - vSeaEye );
    float facing = clamp( - dot( surface, sight ), 0.0, 1.0 );
    // a liquid mirrors a few hundredths of the light straight from above and nearly all of it at a glance
    float mirrored = ${mirroredShare('facing')};
    vec3 back = reflect( sight, surface );
    back.y = max( back.y, 0.004 );
    vec3 sky = ${skyLight('back.y')};
    float way = 60.0;
    float before = 0.0;
    // the steps grow so that few of them reach as far as many, some 5 km
    float growth = pow( 1700.0, 1.0 / float( seaSteps ) );
    float shore = 0.0;
    // how near a ray that clears the shores came to them, by its way: the soft edge of their mirror
    float clear = 1.0;
    for ( int i = 0; i < 20; i ++ ) {
      if ( i >= seaSteps ) break;
      vec3 at = vSea + back * way;
      float land = texture2D( shores, ( at.xz - shoreFrame.xy ) * shoreFrame.zw ).r;
      if ( land > at.y ) {
        // halfway back into the last step, again and again, to where the ray met the shore
        float near = before;
        for ( int k = 0; k < 4; k ++ ) {
          float middle = 0.5 * ( near + way );
          vec3 point = vSea + back * middle;
          if ( texture2D( shores, ( point.xz - shoreFrame.xy ) * shoreFrame.zw ).r > point.y ) way = middle; else near = middle;
        }
        shore = 1.0;
        break;
      }
      clear = min( clear, ( at.y - land ) / way );
      before = way;
      way *= growth;
    }
    if ( shore == 0.0 ) shore = 1.0 - smoothstep( 0.0, 0.035, clear );
    // what stands in the water or spans it: boxes, each turned about the upright
    if ( seaSteps > 7 ) {
      for ( int i = 0; i < SEA_BOXES; i ++ ) {
        vec4 turned = seaBoxTurns[ i ];
        vec3 from = vSea - seaBoxes[ i ];
        from.xz = vec2( turned.x * from.x - turned.y * from.z, turned.y * from.x + turned.x * from.z );
        vec3 ray = vec3( turned.x * back.x - turned.y * back.z, back.y, turned.y * back.x + turned.x * back.z );
        vec3 a = ( - seaBoxHalves[ i ] - from ) / ray;
        vec3 b = ( seaBoxHalves[ i ] - from ) / ray;
        vec3 near = min( a, b );
        vec3 last = max( a, b );
        float enters = max( near.x, max( near.y, near.z ) );
        if ( enters > 0.0 && enters < min( last.x, min( last.y, last.z ) ) && ( shore < 1.0 || enters < way ) ) {
          way = enters;
          shore = 1.0;
        }
      }
    }
    vec3 bluff = mix( vec3( 0.014, 0.007, 0.004 ), hazeDeck * 1.3, 1.0 - exp( - way / 45000.0 ) );
    // the curtains of light, drawn as a still sea would show them, shaken by the swell and drawn out towards the eye
    if ( seaVeilsOn > 0.5 && seaSteps > 7 ) {
      vec2 here = gl_FragCoord.xy / seaVeilsSize + surface.xz * vec2( 0.25, 0.5 );
      vec3 veils = vec3( 0.0 );
      for ( int i = 0; i < 5; i ++ ) veils += texture2D( seaVeils, here + vec2( surface.x * 0.1, 0.022 ) * ( float( i ) - 2.0 ) ).rgb;
      sky += veils * 0.28;
    }
    vec3 light = mix( sky, bluff, shore );
    // a race's rings over the water: where the ray thrown back crosses a ring's plane in the band of its windings
    if ( seaSteps > 7 ) {
      for ( int i = 0; i < SEA_RINGS; i ++ ) {
        if ( i >= seaRingCount ) break;
        vec3 off = seaRingAt[ i ].xyz - vSeaAt - vSea;
        float slope = dot( back, seaRingFacing[ i ] );
        float along = dot( off, seaRingFacing[ i ] ) / ( abs( slope ) < 0.02 ? 0.02 : slope );
        if ( along <= 0.0 || ( shore > 0.5 && along > way ) ) continue;
        float aside = abs( length( back * along - off ) - seaRingAt[ i ].w - 50.0 );
        // the ripples spread the band the farther the ray went
        float wide = 70.0 + 0.012 * along;
        light += seaRingGlow[ i ] * ( 70.0 / wide ) * ( 1.0 - smoothstep( 0.4 * wide, wide, aside ) ) * exp( - ( along + far ) / 45000.0 );
      }
    }
    if ( mirrorShipCount > 0 ) light = mirroredShips( vSeaAt + vSea, back, 0.1 + 0.1 * calm, light );
    totalEmissiveRadiance += mirrored * light;
    // looked down into, where it mirrors next to nothing, it holds a little of the light of its own air, never a black hole
    totalEmissiveRadiance += ( 1.0 - mirrored ) * ( 0.22 * hazeDeck + 0.5 * hazeDeep );
  }`;

/** The sea's time (s), and the steps a mirrored ray is followed (see setSeaMirror), shared by every sheet. */
const seaTime = { value: 0 };
const seaSteps = { value: 20 };
/** Whether the sea lies still: where the Host's device asks for less motion. */
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How far the sea's mirror is followed at a share of the landmarks' detail (see view/quality, Look.landmark): in 20 steps, in 12 from half on, below that in 7, the shores alone without what stands in the water; never none, or the sea would read as sand. */
export function setSeaMirror(detail: number) {
  seaSteps.value = detail >= 1 ? 20 : detail >= 0.5 ? 12 : 7;
}

/** The heights of the shores on their grid as a map the sea reads (see SEA_MIRROR), and where it lies: its first texel's middle at the grid's corner. */
function shoreMap(grid: GroundGrid): { shores: { value: THREE.DataTexture }; shoreFrame: { value: THREE.Vector4 } } {
  const [wide, deep] = [grid.nx + 1, grid.nz + 1];
  const heights = new Uint16Array(wide * deep);
  for (let iz = 0; iz < deep; iz++) for (let ix = 0; ix < wide; ix++) heights[ix + iz * wide] = THREE.DataUtils.toHalfFloat(grid.height(ix, iz));
  const shores = new THREE.DataTexture(heights, wide, deep, THREE.RedFormat, THREE.HalfFloatType);
  shores.minFilter = shores.magFilter = THREE.LinearFilter;
  shores.needsUpdate = true;
  return { shores: { value: shores }, shoreFrame: { value: new THREE.Vector4(grid.x0 - grid.cellX / 2, grid.z0 - grid.cellZ / 2, 1 / (wide * grid.cellX), 1 / (deep * grid.cellZ)) } };
}
/** The boxes the sea mirrors besides its shores: their middles and half extents in the sheet's frame, the cosine and sine of their turns about y. */
interface Mirrored {
  seaBoxes: { value: THREE.Vector3[] };
  seaBoxHalves: { value: THREE.Vector3[] };
  seaBoxTurns: { value: THREE.Vector4[] };
}
/** What stands in the Throat's water or spans it, as the boxes it mirrors: the rig's deck, quarters, derrick and legs (in m, as world/strait builds it: half extents, then the middle), the arches whole. */
const RIG_BOXES = [[52, 4.5, 42, 0, -1.5, 0], [12, 11, 11, -34, 13, 25], [4.5, 36, 4.5, 16, 39, 2], ...[-1, 1].flatMap((x) => [-1, 1].map((z) => [3.4, 40, 3.4, x * 42, -45, z * 32]))] as const;
/** How many boxes of each washed-out rock the water shows, the largest: its walls, its arch's crown and legs. */
const ROCK_BOXES = 4;
const MIRRORED_ROCK = EROSIONS.map(({ form }, k) => erodedBoxes(form, 24).slice(0, ROCK_BOXES).map(({ center, half }) => ({ center: center.multiplyScalar(20).sub(EROSION_BOXES[k].middle), half: half.multiplyScalar(20) })));
function throatMirrored(): Mirrored {
  const boxes: Mirrored = { seaBoxes: { value: [] }, seaBoxHalves: { value: [] }, seaBoxTurns: { value: [] } };
  const add = (position: THREE.Vector3, turn: THREE.Quaternion, center: THREE.Vector3, half: THREE.Vector3) => {
    const middle = center.clone().applyQuaternion(turn).add(position);
    middle.y += throatLandRelief(position.x, position.z) - throatLand(position.x, position.z);
    boxes.seaBoxes.value.push(middle);
    boxes.seaBoxHalves.value.push(half);
    boxes.seaBoxTurns.value.push(new THREE.Vector4(1 - 2 * turn.y * turn.y, 2 * turn.y * turn.w, 0, 0));
  };
  for (const { kind, position, orientation } of LANDMARKS) {
    if (kind === 'rig') for (const [hx, hy, hz, cx, cy, cz] of RIG_BOXES) add(position, orientation, new THREE.Vector3(cx, cy, cz).multiplyScalar(20), new THREE.Vector3(hx, hy, hz).multiplyScalar(20));
  }
  EROSION_STANDS.forEach(({ position, orientation }, k) => {
    for (const { center, half } of MIRRORED_ROCK[k]) add(position, orientation, center, half);
  });
  return boxes;
}
/** The open sea: nothing stands in it. */
const NOTHING_MIRRORED: Mirrored = { seaBoxes: { value: [] }, seaBoxHalves: { value: [] }, seaBoxTurns: { value: [] } };
/** The open sea's shores: none, far under it. */
const NO_SHORES: GroundGrid = { x0: 0, z0: 0, cellX: 1, cellZ: 1, nx: 0, nz: 0, height: () => -60000 };

/** A sheet of the sea over a box `half` its half extents, its surface at `surface` (the box's coordinates), mirroring the shores drawn on `grid` and the boxes of `mirrored`. */
function seaSheet(half: THREE.Vector3, surface: (x: number, z: number) => number, grid = NO_SHORES, mirrored = NOTHING_MIRRORED): THREE.Mesh {
  const boxes = mirrored.seaBoxes.value.length;
  const shores = shoreMap(grid);
  const geometry = flatGrid(half, SEA_CELL);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    position.setY(i, surface(position.getX(i), position.getZ(i)));
    uv.setXY(i, position.getX(i) / RIPPLE_TILE, position.getZ(i) / RIPPLE_TILE);
  }
  geometry.computeVertexNormals();
  // the sun's path on it dazzles (see GLINT_BY_ROUGHNESS in view/skylight)
  const material = new THREE.MeshStandardMaterial({ color: 0x040406, roughness: 0.16, metalness: 0.2, normalMap: rippleTexture(), normalScale: new THREE.Vector2(0.12, 0.12) });
  Object.assign(material.defines!, { DAZZLES: '' });
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, shores, mirrored, seaRings, VEIL_MIRROR, { seaTime, seaSteps });
    const seen = 'varying vec3 vSea;\nvarying vec3 vSeaEye;\nvarying vec3 vSeaAt;';
    shader.vertexShader = `${seen}\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSea = position;\n  vSeaAt = modelMatrix[ 3 ].xyz;\n  vSeaEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;');
    shader.fragmentShader = `${seen}\nuniform sampler2D shores;\nuniform vec4 shoreFrame;\nuniform float seaTime;\nuniform int seaSteps;\nuniform sampler2D seaVeils;\nuniform vec2 seaVeilsSize;\nuniform float seaVeilsOn;\nuniform vec4 seaRingAt[ ${SEA_RINGS} ];\nuniform vec3 seaRingFacing[ ${SEA_RINGS} ];\nuniform vec3 seaRingGlow[ ${SEA_RINGS} ];\nuniform int seaRingCount;\n${boxes ? `uniform vec3 seaBoxes[ ${boxes} ];\nuniform vec3 seaBoxHalves[ ${boxes} ];\nuniform vec4 seaBoxTurns[ ${boxes} ];\n` : ''}${shader.fragmentShader}`.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${SHIP_MIRROR_GLSL}`).replace('#include <emissivemap_fragment>', (boxes ? SEA_MIRROR.replace('SEA_BOXES', String(boxes)) : SEA_MIRROR.replace(/ {4}\/\/ what stands in the water[\s\S]*? {4}vec3 bluff/, '    vec3 bluff')).replace('SEA_RINGS', String(SEA_RINGS)));
  };
  material.customProgramCacheKey = () => `methane-${boxes}`;
  // on the material, which every clone of the sheet shares: a mesh's own hook is lost where the field clones it
  material.onBeforeRender = (renderer, _, camera, __, sheet) => {
    seaTime.value = still ? 0 : performance.now() / 1000;
    const at = sheet.matrixWorld.elements;
    if (seaSteps.value > 7) mirrorVeils(renderer, camera, at[13] + surface(camera.position.x - at[12], camera.position.z - at[14]));
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  // nothing it would shade is ever seen: under it lies only the bed under the water
  mesh.userData.shadowless = true;
  return mesh;
}

/** Titan's dark shores (tholin sand, organic dust settled out of the haze): their tint. */
export const SHORE_TINT = 0xb08a62;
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
  const shores = reliefGround(half, throatLandRelief, SHORE_TINT, { soil: 'sand', cell: SHORE_CELL, stands: shoreStands() });
  return shores.add(seaSheet(half, throatSeaRelief, drawnGround(shores)!.grid, throatMirrored()));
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
/** The deck's color, an ember of orange at night, and its cloud tops: soft billows from a tiling noise, one tile every CLOUD_TILE (units, 2 km). */
const DECK_COLOR = new THREE.Color(0.1, 0.043, 0.013);
const CLOUD_TILE = 40000;

/** The haze's cloud tops: soft billows, brighter crests over darker troughs, from noise that repeats with the tile, so the tiles meet without a seam. */
function cloudTexture(): THREE.CanvasTexture {
  return pixelTexture(DETAIL_RES, (x, y, rgb) => rgb.fill(0.75 + 0.45 * (0.5 * tileNoise(x, y, 8, 9010) + 0.25 * tileNoise(x, y, 16, 9011) + 0.125 * tileNoise(x, y, 32, 9012) + 0.0625 * tileNoise(x, y, 64, 9013))));
}

/** The sun's glow in a daylit air (GLSL, linear), by the cosine `near` of the angle to the sun: one for the sky and the far deck under it, so no edge shows between them. */
export const SUN_IN_AIR = /* glsl */ `
  vec3 sunInAir(float near) {
    return vec3(1.0, 0.86, 0.55) * 0.4 * (0.12 * pow(near, 6.0) + 0.35 * pow(near, 60.0));
  }`;

/** A daylit deck's look: the sun its billows stand in, and the sky's color on the horizon away from it (linear), which the far deck fades into. */
interface DeckDay {
  sun: THREE.Vector3;
  rim: THREE.Color;
}

/**
 * Cloud tops under a sun: billows of three sizes (12 km, 4 km and the tile's own), the larger
 * shoved about so nothing repeats, bright where they face the sun and dark behind, and the far
 * deck gone into the horizon's haze, no edge between the two: the sheet's last ring reaches up to
 * the horizon of a world of `radius`. Seen from over the deck alone; from under it the haze hides them.
 */
function daylit(material: THREE.MeshBasicMaterial, { sun, rim }: DeckDay, radius: number) {
  const towards = new THREE.Vector2(sun.x, sun.z).normalize();
  const low = sun.clone().normalize();
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, { deckSun: { value: towards }, deckRim: { value: rim }, deckLow: { value: new THREE.Vector2(low.x, low.z) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 deckAway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        deckAway = (modelMatrix * vec4(position, 1.0)).xz - cameraPosition.xz;
        float over = cameraPosition.y - modelMatrix[3].y;
        if (over > 0.0 && dot(position.xz, position.xz) > ${(DECK_REACH * DECK_REACH * 0.98).toExponential(4)})
          transformed.y = over - length(deckAway) * (sqrt(2.0 * over / ${radius.toFixed(1)}) - 0.0015);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
        varying vec2 deckAway;
        uniform vec2 deckSun;
        uniform vec3 deckRim;
        uniform vec2 deckLow;
        ${SUN_IN_AIR}
        float billows(vec2 at) {
          vec2 shove = vec2(texture2D(map, at * 0.07 + 0.31).g, texture2D(map, at.yx * 0.07 + 0.77).g) - 0.75;
          vec2 wide = mat2(0.8, 0.6, -0.6, 0.8) * at * 0.17 + shove * 0.5;
          vec2 mid = mat2(0.28, 0.96, -0.96, 0.28) * at * 0.5 + shove * 0.3;
          return 0.58 * texture2D(map, wide).g + 0.3 * texture2D(map, mid).g + 0.12 * texture2D(map, at).g;
        }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        if (gl_FrontFacing) {
          float high = billows(vMapUv);
          float facing = high - billows(vMapUv + deckSun * 0.09);
          gl_FragColor.rgb *= clamp(1.5 + (high - 0.75) * 3.6 + facing * 8.0, 0.35, 3.2);
          float gone = length(deckAway) / 260000.0;
          gone = exp(-gone * gone);
          gl_FragColor = mix(vec4(deckRim + sunInAir(max(dot(normalize(deckAway), deckLow), 0.0)), 1.0), gl_FragColor, gone);
        }`);
  };
  material.customProgramCacheKey = () => 'daylit-deck';
}

/** The top of an air's haze, a sheet at its deck (Titan's, see TITAN_AIR; Venus's acid clouds) in its `color`, a dull orange for Titan, the same seen from over and under it; in daylight with its `day`. */
export function hazeDeck(air: Air = TITAN_AIR, color = DECK_COLOR, day?: DeckDay): THREE.Mesh {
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
  const material = new THREE.MeshBasicMaterial({ map: cloudTexture(), color, transparent: true, opacity: DECK_OPACITY, side: THREE.DoubleSide, depthWrite: false });
  if (day) daylit(material, day, air.radius);
  const deck = new THREE.Mesh(geometry, material);
  deck.userData.shadowless = true;
  deck.position.y = air.center.y + air.radius;
  return deck;
}
