import * as THREE from 'three';
import { cos } from '../detmath';
import { Randomizer } from '../random';

/**
 * The air of a room in person under its lamps: smoke and dust the light catches, so a lamp throws
 * a cone to be seen and not only a pool on the floor, with single motes drifting through it. The
 * cone is what the light scatters towards the eye along the line of sight, summed in the shader
 * by the angle seen from the lamp (which puts the steps where the light is), from the eye to what
 * stands there and no farther (view/smoke draws the cones after the scene and gives them its
 * depth): the smoke behind a head is hidden by it. Looks only; clean rooms (the Ballroom, the
 * Host deck) have none. Off where the picture's quality leaves it out (view/quality, `beams`).
 */
export interface Shaft {
  /** The bulb and where its light points (units, in the room's frame). */
  at: THREE.Vector3;
  aim: THREE.Vector3;
  color: number;
  /** The lamp's intensity (its light at a distance is this over the distance squared). */
  intensity: number;
  /** The lamp's cone (rad, half angle). */
  angle: number;
  /** How thick the air is: the share of the light scattered to the eye per unit of way (2e-4 a high, dusty room, 4e-4 smoke over a bar). */
  air: number;
}

/** The widest the cone in the air is (rad, half angle): the light under the shade's rim is thin and only fills the room. */
const WIDEST = 0.72;
/** How much of the way to the aim the cone reaches before it is gone. */
const REACH = 0.92;
/** Steps along a line of sight. */
const STEPS = 12;
/** The nearest a line of sight counts as passing the bulb (units, 7 cm): closer in, its glow is the bulb's own. */
const CORE = 1.4;
/** The motes in a lamp's cone, and a mote's size (units, 4 mm: a flake of lint, a few pixels up close). */
const MOTES = 90;
const MOTE = 0.08;

/** Every cone and every cloud of motes hung so far, shown as the quality has it. */
const hung: THREE.Object3D[] = [];
/** The cones alone, and the layer they are drawn on: never with the scene, only by view/smoke after it. */
const cones: THREE.Mesh[] = [];
export const SMOKE = 5;
/** What the cones read of the scene (set by view/smoke): its depth, the picture's size (px) and the camera's near and far plane. */
export const SMOKE_DEPTH = { depth: { value: null as THREE.Texture | null }, size: { value: new THREE.Vector2(1, 1) }, range: { value: new THREE.Vector2(1, 1000) } };
/** The cones to draw in `scene`: those hung in it, shown with everything they hang in. */
export function smokeIn(scene: THREE.Object3D): THREE.Mesh[] {
  return cones.filter((cone) => {
    let part: THREE.Object3D = cone;
    while (part.visible && part.parent) part = part.parent;
    return part.visible && part === scene;
  });
}
let shown = true;
/** Shows or hides them all, those hung later too (see view/quality, `beams`). */
export function setBeams(drawn: boolean) {
  shown = drawn;
  for (const part of hung) part.visible = drawn;
}

const LIGHT = /* glsl */ `
  uniform vec3 tint;
  uniform float reach;
  uniform vec2 rim;
  // the lamp's light at a point off it, along its axis: its cone, its fall-off, its end
  float lit(vec3 off, vec3 axis) {
    float far = max(length(off), ${CORE.toFixed(1)});
    float cone = smoothstep(rim.x, rim.y, dot(off, axis) / far);
    return cone * (1.0 - smoothstep(0.45, 1.0, far / reach));
  }`;

const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The cone and the motes of a lamp, in the room's frame. */
export function lampShaft({ at, aim, color, intensity, angle, air }: Shaft): THREE.Group {
  const way = aim.clone().sub(at);
  const reach = way.length() * REACH;
  const axis = way.normalize();
  const half = Math.min(angle, WIDEST);
  const uniforms = {
    tint: { value: new THREE.Color(color).multiplyScalar(intensity * air) },
    reach: { value: reach },
    rim: { value: new THREE.Vector2(cos(half), cos(half * 0.45)) },
    axis: { value: axis },
    time: { value: 0 },
    height: { value: 1 },
    ...SMOKE_DEPTH,
  };
  const material = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;
  const cone = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      ...material,
      vertexShader: /* glsl */ `
        uniform vec3 axis;
        uniform float reach;
        varying vec3 seen;
        varying vec3 lamp;
        varying vec3 down;
        void main() {
          lamp = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          down = normalize(mat3(modelViewMatrix) * axis);
          // a square facing the eye at the lamp's depth, as wide as the cone's ball looks from there
          float size = reach * 1.3;
          seen = lamp + vec3(position.xy * size, 0.0);
          // the eye stands at the lamp, or past it inside its light: a square over the whole view, clear of the near plane
          if (-lamp.z < 12.0 && lamp.z < reach) seen = vec3(position.xy * 12.0 / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -12.0);
          gl_Position = projectionMatrix * vec4(seen, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 seen;
        varying vec3 lamp;
        varying vec3 down;
        uniform sampler2D depth;
        uniform vec2 size;
        uniform vec2 range;
        ${LIGHT}
        void main() {
          vec3 ray = normalize(seen);
          float nearest = dot(lamp, ray);
          float miss = length(lamp - ray * nearest);
          if (miss >= reach) discard;
          float chord = sqrt(reach * reach - miss * miss);
          float h = max(miss, ${CORE.toFixed(1)});
          float from = atan(max(-nearest, -chord) / h);
          // as far as what stands there: how far off it is along the line of sight
          float ahead = range.x * range.y / (range.y - (range.y - range.x) * texture2D(depth, gl_FragCoord.xy / size).x);
          float upto = atan(min(chord, ahead / -ray.z - nearest) / h);
          if (upto <= from) discard;
          float turn = (upto - from) / ${STEPS.toFixed(1)};
          // every pixel starts a little elsewhere, so the steps never show as rings
          float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float sum = 0.0;
          for (int i = 0; i < ${STEPS}; i++) {
            float along = h * tan(from + (float(i) + start) * turn);
            sum += lit(ray * (nearest + along) - lamp, down);
          }
          gl_FragColor = vec4(tint * sum * turn / h, 1.0);
        }`,
      depthTest: false,
    }),
  );
  cone.layers.set(SMOKE);
  cones.push(cone);
  cone.onBeforeRender = (renderer) => {
    uniforms.time.value = still ? 0 : performance.now() / 1000;
    uniforms.height.value = renderer.getDrawingBufferSize(SIZE).y;
  };

  // the motes, where the lamp lights them: spread evenly through the cone's ball, those out of the light dark
  const r = new Randomizer(1 + Math.round(at.x * 7 + at.z * 13 + 5000));
  const places: number[] = [];
  while (places.length < MOTES * 3) {
    const spot = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1));
    const far = spot.length();
    if (far > 1 || spot.dot(axis) < cos(half) * far) continue;
    places.push(spot.x * reach, spot.y * reach, spot.z * reach);
  }
  const motes = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(places, 3)),
    new THREE.ShaderMaterial({
      ...material,
      vertexShader: /* glsl */ `
        uniform vec3 axis;
        uniform float time;
        uniform float height;
        varying vec3 glow;
        ${LIGHT}
        void main() {
          // each on its own slow round, a hand's breadth across, once in a minute or two
          vec3 phase = position.yzx * 1.7;
          vec3 at = position + 1.6 * sin(time * (0.05 + 0.04 * fract(position.zxy * 3.1)) + phase);
          vec4 view = modelViewMatrix * vec4(at, 1.0);
          float px = ${MOTE.toFixed(2)} * projectionMatrix[1][1] * height * 0.5 / max(-view.z, 1.0);
          gl_PointSize = clamp(px, 1.0, 5.0);
          // smaller than a pixel it shows only its share of it; turning, it glints and dulls
          float glint = 0.55 + 0.45 * sin(time * (0.4 + fract(position.x * 5.3)) + position.y * 9.0);
          float far = max(length(at), 8.0);
          glow = tint * 220.0 * lit(at, axis) / (far * far) * glint * min(px * px, 1.0);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 glow;
        void main() {
          float off = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(glow * (1.0 - smoothstep(0.4, 1.0, off)), 1.0);
        }`,
    }),
  );

  const group = new THREE.Group();
  for (const part of [cone, motes]) {
    // the shaders set them where they are drawn, and the lamp is in view or not
    part.frustumCulled = false;
    part.visible = shown;
    hung.push(part);
    group.add(part);
  }
  group.position.copy(at);
  return group;
}
const SIZE = new THREE.Vector2();
