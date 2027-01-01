import * as THREE from 'three';
import { atan2 } from '../detmath';
import { mirrorTarget, paintedSpace, paneSky, shine } from './surfaces';

/**
 * What the metal, the marble and the glass of a room in person mirror: the room itself. Once the
 * room is in the world it is drawn from the clone's eyes all round into a small cube, blurred
 * for every roughness (three.js's PMREMGenerator), and hung in the scene as its environment, so a
 * polished tray shows the lamps and the dark corners, and a dull plate takes a little of the
 * light its surroundings throw back. The people stay out of it: they move, the picture stands.
 * It stands on every rung of the picture's quality: what a room throws back of its lamps' light
 * comes from here alone, and without it the walls beyond a lamp's cone would be black.
 */

/** The cube's edge (px): a chandelier's candles still apart in polished gold. */
const MIRROR_SIZE = 256;
/** How strongly the room lights by it: a little over its true strength, for the light thrown back a second and a third time, which one drawing of the room does not hold. */
const MIRROR_SHARE = 1.2;
/** How bright a bare bulb stands in the room's mirror: in full, a lacquered wall would show it as a ball of light hung on it. */
const BULB_SHARE = 0.3;

/** The bulbs and tubes of a room `set`: what shines past white in one plain color, no sign and no screen. */
export function bulbsOf(set: THREE.Object3D): THREE.MeshBasicMaterial[] {
  const bulbs = new Set<THREE.MeshBasicMaterial>();
  set.traverse((part) => {
    const one = (part as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (one?.isMeshBasicMaterial && !one.toneMapped && !one.map && Math.max(one.color.r, one.color.g, one.color.b) > 1) bulbs.add(one);
  });
  return [...bulbs];
}
/** The nearest and the farthest it sees (units: 10 cm, 500 km for what shows through a window). */
const NEAR = 2;
const FAR = 1e7;

type Shiny = THREE.Material & { envMap: THREE.Texture | null };

export class RoomMirror {
  private readonly generator: THREE.PMREMGenerator;
  /** An empty mirror of the same size, in the scene while the first is drawn: the room's shaders compile once, for the mirror to come. */
  private blank: THREE.WebGLRenderTarget | null = null;
  private target: THREE.WebGLRenderTarget | null = null;
  /** The materials that mirror a stand-in elsewhere (deep space, see shine; the painted deck, see world/clinic), each with it: they mirror the room while it stands. */
  private readonly swapped: { material: Shiny; own: THREE.Texture }[] = [];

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

  /** Draws the room `set` as seen from `from` (world) without its `people` and what is too thin for it (`userData.thin`), and hangs it in the scene. */
  bake(set: THREE.Object3D, people: readonly THREE.Object3D[], from: THREE.Vector3) {
    const size = { size: MIRROR_SIZE, position: from };
    this.blank ??= this.generator.fromScene(new THREE.Scene(), 0, NEAR, FAR, { size: MIRROR_SIZE });
    set.traverse((part) => {
      const material = (part as THREE.Mesh).material;
      for (const one of Array.isArray(material) ? material : [material]) {
        const shiny = one as Shiny | undefined;
        const own = shiny?.envMap;
        if (!shiny || !own || (own !== shine() && !own.userData.standIn)) continue;
        this.swapped.push({ material: shiny, own });
        shiny.envMap = null;
        shiny.needsUpdate = true;
      }
    });
    // a line of light thinner than the mirror's texels would stand in the panes as a row of broken blots
    const thin: THREE.Object3D[] = [];
    set.traverse((part) => { if (part.userData.thin) thin.push(part); });
    const seen = [...people, ...thin].filter((one) => one.visible);
    for (const one of seen) one.visible = false;
    this.scene.environment = this.blank.texture;
    this.scene.environmentIntensity = MIRROR_SHARE;
    const bulbs = bulbsOf(set);
    const shone = bulbs.map((bulb) => bulb.color.clone());
    for (const bulb of bulbs) bulb.color.multiplyScalar(BULB_SHARE);
    const target = this.generator.fromScene(this.scene, 0, NEAR, FAR, size);
    bulbs.forEach((bulb, k) => bulb.color.copy(shone[k]));
    for (const one of seen) one.visible = true;
    this.target?.dispose();
    this.target = target;
    this.scene.environment = target.texture;
  }

  /** The room's mirror leaves the scene; what mirrored a stand-in does again. */
  drop() {
    if (!this.target) return;
    this.target.dispose();
    this.target = null;
    this.scene.environment = null;
    this.scene.environmentIntensity = 1;
    for (const { material, own } of this.swapped) {
      material.envMap = own;
      material.needsUpdate = true;
    }
    this.swapped.length = 0;
  }
}

/** The painted deep space as what everything polished mirrors in `renderer`: a stage of its own (the title screen's pad) has no arena round it. */
export function mirrorSpace(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = paintedSpace(true);
  new THREE.CubeCamera(1, 10, mirrorTarget()).update(renderer, scene);
  mirrorTarget().texture.needsPMREMUpdate = true;
}

/** The nearest and the farthest an arena's mirror sees (units: 20 m, past the sky). */
const ARENA_NEAR = 400;
const ARENA_FAR = 1e9;

/**
 * What everything polished in an arena mirrors (see shine): the arena itself, drawn once from the
 * eye as a place is entered: its planet, its ring, its cloud deck, the ground and what stands on
 * it. Ships, rocks and stars stay out of it, since they move or would be a texel wide; where
 * nothing stands in the sky it shows the painted deep space, its sun turned to where the arena's
 * is. So a hull over Saturn turns golden on Saturn's side, and a satellite's wing flashes with
 * Earth.
 */
export class ArenaMirror {
  private readonly camera = new THREE.CubeCamera(ARENA_NEAR, ARENA_FAR, mirrorTarget());

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {}

  /** Draws `scenery` (objects in the scene) as seen from `from`, the sun towards `sun`, or the haze all round in a place with `air`. */
  draw(scenery: ReadonlySet<THREE.Object3D>, from: THREE.Vector3, sun: THREE.Vector3, air: boolean) {
    const { scene, renderer, camera } = this;
    const hidden: THREE.Object3D[] = [];
    const hide = (part: THREE.Object3D) => {
      if (!part.visible) return;
      part.visible = false;
      hidden.push(part);
    };
    // a piece of the ground hangs in its field's group: what holds scenery stays, and only the rest in it goes
    const holders = new Set<THREE.Object3D>();
    for (const part of scenery) for (let up = part.parent; up; up = up.parent) holders.add(up);
    const sort = (parts: readonly THREE.Object3D[]) => {
      for (const part of parts) {
        if (scenery.has(part) || (part as THREE.Light).isLight || part.children.some((child) => (child as THREE.Light).isLight)) part.traverseVisible((inner) => void ((inner as THREE.Points).isPoints && hidden.push(inner)));
        else if (holders.has(part)) sort(part.children);
        else hide(part);
      }
    };
    sort(scene.children);
    for (const part of hidden) part.visible = false;
    const before = { background: scene.background, shadows: renderer.shadowMap.autoUpdate };
    if (!air) {
      scene.background = paintedSpace();
      scene.backgroundRotation.set(0, atan2(sun.z, -sun.x), 0);
    }
    renderer.shadowMap.autoUpdate = false;
    camera.position.copy(from);
    paneSky.value = paintedSpace();
    camera.update(renderer, scene);
    paneSky.value = shine();
    renderer.shadowMap.autoUpdate = before.shadows;
    scene.background = before.background;
    scene.backgroundRotation.set(0, 0, 0);
    for (const part of hidden) part.visible = true;
    mirrorTarget().texture.needsPMREMUpdate = true;
  }
}
