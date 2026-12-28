import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { setFromAxisAngle } from '../detthree';
import { bottleGlass, corked, sealed } from './clutter';

/**
 * What the clone can knock over, throw or take in the Gullet (see campaign/parlor): three bottles
 * on the counter and, some evenings, a full one on the drunk's table. They fall as things fall on
 * Ceres: slowly, landing as softly as from a hand's breadth on Earth, so a bottle pushed off the
 * counter bounces and rolls out, and only one thrown at the rock breaks. Built and moved in the
 * room's own frame; the picture only, nothing here is shared.
 */

/** Ceres's pull (units/s²; 0.029 g). */
export const CERES_PULL = 0.029 * 196.2;
/** A bottle's half height and its belly's radius (units). */
const HALF = 3.3;
const BELLY = 1.36;
/** What a bottle keeps of its speed at every bounce, how fast it is pushed off (units/s, 8 cm/s) and how it tumbles on its way (rad/s). */
const BOUNCE = 0.5;
const PUSH = 1.6;
const TUMBLE = 1.1;
/** Below this speed at a bounce (units/s) it lies. */
const RESTS = 1;
/** A thrown bottle's speed (units/s, 9 m/s), and how fast its shards fly off the rock at most (units/s, 1 m/s). */
const THROWN = 180;
const SCATTER = 20;
const SHARDS = 26;

/** Where a thrown bottle meets the rock: the bare wall past the counter's end. */
const ROCK_AT = new THREE.Vector3(-92, 34, 85);

export type Knock = 'bounce' | 'break';

const ACROSS = new THREE.Vector3(0, 0, 1);
const step = new THREE.Quaternion();
const axis = new THREE.Vector3();
const lies = Math.PI / 2;

/** How high a bottle's middle stands over what it touches, tilted by `angle` (rad) from upright. */
const support = (angle: number) => Math.max(BELLY, Math.abs(cos(angle)) * HALF + Math.abs(sin(angle)) * BELLY * 0.6);

export class Loose {
  readonly root = new THREE.Group();
  /** The one that moves now, for the clone's eyes to follow. */
  moving: THREE.Mesh | null = null;
  private readonly bottles: THREE.Mesh[] = [];
  private readonly full: THREE.Mesh;
  private readonly shards: { mesh: THREE.Mesh; velocity: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private readonly velocity = new THREE.Vector3();
  private angle = 0;
  private thrown = false;

  /** `spots` where the counter's bottles stand (their feet), `table` the drunk's; `knock` told of every bounce (`hard` 0..1) and break. */
  constructor(
    private readonly spots: readonly THREE.Vector3[],
    table: THREE.Vector3,
    private readonly knock: (what: Knock, hard: number) => void = () => undefined,
  ) {
    // corked, so what is in them stays in while they fall; their labels towards the guests; turned about their middles
    for (let i = 0; i < spots.length; i++) {
      const bottle = corked(i === 1 ? 0 : 1, 0.8, Math.PI / 2 + 0.3 * (i - 1));
      for (const part of [bottle, ...bottle.children]) (part as THREE.Mesh).geometry.translate(0, -HALF, 0);
      this.bottles.push(bottle);
    }
    this.full = sealed();
    this.full.position.copy(table);
    const shard = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, -0.4, 0), new THREE.Vector3(0.6, -0.2, 0.15), new THREE.Vector3(0, 0.8, 0)]);
    shard.computeVertexNormals();
    const broken = bottleGlass(1).clone();
    broken.side = THREE.DoubleSide;
    for (let i = 0; i < SHARDS; i++) {
      const mesh = new THREE.Mesh(shard, broken);
      // looks only: Math.random
      mesh.scale.setScalar(0.6 + 1.4 * Math.random());
      this.shards.push({ mesh, velocity: new THREE.Vector3(), spin: new THREE.Vector3() });
    }
    this.root.add(...this.bottles, this.full, ...this.shards.map(({ mesh }) => mesh));
    // nothing here is baked into the room's contact shadows (see view/contact)
    this.root.traverse((part) => (part.userData.moving = true));
    this.set(0, false);
  }

  /** The room as a visit finds it: `gone` bottles off the counter already, the drunk's bottle there or not. */
  set(gone: number, full: boolean) {
    this.moving = null;
    this.bottles.forEach((bottle, i) => {
      bottle.visible = i >= gone;
      bottle.position.copy(this.spots[i]).y += HALF;
      bottle.quaternion.identity();
    });
    this.full.visible = full;
    for (const { mesh } of this.shards) mesh.visible = false;
  }

  /** Bottle `i` pushed over the counter's edge towards the guests. */
  push(i: number) {
    this.start(i).set(PUSH, 0, 0);
    this.thrown = false;
  }

  /** Bottle `i` thrown at the rock. */
  hurl(i: number) {
    this.start(i).copy(ROCK_AT).sub(this.bottles[i].position).normalize().multiplyScalar(THROWN);
    this.thrown = true;
  }

  private start(i: number): THREE.Vector3 {
    this.moving = this.bottles[i];
    // over the edge already: a hand's push
    if (this.moving) this.moving.position.x += 4;
    this.angle = 0;
    return this.velocity;
  }

  /** The drunk's bottle taken. */
  take() {
    this.full.visible = false;
  }

  /** One frame (`dt`, s). */
  step(dt: number) {
    for (const { mesh, velocity, spin } of this.shards) {
      if (!mesh.visible || mesh.position.y <= 0.1) continue;
      velocity.y -= CERES_PULL * dt;
      mesh.position.addScaledVector(velocity, dt);
      mesh.position.y = Math.max(0.1, mesh.position.y);
      mesh.quaternion.premultiply(setFromAxisAngle(step, axis.copy(spin).normalize(), spin.length() * dt));
    }
    const bottle = this.moving;
    if (!bottle) return;
    this.velocity.y -= CERES_PULL * dt;
    bottle.position.addScaledVector(this.velocity, dt);
    this.angle += (this.thrown ? 9 : TUMBLE) * dt;
    bottle.quaternion.copy(setFromAxisAngle(step, ACROSS, -this.angle));
    if (this.thrown) {
      if (bottle.position.z >= ROCK_AT.z) this.burst(bottle);
      return;
    }
    const floor = support(this.angle);
    if (bottle.position.y > floor || this.velocity.y > 0) return;
    const speed = -this.velocity.y;
    bottle.position.y = floor;
    this.velocity.y = speed * BOUNCE;
    this.knock('bounce', Math.min(1, speed / 16));
    if (this.velocity.y > RESTS) return;
    // it lies on its side where it came down
    bottle.quaternion.copy(setFromAxisAngle(step, ACROSS, -lies));
    bottle.position.y = BELLY;
    this.moving = null;
  }

  private burst(bottle: THREE.Mesh) {
    bottle.visible = false;
    this.moving = null;
    const off = () => Math.random() * 2 - 1;
    for (const { mesh, velocity, spin } of this.shards) {
      mesh.visible = true;
      mesh.position.copy(bottle.position);
      mesh.position.z = Math.min(mesh.position.z, ROCK_AT.z - 1);
      velocity.set(off(), off(), -Math.random()).multiplyScalar(SCATTER);
      spin.set(off(), off(), 0).multiplyScalar(5);
    }
    this.knock('break', 1);
  }
}
