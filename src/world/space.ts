import * as THREE from 'three';
import { pow } from '../detmath';
import { NEAR_AHEAD, NEAR_SHARE, SunShadow } from './sunshadow';
import { srgbByte } from '../srgb';
import { randomDirection } from '../detthree';
import { radialTexture } from '../view/textures';
import { IMPOSTOR_SUN } from '../view/impostor';
import { CLOUD_SHAPES, MAX_NEBULAE, cloudTexture, type Mood } from './nebula';
import { atInfinity, skyTurn, Starmap, type Ground } from './starmap';
import type { SkyFiles } from '../assets';

const STAR_COUNT = 6000;
const SKY_RADIUS = 300000;
const DUST_COUNT = 1500;
/** Edge length of the dust volume that wraps around the camera. */
const DUST_SIZE = 12000;

/**
 * A room in space that motes stay out of: the matrix takes a point of the world into a box of
 * ±1 on every axis, and every mote drawn around the camera (the dust, the Rings' specks and
 * grains) is gone inside it, fading in over 3 % of its half sizes outside it, so none pops
 * where it crosses the box and none shows half faded against a wall within: motes against a
 * room's walls would read as stars seen through them. The President's battleship puts its
 * hangar deck here while it is shown (see game/fleet); otherwise the box sits nowhere (every
 * point lands outside it). Looks only.
 */
export const shelter = { value: new THREE.Matrix4() };
/** Puts the shelter nowhere: every point of the world lands at (2, 2, 2), outside the box. */
export function unshelter() {
  shelter.value.makeScale(0, 0, 0).setPosition(2, 2, 2);
}
unshelter();
/** GLSL: `outside(world)` is 1 for a point of the world outside the shelter, 0 inside, soft in between. */
export const shelterPars = /* glsl */ `
  uniform mat4 shelter;
  float outside(vec3 world) {
    vec3 at = abs((shelter * vec4(world, 1.0)).xyz);
    return smoothstep(1.0, 1.03, max(at.x, max(at.y, at.z)));
  }
`;

const dustVertex = /* glsl */ `
  uniform float size;
  varying float vFade;
  ${shelterPars}
  void main() {
    // the dust is fixed in the world; the volume wraps around the camera
    vec3 offset = mod(position - cameraPosition + size * 0.5, size) - size * 0.5;
    vFade = (1.0 - smoothstep(size * 0.25, size * 0.5, length(offset))) * outside(cameraPosition + offset);
    vec4 mvPosition = viewMatrix * vec4(cameraPosition + offset, 1.0);
    gl_PointSize = clamp(1500.0 / -mvPosition.z, 1.0, 3.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const dustFragment = /* glsl */ `
  uniform vec3 tint;
  varying float vFade;
  void main() {
    gl_FragColor = vec4(tint * vFade, 1.0);
  }
`;

/**
 * The same dust drawn as streaks: every mote is a line from where it is to where it was
 * STREAK_SECONDS ago, seen from the moving ship, so speed shows as the dust rushing past.
 */
const streakVertex = /* glsl */ `
  uniform float size;
  uniform vec3 velocity;
  uniform vec3 drift;
  uniform float strength;
  attribute float tail;
  varying float vFade;
  ${shelterPars}
  void main() {
    vec3 offset = mod(position + drift - cameraPosition + size * 0.5, size) - size * 0.5;
    vFade = (1.0 - smoothstep(size * 0.2, size * 0.45, length(offset))) * strength * (1.0 - tail * 0.85) * outside(cameraPosition + offset);
    vec3 world = cameraPosition + offset + velocity * tail;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const streakFragment = /* glsl */ `
  uniform vec3 tint;
  varying float vFade;
  void main() {
    gl_FragColor = vec4(tint * vFade, 1.0);
  }
`;

/**
 * Motes drawn as streaks (see streakVertex), one line each from `positions` (x, y, z per mote,
 * within a cube of edge `size` that wraps around the camera), in `tint`. The uniforms say how:
 * `velocity` the way a mote seems to have come in a streak's time (zero draws a point),
 * `strength` how bright, `drift` how far the motes have moved with what carries them (zero for
 * dust at rest).
 */
export function dustStreaks(positions: Float32Array, size: number, tint: THREE.Color): THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial> {
  // every mote twice: its head where it is, its tail where it was
  const count = positions.length / 3;
  const ends = new Float32Array(count * 6);
  const tails = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    ends.set(positions.subarray(i * 3, i * 3 + 3), i * 6);
    ends.set(positions.subarray(i * 3, i * 3 + 3), i * 6 + 3);
    tails[i * 2 + 1] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(ends, 3));
  geometry.setAttribute('tail', new THREE.BufferAttribute(tails, 1));
  const streaks = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    uniforms: { size: { value: size }, velocity: { value: new THREE.Vector3() }, drift: { value: new THREE.Vector3() }, strength: { value: 0 }, tint: { value: tint }, shelter },
    vertexShader: streakVertex,
    fragmentShader: streakFragment,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  }));
  streaks.frustumCulled = false;
  streaks.visible = false;
  return streaks;
}
/** A streak is as long as the way the ship travels in this time (s): 250 m/s draws 12.5 m lines. */
const STREAK_SECONDS = 0.05;
/** Streaks show from this speed on (units/s, 20 m/s) and are at full strength from STREAK_FULL (units/s, 200 m/s). */
const STREAK_START = 400;
const STREAK_FULL = 4000;
/** Size of the area the sun's shadow map covers, centered on the field. */
const SHADOW_REACH = 140000;
/** The sun's shadow camera's nearest (units) at SHADOW_REACH; a narrower map scales it. */
const SHADOW_NEAR = 1000;
/** The shadow camera's axes (see Space.shadowAround). */
const shadowBack = new THREE.Vector3();
const shadowRight = new THREE.Vector3();
const shadowUp = new THREE.Vector3();
/**
 * Direction towards the sun; it sits in front of the ships at spawn. Every arena's but where a
 * place's own sun stands elsewhere (ArenaProfile's `sun.direction`, Caloris's on its horizon):
 * then Space.sunDirection.
 */
export const SUN_DIRECTION = new THREE.Vector3(0.25, 0.15, -1).normalize();
/** Towards an arena's sun: SUN_DIRECTION, or a place's own. */
export const sunToward = (sun: { direction?: THREE.Vector3 }): THREE.Vector3 => sun.direction ?? SUN_DIRECTION;

/** The dust's streaks are this much brighter than the dust's motes, in the dust's tint. */
const STREAK_GAIN = 1.2;

/**
 * Over the bare ground of a world without air the eye settles on the sunlit ground: the sun
 * lights it this much stronger and the sky, black there, this much less, so the shadows are deep
 * and every hollow and stone of the ground shows in the low sun.
 */
const BARE_SUN = 1.35;
const BARE_SKY = 0.4;
/** The share of such a ground the sun reaches past its hills, craters and stones: what throws its light back (see Mood.throwsBack). */
const LIT_GROUND = 0.6;
/**
 * In open space hardly anything throws light back: a side turned away from the sun gets this
 * share of the arena's sky, just enough to tell a hull from the black. Only the Corona's sky,
 * the sun's own scattered light (a "sunward" mood), and an air's keep all of theirs.
 */
const OPEN_SKY = 0.4;

/** How much larger the sun looks at a solar flare's height. */
const FLARE_SWELL = 2.5;
/** How much brighter it lights the field then. */
const FLARE_GLARE = 2.2;
/** The color a flaring sun burns in. */
const WHITE_HOT = new THREE.Color(1, 0.97, 0.92);

/** A sharp Milky Way that was not baked is asked for again after this pause (ms), doubling with each failure. */
const SHARP_RETRY_MS = 10_000;

/** The share of the sun's sprite its disk takes. */
const SUN_DISK = 0.14;
/**
 * The sun's disk and its glare over the sprite: the light scattered round it falls off with the
 * distance and runs out before the rim, never a disk of its own with an edge. Written as opaque
 * light on black, since a faint alpha has too few steps in the dark.
 */
const SUN_GLARE: [number, string][] = [[0, '#ffffff'], [SUN_DISK, '#ffffff'], ...Array.from({ length: 24 }, (_, i): [number, string] => {
  const r = SUN_DISK + 0.02 + ((1 - SUN_DISK - 0.02) * i) / 23;
  const light = 0.6 * pow(SUN_DISK / r, 1.6) * (1 - r) * (1 - r);
  return [r, `rgb(${srgbByte(light)}, ${srgbByte(light * 0.93)}, ${srgbByte(light * 0.8)})`];
})];

/** Star field, sun, nebula glow and lighting. Follows the camera so it is always at infinity. */
export class Space {
  readonly sky = new THREE.Group();
  readonly lights = new THREE.Group();
  /** Fine dust that stays in place, so drift and speed are visible even far from any rock. */
  readonly dust: THREE.Points;
  /** The dust's streaks at speed (see streakVertex). */
  readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly sun: THREE.Sprite;
  private readonly sunLight: THREE.DirectionalLight;
  /** The sun's shadow map in its two tiles, the whole field and round the eye. */
  readonly sunShadow = new SunShadow();
  /** The sky's faint light from all around (see shade), and the arena's own (see setMood). */
  private readonly skyLight = new THREE.HemisphereLight();
  private readonly skyColor = new THREE.Color();
  private readonly groundColor = new THREE.Color();
  private readonly thrown = new THREE.Color();
  private skyIntensity = 1;
  /** The sun's light and the sky's as they reach the camera, for what a shader lights itself (see view/shipmirror). */
  get daylight() {
    return { sun: this.sunLight, sky: this.skyLight };
  }
  /** What the screen shows where nothing is drawn, in the arena's space (see setMood). */
  readonly background = new THREE.Color();
  /** The stars generated in code: the sky until the real one has loaded, and of a mood that asks for no real sky (see Mood.starmap). */
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  /** The real sky of the arenas in the solar system and its parts (see setStarmap), its sharp Milky Way once asked for and baked, and the share of detail the rung asks for (see setDetail). */
  private starmap: Starmap | null = null;
  private files: SkyFiles | null = null;
  private sharpGlow: THREE.CubeTexture | null = null;
  private sharpAsked = false;
  private sharpFailures = 0;
  private detail = 0;
  /** Whether the arena's mood shows the real sky, and how bright its stars show (see setMood). */
  private realSky = false;
  private starShare = 1;
  /** The share of the stars' light that reaches the camera: none from under a planet's cloud deck, whose lit haze outshines them (see shade). */
  private starsThrough = 1;
  /** The sky's nebulae, MAX_NEBULAE sprites: an arena shows as many as it has, the rest are hidden (see setMood). */
  private readonly nebulae: THREE.Sprite[] = [];
  /** The clouds' shapes, made once; each arena tints, places and turns them (see setMood). */
  private readonly clouds = Array.from({ length: CLOUD_SHAPES }, (_, shape) => cloudTexture(shape + 1));
  private readonly dustTint = new THREE.Color();
  private readonly streakTint = new THREE.Color();
  /** The share of the sun's light that reaches the camera through an arena's haze (see shade), and how bright the sun shines before it (see flare). */
  private sunShare = 1;
  private sunBright = 1;
  /** The arena's sun as setSun set it, which a solar flare heats up (see flare). */
  private readonly sunBase = { size: 30000, intensity: 3.2, color: new THREE.Color(0xfff0dd) };
  /** Towards the arena's sun as setSun set it: SUN_DIRECTION, or a place's own. */
  readonly sunDirection = SUN_DIRECTION.clone();
  /** The place's ground the real sky is turned to, as setSun set it (none in free space, see skyTurn). */
  private sunGround: Ground | undefined;

  constructor() {
    const positions = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);
    const color = new THREE.Color();
    const v = new THREE.Vector3();
    for (let i = 0; i < STAR_COUNT; i++) {
      randomDirection(v).multiplyScalar(SKY_RADIUS);
      positions.set([v.x, v.y, v.z], i * 3);
      const brightness = pow(Math.random(), 3) * 0.9 + 0.1;
      color.setHSL(0.55 + Math.random() * 0.15 - (Math.random() < 0.2 ? 0.5 : 0), 0.4, brightness);
      colors.set([color.r, color.g, color.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const stars = new THREE.Points(geometry, atInfinity(new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, depthWrite: false })));
    stars.frustumCulled = false;
    this.sky.add(stars);
    this.stars = stars;

    for (let i = 0; i < MAX_NEBULAE; i++) {
      const sprite = new THREE.Sprite(atInfinity(new THREE.SpriteMaterial({ map: this.clouds[i % CLOUD_SHAPES], blending: THREE.AdditiveBlending, depthWrite: false })));
      sprite.visible = false;
      this.nebulae.push(sprite);
      this.sky.add(sprite);
    }

    const sun = new THREE.Sprite(atInfinity(new THREE.SpriteMaterial({
      // seen from space the sun is white: a blinding disk in a pale glare, no orange of a sunset
      map: radialTexture(SUN_GLARE),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })));
    sun.position.copy(SUN_DIRECTION).multiplyScalar(SKY_RADIUS * 0.8);
    sun.scale.setScalar(30000);
    this.sky.add(sun);
    this.sun = sun;
    this.sky.renderOrder = -1;

    const dustPositions = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < dustPositions.length; i++) dustPositions[i] = Math.random() * DUST_SIZE;
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dust = new THREE.Points(dustGeometry, new THREE.ShaderMaterial({
      uniforms: { size: { value: DUST_SIZE }, tint: { value: this.dustTint }, shelter },
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }));
    this.dust.frustumCulled = false;

    this.streaks = dustStreaks(dustPositions, DUST_SIZE, this.streakTint);

    // The asteroids cast shadows over the whole field; a ship in their shadow goes dark.
    const sunLight = new THREE.DirectionalLight(0xfff0dd, 3.2);
    sunLight.position.copy(SUN_DIRECTION).multiplyScalar(SHADOW_REACH);
    sunLight.castShadow = true;
    sunLight.shadow = this.sunShadow as unknown as THREE.DirectionalLightShadow;
    sunLight.shadow.mapSize.set(3072, 3072);
    sunLight.shadow.bias = -0.0004;
    Object.assign(sunLight.shadow.camera, {
      left: -SHADOW_REACH * 0.5,
      right: SHADOW_REACH * 0.5,
      top: SHADOW_REACH * 0.5,
      bottom: -SHADOW_REACH * 0.5,
      near: SHADOW_NEAR,
      far: SHADOW_REACH * 2,
    });
    sunLight.shadow.camera.updateProjectionMatrix();
    this.lights.add(sunLight, sunLight.target);
    this.sunLight = sunLight;
    this.lights.add(this.skyLight);
    IMPOSTOR_SUN.direction.value.copy(SUN_DIRECTION);
    this.flare(0);
  }

  /**
   * Where the sun's shadow map lies: centered on `center` (the camera over a world's ground, which
   * reaches kilometers past the map's SHADOW_REACH), or on the field's middle for null, where the
   * map covers the whole arena; `reach` (units) across, SHADOW_REACH but round a scene in person,
   * whose room takes the whole map so the sun through its window throws sharp shadows. The center
   * moves in whole texels of the map, across the sun's rays, so a shadow's edge stays where it is
   * on the ground as the map follows. The map's near tile (see world/sunshadow) lies round the
   * `eye`, more of it ahead.
   */
  shadowAround(center: THREE.Vector3 | null, eye: THREE.Camera, reach = SHADOW_REACH) {
    eye.updateMatrixWorld();
    this.sunShadow.focus.setFromMatrixColumn(eye.matrixWorld, 2).multiplyScalar(-reach * NEAR_SHARE * NEAR_AHEAD).add(eye.position);
    const light = this.sunLight;
    const camera = light.shadow.camera;
    if (camera.right !== reach * 0.5) {
      // a narrower map (a room's, see Render.stage) keeps its depths in proportion
      Object.assign(camera, { left: -reach * 0.5, right: reach * 0.5, top: reach * 0.5, bottom: -reach * 0.5, near: (reach * SHADOW_NEAR) / SHADOW_REACH, far: reach * 2 });
      camera.updateProjectionMatrix();
    }
    const texel = reach / light.shadow.mapSize.x;
    // the shadow camera's axes as it looks from the light at its target, the world's y up
    shadowBack.copy(this.sunDirection);
    shadowRight.crossVectors(THREE.Object3D.DEFAULT_UP, shadowBack);
    // a sun straight overhead: any axis across its rays will do
    if (shadowRight.lengthSq() < 1e-12) shadowRight.set(1, 0, 0);
    shadowRight.normalize();
    shadowUp.crossVectors(shadowBack, shadowRight);
    const target = light.target.position;
    if (!center) target.set(0, 0, 0);
    else {
      const right = Math.round(center.dot(shadowRight) / texel) * texel;
      const up = Math.round(center.dot(shadowUp) / texel) * texel;
      target.copy(shadowBack).multiplyScalar(center.dot(shadowBack)).addScaledVector(shadowRight, right).addScaledVector(shadowUp, up);
    }
    light.position.copy(shadowBack).multiplyScalar(reach).add(target);
    light.target.updateMatrixWorld();
  }

  /**
   * Holds the sun's shadow map as it is (`held`): where none of the sun's light falls (a room shut
   * in rock, a hall whose walls let none of it in, see view/stage) its shadows show nowhere, and
   * drawing them each frame costs a pass over everything in the sun's view. A map not made yet is
   * made once, since what takes the sun's shadows draws only with one.
   */
  holdShadows(held: boolean) {
    const shadow = this.sunLight.shadow;
    shadow.autoUpdate = !held;
    if (held && !shadow.map) shadow.needsUpdate = true;
  }

  /** Whether the sun throws shadows at all on the picture's quality (see setLook). */
  get sunShadows() {
    return this.sunLight.castShadow;
  }

  /** Whether the sun's shadow map exists: the renderer makes it in its next shadow pass. */
  get hasShadowMap() {
    return this.sunLight.shadow.map !== null;
  }

  /**
   * The picture's quality (see view/quality): each tile of the sun's shadow map `shadows` px on an edge, 0
   * for no shadows (the rocks then leave the ships lit), and the share of the dust drawn.
   */
  setLook(shadows: number, dust: number) {
    const light = this.sunLight;
    light.castShadow = shadows > 0;
    if (shadows > 0 && light.shadow.mapSize.x !== shadows) {
      light.shadow.mapSize.set(shadows, shadows);
      // the map is made anew at its new size with the next frame
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
    this.dust.geometry.setDrawRange(0, Math.round(DUST_COUNT * dust));
    this.streaks.geometry.setDrawRange(0, Math.round(DUST_COUNT * dust) * 2);
  }

  /**
   * The real sky (see world/starmap), once its stars are loaded and its Milky Way baked at the
   * smallest of MILKY_WAY_SIZES. Until then, and in the arenas beyond the solar system, the
   * stars generated in code show.
   */
  setStarmap(sky: SkyFiles) {
    this.files = sky;
    this.starmap = new Starmap(sky.stars, sky.glow, skyTurn(this.sunDirection, this.sunGround), SKY_RADIUS);
    this.sky.add(this.starmap.group);
    this.setDetail(this.detail);
  }

  /**
   * The share of the landmarks' detail (see view/quality, Look.landmark): from half the share on
   * the real sky's Milky Way shows from its sharp cube map (see MILKY_WAY_SIZES), baked the
   * first time it is asked for, so a phone on the cheaper rungs never spends the time and memory
   * on it.
   */
  setDetail(share: number) {
    this.detail = share;
    if (share >= 0.5 && this.files && !this.sharpAsked) {
      this.sharpAsked = true;
      this.files.sharp().then(
        (glow) => {
          this.sharpGlow = glow;
          this.showSky();
        },
        (error: unknown) => {
          console.warn('The sharp Milky Way was not baked', error);
          // asked again after a pause, doubling with each failure
          if (this.sharpAsked) setTimeout(() => this.setDetail(this.detail), SHARP_RETRY_MS * pow(2, this.sharpFailures++));
          this.sharpAsked = false;
        },
      );
    }
    this.showSky();
  }

  /** Shows the real sky or the generated stars as the mood asks, the glow as sharp as wanted and loaded. */
  private showSky() {
    const real = this.realSky && !!this.starmap;
    // no stars at all where the sky is bright (Venus's thick air): drawn black they would speck it
    this.stars.visible = !real && this.starShare * this.starsThrough > 0;
    this.stars.material.color.setScalar(this.starShare * this.starsThrough);
    if (!this.starmap || !this.files) return;
    this.starmap.group.visible = real;
    this.starmap.setBrightness(this.starShare * this.starsThrough);
    this.starmap.setGlow((this.detail >= 0.5 && this.sharpGlow) || this.files.glow);
  }

  /** The sun of an arena: where it stands (SUN_DIRECTION but for a place's own), the ground its sky is turned to (a place's), its size in the sky, and how bright and in which color it lights the field. */
  setSun(sun: { size: number; intensity: number; color: number; direction?: THREE.Vector3; ground?: Ground }, bare = false) {
    const toward = sunToward(sun);
    if (!toward.equals(this.sunDirection) || sun.ground !== this.sunGround) {
      this.sunDirection.copy(toward);
      this.sunGround = sun.ground;
      this.sun.position.copy(toward).multiplyScalar(SKY_RADIUS * 0.8);
      this.sunLight.position.copy(toward).multiplyScalar(SHADOW_REACH).add(this.sunLight.target.position);
      IMPOSTOR_SUN.direction.value.copy(toward);
      // the real sky turns with it: the sun on its planet's orbital plane, up Saturn's pole or the place's zenith (see skyTurn)
      this.starmap?.turn(skyTurn(toward, sun.ground));
    }
    this.sunBase.size = sun.size;
    this.sunBase.intensity = sun.intensity * (bare ? BARE_SUN : 1);
    this.sunBase.color.set(sun.color);
    this.flare(0);
  }

  /**
   * An arena's light and color mood (see Mood): its space's color, the sky's light, its
   * nebulae, how bright its stars show, the dust's tint; over a `bare` ground the sun's light that ground throws back (the sun set first, see setSun). The color grade is the output pass's
   * (see view/grade). `bare` over the ground of a world without air, `open` in space without one.
   */
  setMood(mood: Mood, bare = false, open = false) {
    this.background.set(mood.space);
    this.skyColor.set(mood.sky);
    this.groundColor.set(mood.ground);
    this.skyIntensity = mood.ambient * (bare ? BARE_SKY : open && !mood.sunward ? OPEN_SKY : 1);
    if (bare && mood.throwsBack !== undefined) {
      // flat ground takes the sun's light by the sine of its height, and a hull over it sees that ground in every direction below
      const thrown = (this.sunBase.intensity * Math.max(0, this.sunDirection.y) * LIT_GROUND) / this.skyIntensity;
      this.groundColor.add(this.thrown.set(mood.throwsBack).multiply(this.sunBase.color).multiplyScalar(thrown));
    }
    this.skyLight.position.copy(mood.sunward ? this.sunDirection : THREE.Object3D.DEFAULT_UP);
    this.realSky = mood.starmap;
    this.starShare = mood.stars;
    this.showSky();
    this.nebulae.forEach((sprite, i) => {
      const nebula = mood.nebulae[i];
      sprite.visible = !!nebula;
      if (!nebula) return;
      const material = sprite.material;
      material.map = this.clouds[nebula.shape % CLOUD_SHAPES];
      material.color.setRGB(...nebula.color);
      material.rotation = nebula.turn;
      sprite.position.set(...nebula.at).normalize().multiplyScalar(SKY_RADIUS * 0.9);
      sprite.scale.setScalar(nebula.size);
    });
    this.dustTint.setRGB(...mood.dust);
    this.streakTint.copy(this.dustTint).multiplyScalar(STREAK_GAIN);
    this.shade(1, 1, null, null);
  }

  /**
   * The sun in a solar flare, `heat` from 0 (calm) to 1 (the flare at its height): it swells to
   * FLARE_SWELL times its size and burns FLARE_GLARE times as bright, white-hot, so every rock
   * throws a long hard shadow across the field.
   */
  flare(heat: number) {
    const base = this.sunBase;
    this.sun.scale.setScalar(base.size * (1 + (FLARE_SWELL - 1) * heat));
    this.sun.material.color.copy(base.color).lerp(WHITE_HOT, heat);
    this.sunBright = base.intensity * (1 + (FLARE_GLARE - 1) * heat);
    this.sunLight.color.copy(base.color).lerp(WHITE_HOT, heat * 0.6);
    this.shine();
  }

  /**
   * The light in an arena's haze (see view/haze): `sun` of the sun's light and `sky` of the sky's
   * reach the camera; where the sun's light is lost, the sky's light takes the haze's colors, `deck`
   * from above and `deep` from below (none outside any haze), and no star shows through it.
   */
  shade(sun: number, sky: number, deck: THREE.Color | null, deep: THREE.Color | null) {
    this.sunShare = sun;
    const stars = deck ? THREE.MathUtils.smoothstep(sun, 0.5, 0.95) : 1;
    if (stars !== this.starsThrough) {
      this.starsThrough = stars;
      this.showSky();
    }
    const light = this.skyLight;
    light.intensity = this.skyIntensity * sky;
    light.color.copy(this.skyColor);
    light.groundColor.copy(this.groundColor);
    if (deck && deep) {
      light.color.lerp(deck, 1 - sun);
      light.groundColor.lerp(deep, 1 - sun);
    }
    this.shine();
  }

  /** The sun's light as the flare and the haze leave it; the billboards take the sun's and the sky's light as the lights give them (see view/impostor). */
  private shine() {
    this.sunLight.intensity = this.sunBright * this.sunShare;
    IMPOSTOR_SUN.color.value.copy(this.sunLight.color).multiplyScalar(this.sunLight.intensity);
    const sky = this.skyLight;
    IMPOSTOR_SUN.sky.value.copy(sky.color).multiplyScalar(sky.intensity);
    IMPOSTOR_SUN.ground.value.copy(sky.groundColor).multiplyScalar(sky.intensity);
    IMPOSTOR_SUN.up.value.copy(sky.position).normalize();
  }

  /** Keeps the sky at infinity; the dust streaks along `velocity`, the motion of whoever the camera rides with. */
  follow(camera: THREE.Camera, velocity: THREE.Vector3 | null) {
    this.sky.position.copy(camera.position);
    const speed = velocity?.length() ?? 0;
    const strength = THREE.MathUtils.smoothstep(speed, STREAK_START, STREAK_FULL);
    this.streaks.visible = strength > 0;
    if (!velocity || !this.streaks.visible) return;
    const uniforms = this.streaks.material.uniforms;
    uniforms.strength.value = strength;
    // the tail lies where the mote was, seen from the ship: ahead along the ship's own motion
    uniforms.velocity.value.copy(velocity).multiplyScalar(STREAK_SECONDS);
  }
}
