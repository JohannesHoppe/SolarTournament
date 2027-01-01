import * as THREE from 'three';
import { setFromEuler } from '../detthree';
import { strayPixels } from '../world/groundlod';
import { hoarShader } from '../world/hoarfrost';
import { farFigure, isCloth, type FigurePart, type Reader } from './farfigure';
import { hazeUniforms } from './haze';
import { isHead, isWorn, personShader, wornLook } from './personlook';

/**
 * The silent people of a scene in person standing, sitting or lying about (see Extra in
 * view/stage): each figure posed once with its pose baked in (`public/assets/people/extra-<figure>.glb`,
 * tools/people), drawn as instances, one draw call a part of a figure however many stand in the
 * room. Two guests in one figure wear their own colors: the clothes' part (`<who>_cloth`, its map
 * the cloth's light alone) takes each one's tint. And nobody stands quite still: they breathe, shift
 * their weight from foot to foot, lift their glass to their lips now and then or draw their bow
 * (the figure's `idle`, its `_arm` and `_chest` shares of each point, its elbow and axes, as
 * tools/people/rocketbox.py writes them); the slumped drunk breathing slow and heavy and nothing more, the fallen still.
 * Whoever stands so far off that a few centimeters show as no more than a pixel is drawn as one
 * coarse shape of all its parts (view/farfigure), a single call for all of a figure that do, and
 * whoever is out of view not at all.
 */

/** One silent person: the figure, on the floor (or the seat) at `at` (world units), facing `facing` (rad about y, 0 towards +z), `size` times as tall as built, its clothes in `tint` (sRGB hex; white keeps the cloth's grey). */
export interface Member {
  figure: string;
  at: THREE.Vector3;
  facing: number;
  size?: number;
  tint?: number;
  /** Still in its printer: how high it is done, from its soles up (m); a whole body without it. */
  printed?: number;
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

/** A part's material taught the idle (a copy: the cached figure keeps its own), its uniforms sharing the crowd's clock; `far` the coarse shape's, whose clothes alone take the member's tint. */
export function idleMaterial(source: THREE.Material, spec: IdleSpec, clock: { value: number }, far = false, printing = false): THREE.Material {
  const material = source.clone();
  if (printing) material.side = THREE.DoubleSide;
  const uniforms = idleUniforms(spec, clock);
  const person = isWorn(material);
  const skin = isHead(material);
  // what lay in a holed ship for years lies under its frost, glass and all
  const hoar = material.userData.hoar as number | undefined;
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, uniforms);
    if (person) personShader(shader, skin, material.name);
    shader.vertexShader = IDLE_HEAD + shader.vertexShader.replace('#include <beginnormal_vertex>', IDLE_NORMAL).replace('#include <begin_vertex>', IDLE_POINT);
    if (printing) printShader(shader);
    if (hoar !== undefined) hoarShader(shader, hoar, 20);
    if (far) shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float cloth;\nattribute vec3 memberTint;\nvoid main() {').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), memberTint, cloth);');
  };
  // one program per idle: the uniforms differ, the code does not
  material.customProgramCacheKey = () => `${far ? 'idle-far' : 'idle'}${printing ? '-printing' : ''}${hoar === undefined ? '' : '-hoar'}${person ? (skin ? '-head' : '-person') : ''}`;
  return material;
}

/** A body still in its printer (Member.printed): nothing of it above the layer the ring has come to, the layers just laid raw, and raw flesh where one sees into it. */
function printShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute float idlePrinted;\nvarying float vUnder;\nvoid main() {')
    .replace('#include <project_vertex>', 'vUnder = idlePrinted - transformed.y;\n#include <project_vertex>');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'varying float vUnder;\nvoid main() {\nif (vUnder < 0.0) discard;')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\ndiffuseColor.rgb = gl_FrontFacing ? mix(vec3(0.42, 0.07, 0.05), diffuseColor.rgb, smoothstep(0.015, 0.09, vUnder)) : vec3(0.3, 0.035, 0.03);');
}

/** The height a body is printed to where it is done (m). */
const DONE = 9;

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

/** The cells a far figure's points are gathered in (m), and how far that moves a point at most (m, half a cell's diagonal). */
const FAR_CELL = 0.03;
const FAR_STRAY = (FAR_CELL * Math.sqrt(3)) / 2;
/** A figure is drawn coarse where a point's move shows as no more than this many pixels of the picture as it is drawn. */
const FAR_PIXELS = 0.75;
/** How far round a member's middle (m over its feet) something of it shows (m): itself, its lean and the shadow it throws under a lamp high over it. */
const MIDDLE = 0.9;
const ROUND = 3;

/** How a member is drawn: out of view, in full, or as the coarse shape. */
const HIDDEN = 0;
const NEAR = 1;
const FAR = 2;

const placed = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();
const eye = new THREE.Vector3();
const view = new THREE.Matrix4();
const frustum = new THREE.Frustum();
const ball = new THREE.Sphere();
const white = new THREE.Color(1, 1, 1);
let projectionY = 1;

/** Takes `camera` as the one `drawnAs` judges by. */
function lookThrough(camera: THREE.Camera) {
  eye.setFromMatrixPosition(camera.matrixWorld);
  frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  projectionY = camera.projectionMatrix.elements[5];
}

/** How a figure standing at `at` (world), a meter of it `unit` units, is drawn for the camera looked through. */
function drawnAs(at: THREE.Vector3, unit: number): number {
  ball.center.copy(at).y += MIDDLE * unit;
  ball.radius = ROUND * unit;
  if (!frustum.intersectsSphere(ball)) return HIDDEN;
  return strayPixels(FAR_STRAY * unit, eye.distanceTo(ball.center), projectionY) <= FAR_PIXELS ? FAR : NEAR;
}

/** The coarse shape's material: its points carry its colors. */
const farMaterial = () => wornLook(new THREE.MeshStandardMaterial({ name: 'far-figure', vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }));

/**
 * A rigged person who moves by its bones (a dancer, see view/stage) drawn as the crowd is: in full,
 * as its coarse shape hung on the same bones, or, out of view, not at all. It stands in the person
 * beside its parts.
 */
export class RiggedFar extends THREE.LOD {
  private readonly parts: THREE.SkinnedMesh[] = [];
  private readonly far: THREE.SkinnedMesh;

  constructor(private readonly person: THREE.Object3D, read?: (texture: THREE.Texture) => Reader) {
    super();
    person.traverse((part) => void ((part as THREE.SkinnedMesh).isSkinnedMesh && this.parts.push(part as THREE.SkinnedMesh)));
    const painted = this.parts.map(({ geometry, material }) => ({ geometry, material: material as THREE.Material }));
    const [first] = this.parts;
    this.far = new THREE.SkinnedMesh(farFigure(painted, FAR_CELL, read), farMaterial());
    this.far.bind(first.skeleton, first.bindMatrix);
    this.far.frustumCulled = false;
    this.far.visible = false;
    // before the figure's parts: three.js asks it which shape shows on its way through them
    const siblings = first.parent!.add(this.add(this.far)).children;
    siblings.unshift(siblings.pop()!);
  }

  /** Frees the coarse shape. */
  dispose() {
    this.far.geometry.dispose();
  }

  override update(camera: THREE.Camera) {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    lookThrough(camera);
    const as = drawnAs(this.person.position, this.person.scale.x);
    for (const part of this.parts) part.visible = as === NEAR;
    this.far.visible = as === FAR;
  }
}

/** All members of one figure: its parts in full and its coarse shape, each drawn for the members that take it as the camera stands. */
class Standing extends THREE.LOD {
  /** The parts in full, an instanced mesh each. */
  readonly near = new THREE.Group();
  /** The coarse shape. */
  readonly far = new THREE.Group();
  private readonly matrices: THREE.Matrix4[];
  private readonly tints: THREE.Color[];
  private readonly phases: number[];
  private readonly printed: number[];
  private readonly drawn: Uint8Array;

  constructor(private readonly members: readonly Member[]) {
    super();
    this.matrices = members.map(({ at, facing, size }) => {
      setFromEuler(turn, 0, facing, 0);
      return new THREE.Matrix4().compose(at, turn, scale.setScalar(UNITS_PER_METER * (size ?? 1)));
    });
    this.tints = members.map(({ tint }) => (tint === undefined ? white : new THREE.Color(tint)));
    this.printed = members.map(({ printed }) => printed ?? DONE);
    this.phases = members.map(() => Math.random() * IDLE_SPREAD);
    this.drawn = new Uint8Array(members.length);
    this.add(this.near, this.far);
  }

  /** `geometry` in `material` for as many members as take it, throwing the lamps' shadows as it moves with `depth`, and taking them (see world/lamps). */
  part(into: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], depth: THREE.Material, tinted: boolean): THREE.InstancedMesh {
    const count = this.members.length;
    for (const name of ['idlePhase', 'idlePrinted']) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    if (into === this.far) geometry.setAttribute('memberTint', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    else if (tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = depth;
    // who is in view is chosen member by member
    mesh.frustumCulled = false;
    into.add(mesh);
    return mesh;
  }

  /** Every member in full, wherever the camera stands. */
  whole() {
    this.choose(() => NEAR);
  }

  override update(camera: THREE.Camera) {
    // the contact shadows look up from under the floor (see Render): everybody stands on it, whoever is in view
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      this.whole();
      return;
    }
    lookThrough(camera);
    this.choose((k) => drawnAs(this.members[k].at, UNITS_PER_METER * (this.members[k].size ?? 1)));
  }

  /** Each member drawn as `how` says; the instances are written anew only when one's changes. */
  private choose(how: (member: number) => number) {
    let changed = false;
    for (let k = 0; k < this.drawn.length; k++) {
      const next = how(k);
      changed ||= next !== this.drawn[k];
      this.drawn[k] = next;
    }
    if (!changed) return;
    this.fill(this.near, NEAR);
    this.fill(this.far, FAR);
  }

  private fill(group: THREE.Group, as: number) {
    let count = 0;
    for (const mesh of group.children as THREE.InstancedMesh[]) {
      const phases = mesh.geometry.getAttribute('idlePhase') as THREE.InstancedBufferAttribute;
      const printed = mesh.geometry.getAttribute('idlePrinted') as THREE.InstancedBufferAttribute;
      const tints = (mesh.geometry.getAttribute('memberTint') as THREE.InstancedBufferAttribute | undefined) ?? mesh.instanceColor;
      count = 0;
      for (let k = 0; k < this.drawn.length; k++) {
        if (this.drawn[k] !== as) continue;
        mesh.setMatrixAt(count, this.matrices[k]);
        phases.setX(count, this.phases[k]);
        printed.setX(count, this.printed[k]);
        const { r, g, b } = this.tints[k];
        tints?.setXYZ(count, r, g, b);
        count++;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = phases.needsUpdate = printed.needsUpdate = true;
      if (tints) tints.needsUpdate = true;
    }
    group.visible = count > 0;
  }
}

export class Crowd {
  readonly root = new THREE.Group();
  /** The crowd's clock (s), every part's idle reading it. */
  private readonly clock = { value: 0 };
  /** The figures out of the room for now (see show). */
  private readonly hidden = new Set<string>();
  /** The scene is over: a figure still on its way comes too late. */
  private left = false;

  /** The members, each figure's coming in as `load` fetches it. */
  constructor(
    members: readonly Member[],
    load: (figure: string) => Promise<THREE.Object3D>,
    /** Called as each figure's members have come in (what stands on the floor changed, see Render's contact shadows). */
    private readonly arrived: () => void = () => {},
    /** How a part's picture is read for the coarse shape (view/farfigure's own where there is a canvas). */
    private readonly read?: (texture: THREE.Texture) => Reader,
  ) {
    this.root.name = 'crowd-figures';
    // how many members stand in the room so far, each figure's once it has come
    this.root.userData.members = 0;
    const byFigure = new Map<string, Member[]>();
    for (const member of members) byFigure.set(member.figure, [...(byFigure.get(member.figure) ?? []), member]);
    for (const [figure, standing] of byFigure) {
      load(figure).then(
        (loaded) => void (this.left || this.add(loaded, standing, figure)),
        (error) => console.warn('Figure failed', figure, error),
      );
    }
  }

  /** A figure's parts drawn once for all its members in full, an instance each, its clothes in its tint, and once more all in one for those far off. */
  add(figure: THREE.Object3D, members: readonly Member[], name = '') {
    const spec = idleOf(figure);
    figure.updateMatrixWorld(true);
    const inverse = figure.matrixWorld.clone().invert();
    const depth = idleDepth(spec, this.clock);
    const standing = new Standing(members);
    const parts: FigurePart[] = [];
    const printing = members.some(({ printed }) => printed !== undefined);
    figure.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const geometry = idleGeometry(part.geometry, placed.multiplyMatrices(inverse, part.matrixWorld));
      const materials: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material];
      parts.push({ geometry, material: materials[0] });
      const taught = materials.map((m) => idleMaterial(m, spec, this.clock, false, printing));
      const mesh = standing.part(standing.near, geometry, taught.length === 1 ? taught[0] : taught, depth, materials.some(isCloth));
      mesh.name = part.name;
    });
    standing.part(standing.far, farFigure(parts, FAR_CELL, this.read), idleMaterial(farMaterial(), spec, this.clock, true, printing), depth, true);
    standing.whole();
    standing.name = name;
    standing.visible = !this.hidden.has(name);
    this.root.add(standing);
    this.root.userData.members += members.length;
    this.arrived();
  }

  /** Everybody of a figure in the room, or out of it: somebody who gets up is another figure, posed so (see campaign/scenes, gulletExtras). */
  show(figure: string, on: boolean) {
    if (on) this.hidden.delete(figure);
    else this.hidden.add(figure);
    for (const standing of this.root.children) if (standing.name === figure) standing.visible = on;
  }

  /** Frees what the crowd alone holds on the graphics card: its members' copies of the figures' parts, their coarse shapes and their places. The shaders stay for the next visit, and the figures' own pictures with them. */
  dispose() {
    this.left = true;
    this.root.traverse((part) => {
      if (!(part instanceof THREE.InstancedMesh)) return;
      part.geometry.dispose();
      part.dispose();
    });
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
