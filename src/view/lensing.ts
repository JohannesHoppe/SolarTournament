import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { DISK_UNIFORMS, HOLE_SHADOW, diskGas } from '../world/landmarks';
import { acos, atan, cos, pow, tan } from '../detmath';

/**
 * The black hole bends light: a pass over the rendered picture that moves every pixel around
 * the hole as a gravitational lens would. A source at angle β from the hole shows at θ with
 * β = θ − θE²/θ: the stars and the disk behind it wrap around into a ring (the Einstein ring,
 * θE), a mirrored image shows inside it, and the middle is the hole's shadow. The hole has no
 * mesh, so the disk's far side behind it is in the picture to be bent into the halo over and
 * under the shadow; the shadow is black but for the disk's near side crossing in front of it,
 * its gas summed along each pixel's ray up to the shadow (see world/landmarks, diskGas). What
 * the scene's depth holds, the ships and rocks, is seen where it stands (hidden by the shadow
 * where it lies behind the hole), and bent only into its second image close to the ring (see
 * ARCS_WITHIN): a real lens bends a thing the more the farther behind the hole it lies, from
 * nothing in the hole's own plane to the full bend of the sky, but the picture knows only the full
 * one, which would cut a ship lying across that plane in two. It also draws the disk's gas in front
 * of a rock or ship inside the disk's slab, which the disk's own mesh leaves out there, so the lens
 * is on wherever the hole lies.
 *
 * Every angle is measured along each pixel's own ray, around the line to the hole: the shadow
 * and the photon ring are cones about it, so wherever the hole stands, in the middle of the
 * picture, at its edge or beside the camera with only the shadow's rim in view, they keep a
 * round thing's outline as the perspective draws it, black with a crisp edge and the thin
 * bright ring along it.
 */

/** The Einstein ring by the horizon's angle (see Lensing.update): EINSTEIN times it, as HOLE_SHADOW times it is the shadow. */
const EINSTEIN = 2.4;
/**
 * The bend fades out as the hole comes abeam (the cosine of the angle between the camera's
 * axis and the line to the hole, from BEND_FADE down to 0, about 73° to 90°): the light it would
 * bend there comes from beside or behind the camera, out of the picture. The shadow and the
 * photon ring stay, unbent.
 */
const BEND_FADE = 0.3;
/**
 * Within this many Einstein rings of the hole the light of a ship or rock behind it is bent too: its
 * second image, drawn out into an arc along the ring as a real lens shows it beside the first, which
 * is seen where the thing stands. Farther out a second image would only be a doubled ship.
 */
const ARCS_WITHIN = 1.7;
/** A bent ray's source beyond the picture's edge by this share of it or more shows the pixel's own unbent light; the fade begins half as far inside the edge (see the shader's outside). */
const EDGE_FADE = 0.04;
/**
 * A deliberate deviation for the look: the disk's near side in front of the shadow is drawn as
 * from a camera brought to NEAR_FLAT of its height above the disk's plane, turned so the hole
 * stays where it is. A pilot always flies a few tens or hundreds of meters off the plane, and
 * seen truly from there the near disk spreads into a broad dim band down the shadow; brought
 * nearly into the plane it crosses the shadow as the thin, bright, cream-white streak of the
 * edge-on inner disk, just under the hole's middle.
 */
const NEAR_FLAT = 0.05;
/**
 * The warm glow hugging the photon ring outside it (linear, before the tone mapping): a real
 * hole shows the disk's light bent round it again and again in thinner and thinner rings right
 * outside the shadow, which the lens's single bend leaves dark; a glow stands in for them.
 */
const RING_GLOW = 0.3;
/**
 * A deliberate deviation for the look: where the edge-on disk meets the halo's left and right
 * sides it flares in two hot spots, as the iconic pictures of a black hole show it: centered
 * SPOT_AT times the shadow's angle out from the hole along the disk's plane, SPOT_LONG of it long
 * and SPOT_THIN of it thin, SPOT_LIGHT bright (linear, before the tone mapping: over the bloom's
 * threshold, so they glow locally), the side whose gas streams towards the pilot the brighter by
 * the disk's own Doppler beaming (see world/landmarks, diskGas), and the band running on faintly
 * from them out to both sides, fading out SPOT_REACH times the shadow's angle from the hole. Only
 * while the disk is seen nearly edge-on (see spotFlare).
 */
const SPOT_AT = 1.35;
const SPOT_LONG = 0.32;
const SPOT_THIN = 0.045;
const SPOT_LIGHT = 0.7;
const SPOT_REACH = 4.0;
/**
 * The disk's gas in front of a rock or ship inside its slab, softly held below VEIL_SHARE of the
 * surface's own luminance (linear, before the tone mapping) plus VEIL_FLOOR: the veil tints a
 * rock's lit side and barely lifts its dark side, so it shows the rock lies in the glowing gas
 * while its shading and silhouette read as a solid body; summed in full, kilometers of gas along
 * the plane would wash it out into a flat pale cut-out.
 */
const VEIL_SHARE = 0.3;
const VEIL_FLOOR = 0.003;
/**
 * The veil is summed in VEIL_STRETCHES stretches and without the gas's clumps, at their mean (see
 * diskGas): held that faint, they would not show, and their noise would be the dearest part of the
 * lens, taken by every pixel of a rock or ship inside the slab.
 */
const VEIL_STRETCHES = 3;
/** ...and that fade spans no fewer pixels on screen than this. */
const EDGE_PIXELS = 60;
/**
 * The lens runs in full only inside the rectangle of the picture where it changes anything (see
 * lensRegion): where it moves a pixel's light by BEND_TEXELS of a texel or more, and where the
 * photon ring, its glow and the hot spots reach (within SPOT_REACH times the shadow's angle of the
 * hole; the glow is down to a millionth of its strength there). The rest of the picture only takes
 * the disk's veil (see seen in the shader).
 */
const BEND_TEXELS = 0.5;
/** The picture is tested for that rectangle in REGION_COLUMNS × REGION_ROWS cells. */
const REGION_COLUMNS = 48;
const REGION_ROWS = 27;
/** A rectangle covering more than this share of the picture is drawn as the whole picture: the bands around it would save too little. */
const REGION_WHOLE = 0.75;

const uniforms = {
  ...DISK_UNIFORMS,
  /** Each pixel's ray, for the disk's near side in front of the shadow: the camera's frame, its projection undone, and where it is seen from the hole. */
  cameraWorld: { value: new THREE.Matrix4() },
  projectionInverse: { value: new THREE.Matrix4() },
  eye: { value: new THREE.Vector3() },
  /** A direction back onto the picture (the camera's projection and view), for where a bent ray's source is seen. */
  viewProjection: { value: new THREE.Matrix4() },
  /** The camera's axis in the world, and its near and far planes (units), to read the scene's depth as a distance ahead of it. */
  axis: { value: new THREE.Vector3(0, 0, -1) },
  nearPlane: { value: 1 },
  farPlane: { value: 1000 },
  /** The sphere the shadow is (units): the gas behind it is hidden. */
  shadowRadius: { value: 0 },
  tDiffuse: { value: null as THREE.Texture | null },
  /** The scene's depth: only the sky, where it holds nothing, is bent. */
  tDepth: { value: null as THREE.Texture | null },
  /** The shadow and the Einstein ring, as the angles they span around the line to the hole (rad). */
  shadowAngle: { value: 0 },
  ringAngle: { value: 0 },
  /** How much of the bend is drawn: 1 with the hole ahead, fading to 0 as it comes abeam (see BEND_FADE). */
  bend: { value: 1 },
  /** The hot spots (see SPOT_AT): the way along the disk's plane across the line to the hole, the way out of the plane, each side's Doppler boost (along +lateral, along -lateral) and how much of them shows. */
  spotLateral: { value: new THREE.Vector3(1, 0, 0) },
  spotNormal: { value: new THREE.Vector3(0, 1, 0) },
  spotBoost: { value: new THREE.Vector2(1, 1) },
  spotFlare: { value: 0 },
  /** How many steps the ray is marched outward looking for its source (see Look.lens, view/quality): fewer leaves the bend coarser, never unbent. */
  samples: { value: 6 },
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** What both of the lens's shaders share: the uniforms, the disk's gas, the depth and the veil. */
const common = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform float shadowAngle;
  uniform float ringAngle;
  uniform float bend;
  uniform vec3 spotLateral;
  uniform vec3 spotNormal;
  uniform vec2 spotBoost;
  uniform float spotFlare;
  uniform int samples;
  uniform mat4 cameraWorld;
  uniform mat4 projectionInverse;
  uniform mat4 viewProjection;
  uniform vec3 axis;
  uniform float nearPlane;
  uniform float farPlane;
  uniform vec3 eye;
  uniform float shadowRadius;
  varying vec2 vUv;
  ${diskGas}
  // whether what is drawn at uv, seen along the ray r, lies beyond the hole: farther ahead of
  // the camera than the point of r closest to the hole (the sky, never drawn, at the far plane)
  float ahead(vec2 uv) {
    return nearPlane * farPlane / (farPlane - (farPlane - nearPlane) * texture2D(tDepth, uv).x);
  }
  bool beyond(float depth, vec3 r) {
    return depth > -dot(r, eye) * dot(r, axis);
  }
  // whether what lies depth ahead is the sky (or the disk's gas before it, which has no depth): all the lens bends
  bool sky(float depth) {
    return depth > 0.98 * farPlane;
  }
  // what is drawn at uv, seen along r and lying depth ahead of the camera, with the disk's gas in
  // front of it where it lies inside the gas's slab: the disk's own mesh is depth-tested at the
  // slab's far side, so a surface inside hides all of the gas along that pixel (see world/landmarks);
  // held faint against the surface's own light (see VEIL_SHARE)
  vec4 seen(vec2 uv, float depth, vec3 r) {
    vec4 color = texture2D(tDiffuse, uv);
    float at = depth / dot(r, axis);
    if (at < diskExit(eye, r)) {
      float near = diskEntry(eye, r);
      if (at > near) {
        vec3 veil = diskGasIn(eye, r, near, at, ${VEIL_STRETCHES.toFixed(1)}, -1.0);
        float cap = ${VEIL_FLOOR} + ${VEIL_SHARE} * dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
        color.rgb += veil * cap / (cap + dot(veil, vec3(0.2126, 0.7152, 0.0722)));
      }
    }
    return color;
  }
  vec3 pixelRay() {
    vec4 view = projectionInverse * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
    return normalize((cameraWorld * vec4(view.xyz / view.w, 0.0)).xyz);
  }
`;

/**
 * The picture outside the lens's region (see lensRegion): each pixel as it is, with the disk's
 * veil where a surface lies inside the slab; a ray that misses the slab reads no depth.
 */
const veilShader = /* glsl */ `
  ${common}
  void main() {
    vec3 rd = pixelRay();
    gl_FragColor = diskExit(eye, rd) > 0.0 ? seen(vUv, ahead(vUv), rd) : texture2D(tDiffuse, vUv);
  }
`;

/** The lens in full, inside its region. */
const lensShader = /* glsl */ `
  ${common}
  // the last place looked at: on the picture, its ray, its depth, how far beyond the picture's edge
  // it lies, and whether behind the camera (as far beyond the edge as it gets)
  vec2 lookAt;
  vec3 lookRay;
  float lookDepth;
  float lookOutside;
  bool lookBehind = false;
  /** Whether the light angle away from the hole, across it, is free: the sky's, or close to the ring a thing's behind the hole. */
  bool look(float angle, vec3 toHole, vec3 across, float theta) {
    lookRay = toHole * cos(angle) + across * sin(angle);
    vec4 clip = viewProjection * vec4(lookRay, 0.0);
    lookBehind = clip.w <= 0.0;
    if (lookBehind) return true;
    vec2 raw = clip.xy / clip.w * 0.5 + 0.5;
    lookAt = clamp(raw, 0.0, 1.0);
    lookDepth = ahead(lookAt);
    lookOutside = max(max(-raw.x, raw.x - 1.0), max(-raw.y, raw.y - 1.0));
    return sky(lookDepth) || (theta < ${ARCS_WITHIN.toFixed(1)} * ringAngle && beyond(lookDepth, lookRay));
  }
  void main() {
    vec3 rd = pixelRay();
    float depth = ahead(vUv);
    // a ship or rock in front of the hole is seen as it is
    if (!beyond(depth, rd)) {
      gl_FragColor = seen(vUv, depth, rd);
      return;
    }
    vec3 toHole = -normalize(eye);
    float c = dot(rd, toHole);
    float theta = acos(clamp(c, -1.0, 1.0));
    if (theta < shadowAngle) {
      // black, but for the disk's gas in front of the hole: along the pixel's ray up to the
      // shadow's sphere (or, past its edge, the hole's nearest point), seen as from a camera
      // brought towards the disk's plane (see NEAR_FLAT): a thin bright streak across the shadow
      vec3 flatEye = vec3(eye.x, eye.y * ${NEAR_FLAT}, eye.z);
      vec3 flatRay = normalize(rd - toHole - normalize(flatEye));
      float b = dot(flatEye, flatRay);
      float h = b * b - dot(flatEye, flatEye) + shadowRadius * shadowRadius;
      float far = h > 0.0 ? -b - sqrt(h) : -b;
      float near = diskEntry(flatEye, flatRay);
      gl_FragColor = vec4(far > near ? diskGasIn(flatEye, flatRay, near, far, diskFine > 0.0 ? 8.0 : 5.0, 0.0) : vec3(0.0), 1.0);
      return;
    }
    // the lens bends only the light of the sky and the disk: where a ship or rock covers the
    // source, the light is looked for farther out on the same ray, beyond its edge, and where none is
    // found (or it lies behind the camera) the pixel shows unbent, so nothing near is ever seen
    // twice; a ship or rock behind the hole is seen where it stands, the ring's light before it,
    // and close to the ring a second time as an arc
    vec2 shown = vUv;
    vec3 ray = rd;
    float shownDepth = depth;
    // how far beyond the picture's edge the source lies (a share of the picture, less than 0
    // inside it): nothing is known beyond, so the bent light fades back to the pixel's own
    // unbent light about the edge (see EDGE_FADE) instead of smearing the edge's pixels across
    // the picture, and a thing the edge cuts off fades out instead of showing the cut
    float outside = -1.0;
    if (bend > 0.0 && sky(depth)) {
      float beta = theta - bend * ringAngle * ringAngle / theta;
      vec3 across = normalize(rd - toHole * c);
      // from the bent source outwards to the first free light
      float angle = beta;
      float covered = beta;
      bool found = false;
      for (int i = 0; i < 6; i++) {
        if (i >= samples) break;
        angle = beta * (1.0 + 0.2 * float(i));
        if (look(angle, toHole, across, theta)) {
          found = true;
          break;
        }
        covered = angle;
      }
      // a covered source: the edge of what covers it, and the sky as far beyond the edge as the
      // source lies within it, so the sky runs on from the edge without a step of it seen twice
      if (found && angle > beta && angle != covered) {
        float free = angle;
        for (int i = 0; i < 5; i++) {
          float between = 0.5 * (covered + free);
          if (look(between, toHole, across, theta)) free = between;
          else covered = between;
        }
        angle = 2.0 * free - beta;
        if (!look(angle, toHole, across, theta)) {
          angle = free;
          look(angle, toHole, across, theta);
        }
      }
      if (lookBehind) outside = 1.0;
      else if (found) {
        shown = lookAt;
        ray = lookRay;
        shownDepth = lookDepth;
        outside = lookOutside;
      }
    }
    vec4 color = seen(shown, shownDepth, ray);
    // (over at least EDGE_PIXELS on screen: near the Einstein ring the source races across the
    // picture as the pixel moves, and a fade over its own distance alone would be a hard seam)
    float span = max(${EDGE_FADE}, fwidth(outside) * ${EDGE_PIXELS.toFixed(1)});
    if (outside > -0.5 * span) color = mix(color, seen(vUv, depth, rd), smoothstep(-0.5 * span, span, outside));
    // the ring, its glow and the hot spots reach no farther than SPOT_REACH times the shadow's angle
    if (theta > ${SPOT_REACH.toFixed(1)} * shadowAngle) {
      gl_FragColor = color;
      return;
    }
    // the light that grazes the shadow piles up into a thin bright ring
    // squared by hand: GLSL ES leaves pow() of a negative base undefined (NaN on some GPUs)
    float ring = (theta - shadowAngle * 1.04) / (shadowAngle * 0.045 + 0.0007);
    float photon = exp(-ring * ring);
    // and, as the disk's light bent all the way round the hole, a warm glow hugging the ring
    // outside it, fading out over a fifth of the shadow's angle (see RING_GLOW)
    float skirt = exp(-max(theta - shadowAngle * 1.04, 0.0) / (shadowAngle * 0.2));
    // the hot spots where the edge-on disk meets the halo's sides, and the band running on from them
    float lateral = dot(rd, spotLateral) / shadowAngle;
    float offPlane = dot(rd, spotNormal) / (shadowAngle * ${SPOT_THIN});
    float spotAcross = exp(-offPlane * offPlane);
    float spotAlong = (abs(lateral) - ${SPOT_AT}) / ${SPOT_LONG};
    // (only towards the hole: within SPOT_REACH times the shadow's angle of it)
    float flare = (exp(-spotAlong * spotAlong) + 0.06 * exp(-max(abs(lateral) - ${SPOT_AT}, 0.0) * 1.2)) * spotAcross * spotFlare
      * (1.0 - smoothstep(${(SPOT_REACH * 0.6).toFixed(2)}, ${SPOT_REACH.toFixed(2)}, theta / shadowAngle)) * (lateral > 0.0 ? spotBoost.x : spotBoost.y);
    gl_FragColor = color + vec4(vec3(1.0, 0.88, 0.7) * photon * 0.75 + vec3(1.0, 0.68, 0.42) * skirt * ${RING_GLOW} + vec3(1.0, 0.86, 0.68) * flare * ${SPOT_LIGHT}, 0.0);
  }
`;

const toHole = new THREE.Vector3();
const forward = new THREE.Vector3();

/**
 * The angles the lens draws for a hole of horizon `horizon` (units) at `distance` (units), seen
 * through a field of view `fov` (rad, the screen's height): the shadow and the Einstein ring are
 * HOLE_SHADOW and EINSTEIN times the horizon's angle as a share of the field of view, taken as a
 * share of the screen's height in the picture's middle and turned into the angle that spans there.
 */
const up = new THREE.Vector3(0, 1, 0);
const flow = new THREE.Vector3();

/** The uniforms hotSpots sets. */
export interface SpotUniforms {
  spotLateral: { value: THREE.Vector3 };
  spotNormal: { value: THREE.Vector3 };
  spotBoost: { value: THREE.Vector2 };
  spotFlare: { value: number };
}

/**
 * The hot spots' frame for a line of sight `toHole` (unit, in the hole's frame, the disk in its
 * xz plane): the way across it along the disk's plane, the way out of the plane, each side's
 * boost by the gas streaming towards the pilot or away (as diskGas beams it, at the inner edge),
 * and how much of them shows: in full seen within about 18° of edge-on, none from 41° on.
 */
export function hotSpots(toHole: THREE.Vector3, out: SpotUniforms) {
  const lateral = out.spotLateral.value.crossVectors(toHole, up);
  const level = lateral.length();
  out.spotFlare.value = THREE.MathUtils.smoothstep(level, 0.75, 0.95);
  if (level < 1e-6) return;
  lateral.divideScalar(level);
  out.spotNormal.value.crossVectors(lateral, toHole).normalize();
  // the gas circles counterclockwise seen from above: at a point p its flow is (p.z, 0, -p.x) / |p|
  const boost = (side: number) => {
    flow.set(lateral.z * side, 0, -lateral.x * side);
    return pow(Math.max(1 + 0.55 * flow.dot(toHole) * -1, 0.05), 3);
  };
  out.spotBoost.value.set(boost(1), boost(-1));
}

export function lensAngles(horizon: number, distance: number, fov: number): { shadow: number; ring: number } {
  const share = atan(horizon / distance) / fov;
  const middle = 2 * tan(fov / 2);
  return { shadow: atan(middle * share * HOLE_SHADOW), ring: atan(middle * share * EINSTEIN) };
}

const local = new THREE.Vector3();

/** A rectangle of the picture as shares of its width and height, from (x0, y0) to (x1, y1); empty where x1 ≤ x0. */
export interface Region {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The rectangle of the picture where the lens changes anything (see BEND_TEXELS), for a camera
 * whose picture is `width` × `height` pixels, a hole along `toHole` (unit, in the world), drawn
 * with the shadow's angle `shadow` and the bend `bend` times the Einstein ring's angle `ring`
 * squared over a pixel's angle from the hole (rad), as the shader bends it. Written into `out`.
 *
 * The bend moves a pixel θ from the hole by bend · ring² / θ; a pixel spans an angle no smaller
 * than cos²φ / f radially, φ its angle off the camera's axis and f the focal length in pixels, so
 * every pixel farther from the hole than the angle where the bend falls to half of that is left as
 * it is. The angle is found from above: φ first at the picture's corner, then at the hole's own
 * angle off the axis plus the reach found, never below what the reach needs. The rectangle holds
 * every cell of a grid over the picture whose middle lies within that reach plus the cell's own
 * angular radius.
 */
export function lensRegion(camera: THREE.PerspectiveCamera, toHole: THREE.Vector3, shadow: number, ring: number, bend: number, width: number, height: number, out: Region): Region {
  const half = tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const focal = height / (2 * half);
  local.copy(toHole).transformDirection(camera.matrixWorldInverse);
  const offAxis = acos(Math.min(Math.max(-local.z, -1), 1));
  const corner = atan(Math.sqrt(width * width + height * height) / 2 / focal);
  let reach = SPOT_REACH * shadow;
  const bent = bend * ring * ring;
  if (bent > 0) {
    let theta = Infinity;
    for (let i = 0; i < 8; i++) {
      const c = cos(Math.min(offAxis + theta, corner));
      theta = Math.max(reach, bent / ((BEND_TEXELS * c * c) / focal));
    }
    reach = theta;
  }
  // a cell's middle may lie this far (rad) from its farthest pixel: no pixel spans more than 1 / f
  const cell = Math.sqrt((width / REGION_COLUMNS) * (width / REGION_COLUMNS) + (height / REGION_ROWS) * (height / REGION_ROWS)) / 2 / focal;
  out.x0 = out.y0 = 0;
  out.x1 = out.y1 = 1;
  if (reach + cell >= Math.PI) return out;
  const least = cos(reach + cell);
  let i0 = REGION_COLUMNS;
  let j0 = REGION_ROWS;
  let i1 = -1;
  let j1 = -1;
  const across = half * camera.aspect;
  for (let j = 0; j < REGION_ROWS; j++) {
    const y = ((j + 0.5) / REGION_ROWS) * 2 - 1;
    for (let i = 0; i < REGION_COLUMNS; i++) {
      const x = ((i + 0.5) / REGION_COLUMNS) * 2 - 1;
      const rx = x * across;
      const ry = y * half;
      if ((rx * local.x + ry * local.y - local.z) / Math.sqrt(rx * rx + ry * ry + 1) <= least) continue;
      i0 = Math.min(i0, i);
      i1 = Math.max(i1, i);
      j0 = Math.min(j0, j);
      j1 = Math.max(j1, j);
    }
  }
  out.x0 = i0 / REGION_COLUMNS;
  out.x1 = (i1 + 1) / REGION_COLUMNS;
  out.y0 = j0 / REGION_ROWS;
  out.y1 = (j1 + 1) / REGION_ROWS;
  return out;
}

/**
 * The lens's pass: the picture outside its region (see lensRegion) with the veil alone, in up to
 * four bands around it, and the lens in full inside it, each a draw clipped to its rectangle.
 */
class LensPass extends Pass {
  readonly uniforms = uniforms;
  readonly region: Region = { x0: 0, y0: 0, x1: 1, y1: 1 };
  width = 1;
  height = 1;
  private readonly lens = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: lensShader, depthTest: false, depthWrite: false });
  private readonly veil = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: veilShader, depthTest: false, depthWrite: false });
  private readonly quad = new FullScreenQuad();

  setSize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(writeBuffer);
    const { width, height, region } = this;
    // in whole pixels, a pixel wider on every side
    const x0 = Math.max(0, Math.floor(region.x0 * width) - 1);
    const y0 = Math.max(0, Math.floor(region.y0 * height) - 1);
    const x1 = Math.min(width, Math.ceil(region.x1 * width) + 1);
    const y1 = Math.min(height, Math.ceil(region.y1 * height) + 1);
    const inside = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
    if (inside > REGION_WHOLE * width * height) {
      this.draw(renderer, this.lens);
      return;
    }
    renderer.setScissorTest(true);
    if (inside === 0) {
      this.draw(renderer, this.veil, 0, 0, width, height);
    } else {
      this.draw(renderer, this.veil, 0, 0, width, y0);
      this.draw(renderer, this.veil, 0, y1, width, height - y1);
      this.draw(renderer, this.veil, 0, y0, x0, y1 - y0);
      this.draw(renderer, this.veil, x1, y0, width - x1, y1 - y0);
      this.draw(renderer, this.lens, x0, y0, x1 - x0, y1 - y0);
    }
    renderer.setScissorTest(false);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, x = 0, y = 0, w = 0, h = 0) {
    if (renderer.getScissorTest()) {
      if (w <= 0 || h <= 0) return;
      renderer.setScissor(x, y, w, h);
    }
    this.quad.material = material;
    this.quad.render(renderer);
  }

  dispose() {
    this.lens.dispose();
    this.veil.dispose();
    this.quad.dispose();
  }
}

export class Lensing {
  readonly pass = new LensPass();

  constructor() {
    this.pass.enabled = false;
  }

  /** The picture's quality (see view/quality, Look.lens): how many steps the ray marches outward for its source. */
  setSamples(samples: number) {
    this.pass.uniforms.samples.value = samples;
  }

  /**
   * Aims the lens at a hole of the given horizon radius (units), seen by the camera; null
   * switches it off. The ring grows as the hole comes closer. On wherever the hole lies, beside
   * and behind the camera too: the disk's gas in front of a rock or ship inside its slab is the
   * lens's to draw (see seen in the shader).
   */
  update(camera: THREE.PerspectiveCamera, hole: THREE.Vector3 | null, horizon: number, depth: THREE.Texture | null) {
    if (!hole) {
      this.pass.enabled = false;
      return;
    }
    toHole.subVectors(hole, camera.position);
    const distance = toHole.length();
    camera.getWorldDirection(forward);
    const { shadow, ring } = lensAngles(horizon, distance, THREE.MathUtils.degToRad(camera.fov));
    const uniforms = this.pass.uniforms;
    uniforms.tDepth.value = depth;
    uniforms.shadowAngle.value = shadow;
    uniforms.ringAngle.value = ring;
    uniforms.bend.value = THREE.MathUtils.smoothstep(toHole.dot(forward) / distance, 0, BEND_FADE);
    hotSpots(toHole.divideScalar(distance), uniforms as unknown as SpotUniforms);
    camera.updateMatrixWorld();
    lensRegion(camera, toHole, shadow, ring, uniforms.bend.value, this.pass.width, this.pass.height, this.pass.region);
    uniforms.shadowRadius.value = horizon * HOLE_SHADOW;
    // the camera as this frame draws it, so the near side in the shadow sits on the disk around it
    uniforms.cameraWorld.value.copy(camera.matrixWorld);
    uniforms.projectionInverse.value.copy(camera.projectionMatrixInverse);
    uniforms.viewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.axis.value.copy(forward);
    uniforms.nearPlane.value = camera.near;
    uniforms.farPlane.value = camera.far;
    uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld).sub(hole);
    uniforms.diskTime.value = DISK_UNIFORMS.diskTime.value;
    uniforms.diskFine.value = DISK_UNIFORMS.diskFine.value;
    this.pass.enabled = true;
  }
}
