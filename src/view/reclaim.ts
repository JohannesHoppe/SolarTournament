import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import type { Body, Drone, Remains } from '../campaign/remains';
import { TOW_LINE } from '../campaign/remains';
import type { Kit } from '../campaign/kit';
import { macroUv, patchedPlating } from '../world/boneyard';
import { frozenSurface, frozenUv, type FrozenCell } from './frozen';
import { hazeUniforms } from './haze';
import { boxUv, hazardSurface, industrialSurface, signTexture, surfaced } from './surfaces';
import { radialTexture } from './textures';

/**
 * The own clone's last body and PrintMe's reclamation drone on screen (see campaign/remains).
 *
 * The body is built in code on the frozen dead's atlas (see view/frozen): limp in free fall,
 * limbs spread, in the thin printed suit with its helmet (pale, the visor cracked) or the
 * pressure suit Pim sells (orange, its gel lining's quilting), and in whatever of its kit is left
 * on it: the boots (ordinary boots, a little chunky: a shaft, a foot with a rounded toe and a
 * thick iron sole), the gloves (tan work gloves with cuffs), the bottle (amber glass on its hip).
 * Stripped, it wears printed slippers and the suit's own thin gloves.
 *
 * The drone is a squat pod some 2.5 m across in PrintMe's worn white over patched plates, its
 * name stencilled on (PRINTME BODIES, RECLAMATION UNIT, BIOMASS), PrintMe's azure neon along both
 * flanks, a blinking azure beacon on top, four thruster pods on struts in worn hazard paint that
 * puff as it flies, and two grab arms under it with claws; latched on and towing, a cable runs
 * from its claws to the body.
 */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A part of the body on `cell` of the atlas, tinted `tint` (the vertex color the atlas is multiplied by). */
function part(geometry: THREE.BufferGeometry, cell: FrozenCell, tint: THREE.ColorRepresentation): THREE.BufferGeometry {
  const flat = frozenUv(geometry, cell).toNonIndexed();
  const color = new THREE.Color(tint);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

/** A limb from `from` to `to`, `width` thick. */
function limb(from: THREE.Vector3, to: THREE.Vector3, width: number, cell: FrozenCell, tint: THREE.ColorRepresentation): THREE.BufferGeometry {
  const length = from.distanceTo(to);
  const geometry = new THREE.CylinderGeometry(width * 0.5, width * 0.45, length, 8).translate(0, length / 2, 0);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize()));
  return part(geometry.translate(from.x, from.y, from.z), cell, tint);
}

const PRINTED = 0xc8ccd2;
const PRESSURE = 0xd2702c;
const LEATHER = 0x4a2f1c;
const SOLE = 0x2a2826;
const GLOVE = 0x8c6a44;
const GLASS = 0xd89a3a;

/** Where the spread limbs reach, each side (`s` 1 left, -1 right): elbow, hand, knee, foot (units, hips at the origin, front towards +z). */
const reach = (s: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] => [v(s * 10.5, 11.5, 1), v(s * 15.5, 14, 2.5), v(s * 5, -8, 1.5), v(s * 6.5, -16.5, -1.5)];

/** A boot on a foot at `foot` (pointing towards +z): its shaft up the shin, the foot with a rounded toe, a thick iron sole. */
function boot(foot: THREE.Vector3, knee: THREE.Vector3): THREE.BufferGeometry[] {
  const shin = foot.clone().lerp(knee, 0.35);
  return [
    limb(foot, shin, 3.2, 'work', LEATHER),
    part(new THREE.BoxGeometry(2.8, 1.8, 3.6).translate(foot.x, foot.y - 0.3, foot.z + 1.2), 'work', LEATHER),
    part(new THREE.CylinderGeometry(1.4, 1.4, 2.8, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(foot.x, foot.y - 0.3, foot.z + 3), 'work', LEATHER),
    part(new THREE.BoxGeometry(3.1, 0.9, 5.6).translate(foot.x, foot.y - 1.6, foot.z + 1.4), 'suit', SOLE),
  ];
}

/** The body in what it still wears (see the file's head), a bit over 1.75 m. */
export function bodyGeometry(kit: readonly Kit[], suited: boolean): THREE.BufferGeometry {
  const fabric = suited ? PRESSURE : PRINTED;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(part(new THREE.BoxGeometry(9, 12, 6).translate(0, 5.5, 0), 'suit', fabric));
  parts.push(part(new THREE.BoxGeometry(7, 8, 3).translate(0, 6.5, -4.4), 'suit', suited ? 0x6b6f72 : 0xa9adb3));
  parts.push(part(new THREE.IcosahedronGeometry(4, 1).translate(0, 14.5, 0), 'suit', fabric));
  parts.push(part(new THREE.IcosahedronGeometry(4.05, 1).scale(0.8, 0.62, 0.5).translate(0, 14.8, 2.2), 'visor', 0xffffff));
  for (const s of [1, -1]) {
    const shoulder = v(s * 5.2, 9.8, 0);
    const hip = v(s * 2.2, -0.5, 0);
    const [elbow, hand, knee, foot] = reach(s);
    parts.push(limb(shoulder, elbow, 3, 'suit', fabric), limb(elbow, hand, 2.6, 'suit', fabric));
    parts.push(limb(hip, knee, 3.8, 'suit', fabric), limb(knee, foot, 3.2, 'suit', fabric));
    if (kit.includes('gloves')) {
      parts.push(part(new THREE.BoxGeometry(2.2, 2.6, 1.4).translate(hand.x, hand.y + 1, hand.z), 'work', GLOVE));
      parts.push(limb(hand.clone().lerp(elbow, 0.12), hand, 3, 'work', GLOVE));
    } else parts.push(part(new THREE.BoxGeometry(1.8, 2.2, 1.1).translate(hand.x, hand.y + 1, hand.z), 'suit', fabric));
    if (kit.includes('boots')) parts.push(...boot(foot, knee));
    else parts.push(part(new THREE.BoxGeometry(2.4, 1, 4.4).translate(foot.x, foot.y - 0.8, foot.z + 1.2), 'cloth', 0xd8d4cc));
  }
  // the bottle clipped on its right hip
  if (kit.includes('bottle')) {
    parts.push(part(new THREE.CylinderGeometry(1, 1, 3.6, 10).translate(-5.2, 0.5, 1.2), 'visor', GLASS));
    parts.push(part(new THREE.CylinderGeometry(0.4, 0.8, 1.6, 8).translate(-5.2, 3.1, 1.2), 'visor', GLASS));
  }
  return mergeGeometries(parts);
}

let bodyMaterial: THREE.MeshStandardMaterial | null = null;
/** The body's material: the frozen dead's atlas multiplied by each part's tint, in the place's haze. */
function bodyLooks(): THREE.MeshStandardMaterial {
  if (bodyMaterial) return bodyMaterial;
  const surface = frozenSurface();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: surface.map, roughnessMap: surface.orm, metalnessMap: surface.orm, bumpMap: surface.bump, bumpScale: 0.6, roughness: 1, metalness: 1 });
  material.onBeforeCompile = (shader) => hazeUniforms(shader, material);
  material.customProgramCacheKey = () => 'clone-body';
  return (bodyMaterial = material);
}

/** The drone's size (units: its pod's radius and height). */
const POD = 26;
const POD_HIGH = 22;
/** The thruster pods' struts reach this far out (units). */
const STRUT = 42;
/** The drone's plates every DRONE_TILE (units, 2 m). */
const DRONE_TILE = 40;
const PRINTME_PAINT = { seed: 7701, tint: 0xdde6f0, texts: ['PRINTME BODIES', 'RECLAMATION UNIT', 'BIOMASS', 'DO NOT OBSTRUCT', 'R-77'] } as const;
const PRINTME_NEON = '#4d91ff';

/** The drone, built once and cloned for its one appearance: its pod, nose cap, struts and pods, arms and claws, neon, beacon and the puffs' sprites (named `puff`). */
function droneModel(): THREE.Group {
  const root = new THREE.Group();
  const plated = (geometry: THREE.BufferGeometry, shift: number) => macroUv(boxUv(geometry.toNonIndexed(), DRONE_TILE), shift, DRONE_TILE);
  root.add(new THREE.Mesh(mergeGeometries([plated(new THREE.CylinderGeometry(POD, POD * 1.1, POD_HIGH, 8, 1, false, Math.PI / 8), 0.1), plated(new THREE.CylinderGeometry(POD * 0.55, POD, 10, 8).translate(0, POD_HIGH / 2 + 5, 0), 0.4)]), patchedPlating('printme', PRINTME_PAINT)));
  // struts and thruster pods in worn hazard paint, the arms in bare steel
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) });
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(7702), 0.6), color: 0x7a7d80 });
  const struts: THREE.BufferGeometry[] = [];
  const arms: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const turn = (k + 0.5) * (Math.PI / 2);
    const x = cos(turn);
    const z = sin(turn);
    struts.push(boxUv(new THREE.BoxGeometry(STRUT, 4, 5).translate(STRUT / 2, 0, 0).rotateY(-turn).toNonIndexed(), 20));
    struts.push(boxUv(new THREE.CylinderGeometry(6, 7, 12, 8).translate(x * STRUT, 0, z * STRUT).toNonIndexed(), 20));
    const puff = new THREE.Sprite(puffMaterial());
    puff.name = 'puff';
    puff.position.set(x * STRUT, -10, z * STRUT);
    puff.scale.setScalar(16);
    root.add(puff);
  }
  // two grab arms under it, bent forward, each ending in a three-fingered claw
  for (const s of [-1, 1]) {
    arms.push(boxUv(new THREE.BoxGeometry(3, 18, 3).translate(s * 10, -POD_HIGH / 2 - 9, 0).toNonIndexed(), 20));
    arms.push(boxUv(new THREE.BoxGeometry(3, 3, 16).translate(s * 10, -POD_HIGH / 2 - 18, 7).toNonIndexed(), 20));
    for (const f of [-1, 0, 1]) arms.push(boxUv(new THREE.BoxGeometry(1.2, 6, 1.2).rotateX(0.5).translate(s * 10 + f * 2, -POD_HIGH / 2 - 21, 15).toNonIndexed(), 20));
  }
  root.add(new THREE.Mesh(mergeGeometries(struts), hazard), new THREE.Mesh(mergeGeometries(arms), steel));
  // PrintMe's neon along both flanks, and the beacon on top
  const neon = new THREE.MeshBasicMaterial({ map: signTexture('PRINTME', PRINTME_NEON, [4]), transparent: true, toneMapped: false, side: THREE.DoubleSide });
  // on all four faces between the struts, so it reads from wherever the drone is seen
  for (let k = 0; k < 4; k++) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(30, 8), neon);
    const turn = (k * Math.PI) / 2;
    sign.position.set(sin(turn) * (POD + 1), 1, cos(turn) * (POD + 1));
    sign.rotation.y = turn;
    root.add(sign);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8).translate(0, POD_HIGH / 2 + 11, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.57, 1).multiplyScalar(3), toneMapped: false }));
  beacon.name = 'beacon';
  root.add(beacon);
  return root;
}

let puffLook: THREE.SpriteMaterial | null = null;
function puffMaterial(): THREE.SpriteMaterial {
  return (puffLook ??= new THREE.SpriteMaterial({ map: radialTexture([[0, '#ffffff'], [0.2, '#cfe0ff'], [0.6, 'rgba(120,150,200,0.25)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
}

const look = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const along = new THREE.Vector3();

/** The body, the drone and the tow cable in the scene, as the remains stand each frame. */
export class ReclaimView {
  readonly group = new THREE.Group();
  private body: THREE.Mesh | null = null;
  private wears = '';
  private readonly drone = droneModel();
  private readonly cable = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(7703), 0.3), color: 0x555a60 }));
  private blink = 0;

  constructor() {
    this.group.add(this.drone, this.cable);
    this.drone.visible = this.cable.visible = false;
  }

  /** One frame (`dt`, s): the body in what it wears where it drifts, the drone where it flies, the cable between them once it has latched on. */
  update(remains: Pick<Remains, 'body' | 'drone'>, dt: number) {
    const body = remains.body;
    this.showBody(body);
    this.showDrone(remains.drone, body, dt);
  }

  private showBody(body: Body | null) {
    if (!body) {
      if (this.body) this.body.visible = false;
      return;
    }
    const wears = `${body.suited}:${[...body.kit].sort().join(',')}`;
    if (!this.body || wears !== this.wears) {
      if (this.body) {
        this.body.geometry.dispose();
        this.group.remove(this.body);
      }
      this.body = new THREE.Mesh(bodyGeometry(body.kit, body.suited), bodyLooks());
      this.wears = wears;
      this.group.add(this.body);
    }
    this.body.visible = true;
    this.body.position.copy(body.position);
    this.body.quaternion.copy(body.turn);
  }

  private showDrone(drone: Drone, body: Body | null, dt: number) {
    const shown = !!body && drone.phase !== 'waiting' && drone.phase !== 'gone';
    this.drone.visible = shown;
    this.cable.visible = shown && drone.phase !== 'coming';
    if (!shown) return;
    this.drone.position.copy(drone.position);
    // its nose (+z, the claws' side) along its flight, upright
    if (drone.velocity.lengthSq() > 1) this.drone.lookAt(look.copy(drone.position).add(drone.velocity));
    this.blink += dt;
    (this.drone.getObjectByName('beacon') as THREE.Mesh).visible = this.blink % 0.8 < 0.3;
    // the thrusters puff as it flies, harder the faster it goes (looks only: Math.random)
    const push = Math.min(1, drone.velocity.length() / 3000);
    this.drone.traverse((child) => {
      if (child.name === 'puff') child.scale.setScalar(8 + 22 * push * (0.6 + 0.4 * Math.random()));
    });
    if (this.cable.visible) {
      // from the claws to the body: a cable TOW_LINE long once it tows
      along.subVectors(body!.position, drone.position);
      const length = Math.max(1, along.length());
      this.cable.position.copy(drone.position);
      this.cable.quaternion.setFromUnitVectors(up, along.normalize());
      this.cable.scale.set(1, Math.min(length, TOW_LINE * 1.2), 1);
    }
  }
}
