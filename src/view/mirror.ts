import * as THREE from 'three';
import { shine } from './surfaces';

/**
 * What the metal, the marble and the glass of a room in person mirror: the room itself. Once the
 * room is in the world it is drawn from the clone's eyes all round into a small cube, blurred
 * for every roughness (three.js's PMREMGenerator), and hung in the scene as its environment, so a
 * polished tray shows the lamps and the dark corners, and a dull plate takes a little of the
 * light its surroundings throw back. The people stay out of it: they move, the picture stands.
 * Off where the picture's quality leaves it out (view/quality, `mirrors`).
 */

/** The cube's edge (px): a chandelier's candles still apart in polished gold. */
const MIRROR_SIZE = 256;
/** How strongly the room lights by it: a little over its true strength, for the light thrown back a second and a third time, which one drawing of the room does not hold. */
const MIRROR_SHARE = 1.2;
/** The nearest and the farthest it sees (units: 10 cm, 500 km for what shows through a window). */
const NEAR = 2;
const FAR = 1e7;

export class RoomMirror {
  private readonly generator: THREE.PMREMGenerator;
  /** An empty mirror of the same size, in the scene while the first is drawn: the room's shaders compile once, for the mirror to come. */
  private blank: THREE.WebGLRenderTarget | null = null;
  private target: THREE.WebGLRenderTarget | null = null;
  /** The materials that mirror deep space outside (see shine), and mirror the room while it stands. */
  private readonly swapped: (THREE.Material & { envMap: THREE.Texture | null })[] = [];

  constructor(
    renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {
    this.generator = new THREE.PMREMGenerator(renderer);
  }

  /** Whether a room's mirror hangs in the scene. */
  get hung() {
    return !!this.target;
  }

  /** Draws the room `set` as seen from `from` (world) without its `people`, and hangs it in the scene. */
  bake(set: THREE.Object3D, people: readonly THREE.Object3D[], from: THREE.Vector3) {
    const size = { size: MIRROR_SIZE, position: from };
    this.blank ??= this.generator.fromScene(new THREE.Scene(), 0, NEAR, FAR, { size: MIRROR_SIZE });
    set.traverse((part) => {
      const material = (part as THREE.Mesh).material;
      for (const one of Array.isArray(material) ? material : [material]) {
        const shiny = one as (typeof this.swapped)[number] | undefined;
        if (!shiny?.envMap || shiny.envMap !== shine()) continue;
        shiny.envMap = null;
        shiny.needsUpdate = true;
        this.swapped.push(shiny);
      }
    });
    const seen = people.filter((one) => one.visible);
    for (const one of seen) one.visible = false;
    this.scene.environment = this.blank.texture;
    this.scene.environmentIntensity = MIRROR_SHARE;
    const target = this.generator.fromScene(this.scene, 0, NEAR, FAR, size);
    for (const one of seen) one.visible = true;
    this.target?.dispose();
    this.target = target;
    this.scene.environment = target.texture;
  }

  /** The room's mirror leaves the scene; what mirrored deep space does again. */
  drop() {
    if (!this.target) return;
    this.target.dispose();
    this.target = null;
    this.scene.environment = null;
    this.scene.environmentIntensity = 1;
    for (const material of this.swapped) {
      material.envMap = shine();
      material.needsUpdate = true;
    }
    this.swapped.length = 0;
  }
}
