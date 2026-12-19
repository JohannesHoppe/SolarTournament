import * as THREE from 'three';
import { setFromEuler } from '../detthree';
import { hazeUniforms } from './haze';

/**
 * The silent people of a scene in person standing, sitting or lying about (see Extra in
 * view/stage): each figure posed once with its pose baked in (`public/assets/people/extra-<figure>.glb`,
 * tools/people), drawn as instances, one draw call a part of a figure however many stand in the
 * room. Two guests in one figure wear their own colors: the clothes' part (`<who>_cloth`, its map
 * the cloth's light alone) takes each one's tint. And nobody stands quite still: they breathe, shift
 * their weight from foot to foot, lift their glass to their lips now and then or draw their bow
 * (the figure's `idle`, its `_arm` and `_chest` shares of each point, its elbow and axes, as
 * tools/people/rocketbox.py writes them); the slumped drunk breathing slow and heavy and nothing more, the fallen still.
 */

/** One silent person: the figure, on the floor (or the seat) at `at` (world units), facing `facing` (rad about y, 0 towards +z), `size` times as tall as built, its clothes in `tint` (sRGB hex; white keeps the cloth's grey). */
export interface Member {
  figure: string;
  at: THREE.Vector3;
  facing: number;
  size?: number;
  tint?: number;
}

/** How a figure moves while it stands about, as tools/people names it. */
export type Idle = 'still' | 'breathe' | 'lift' | 'bow' | 'heavy';
const IDLE: Record<Idle, number> = { still: 0, breathe: 1, lift: 2, bow: 3, heavy: 4 };

/** A figure is built in meters (see tools/people); the world counts in units of 5 cm. */
const UNITS_PER_METER = 20;
/** How far a chest swells with a breath (m: up, forward), and a breath's pace (rad/s: about one every 4 s). */
const BREATH = [0.004, 0.007] as const;
const BREATH_RATE = 1.55;
/** A sleeper's breath, slow and heavy: twice as deep, one every 7 s, and nothing else of him moving. */
const HEAVY = 2.2;
const HEAVY_RATE = 0.9;
/** The weight shifted from foot to foot: the lean about the feet (rad) and its pace (rad/s: one shift every 17 s). */
const SWAY = 0.012;
const SWAY_RATE = 0.37;
/** A glass lifted to the lips: once in so many seconds, held for a share of it, eased in and out. */
const SIP_EVERY = 13;
/** A bow drawn back and forth: how far the forearm swings about the upper arm (rad) and its pace (rad/s: a stroke about every 1.7 s). */
const BOW = 0.35;
const BOW_RATE = 1.9;

/** Where an instance starts in its idle (s): anywhere in a minute, so nobody moves in step with anyone else (looks only). */
const IDLE_SPREAD = 60;

/** The idle's lines of GLSL, run on a point and its normal before the figure is placed (its own frame, m). */
const IDLE_HEAD = /* glsl */ `
uniform float idleTime;
uniform int idleKind;
uniform vec3 idleElbow;
uniform vec4 idleLift;
uniform vec3 idleBow;
attribute float idleArm;
attribute float idleChest;
attribute float idlePhase;
vec3 idleTurn(vec3 v, vec3 axis, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}
float idleAngle(out vec3 axis) {
  float t = idleTime + idlePhase;
  axis = vec3(1.0, 0.0, 0.0);
  if (idleKind == 2) {
    float cycle = fract(t / ${SIP_EVERY.toFixed(1)});
    axis = idleLift.xyz;
    return idleLift.w * smoothstep(0.0, 0.08, cycle) * (1.0 - smoothstep(0.2, 0.28, cycle));
  }
  if (idleKind == 3) {
    axis = idleBow;
    return ${BOW.toFixed(2)} * sin(t * ${BOW_RATE.toFixed(2)});
  }
  return 0.0;
}
`;

const IDLE_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
vec3 idleAxis;
float idleBend = idleAngle(idleAxis) * idleArm;
objectNormal = idleTurn(objectNormal, idleAxis, idleBend);
`;

const IDLE_POINT = /* glsl */ `
#include <begin_vertex>
if (idleKind > 0) {
  float t = idleTime + idlePhase;
  transformed = idleElbow + idleTurn(transformed - idleElbow, idleAxis, idleBend);
  bool heavy = idleKind == 4;
  float breath = heavy ? ${HEAVY.toFixed(2)} * sin(t * ${HEAVY_RATE.toFixed(2)}) : sin(t * ${BREATH_RATE});
  transformed += vec3(0.0, ${BREATH[0]}, ${BREATH[1]}) * breath * idleChest;
  if (!heavy) transformed.x += transformed.y * ${SWAY} * sin(t * ${SWAY_RATE});
}
`;

/** What a figure's glTF tells of its idle (the node's extras), with defaults for a figure that tells nothing. */
export interface IdleSpec {
  idle: Idle;
  elbow: THREE.Vector3;
  lift: THREE.Vector4;
  bow: THREE.Vector3;
}

export function idleOf(figure: THREE.Object3D): IdleSpec {
  let data: Record<string, unknown> = {};
  figure.traverse((part) => {
    if (part.userData && typeof part.userData.idle === 'string') data = part.userData;
  });
  const vec = (v: unknown, n: number) => (Array.isArray(v) && v.length >= n && v.every((x) => typeof x === 'number') ? (v as number[]) : null);
  const elbow = vec(data.elbow, 3) ?? [0, 0, 0];
  const lift = vec(data.lift, 4) ?? [1, 0, 0, 0];
  const bow = vec(data.bow, 3) ?? [1, 0, 0];
  const idle = (typeof data.idle === 'string' && data.idle in IDLE ? data.idle : 'still') as Idle;
  return { idle, elbow: new THREE.Vector3(...elbow), lift: new THREE.Vector4(...lift), bow: new THREE.Vector3(...bow).normalize() };
}

/** The idle's uniforms for a figure, its clock the crowd's. */
const idleUniforms = (spec: IdleSpec, clock: { value: number }) => ({
  idleTime: clock,
  idleKind: { value: IDLE[spec.idle] },
  idleElbow: { value: spec.elbow },
  idleLift: { value: spec.lift },
  idleBow: { value: spec.bow },
});

/** A part's material taught the idle (a copy: the cached figure keeps its own), its uniforms sharing the crowd's clock. */
export function idleMaterial(source: THREE.Material, spec: IdleSpec, clock: { value: number }): THREE.Material {
  const material = source.clone();
  const uniforms = idleUniforms(spec, clock);
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = IDLE_HEAD + shader.vertexShader.replace('#include <beginnormal_vertex>', IDLE_NORMAL).replace('#include <begin_vertex>', IDLE_POINT);
  };
  // one program per idle: the uniforms differ, the code does not
  material.customProgramCacheKey = () => 'idle';
  return material;
}

/**
 * The depth a part throws its shadow with (see world/lamps), taught the same idle, so a shadow
 * breathes, sips and bows with the figure: three.js's depth material, whose shader has no
 * normal to turn, the turn's axis and angle reckoned before the point.
 */
export function idleDepth(spec: IdleSpec, clock: { value: number }): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial();
  const uniforms = idleUniforms(spec, clock);
  material.onBeforeCompile = (shader) => {
    // a depth has no fog, but every hook replacing the prototype's binds the haze (see view/haze)
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = IDLE_HEAD + shader.vertexShader.replace('#include <begin_vertex>', IDLE_DEPTH + IDLE_POINT);
  };
  material.customProgramCacheKey = () => 'idle-depth';
  return material;
}

/** The turn's axis and angle where no normal was turned first (the depth's shader). */
const IDLE_DEPTH = /* glsl */ `
vec3 idleAxis;
float idleBend = idleAngle(idleAxis) * idleArm;
`;

/** The attributes the idle reads, from the figure's own (`_arm`, `_chest`) or none. */
function idleGeometry(source: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const geometry = source.clone().applyMatrix4(matrix);
  const count = geometry.attributes.position.count;
  for (const [from, to] of [['_arm', 'idleArm'], ['_chest', 'idleChest']] as const) {
    const attribute = geometry.getAttribute(from) ?? new THREE.BufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute(to, attribute);
    geometry.deleteAttribute(from);
  }
  return geometry;
}

const placed = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();
const white = new THREE.Color(1, 1, 1);

export class Crowd {
  readonly root = new THREE.Group();
  /** The crowd's clock (s), every part's idle reading it. */
  private readonly clock = { value: 0 };

  /** The members, each figure's coming in as `load` fetches it. */
  constructor(
    members: readonly Member[],
    load: (figure: string) => Promise<THREE.Object3D>,
    /** Called as each figure's members have come in (what stands on the floor changed, see Render's contact shadows). */
    private readonly arrived: () => void = () => {},
  ) {
    this.root.name = 'crowd-figures';
    // how many members stand in the room so far, each figure's once it has come
    this.root.userData.members = 0;
    const byFigure = new Map<string, Member[]>();
    for (const member of members) byFigure.set(member.figure, [...(byFigure.get(member.figure) ?? []), member]);
    for (const [figure, standing] of byFigure) {
      load(figure).then(
        (loaded) => this.add(loaded, standing),
        (error) => console.warn('Figure failed', figure, error),
      );
    }
  }

  /** A figure's parts drawn once for all its members: an instance each, its clothes in its tint. */
  add(figure: THREE.Object3D, members: readonly Member[]) {
    const spec = idleOf(figure);
    figure.updateMatrixWorld(true);
    const inverse = figure.matrixWorld.clone().invert();
    const phases = new THREE.InstancedBufferAttribute(new Float32Array(members.map(() => Math.random() * IDLE_SPREAD)), 1);
    const depth = idleDepth(spec, this.clock);
    figure.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const local = inverse.clone().multiply(part.matrixWorld);
      const geometry = idleGeometry(part.geometry, local);
      geometry.setAttribute('idlePhase', phases);
      const materials = (Array.isArray(part.material) ? part.material : [part.material]).map((m: THREE.Material) => idleMaterial(m, spec, this.clock));
      const mesh = new THREE.InstancedMesh(geometry, materials.length === 1 ? materials[0] : materials, members.length);
      mesh.name = part.name;
      const tinted = materials.some((m) => m.name.endsWith('_cloth'));
      members.forEach((member, k) => {
        setFromEuler(turn, 0, member.facing, 0);
        scale.setScalar(UNITS_PER_METER * (member.size ?? 1));
        mesh.setMatrixAt(k, placed.compose(member.at, turn, scale));
        if (tinted) mesh.setColorAt(k, member.tint === undefined ? white : new THREE.Color(member.tint));
      });
      mesh.computeBoundingSphere();
      // it throws the lamps' shadows as it moves, and takes them (see world/lamps)
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = depth;
      this.root.add(mesh);
    });
    this.root.userData.members += members.length;
    this.arrived();
  }

  /** The crowd moves on by `dt` (s). */
  animate(dt: number) {
    this.clock.value += dt;
  }

  /** The crowd's time (s). */
  get time() {
    return this.clock.value;
  }
}
