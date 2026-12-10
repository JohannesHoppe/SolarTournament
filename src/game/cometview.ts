import * as THREE from 'three';
import { setRotation } from '../detthree';
import { Randomizer } from '../random';
import { radialTexture } from '../view/textures';
import { nucleusGeometry, nucleusMaterial, nucleusVents, type Vent } from '../world/nucleus';
import { dustStreaks } from '../world/space';
import {
  AWAY,
  BLOCK_RADIUS,
  BLOCKS,
  cometPhase,
  type CometPhase,
  courseAt,
  dustVelocity,
  halfWidth,
  headAt,
  headEnd,
  HEAD_RADIUS,
  jetAt,
  jetFlow,
  jetHalf,
  jetLength,
  jetLight,
  jetStrength,
  lagOf,
  OUTFLOW,
  shareOf,
  Shower,
  SHOWER_PIECES,
  TAIL_SEGMENTS,
  tailAt,
  tailAxis,
  tailDepth,
  tailLight,
  TAILS,
} from './comet';

/**
 * How the scene shows a comet (its rules in game/comet): the nucleus, its jets, the coma, the
 * two tails, the shower's glints and the blocks of a head a nova broke, and the dust streaking
 * past the camera inside a tail. Drawing only: where anything is and how bright comes from
 * game/comet.
 */

/** The tails fade out within this distance of the camera (units, from 150 m to 1.5 km): from inside a tail the dust is too thin to see, it is felt instead (see Game.cometTail). */
const TAIL_NEAR: readonly [number, number] = [3000, 30000];
/** Each piece of the shower glints in the sunlight this large (units, 20 m across), at least GLINT_PIXELS on screen however far off, so the swarm shows as the danger it is. */
const GLINT = 400;
const GLINT_PIXELS = 3;
/** A knot of the shower drawn up close as a bright clot this large (units, 2 m), and drawn out behind it as a streak of STREAK seconds of its flight (s, 60 m at the head's speed). */
const KNOT_DRAWN = 40;
const STREAK = 0.1;
/** Inside a tail, the dust the ship flies through: MOTES of it in a cube of MOTE_BOX (units, 600 m) around the camera, drawn as streaks MOTE_SECONDS (s) of their flight past the ship long. */
const MOTES = 400;
const MOTE_BOX = 12000;
const MOTE_SECONDS = 0.08;

/**
 * The nucleus (see world/nucleus) is drawn in NEAR_SUBDIVISIONS (20 · 21² ≈ 8800 triangles)
 * with the rocks' detail tile within NEAR_RANGE (units, 2 km) of the camera, times the share
 * of the rocks' relief the picture's quality keeps (see setDetail), else in FAR_SUBDIVISIONS
 * (20 · 10² = 2000 triangles, as a rock up close): its fine relief lies in its relief map, not
 * in triangles.
 */
const NEAR_SUBDIVISIONS = 20;
const FAR_SUBDIVISIONS = 9;
const NEAR_RANGE = 40000;
/** The nucleus tumbles slowly (rad/s about its own axes, x, y and z in turn): mostly about its shortest axis, as a body of its shape spins, and wobbling, a turn in a little over a minute. */
const TUMBLE: readonly [number, number, number] = [0.021, 0.033, 0.087];
/** Segments of a jet's ribbon (see game/comet, jetAt). */
const JET_SEGMENTS = 16;
/** A jet's color: sunlight on dust, white with a little warmth. */
const JET_TINT = new THREE.Color(1, 0.94, 0.84);
/** A jet fades out within this distance of the camera (units, 40 m to 250 m), as a tail does (see TAIL_NEAR). */
const JET_NEAR: readonly [number, number] = [800, 5000];
/** A jet is never drawn narrower than this share of its distance (rad, about 2 pixels across on a phone): thinner, it would break into flickering pixels; its light is spread over the width it gains, so it only grows fainter. */
const JET_LEAST = 0.002;
/**
 * The coma around the head dims as the camera comes close (units, from 6 km in to 1 km), to
 * COMA_FLOOR of its light: its gas is far too thin to see from within, and its glow would
 * otherwise wash the dark nucleus out.
 */
const COMA_NEAR: readonly [number, number] = [20000, 120000];
const COMA_FLOOR = 0.08;
/** The coma's sprite stands this far behind the head's center (units, 120 m), beyond the nucleus's far side (it reaches at most 1.6 head radii out, see world/nucleus). */
const COMA_BEHIND = 2400;

/**
 * A tail as a ribbon that faces the camera, turned about the tail's axis: each vertex sits on
 * the axis (`position`) and is pushed out `edge` (-1 or 1) half widths to the side, square to
 * the axis and to the line of sight. Across, it is brightest on the axis, as a glowing column
 * is; it fades out close to the camera (`near`, see TAIL_NEAR), where it is seen along its axis
 * and where the camera comes within a few of its widths of the axis. It is never narrower than
 * `least` of its distance (see JET_LEAST), its light spread over what it gains.
 */
const ribbonVertex = /* glsl */ `
  uniform float least;
  attribute vec3 axis;
  attribute float edge;
  attribute float width;
  attribute float bright;
  attribute vec3 tint;
  varying vec3 vColor;
  varying float vEdge;
  varying vec3 vWorld;
  void main() {
    vec3 side = cross(axis, cameraPosition - position);
    float l = length(side);
    side = l > 1.0 ? side / l : normalize(cross(axis, vec3(0.0, 1.0, 0.1)));
    float seen = max(length(cameraPosition - position), 1.0);
    float drawn = max(width, seen * least);
    vWorld = position + side * edge * drawn;
    // seen along its axis, or from within a few widths of it, a flat ribbon turns edge-on, twists
    // or fills the view with its edges: it fades out there
    float edgeOn = smoothstep(0.1, 0.35, l / seen);
    float within = smoothstep(drawn * 1.2, drawn * 3.0, l);
    vColor = tint * bright * edgeOn * within * width / drawn;
    vEdge = edge;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const ribbonFragment = /* glsl */ `
  uniform vec2 near;
  varying vec3 vColor;
  varying float vEdge;
  varying vec3 vWorld;
  void main() {
    float across = 1.0 - vEdge * vEdge;
    float fade = smoothstep(near.x, near.y, distance(vWorld, cameraPosition));
    gl_FragColor = vec4(vColor * across * across * fade, 1.0);
  }
`;

/** The shower's glints: a warm core in an orange halo, at least GLINT_PIXELS wide, turning slowly brighter and dimmer as a piece tumbles (a few seconds a cycle, never a strobe). */
const glintVertex = /* glsl */ `
  uniform float time;
  uniform float pixels;
  attribute float phase;
  varying float vLight;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float size = ${GLINT.toFixed(1)} * projectionMatrix[1][1] * pixels / max(-mv.z, 1.0);
    gl_PointSize = clamp(size, ${GLINT_PIXELS.toFixed(1)}, 40.0);
    vLight = (0.65 + 0.35 * sin(time * 1.3 + phase)) * clamp(size / ${GLINT_PIXELS.toFixed(1)}, 0.6, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const glintFragment = /* glsl */ `
  varying float vLight;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = dot(c, c);
    if (r > 1.0) discard;
    vec3 color = vec3(1.0, 0.5, 0.0) * (1.0 - r) * (1.0 - r) + vec3(1.0, 0.75, 0.4) * exp(-r * 40.0) * 0.8;
    gl_FragColor = vec4(color * vLight, 1.0);
  }
`;

/** Vertices of one tail's ribbon, and of one jet's. */
const TAIL_VERTICES = (TAIL_SEGMENTS + 1) * 2;
const JET_VERTICES = (JET_SEGMENTS + 1) * 2;

/**
 * Ribbons facing the camera (see ribbonVertex), one draw call: `tints.length` of them, each of
 * `segments` segments in its tint, laid out anew every frame (see setRibbon); faded out within
 * `near` of the camera, never narrower than `least` of their distance.
 */
function ribbons(tints: readonly THREE.Color[], segments: number, near: readonly [number, number], least: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.BufferGeometry();
  const each = (segments + 1) * 2;
  const count = each * tints.length;
  const dynamic = (size: number) => new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', dynamic(3));
  geometry.setAttribute('axis', dynamic(3));
  geometry.setAttribute('width', dynamic(1));
  geometry.setAttribute('bright', dynamic(1));
  const edges = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const index: number[] = [];
  tints.forEach((tint, t) => {
    for (let v = 0; v < each; v++) {
      edges[t * each + v] = v % 2 ? 1 : -1;
      tint.toArray(colors, (t * each + v) * 3);
    }
    for (let k = 0; k < segments; k++) {
      const a = t * each + k * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  geometry.setAttribute('edge', new THREE.BufferAttribute(edges, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { near: { value: new THREE.Vector2(near[0], near[1]) }, least: { value: least } },
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** Sets the pair of vertices of a ribbon's point `v` (the first of the pair): on its axis at `point`, the axis running along `axis` there, `half` its half width, `light` its brightness. */
function setRibbon(geometry: THREE.BufferGeometry, v: number, point: THREE.Vector3, axis: THREE.Vector3, half: number, light: number) {
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const axes = geometry.getAttribute('axis') as THREE.BufferAttribute;
  const widths = geometry.getAttribute('width') as THREE.BufferAttribute;
  const lights = geometry.getAttribute('bright') as THREE.BufferAttribute;
  for (let e = v; e < v + 2; e++) {
    positions.setXYZ(e, point.x, point.y, point.z);
    axes.setXYZ(e, axis.x, axis.y, axis.z);
    widths.setX(e, half);
    lights.setX(e, light);
  }
}

/** Marks a ribbon's laid out attributes for the GPU. */
function ribbonsChanged(geometry: THREE.BufferGeometry) {
  for (const name of ['position', 'axis', 'width', 'bright']) geometry.getAttribute(name).needsUpdate = true;
}

const head = new THREE.Vector3();
const course = new THREE.Vector3();
const behind = new THREE.Vector3();
const lane = new THREE.Vector3();
const along = new THREE.Vector3();
const start = new THREE.Vector3();
const flow = new THREE.Vector3();
const dummy = new THREE.Object3D();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * The comet of the round as the scene shows it: its head and coma, its two tails streaming
 * away from the sun, its shower glinting along the route; near a well the head drawn out, then
 * a flash where it went, its tails and shower drawn in after. Inside a tail, the dust streaks
 * past the camera.
 */
export class CometView {
  readonly root = new THREE.Group();
  /** The head's frame along its course, which draws it out near a well. */
  private readonly body = new THREE.Group();
  /** The nucleus, tumbling in the head's frame, drawn near or far (see NEAR_RANGE); its vents (see world/nucleus). */
  private readonly nucleus = new THREE.Group();
  private readonly near: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly far: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly vents: readonly Vent[];
  /** The jets of the vents in one draw call. */
  private readonly jets: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How far the near nucleus is drawn (units), by the picture's quality (see setDetail). */
  private nearRange = NEAR_RANGE;
  private readonly coma: THREE.Sprite;
  private readonly flash: THREE.Sprite;
  /** Both tails in one draw call. */
  private readonly tails: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pieces: THREE.InstancedMesh;
  private readonly glints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  /** The head's blocks once a nova broke it: lumps of its crust in the nucleus's own dark dust and ice. */
  private readonly blocks: THREE.InstancedMesh;
  private readonly motes: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How the comet shows now (see game/comet, cometPhase): the tails' strength and how much of their length is drawn. */
  private readonly phase: CometPhase = { flying: false, stretch: 0, flashing: false, flash: 0, drawnIn: 0, strength: 0, scale: 1 };
  /** The dust's velocity in the tails (units/s): the head's, and away from the sun. */
  private readonly dustVelocity = new THREE.Vector3();
  /** A streak behind a knot of the shower, back along its flight (see STREAK). */
  private readonly streakFlight = new THREE.Vector3();
  /** Where the head is and flies (see update). */
  private readonly head = new THREE.Vector3();
  private readonly course = new THREE.Vector3();
  private shower: Shower | null = null;

  constructor() {
    const r = new Randomizer(7919);
    // the head: the nucleus, a dark body of two lobes, its fine relief in its relief map
    this.near = new THREE.Mesh(nucleusGeometry(NEAR_SUBDIVISIONS, HEAD_RADIUS), nucleusMaterial(true));
    this.far = new THREE.Mesh(nucleusGeometry(FAR_SUBDIVISIONS, HEAD_RADIUS), nucleusMaterial(false));
    for (const mesh of [this.near, this.far]) {
      // it throws a shadow as it crosses the field, and onto itself between its lobes
      mesh.castShadow = mesh.receiveShadow = true;
      this.nucleus.add(mesh);
    }
    this.vents = nucleusVents(HEAD_RADIUS);
    this.body.add(this.nucleus);
    this.jets = ribbons(this.vents.map(() => JET_TINT), JET_SEGMENTS, JET_NEAR, JET_LEAST);
    // the coma: a cold blue-white glow around the head, seen from far off; the same light flares where a well swallows it
    const glow = new THREE.SpriteMaterial({
      map: radialTexture([
        [0, 'rgba(255,255,255,1)'],
        [0.12, 'rgba(210,238,255,0.9)'],
        [0.4, 'rgba(120,195,255,0.35)'],
        [1, 'rgba(60,120,255,0)'],
      ]),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.coma = new THREE.Sprite(glow);
    this.flash = new THREE.Sprite(glow.clone());
    // the tails: two ribbons, laid out anew every frame (see layTail), in one geometry
    this.tails = ribbons(TAILS.map((tail) => tail.tint), TAIL_SEGMENTS, TAIL_NEAR, 0);
    // the shower: bright knots of grit, each glinting in a halo of the orange of what hits, so the danger does not read as the tails' harmless blue and white
    this.pieces = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(KNOT_DRAWN, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.45).multiplyScalar(1.2), toneMapped: false }), SHOWER_PIECES);
    this.pieces.frustumCulled = false;
    const glints = new THREE.BufferGeometry();
    glints.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHOWER_PIECES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const phases = new Float32Array(SHOWER_PIECES);
    for (let i = 0; i < SHOWER_PIECES; i++) phases[i] = r.range(0, Math.PI * 2);
    glints.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
    this.glints = new THREE.Points(
      glints,
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 }, pixels: { value: 360 } },
        vertexShader: glintVertex,
        fragmentShader: glintFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.glints.frustumCulled = false;
    // each knot drawn out along its flight, so the swarm reads as a storm rushing by
    const streaks = new THREE.BufferGeometry();
    streaks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHOWER_PIECES * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.streaks = new THREE.LineSegments(streaks, new THREE.LineBasicMaterial({ color: new THREE.Color(1, 0.62, 0.3), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.streaks.frustumCulled = false;
    this.blocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(BLOCK_RADIUS, 1), nucleusMaterial(false), BLOCKS);
    this.blocks.frustumCulled = false;
    this.blocks.castShadow = true;
    const motes = new Float32Array(MOTES * 3);
    for (let i = 0; i < motes.length; i++) motes[i] = r.nextFloat() * MOTE_BOX;
    this.motes = dustStreaks(motes, MOTE_BOX, new THREE.Color(0.85, 0.85, 0.8));
    this.root.add(this.body, this.coma, this.flash, this.tails, this.jets, this.pieces, this.glints, this.streaks, this.blocks, this.motes);
    this.root.visible = false;
  }

  /** The picture's quality: the share of the rocks' relief it keeps (see view/quality, Look.rocks) sets how far the near nucleus is drawn, none at 0. */
  setDetail(share: number) {
    this.nearRange = NEAR_RANGE * share;
  }

  /** The glints keep their size in the world on a picture `heightPx` device pixels high. */
  setViewport(heightPx: number) {
    this.glints.material.uniforms.pixels.value = heightPx / 2;
  }

  /** Shows a comet's shower at a field time, or nothing, for a camera at `camera`. */
  update(shower: Shower | null, time: number, camera: THREE.Vector3) {
    this.shower = shower;
    const phase = this.phase;
    if (!shower) {
      this.root.visible = false;
      phase.strength = 0;
      return;
    }
    const comet = shower.comet;
    this.root.visible = true;
    // the head flies until a well swallows it or it breaks up on the battleship, and flashes there
    cometPhase(comet, time, phase);
    const end = headEnd(comet);
    headAt(comet, Math.min(time, end), head);
    courseAt(comet, Math.min(time, end), course);
    this.body.visible = this.coma.visible = phase.flying;
    this.body.position.copy(head);
    this.body.quaternion.setFromUnitVectors(UP, course);
    // only a well draws it out
    const drawn = phase.stretch;
    this.body.scale.set(1 / (1 + drawn), 1 + 3 * drawn, 1 / (1 + drawn));
    setRotation(this.nucleus, time * TUMBLE[0], time * TUMBLE[1], time * TUMBLE[2]);
    const seen = camera.distanceTo(head);
    this.near.visible = seen < this.nearRange;
    this.far.visible = !this.near.visible;
    // the coma's sprite stands behind the nucleus as the camera sees it, so the body hides it
    // whole instead of cutting it off along its limb, and larger by as much, so it looks as large
    this.coma.position.subVectors(head, camera).setLength(COMA_BEHIND).add(head);
    this.coma.scale.setScalar(HEAD_RADIUS * (14 + 6 * drawn) * (1 + COMA_BEHIND / Math.max(seen, 1)));
    this.coma.material.opacity = COMA_FLOOR + (1 - COMA_FLOOR) * THREE.MathUtils.smoothstep(seen, COMA_NEAR[0], COMA_NEAR[1]);
    this.jets.visible = phase.flying;
    if (phase.flying) this.layJets(time);
    this.flash.visible = phase.flashing;
    if (phase.flashing) {
      this.flash.position.copy(head);
      this.flash.scale.setScalar(HEAD_RADIUS * (12 + 30 * phase.flash));
      this.flash.material.opacity = 1 - phase.flash;
    }
    // after the head, its tails are drawn in as the shower follows it
    this.tails.visible = phase.strength > 0;
    this.head.copy(head);
    this.course.copy(course);
    for (let t = 0; t < TAILS.length; t++) this.layTail(t);
    ribbonsChanged(this.tails.geometry);
    // the dust in the tails flies on with the head, pushed away from the sun
    dustVelocity(comet, time, this.dustVelocity);
    const glints = this.glints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const streaks = this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute;
    // the pieces fly as fast as the head (the dust's velocity less its outflow), the streak STREAK seconds of it long
    this.streakFlight.copy(this.dustVelocity).addScaledVector(AWAY, -OUTFLOW).multiplyScalar(-STREAK);
    for (let i = 0; i < SHOWER_PIECES; i++) {
      if (shower.gone(i, time)) {
        dummy.scale.setScalar(0);
        // far beyond what the camera draws
        glints.setXYZ(i, 0, 1e9, 0);
        streaks.setXYZ(i * 2, 0, 1e9, 0);
        streaks.setXYZ(i * 2 + 1, 0, 1e9, 0);
      } else {
        dummy.scale.setScalar(1);
        shower.pieceAt(i, time, dummy.position);
        setRotation(dummy, i + time * 1.3, i * 0.7 + time, 0);
        glints.setXYZ(i, dummy.position.x, dummy.position.y, dummy.position.z);
        streaks.setXYZ(i * 2, dummy.position.x, dummy.position.y, dummy.position.z);
        streaks.setXYZ(i * 2 + 1, dummy.position.x + this.streakFlight.x, dummy.position.y + this.streakFlight.y, dummy.position.z + this.streakFlight.z);
      }
      dummy.updateMatrix();
      this.pieces.setMatrixAt(i, dummy.matrix);
    }
    this.pieces.instanceMatrix.needsUpdate = true;
    // the blocks of a head a nova broke, tumbling as they fly
    this.blocks.visible = !!comet.burst;
    if (comet.burst) {
      for (let i = 0; i < BLOCKS; i++) {
        if (shower.blockAt(i, time, dummy.position)) dummy.scale.setScalar(0.4 + (i % 5) * 0.15);
        else dummy.scale.setScalar(0);
        setRotation(dummy, i * 1.7 + time * 0.4, i * 0.9 + time * 0.3, i);
        dummy.updateMatrix();
        this.blocks.setMatrixAt(i, dummy.matrix);
      }
      this.blocks.instanceMatrix.needsUpdate = true;
    }
    glints.needsUpdate = true;
    streaks.needsUpdate = true;
    this.glints.material.uniforms.time.value = time;
  }

  /** Lays out the ribbon of tail `t` for the head as update left it: its points (see tailAt), the way it runs there, its half width, and its light (see tailLight). */
  private layTail(t: number) {
    const { scale, strength } = this.phase;
    lagOf(this.course, behind);
    for (let k = 0; k <= TAIL_SEGMENTS; k++) {
      const s = shareOf(k);
      tailAt(t, s, this.head, behind, scale, lane);
      tailAxis(t, s, behind, along);
      setRibbon(this.tails.geometry, t * TAIL_VERTICES + k * 2, lane, along, halfWidth(t, s, scale), tailLight(t, s, strength));
    }
  }

  /**
   * Lays out the jets for the nucleus as update turned it at field time `time`: from each vent
   * the sun shines into, out along the ground turned towards the sun, bent back by its light
   * (see game/comet, jetAt), widening and fading out; a vent in the dark lies dormant.
   */
  private layJets(time: number) {
    const geometry = this.jets.geometry;
    this.nucleus.updateWorldMatrix(true, false);
    const frame = this.nucleus.matrixWorld;
    this.vents.forEach((vent, j) => {
      start.copy(vent.point).applyMatrix4(frame);
      flow.copy(vent.normal).transformDirection(frame);
      const strength = jetStrength(flow, time, j);
      jetFlow(flow, flow);
      const length = jetLength(j);
      for (let k = 0; k <= JET_SEGMENTS; k++) {
        const s = k / JET_SEGMENTS;
        jetAt(start, flow, length, s, lane, along);
        setRibbon(geometry, j * JET_VERTICES + k * 2, lane, along, jetHalf(s), jetLight(strength, s));
      }
    });
    ribbonsChanged(geometry);
  }

  /**
   * How deep `point` lies in a tail (0 outside, 1 on the axis at the head), as the tails are
   * laid out now; and, for the camera riding with `velocity`, the dust streaking past as deep
   * in it.
   */
  feel(point: THREE.Vector3 | null, velocity: THREE.Vector3 | null): number {
    const depth = point && this.root.visible && this.tails.visible ? tailDepth(this.head, this.course, this.phase.scale, point) * this.phase.strength : 0;
    const motes = this.motes;
    motes.visible = depth > 0 && velocity !== null;
    if (!motes.visible || !velocity) return depth;
    const uniforms = motes.material.uniforms;
    uniforms.strength.value = Math.min(1, depth * 3);
    // where the motes have flown with the dust, and the way they seem to come from the ship
    const clock = this.glints.material.uniforms.time.value as number;
    flow.copy(this.dustVelocity).multiplyScalar(clock);
    uniforms.drift.value.set(flow.x % MOTE_BOX, flow.y % MOTE_BOX, flow.z % MOTE_BOX);
    uniforms.velocity.value.subVectors(velocity, this.dustVelocity).multiplyScalar(MOTE_SECONDS);
    return depth;
  }

  get current(): Shower | null {
    return this.shower;
  }

  dispose() {
    for (const mesh of [this.near, this.far, this.tails, this.jets, this.pieces, this.glints, this.streaks, this.blocks, this.motes]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.coma.material.map?.dispose();
    this.coma.material.dispose();
    this.flash.material.dispose();
  }
}
