import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import type { CometView } from '../game/cometview';
import type { Probes } from '../game/items';
import type { Torpedoes } from '../game/torpedoes';
import type { Ship } from '../ship/ship';
import { setGlint } from '../ship/models';
import type { Sound } from '../sound/audio';
import type { Arena } from '../world/arena';
import type { ArenaProfile } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import type { Belt } from '../world/belt';
import { JET_WELDS } from '../world/derelict';
import { setPictureHeight } from '../world/groundlod';
import type { Landmarks } from '../world/landmarks';
import { setFieldIce } from '../world/ice';
import { JUPITER_ACCENT } from '../world/jupiter';
import type { Mining } from '../world/mining';
import { digCave } from '../world/gullet';
import { showShelf } from '../world/shelf';
import { showBunk } from '../world/bunk';
import type { Campaign } from '../campaign/campaign';
import { memoriesOf } from '../campaign/memories';
import { playedThrough } from '../campaign/progress';
import type { Space } from '../world/space';
import { animateHull, setHullFrost } from '../world/worldship';
import type { Wrecks } from '../world/wrecks';
import { stageOf, type SceneName } from '../campaign/scenes';
import type { Bloom } from './bloom';
import type { Datamosh } from './datamosh';
import type { Effects } from './effects';
import type { Glitch } from './glitch';
import type { GradedOutputPass } from './grade';
import type { Graphics } from './graphics';
import type { GuideLine } from './guide';
import type { Haze } from './haze';
import type { Hud } from './hud';
import type { Lensing } from './lensing';
import { edgeSamples, TIER_RUNGS, type BenchFeature } from './quality';
import { viewport } from './screen';
import { besides, type Stage } from './stage';
import { refreshLampShadows } from '../world/lamps';
import { ArenaMirror, RoomMirror } from './mirror';
import { ShipMirror } from './shipmirror';
import { OcclusionPass } from './occlusion';
import { SmokePass } from './smoke';
import { darkness, grid, LOOK_FROM, masks, outline, PEOPLE_DARK, PEOPLE_DARK_LIT, PEOPLE_HEIGHT, SHADE_HEIGHT, sheet, type Surface, SURFACE_ABOVE, SURFACE_BELOW } from './contact';

/** How long after the last of a scene's people came in its contact shadows are baked again (ms): the figures come in one by one as they are fetched. */
const CONTACT_SETTLE = 600;
/** The width of the sun's shadow map round a room in person (units, 80 m): the room and the yard close outside its window, its texels 2 cm at the full map. */
const ROOM_SHADOW_REACH = 1600;

/** What the picture reads of the round each frame, through getters: the round replaces its ships and arena. */
export interface RenderWorld {
  readonly state: string;
  readonly me: Ship | null;
  readonly ships: Ship[];
  readonly venue: ArenaProfile;
  readonly field: AsteroidField;
  /** The velocity the camera rides along with, low over a world's ground (see view/camera), or null. */
  readonly riding: THREE.Vector3 | null;
  /** What the benchmark leaves out or keeps on (see bench.ts). */
  readonly bench: ReadonlySet<BenchFeature>;
  /** Cinema mode is on: nothing but the picture (see CameraRig.setCinema). */
  readonly cinema: boolean;
  /** The kill cam replays a death this picture. */
  readonly replaying: boolean;
}

/** The scene, its passes and everything the picture draws or lays out; read when drawn, some built after the renderer. */
export interface RenderParts {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** The flight computer's lines in space, drawn after the lens. */
  readonly hudScene: THREE.Scene;
  readonly lensing: Lensing;
  readonly bloom: Bloom;
  readonly output: GradedOutputPass;
  readonly datamosh: Datamosh;
  readonly glitch: Glitch;
  readonly space: Space;
  readonly arena: Arena;
  readonly landmarks: Landmarks;
  readonly mining: Mining;
  readonly graphics: Graphics;
  readonly hud: Hud;
  readonly guide: GuideLine;
  readonly effects: Effects;
  readonly cometView: CometView;
  readonly belt: Belt;
  readonly wrecks: Wrecks;
  readonly torpedoes: Torpedoes;
  readonly probes: Probes;
  readonly haze: Haze;
  readonly sound: Sound;
}

/**
 * The picture: the WebGL renderer and the composer's passes (the scene, the black hole's lens, the
 * flight computer's lines after it, the bloom, the output's grade, the datamosh and the glitch),
 * the picture's size, the scene drawn once a frame with what it lays out first (the sky and its
 * shadow map around the eye, the arena's edge, the landmarks, the derelict's break and its dead,
 * the Belt's mining, the lens), the sun's shadow map refreshed every other frame on the medium
 * tier, the shaders compiled before an arena's first picture, what the benchmark hides, an
 * arena's sun, mood, haze and scenery, and a scene in person's set. WebGL only.
 */
export class Render {
  readonly renderer: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  /** Whether the shaders of everything the arena may show are compiled (see warmShaders). */
  private shadersWarm = false;
  private readonly halves = JET_WELDS.map(() => new THREE.Matrix4());
  private readonly meetScratch = new THREE.Vector3();
  /** The scene in person in the world, if any, and how many of its people had come in when its contact shadows were baked (-1: not yet), when the last came in (ms) and how many that was. */
  private staged: Stage | null = null;
  /** The camera's own near plane (units), kept while a set asks for a nearer one. */
  private cameraNear: number | undefined;
  /** The contact shadows' sheets of the scene in person, in the scene beside its stage (the stage's group holds the set and its people alone), in the set's frame. */
  private sheets: THREE.Group | null = null;
  /** What the scene in person mirrors, and for which bake of its contact shadows it was drawn (-1: not yet). */
  private readonly mirror: RoomMirror;
  private mirrorFor = -1;
  /** What everything polished mirrors outside, and the place and state it was drawn for (see mirrorArena). */
  private readonly around: ArenaMirror;
  private aroundFor = '';
  /** The ships in everything polished (see view/shipmirror). */
  private readonly shipMirror: ShipMirror;
  /** The shade in a room's corners (see view/occlusion). */
  private readonly occlusion: OcclusionPass;
  /** The lit smoke under a room's lamps (see view/smoke). */
  private readonly smoke: SmokePass;
  private contactsFor = -1;
  /** Whether the last bake took in the people's own shade, the lamps throwing none (see contacts). */
  private contactsUnlit = false;
  private arrivedAt = 0;
  private arrivalsSeen = 0;

  constructor(
    container: HTMLElement,
    private readonly world: RenderWorld,
    private readonly parts: RenderParts,
  ) {
    const { scene, camera, hudScene, lensing, bloom, output, datamosh, glitch } = parts;
    // no multisampled canvas: the composer draws the scene into its own targets and only puts
    // the finished picture on the canvas, so the canvas's samples would smooth nothing
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.mirror = new RoomMirror(this.renderer, scene);
    this.around = new ArenaMirror(this.renderer, scene);
    this.shipMirror = new ShipMirror(this.renderer);
    this.occlusion = new OcclusionPass(scene, camera);
    this.smoke = new SmokePass(scene, camera);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // draw calls and triangles count for the whole frame, all passes together (see paint)
    this.renderer.info.autoReset = false;
    container.append(this.renderer.domElement);
    // a graphics card that was reset gives its textures back but nothing drawn into them: the mirrors are drawn anew
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.aroundFor = '';
      this.shipMirror.forget();
    });

    this.composer = new EffectComposer(this.renderer);
    // the scene's depth stays readable, so the black hole's lens bends only what lies behind it
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) target.depthTexture = new THREE.DepthTexture(1, 1);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.occlusion);
    this.composer.addPass(this.smoke);
    this.composer.addPass(lensing.pass);
    // the flight computer's lines in space go straight into the display, after the lens: it bends
    // the picture of space, never the HUD (they are drawn over everything, so they need no depth)
    const hud = new RenderPass(hudScene, camera);
    hud.clear = false;
    this.composer.addPass(hud);
    this.composer.addPass(bloom);
    this.composer.addPass(output);
    this.composer.addPass(datamosh);
    this.composer.addPass(glitch.pass);
  }

  /**
   * Hangs `object` in the scene while it is `shown`, else takes it out, kept built: what belongs
   * to another place or to a moment that has not come (the belt, the Belt's mining, a comet) is
   * in no scene, since three.js updates the matrix of every object in the scene every frame,
   * drawn or hidden (see Landmarks.show, which does the same for the arenas' scenery).
   */
  hang(object: THREE.Object3D, shown: boolean) {
    const scene = this.parts.scene;
    if (!shown) scene.remove(object);
    else if (object.parent !== scene) scene.add(object);
  }

  /** The picture sized to the window, at the pixel ratio the picture's quality asks for, and everything drawn by the screen's size told it. */
  resize() {
    const { graphics, hud, guide, glitch, camera, effects, cometView, landmarks, mining } = this.parts;
    const renderer = this.renderer;
    const width = (viewport.width = window.innerWidth);
    const height = (viewport.height = window.innerHeight);
    // a zoom or another screen changes the pixel ratio as well, and so does the picture's quality
    renderer.setPixelRatio(graphics.pixelRatio);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    renderer.setSize(width, height);
    setPictureHeight(height * renderer.getPixelRatio());
    this.composer.setSize(width, height);
    hud.setViewport(width, height, renderer.getPixelRatio());
    guide.setViewport(width, height);
    glitch.setSize(width * renderer.getPixelRatio(), height * renderer.getPixelRatio());
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    effects.setViewport(height * renderer.getPixelRatio(), camera.fov);
    cometView.setViewport(height * renderer.getPixelRatio());
    landmarks.setViewport(height * renderer.getPixelRatio());
    mining.setViewport(height * renderer.getPixelRatio());
  }

  /**
   * An arena's look as it is entered: its sun and mood, the output's grade, the glint of polished
   * gold, its scenery, the derelict's frost, a planet's haze in every shader that draws the world,
   * the belt hung in its arena alone, the Belt's mining in its sunlight; its shaders compiled
   * before its first picture.
   */
  scenery(arena: ArenaProfile) {
    const { space, output, landmarks, scene, haze, belt, mining } = this.parts;
    this.shadersWarm = false;
    const bare = !arena.layout.air && !!arena.layout.placements?.some((placement) => placement.ground);
    space.setSun(arena.sun, bare);
    space.setMood(arena.mood, bare, !arena.layout.air);
    output.set(arena.mood.grade);
    setGlint(arena.sun.intensity);
    setFieldIce(arena.ice);
    landmarks.show(arena);
    setHullFrost(arena.id === 'derelict');
    // a planet's air: its haze in every shader that draws the world (see view/haze)
    const air = arena.layout.air ?? null;
    scene.fog = air ? haze.fog : null;
    haze.setAir(air, arena.hazeLight?.deck ?? landmarks.jupiter.deckLight, arena.hazeLight?.deep ?? landmarks.jupiter.deepLight, arena.hazeLight?.accent ?? JUPITER_ACCENT, arena.sun.direction);
    this.hang(belt.group, arena.id === 'belt');
    mining.setSun(arena.sun.color, arena.sun.intensity);
  }

  /**
   * The set of a scene in person `name` put into the world in place of `stage` (null: the clone
   * climbs back in), with Patience's galley's shelf of what the campaign `keeps` (see world/shelf) and Kesh's cave once it is blown; the flight computer's lines in space only in the
   * cockpit. Returns the set now in the world.
   */
  stage(stage: Stage | null, name: SceneName | null, keeps: Campaign): Stage | null {
    if (stage) stage.remove();
    let set: Stage | null = null;
    if (name) {
      if (name === 'bunk') {
        showShelf(keeps);
        showBunk(memoriesOf(keeps), playedThrough(keeps));
      }
      digCave(keeps.done.includes('keshsCave'));
      set = stageOf(name);
      this.parts.scene.add(set.root);
    }
    this.staged = set;
    this.parts.output.setOutside(!set);
    // the eyes of a set that asks for it see nearer than the chase camera's (a head lying against a wall), the camera's own again once the set is gone
    const { camera } = this.parts;
    this.cameraNear ??= camera.near;
    camera.near = set?.near ?? this.cameraNear;
    camera.updateProjectionMatrix();
    this.contactsFor = -1;
    this.dropContacts();
    this.mirror.drop();
    this.mirrorFor = -1;
    // the room's lamps (and leaving them) change the lights every lit shader counts: compiled before the first picture
    this.shadersWarm = false;
    // where none of the sun's light falls in, its shadows are kept as they are
    this.parts.space.holdShadows(!!set && (set.indoors || set.sun === 0));
    return set;
  }

  /**
   * The contact shadows of a scene in person (see view/contact): baked as soon as its set is in
   * the world, and again once its people have come in (CONTACT_SETTLE after the last), each
   * surface the set names (`userData.surfaces`, in its frame) drawn three times from just over it
   * looking up: the surface itself, and the depth of the nearest faces turned away from and to
   * the camera. Its sheets hang in the scene beside the stage (see sheets).
   */
  private contacts(stage: Stage, now: number) {
    if (stage.arrivals !== this.arrivalsSeen) {
      this.arrivalsSeen = stage.arrivals;
      this.arrivedAt = now;
    }
    // without the lamps' shadows the people's own shade is the darker (see view/contact, PEOPLE_DARK)
    const unlit = this.parts.graphics.look.lampShadows === 0;
    const settled = this.contactsFor === stage.arrivals && this.contactsUnlit === unlit;
    if (settled || (this.contactsFor >= 0 && now - this.arrivedAt < CONTACT_SETTLE)) return;
    this.contactsFor = stage.arrivals;
    this.contactsUnlit = unlit;
    const surfaces = (stage.set.userData.surfaces ?? []) as Surface[];
    this.dropContacts();
    if (!surfaces.length) return;
    const renderer = this.renderer;
    const scene = this.parts.scene;
    const bake = new THREE.Scene();
    bake.add(stage.root);
    // only what throws the lamps' shadows stands in the way: no bulb, glow, glass or smoke
    const hidden: THREE.Object3D[] = [];
    stage.root.traverse((part) => {
      // nor what moves over the floor (a dancer): its contact would stay where it was baked
      const solid = !part.userData.moving && ((part as THREE.Mesh).isMesh ? part.castShadow : !((part as THREE.Sprite).isSprite || (part as THREE.Points).isPoints || (part as THREE.Line).isLine));
      if (!solid && part.visible) hidden.push(part);
    });
    for (const part of hidden) part.visible = false;
    const before = { target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping };
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0xffffff, 1);
    const slab = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
    const away = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide });
    const toward = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide });
    const sheets = new THREE.Group();
    sheets.name = 'contacts';
    stage.set.updateMatrixWorld();
    sheets.matrixAutoUpdate = false;
    sheets.matrix.copy(stage.set.matrixWorld);
    for (const surface of surfaces) {
      const { width, depth } = grid(surface);
      const target = new THREE.WebGLRenderTarget(width, depth);
      const [x0, z0, x1, z1] = surface.rect;
      // a camera just over the surface looking up, +z up on its picture, x to the right
      const camera = new THREE.OrthographicCamera((x0 - x1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, (z0 - z1) / 2);
      camera.up.set(0, 0, 1);
      const read = (material: THREE.Material, from: number, near: number, far: number) => {
        camera.position.copy(stage.set.localToWorld(new THREE.Vector3((x0 + x1) / 2, surface.y + from, (z0 + z1) / 2)));
        camera.lookAt(camera.position.x, camera.position.y + 1, camera.position.z);
        Object.assign(camera, { near, far });
        camera.updateProjectionMatrix();
        bake.overrideMaterial = material;
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(bake, camera);
        const pixels = new Uint8Array(width * depth * 4);
        renderer.readRenderTargetPixels(target, 0, 0, width, depth, pixels);
        return pixels;
      };
      const { surface: floor, contact, shade } = masks(
        read(slab, -SURFACE_BELOW, 0, SURFACE_BELOW + SURFACE_ABOVE),
        read(away, LOOK_FROM, 0, SHADE_HEIGHT - LOOK_FROM),
        read(toward, LOOK_FROM, 0, SHADE_HEIGHT - LOOK_FROM),
        width * depth,
      );
      // the people alone, their outline up to a standing person's chest
      stage.set.visible = false;
      const people = outline(read(slab, LOOK_FROM, 0, PEOPLE_HEIGHT - LOOK_FROM), width * depth);
      stage.set.visible = true;
      target.dispose();
      sheets.add(sheet(surface, darkness(floor, contact, shade, width, depth, grid(surface).texel, people, unlit ? PEOPLE_DARK : PEOPLE_DARK_LIT), width, depth));
    }
    slab.dispose();
    away.dispose();
    toward.dispose();
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.clear, before.alpha);
    renderer.shadowMap.autoUpdate = before.shadows;
    renderer.toneMapping = before.tone;
    for (const part of hidden) part.visible = true;
    scene.add(stage.root, sheets);
    this.sheets = sheets;
  }

  /** The contact shadows' sheets leave the scene, their textures freed. */
  private dropContacts() {
    const sheets = this.sheets;
    if (!sheets) return;
    this.sheets = null;
    sheets.removeFromParent();
    for (const part of sheets.children) {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      mesh.geometry.dispose();
      mesh.material.alphaMap?.dispose();
      mesh.material.dispose();
    }
  }

  /** The derelict's mist leaves the torn ends where the halves of the hull have drifted to. */
  private moveBreak() {
    const field = this.world.field;
    JET_WELDS.forEach((weld, i) => {
      if (!field.weldMotion(weld, this.halves[i])) this.halves[i].identity();
    });
    this.parts.landmarks.moveBreak(this.halves);
    this.meetDead();
  }

  /**
   * Every ship this browser sees meets the derelict's dead (see Derelict.meet): a body it touches
   * is knocked away. Looks only: a ship run here keeps its speed but for the body's share, one
   * another browser runs is not touched, and the own pilot hears a soft knock through the hull.
   */
  private meetDead() {
    const world = this.world;
    if (world.state !== 'playing') return;
    for (const ship of world.ships) {
      if (!ship.alive) continue;
      const velocity = ship.owner === null ? ship.flight.velocity : this.meetScratch.copy(ship.flight.velocity);
      const closing = this.parts.landmarks.meetDead(ship.flight.position, velocity, ship.radius, world.field.clock);
      if (closing > 0 && ship === world.me) this.parts.sound.play('clonk', { volume: Math.min(0.6, 0.15 + closing / 6000), rate: 0.45 });
    }
  }

  /**
   * The buffers a picture starts with: the scene is always drawn into the composer's second one,
   * the only one that takes several samples a pixel (see view/quality, edgeSamples), so the
   * full-screen passes after it, which have no edges, mostly write a plain one. The graphics card
   * puts the samples together, the depth's too, before the first pass reads them.
   */
  private startBuffers() {
    const { composer } = this;
    composer.writeBuffer = composer.renderTarget1;
    composer.readBuffer = composer.renderTarget2;
    const samples = edgeSamples(this.parts.graphics.look, window.devicePixelRatio);
    if (samples === composer.readBuffer.samples) return;
    composer.readBuffer.samples = samples;
    // made anew with its samples the next time it is drawn into
    composer.readBuffer.dispose();
  }

  /**
   * The mirror of everything polished drawn anew once a place is entered, and once more as a round
   * begins in it (the menu looks at it from elsewhere): its landmarks, and over a world its ground
   * and what stands on it. Not before the sun's shadow map is there, which the ground reads.
   */
  private mirrorArena() {
    const { state, venue, field } = this.world;
    const key = `${venue.id}:${state === 'menu'}`;
    const { space, camera, landmarks } = this.parts;
    if (key === this.aroundFor || this.staged || (this.renderer.shadowMap.enabled && this.parts.graphics.look.shadows > 0 && !space.hasShadowMap)) return;
    this.aroundFor = key;
    const seen = new Set<THREE.Object3D>([landmarks.group]);
    if (field.grounded) for (const piece of field.asteroids.values()) if (piece.kind === 'rack') seen.add(piece.object);
    this.around.draw(seen, camera.position, space.sunDirection, !!venue.layout.air);
  }

  /** Draws the scene as the camera sees it: the sky around it, the arena's edge, its landmarks, a black hole's lens. */
  paint() {
    const { state, me, venue, field, riding, bench } = this.world;
    const { space, camera, arena, landmarks, mining, lensing, scene } = this.parts;
    this.startBuffers();
    // in a room the clone's ship is docked: no dust drifts or streaks past its windows
    space.dust.visible = !this.staged;
    space.follow(camera, state === 'menu' || this.staged ? null : riding);
    // over a world's ground, kilometers past the shadow map's reach, the map follows the eye; in a
    // room in person it takes in the room alone, so the sun through a window throws sharp shadows
    const staged = this.staged;
    field.group.visible = !staged?.empty;
    // the flight computer's lines in space: in the cockpit of a running round only
    this.parts.hudScene.visible = !staged && (state === 'playing' || state === 'paused');
    if (staged) space.shadowAround(camera.position, camera, ROOM_SHADOW_REACH);
    else space.shadowAround(field.grounded ? camera.position : null, camera);
    this.occlusion.enabled = !!staged && this.parts.graphics.look.occlusion > 0;
    this.smoke.enabled = !!staged && this.parts.graphics.look.beams;
    if (staged) {
      this.occlusion.setShare(this.parts.graphics.look.occlusion);
      this.contacts(staged, performance.now());
      refreshLampShadows(scene);
      // on every rung: the light a room throws back is this picture's alone (see view/mirror)
      if (!this.mirror.hung || this.mirrorFor !== this.contactsFor) {
        // drawn again with every bake of the contact shadows, once more of the room stands in it
        this.mirrorFor = this.contactsFor;
        this.mirror.bake(staged.set, staged.root.children.filter((part) => part !== staged.set), camera.position);
      }
    }
    // the edge's grid is the flight computer's: in a round's cockpit only, never on the menu's
    // backdrop, in a scene, in cinema mode or in the kill cam's replay
    arena.mesh.visible = !staged && !venue.open && (state === 'playing' || state === 'paused') && !this.world.cinema && !this.world.replaying;
    arena.shape(venue.bounds ?? null);
    arena.update(state !== 'menu' && me?.alive ? me.flight.position : null);
    landmarks.update(field.clock, state !== 'menu' && me?.alive ? me.flight.position : null);
    if (venue.id === 'derelict') this.moveBreak();
    mining.update(field, field.clock);
    landmarks.follow(camera, state === 'menu' ? null : riding);
    // its beacons blink on every hull that carries them
    animateHull(field.clock);
    const well = field.well;
    // the scene is drawn into the composer's read buffer, which the lens reads right after
    lensing.update(camera, venue.id === 'hole' && well && !bench.has('lens') ? well.position : null, well?.radius ?? 0, this.composer.readBuffer.depthTexture);
    this.renderer.info.reset();
    this.mirrorArena();
    if (state === 'menu' || staged || !this.parts.graphics.look.mirrors) this.shipMirror.clear();
    else this.shipMirror.update(this.world.ships, camera.position, space.sunDirection, space.daylight.sun, space.daylight.sky);
    camera.updateMatrixWorld();
    this.parts.output.lookAtSun(camera, space.sunDirection, space.daylight.sun.color, staged || !this.parts.graphics.look.mirrors || bench.has('post') ? 0 : 1);
    this.parts.output.standInMist(camera, space.sunDirection, staged || !this.parts.graphics.look.mirrors ? 0 : Math.min(1, 1.6 * landmarks.plumeAt(camera.position)));
    this.updateShadowMap();
    if (!this.shadersWarm) this.warmShaders();
    // a room shut in rock shows nothing of the world outside; the benchmark hides what it measures for this one picture
    // (a room with windows does: without their picture drawn anew, the storm clouds would cover its sky in black)
    if (!staged?.indoors && !bench.has('landmark')) landmarks.lightning.heads.draw(this.renderer, scene, camera, this.composer.readBuffer.width, this.composer.readBuffer.height);
    const outside = staged?.indoors ? besides(scene, [staged.root, this.sheets]) : [];
    if (!bench.size && !outside.length) {
      this.composer.render();
      return;
    }
    const hidden = [...outside, ...(bench.size ? this.benchHidden() : [])].filter((object) => object.visible);
    for (const object of hidden) object.visible = false;
    if (bench.has('post')) this.renderer.render(scene, camera);
    else this.composer.render();
    for (const object of hidden) object.visible = true;
  }

  /**
   * On the medium tier (shadows still on, a device that may still be weak), the far tile of the
   * sun's shadow map (see world/sunshadow) is drawn only every other frame: a rock's spin and a
   * ship's flight barely change its shadows between two frames, so the saved pass goes unseen;
   * the near one is drawn in every frame, since a ship at 500 m/s flies 8 m out of its own
   * shadow in one. The benchmark, which measures features one frame at a time, draws both.
   */
  private updateShadowMap() {
    const graphics = this.parts.graphics;
    this.parts.space.sunShadow.farEvery = !this.world.bench.size && graphics.rung >= TIER_RUNGS.medium ? 2 : 1;
  }

  /**
   * Compiles the shaders of everything in the scene, hidden or not (a drive's plume before it
   * burns), and of a wreck's, a torpedo's and a probe's materials before the first of them is
   * there, as the scene's own pass draws them, in the background where the browser compiles in
   * parallel: compiled at first sight, a shader stalls its frame (a drive's plume took a second in
   * the test browser at a race's start, a wreck's tens of milliseconds at the first kill, a
   * torpedo's or a probe's 10 to 20 ms). Once an arena is entered, before its first picture. A
   * comet hangs in the scene only while it flies (see hang), so it is hung in for this.
   */
  private warmShaders() {
    const { scene, camera, wrecks, torpedoes, probes, cometView } = this.parts;
    this.shadersWarm = true;
    const samples = new THREE.Group().add(wrecks.samples(), torpedoes.samples(), probes.samples());
    const comet = cometView.root.parent ? null : cometView.root;
    scene.add(samples, ...(comet ? [comet] : []));
    const target = this.renderer.getRenderTarget();
    // the scene is drawn into the composer's buffers, untouched by the tone mapping: the shaders compiled for them
    this.renderer.setRenderTarget(this.composer.readBuffer);
    void this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(target);
    scene.remove(samples, ...(comet ? [comet] : []));
  }

  /** The parts of the scene the benchmark switched off. */
  private benchHidden(): THREE.Object3D[] {
    const { field, ships, bench } = this.world;
    const { belt, landmarks, mining, space, effects, wrecks, guide } = this.parts;
    const parts: Partial<Record<BenchFeature, THREE.Object3D[]>> = {
      field: [field.group],
      ground: field.groundObjects(),
      belt: [belt.group],
      landmark: [landmarks.group, mining.group],
      sky: [space.sky],
      dust: [space.dust, space.streaks],
      particles: [effects.group],
      ships: ships.map((ship) => ship.root),
      wrecks: [wrecks.group],
      guide: [guide.ribbon],
    };
    return [...bench].flatMap((feature) => parts[feature] ?? []);
  }
}
