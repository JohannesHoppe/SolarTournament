import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atan2, cos, sin } from '../detmath';
import type { Body, Drone, Remains } from '../campaign/remains';
import { TOW_LINE } from '../campaign/remains';
import type { Kit } from '../campaign/kit';
import { brandFinish } from '../world/yacht';
import { wrappedSign } from '../world/fittings';
import { frozenSurface, frozenUv, type FrozenCell } from './frozen';
import { hazeUniforms } from './haze';
import { industrialSurface, lacquer, logoSign, shine, surfaced, tiledUv } from './surfaces';
import { radialTexture } from './textures';

/**
 * The own clone's last body and BodyPress's reclamation drone on screen (see campaign/remains).
 *
 * The body is built in code on the frozen dead's atlas (see view/frozen): limp in free fall,
 * limbs spread, in the thin printed suit with its helmet (pale, the visor cracked) or the
 * pressure suit Pim sells (orange, its gel lining's quilting), and in whatever of its kit is left
 * on it: the boots (ordinary boots, a little chunky: a shaft, a foot with a rounded toe and a
 * thick iron sole), the gloves (tan work gloves with cuffs), the bottle (amber glass on its hip).
 * Stripped, it wears printed slippers and the suit's own thin gloves.
 *
 * The drone is BodyPress's, a rich company's machine, sleek and polished: a flattened lens some
 * 1.7 m across in white lacquer, an azure band round its rim with the brand's neon bent round it,
 * an azure lens at its nose, four steel thrusters in its rim that puff as it flies, a blinking
 * beacon on top and two slim grab arms with claws under it; latched on and towing, a cable runs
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
  if (kit.includes('bottle')) parts.push(...bottle(-5.2, 0.5, 1.2));
  return mergeGeometries(parts);
}

/** The bottle, its belly's middle at a point: on the body's hip, or adrift by itself. */
const bottle = (x: number, y: number, z: number): THREE.BufferGeometry[] => [
  part(new THREE.CylinderGeometry(1, 1, 3.6, 10).translate(x, y, z), 'visor', GLASS),
  part(new THREE.CylinderGeometry(0.4, 0.8, 1.6, 8).translate(x, y + 2.6, z), 'visor', GLASS),
];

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

/** The drone's shell, a flattened lens turned on a lathe (radius, height in units: some 1.7 m across, 0.75 m high). */
const SHELL: readonly (readonly [number, number])[] = [[0, -7], [8, -6.5], [14, -4], [16.5, -1], [16.5, 1.5], [14, 4], [9, 6.5], [0, 7.5]];
const RIM = 16.5;
/** BodyPress's colors: its lacquered white and its azure (the band, the lens). */
export const BODYPRESS_WHITE = 0xeef2f6;
export const BODYPRESS_AZURE = 0x2d6fd6;
/** The plates' seed of the drone's lacquer (see world/yacht brandFinish). */
const DRONE_PLATES = 7705;

/**
 * The drone, built once and cloned for its one appearance: a sleek machine of a rich company,
 * new and polished as only what the rich own is. A flattened lens of white lacquer over fine
 * plates, an azure band round its rim with BodyPress's logo in neon bent round it on all four
 * sides, an azure sensor lens at its nose (+z), four compact thrusters of polished steel let
 * into the rim with their puffs' sprites (named `puff`), two slim grab arms with claws under it,
 * and a beacon on top.
 */
function droneModel(): THREE.Group {
  const root = new THREE.Group();
  const { paint } = brandFinish(DRONE_PLATES);
  const shell = new THREE.LatheGeometry(SHELL.map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const uv = shell.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * RIM) / 40, (uv.getY(i) * 15) / 40);
  root.add(new THREE.Mesh(shell, paint(BODYPRESS_WHITE)));
  const azure = paint(BODYPRESS_AZURE);
  root.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(RIM + 0.2, RIM + 0.2, 3.6, 48, 1, true).translate(0, 0.25, 0), 2 * Math.PI * RIM, 3.6, 40), azure));
  // the sensor lens at its nose, azure glass in a steel ring
  const steel = lacquer(new THREE.MeshPhysicalMaterial({ color: 0xb8bec6, roughness: 0.18, metalness: 1, envMap: shine(), envMapIntensity: 1.2, clearcoat: 0.6 }));
  root.add(new THREE.Mesh(new THREE.SphereGeometry(3, 16, 10).scale(1, 0.7, 0.5).translate(0, 3.2, RIM - 3.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.57, 1).multiplyScalar(0.9), toneMapped: false })));
  const metal: THREE.BufferGeometry[] = [new THREE.TorusGeometry(3, 0.5, 6, 20).scale(1, 0.7, 1).translate(0, 3.2, RIM - 2.4)];
  // four thrusters let into the rim, between the signs, their puffs
  for (let k = 0; k < 4; k++) {
    const turn = (k + 0.5) * (Math.PI / 2);
    const x = cos(turn);
    const z = sin(turn);
    metal.push(new THREE.CylinderGeometry(2.6, 3.4, 5, 16, 1, true).rotateX(Math.PI / 2).rotateY(atan2(x, z)).translate(x * (RIM - 0.5), -1, z * (RIM - 0.5)));
    const puff = new THREE.Sprite(puffMaterial());
    puff.name = 'puff';
    puff.position.set(x * (RIM + 4), -1, z * (RIM + 4));
    puff.scale.setScalar(PUFF_IDLE);
    root.add(puff);
  }
  // two slim grab arms under it, bent forward, each ending in a three-fingered claw
  for (const s of [-1, 1]) {
    metal.push(new THREE.CylinderGeometry(0.9, 0.9, 10, 8).translate(s * 6, -10, 0));
    metal.push(new THREE.CylinderGeometry(0.8, 0.8, 10, 8).rotateX(Math.PI / 2).translate(s * 6, -15, 4.5));
    for (const f of [-1, 0, 1]) metal.push(new THREE.BoxGeometry(0.8, 4, 0.8).rotateX(0.5).translate(s * 6 + f * 1.4, -16.5, 10));
  }
  root.add(new THREE.Mesh(mergeGeometries(metal.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => (g.deleteAttribute('uv'), g))), steel));
  // BodyPress's logo in neon bent round the band on all four sides, every tube lit (a rich company's sign)
  const neon = new THREE.MeshBasicMaterial({ map: logoSign('bodypress', { aspect: 15 / 3.4 }), transparent: true, toneMapped: false });
  for (let k = 0; k < 4; k++) root.add(new THREE.Mesh(wrappedSign(15, 3.4, RIM + 0.35, k).translate(0, 0.25, 0), neon));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8).translate(0, 8.4, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.57, 1).multiplyScalar(1.5), toneMapped: false }));
  beacon.name = 'beacon';
  root.add(beacon);
  return root;
}

/** A thruster's puff while the drone hovers (units): small and dim enough that its glow leaves the signs beside it readable. */
const PUFF_IDLE = 5;
let puffLook: THREE.SpriteMaterial | null = null;
function puffMaterial(): THREE.SpriteMaterial {
  return (puffLook ??= new THREE.SpriteMaterial({ color: 0x8a96a8, map: radialTexture([[0, '#ffffff'], [0.2, '#cfe0ff'], [0.6, 'rgba(120,150,200,0.25)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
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
  private readonly bottle = new THREE.Mesh(mergeGeometries(bottle(0, 0, 0)), bodyLooks());
  private blink = 0;

  constructor() {
    this.group.add(this.drone, this.cable, this.bottle);
    this.bottle.visible = false;
    this.drone.visible = this.cable.visible = false;
  }

  /** One frame (`dt`, s): the body in what it wears where it drifts, the drone where it flies, the cable between them once it has latched on, the bottle the drone left adrift. */
  update(remains: Pick<Remains, 'body' | 'drone' | 'bottle'>, dt: number) {
    const adrift = remains.bottle;
    this.bottle.visible = !!adrift;
    if (adrift) {
      this.bottle.position.copy(adrift.position);
      this.bottle.quaternion.copy(adrift.turn);
    }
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
      if (child.name === 'puff') child.scale.setScalar(PUFF_IDLE + 22 * push * (0.6 + 0.4 * Math.random()));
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
