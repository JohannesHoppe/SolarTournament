import { msg } from '../i18n/i18n';
import { storageGet, storageSet } from '../storage';
import { pow } from '../detmath';

/**
 * The picture's quality: one ladder of looks, from the picture as designed down to the cheapest
 * one, rung by rung. Every rung sets only looks: the shared world (rocks, colliders, the round,
 * what goes over the network) is the same on every rung, so a phone on the last rung plays the
 * same game as a desktop on the first.
 */
export interface Look {
  /** The most device pixels per CSS pixel the picture is drawn with (the screen's own ratio caps it). */
  pixelRatio: number;
  /** The bloom's resolution as a share of the picture's: 1 full, 0.5 half (a quarter of the pixels), 0 off. */
  bloom: number;
  /** Edge of each of the two tiles of the sun's shadow map (px, see world/sunshadow); 0 casts no shadows at all. */
  shadows: number;
  /** The clear lacquer over the hulls (a second specular layer in every hull pixel). */
  lacquer: boolean;
  /** Share of the particles and the space dust drawn (0..1). */
  particles: number;
  /** How far out the field's rocks keep their full relief, as a share of the distance as designed (see AsteroidField.setDetail); 0 draws all in less detail. */
  rocks: number;
  /** Share of the belt's rocks drawn beyond the arena (0..1): scenery, 480 rocks of about 1000 triangles each. */
  belt: number;
  /** The title screen's pad: its pixel ratio, its shadow, and every how many frames it is drawn; the holograms (see view/hologram) take its pixel ratio and frames too. */
  showcase: { pixelRatio: number; shadows: boolean; every: number };
  /** The reference plane's grid with its spokes, or only its rings (see ReferencePlane.setDetail). */
  spokes: boolean;
  /** Share of the landmarks' full detail (see world/landmarks, Landmarks.setDetail): Jupiter's cap sphere, the airs' storm clouds, the Corona's prominences and its sun's finest grain, how finely Titan's sea mirrors its shores; from half on, the planets' and the real sky's sharp maps (see Space.setDetail). */
  landmark: number;
  /** Steps the black hole's lens marches along each pixel's ray toward its source (see view/lensing): fewer leaves the bend coarser, never unbent; the whole march is a small part of the lens's cost. */
  lens: number;
  /** Whether the fine traces people left on a world's ground are drawn (see world/traces, setTraceDetail): the bootprints and the sleds' runners; the wide ones (tracks, treads, scars, blast rings and the ships' scrapes) are drawn on every rung. */
  traces: boolean;
  /** Whether the stones strewn over a world's ground are drawn (see world/stones, setStones). */
  stones: boolean;
  /** Whether what is polished outside mirrors the ships flying past it (see view/shipmirror), the camera's lens the sun and a plume's ice the light (see view/lens). A room in person mirrors itself on every rung (see view/mirror). */
  mirrors: boolean;
  /** Whether the air under a room's lamps shows their cones and its dust (see world/shafts, setBeams). */
  beams: boolean;
  /** The share of the picture's resolution the shade in a room's corners is reckoned at (see view/occlusion), 0 for none; at most half: the shade is soft and smoothed, in full it looks the same and takes some 8 ms more a frame at 1080p on an Apple M4. */
  occlusion: number;
  /** Samples per pixel the scene's edges are smoothed with on a screen of coarse pixels (see edgeSamples), 0 for none. */
  edges: number;
  /** How many of a room's lamps cast soft shadows in a scene in person (see world/lamps, setLampShadows), the best first; 0 none, the baked contact shadows under what stands on the floor still there. */
  lampShadows: number;
  /** Edge of each lamp's shadow map (px). */
  lampMap: number;
}

/** Knobs whose change compiles shaders anew: the governor turns them only where a hitch goes unseen (see Look, safe). */
export const COMPILING: readonly (keyof Look)[] = ['shadows', 'lacquer', 'lampShadows', 'mirrors'];

const FULL: Look = { pixelRatio: 2, bloom: 1, shadows: 3072, lacquer: true, particles: 1, rocks: 1, belt: 1, showcase: { pixelRatio: 2, shadows: true, every: 1 }, spokes: true, landmark: 1, lens: 6, traces: true, stones: true, mirrors: true, beams: true, occlusion: 0.5, edges: 4, lampShadows: 3, lampMap: 1024 };

/**
 * The ladder, each rung a change to the one above it: the largest saving for the least loss
 * first, in the order the benchmark measured (README "Performance"). On a GPU the frame goes with
 * its pixels (the picture and every full-screen pass after it): on a screen of 2 device pixels
 * per CSS pixel the first step to 1.75 and the bloom at half its resolution save the most and
 * barely show, while thinning the rocks saved nothing measurable there. So the resolution comes
 * down first and in small steps, with the bloom's resolution and the shadow map's edge between
 * them. The field's rocks are most of a frame's triangles (2 000 each up close, drawn twice: for
 * the picture and for the sun's shadows), which counts where triangles are dear (a renderer
 * without a GPU), and their silhouette barely shows from a distance, so the near mesh keeps to
 * closer range next. The title screen's pad keeps a simpler look from the middle on. Shadows off costs a
 * shader compile and comes late; the lacquer saved nothing measurable and goes last. The
 * Jupiter landmark (seen only in its own arena) sheds its segments alongside the rocks it costs
 * about as much as; the black hole's lens (seen only in its own arena) covers the whole picture
 * whenever the hole is ahead, its cost going with the picture's resolution: its whole march is a
 * small part of it, so it marches fewer steps alongside the bloom and saves mostly by the
 * resolution coming down. The fine traces on a world's ground (bootprints, sleds' runners), fine
 * detail as the particles are, go with them; the wide traces stay on every rung.
 */
const STEPS: Partial<Look>[] = [
  {},
  { pixelRatio: 1.75 },
  { bloom: 0.5, lens: 4 },
  { rocks: 0.5 },
  { rocks: 0.25, landmark: 0.5 },
  { shadows: 2048, lampMap: 512, edges: 2 },
  { pixelRatio: 1.5, showcase: { pixelRatio: 1.5, shadows: true, every: 1 }, lampShadows: 2 },
  { shadows: 1024, lampShadows: 1 },
  { pixelRatio: 1.25, occlusion: 0, edges: 0, showcase: { pixelRatio: 1, shadows: false, every: 1 } },
  { particles: 0.5, belt: 0.5, landmark: 0.25, traces: false, beams: false },
  { shadows: 0, lampShadows: 0, mirrors: false },
  { pixelRatio: 1, stones: false, rocks: 0, belt: 0.25, showcase: { pixelRatio: 1, shadows: false, every: 2 }, spokes: false, lens: 2 },
  { bloom: 0 },
  { pixelRatio: 0.75, particles: 0.35, lacquer: false },
];

/** The looks of the ladder's rungs, from the full picture (0) to the cheapest. */
/**
 * The most device pixels per CSS pixel the arena behind the menu is drawn with. The menu draws two
 * pictures a frame, the arena and before it the title screen's pad with the Host's ship: on a
 * sharp screen both at 2 together take a whole frame at 60 Hz. The arena is a backdrop there, its
 * rocks far off and drifting, so it gives way and the ship stays sharp.
 */
export const BACKDROP_RATIO = 1.5;

/** The device pixels per CSS pixel the picture is drawn with: the screen's own, capped by the rung's and, behind the menu (`backdrop`), by BACKDROP_RATIO. */
export const pictureRatio = (screen: number, look: Look, backdrop: boolean) => Math.min(screen, look.pixelRatio, backdrop ? BACKDROP_RATIO : Infinity);

export const LADDER: readonly Look[] = STEPS.reduce<Look[]>((rungs, step) => [...rungs, { ...(rungs.at(-1) ?? FULL), ...step }], []);

/** From this many device pixels per CSS pixel on a screen's own pixels are too fine for a stair on an edge to show, and a picture of four times the pixels, each sampled several times, would cost the memory of a small graphics card. */
const FINE_SCREEN = 1.5;

/** The samples per pixel a look's edges are smoothed with on a screen of `ratio` device pixels per CSS pixel: by the screen's own ratio, never the ladder's, so a coarser picture never costs samples a finer one went without. */
export function edgeSamples(look: Look, ratio: number): number {
  return ratio < FINE_SCREEN ? look.edges : 0;
}

/** The menu's fixed choices: presets on the ladder. */
export const TIERS = ['low', 'medium', 'high'] as const;
export type Tier = (typeof TIERS)[number];
export const TIER_RUNGS: Record<Tier, number> = { high: 0, medium: 6, low: 11 };
/** The tiers as the menu names them. */
export const TIER_NAMES: Record<Tier, string> = { low: msg('Low'), medium: msg('Medium'), high: msg('High') };

/** The preset at or above a rung: what the menu names it. */
export function tierOf(rung: number): Tier {
  return rung >= TIER_RUNGS.low ? 'low' : rung >= TIER_RUNGS.medium ? 'medium' : 'high';
}

/** What a browser tells about its device (see deviceHints). */
export interface DeviceHints {
  /** The GPU as WebGL names it, e.g. "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, ...)" or "Mali-G715". */
  renderer: string;
  /** A touch screen is the main input (a phone or a tablet). */
  touch: boolean;
  /** Logical CPU cores (navigator.hardwareConcurrency), 0 when unknown. */
  cores: number;
  /** Device memory in GB (navigator.deviceMemory, Chromium only), 0 when unknown. */
  memory: number;
}

/**
 * The tier a device starts on before the governor has seen it play: a software renderer (no
 * GPU) and every phone or tablet start low, since their screens have many pixels for small
 * GPUs; a small machine or an integrated Intel GPU starts on medium, everything else on high.
 * The governor climbs from there if the device keeps up.
 */
export function guessTier(hints: DeviceHints): Tier {
  const gpu = hints.renderer.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(gpu)) return 'low';
  if (hints.touch) return 'low';
  if ((hints.cores > 0 && hints.cores <= 4) || (hints.memory > 0 && hints.memory <= 4)) return 'medium';
  if (/intel/.test(gpu) && !/arc/.test(gpu)) return 'medium';
  return 'high';
}

/** A touch device starts on the ladder's very last rung (see LADDER): a fight must never stutter, and the governor climbs back up within TOUCH_UP_SECONDS once it finds the device keeps up at a cheaper one. */
const TOUCH_START_RUNG = LADDER.length - 1;

/** The rung a device starts the ladder on before the governor has seen it play (see guessTier): a touch device starts lower yet, at TOUCH_START_RUNG, every other device at its tier's first rung. */
export function guessStartRung(hints: DeviceHints): number {
  return hints.touch ? TOUCH_START_RUNG : TIER_RUNGS[guessTier(hints)];
}

/** The browser's hints about its device, for guessTier. */
export function deviceHints(gl: WebGLRenderingContext | WebGL2RenderingContext): DeviceHints {
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0;
  return { renderer, touch: window.matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency ?? 0, memory };
}

/**
 * The Host's choice in the menu, kept in the browser: a tier pinned by hand, or auto with the
 * rung the governor last found smooth on this device, its start next time.
 */
export interface Quality {
  choice: Tier | 'auto';
  rung?: number;
}
const QUALITY_KEY = 'solartournament.quality';

export function loadQuality(): Quality {
  try {
    const kept = JSON.parse(storageGet(QUALITY_KEY) ?? '{}') as Partial<Quality>;
    const choice = (TIERS as readonly string[]).includes(kept.choice as string) ? (kept.choice as Tier) : 'auto';
    const rung = Number.isInteger(kept.rung) && kept.rung! >= 0 && kept.rung! < LADDER.length ? kept.rung : undefined;
    return { choice, rung };
  } catch {
    return { choice: 'auto' };
  }
}

export function saveQuality(quality: Quality) {
  storageSet(QUALITY_KEY, JSON.stringify(quality));
}

/** The frame rate the governor holds (frames/s): below it for DOWN_SECONDS, it takes a rung down. */
export const TARGET_FPS = 50;
export const DOWN_SECONDS = 2;
/**
 * At UP_FPS or above for UP_SECONDS, with the frame's own work (script and the draw calls'
 * submission) under HEADROOM of the frame, it takes a rung up. The browser draws no faster than
 * the screen refreshes, so a smooth frame rate alone says nothing about the headroom left.
 */
export const UP_FPS = 58;
export const UP_SECONDS = 8;
const HEADROOM = 0.6;
/**
 * A touch device (a phone or a tablet) steps down after a shorter stretch of trouble and climbs
 * back up only after a longer stretch of calm than DOWN_SECONDS/UP_SECONDS: a fight must never
 * stutter, and a small screen's GPU is the one most likely to struggle (see guessStartRung).
 */
export const TOUCH_DOWN_SECONDS = 1;
export const TOUCH_UP_SECONDS = 14;
/** After every change the governor waits this long (s): the new picture settles, its buffers are made. */
export const COOLDOWN_SECONDS = 3;
/**
 * A rung left for being slow is not climbed back to for BACKOFF_SECONDS, twice as long after
 * every further time: the frame rate never seesaws between two rungs.
 */
export const BACKOFF_SECONDS = 30;
/** A rung held this long (s) without stepping down is the device's (see Governor.stable). */
export const STABLE_SECONDS = 20;
/** A frame longer than this (s) is a stall (a shader compiled, the tab came back), not the frame rate. */
const STALL = 0.25;
/**
 * A screen capped below TARGET_FPS (a phone's battery saver holds it at 30 Hz) is slow on every
 * rung, with the frame's own work well under HEADROOM. After CAP_STEPS stretches on rungs of a
 * lower resolution than the probe began on, all raising the frame rate by less than CAP_GAIN (a share) with that much headroom, the governor
 * takes the cap for the screen's, goes back to the rung before them and holds it (see Governor.cap).
 */
export const CAP_STEPS = 2;
const CAP_GAIN = 1.05;
/** Under a cap, a stretch this much slower than the cap (a share of it) is the device's own slowness again, and the governor steps down. */
const CAP_SLACK = 0.9;

/**
 * Watches the frame rate and moves along the ladder: down a rung when a stretch of
 * DOWN_SECONDS (TOUCH_DOWN_SECONDS on a touch device) runs below TARGET_FPS, up a rung after
 * UP_SECONDS (TOUCH_UP_SECONDS touched) at UP_FPS or above with headroom to spare. A screen
 * that refreshes slower than TARGET_FPS is told apart from a slow device (see CAP_STEPS). Fed
 * the real frame times; only what is drawn depends on it.
 */
export class Governor {
  private frames = 0;
  private seconds = 0;
  private work = 0;
  /** Seconds in a row at UP_FPS or above with headroom. */
  private smooth = 0;
  private cooldown = COOLDOWN_SECONDS;
  /** Seconds on the current rung without a step down. */
  private held = 0;
  /** The clock (s of frames seen), and per rung: until when it is barred after being left for slow, and how often it was. */
  private clock = 0;
  private readonly barred = new Map<number, { until: number; times: number }>();
  /** The steps down with headroom to spare that have not raised the frame rate yet: the rung and frame rate they began at, and how many. */
  private probe: { from: number; fps: number; steps: number } | null = null;
  /** The frame rate (frames/s) the screen is capped at, or 0: while capped, the governor neither steps down nor names a rung stable. */
  cap = 0;
  /** The screen's own pixels per CSS pixel: a rung above it is drawn at it (see pictureRatio). */
  screen = Infinity;
  /** Called once the current rung held STABLE_SECONDS (see held). */
  stable: (rung: number) => void = () => {};

  constructor(
    public rung: number,
    private readonly last = LADDER.length - 1,
    private readonly tuning: { downSeconds: number; upSeconds: number } = { downSeconds: DOWN_SECONDS, upSeconds: UP_SECONDS },
  ) {}

  /** Starts watching anew (after a pause, a change of the screen), with a moment to settle. */
  reset() {
    this.frames = this.seconds = this.work = this.smooth = 0;
    this.cooldown = COOLDOWN_SECONDS;
  }

  /**
   * One frame: `dt` seconds since the last one, `busy` seconds of it spent on the frame's own
   * work. Returns the rung to switch to, or null to keep the current one.
   */
  sample(dt: number, busy = 0): number | null {
    if (dt <= 0 || dt > STALL) return null;
    this.clock += dt;
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return null;
    }
    this.frames++;
    this.seconds += dt;
    this.work += busy;
    // a capped screen's rung says nothing about the device: it is never kept
    this.held = this.cap ? 0 : this.held + dt;
    if (this.held >= STABLE_SECONDS) {
      this.held = -Infinity;
      this.stable(this.rung);
    }
    if (this.seconds < this.tuning.downSeconds) return null;
    const fps = this.frames / this.seconds;
    const spare = this.work / this.seconds < HEADROOM;
    const stretch = this.seconds;
    this.frames = this.seconds = this.work = 0;
    if (fps >= TARGET_FPS) this.cap = 0;
    else if (this.cap && fps >= this.cap * CAP_SLACK) {
      this.smooth = 0;
      return null;
    }
    if (fps < TARGET_FPS && (this.rung < this.last || (this.probe && spare))) return this.slow(fps, spare);
    this.probe = null;
    this.smooth = fps >= UP_FPS && spare ? this.smooth + stretch : 0;
    const up = this.rung - 1;
    if (this.smooth >= this.tuning.upSeconds && up >= 0 && (this.barred.get(up)?.until ?? 0) <= this.clock) return this.step(up);
    return null;
  }

  /** A stretch at `fps`, below TARGET_FPS: a rung down, or back up to where the steps began once they show a capped screen (see CAP_STEPS). */
  private slow(fps: number, spare: boolean): number | null {
    this.cap = 0;
    const probe = this.probe;
    if (spare && probe && fps < probe.fps * CAP_GAIN) {
      // only a stretch on a rung that draws fewer pixels than the probe began on is evidence: a GPU bound by its fill rate gains nothing from rungs that only thin rocks
      const drawn = (rung: number) => pictureRatio(this.screen, LADDER[rung], false);
      if (drawn(this.rung) < drawn(probe.from)) probe.steps++;
      // at the ladder's end one such stretch must do
      if (probe.steps >= CAP_STEPS || (probe.steps && this.rung === this.last)) {
        // the screen, not the picture, holds the frame rate: the rungs left were not too slow
        for (let rung = probe.from; rung < this.rung; rung++) this.barred.delete(rung);
        this.cap = probe.fps;
        this.probe = null;
        return this.step(probe.from);
      }
    } else this.probe = spare ? { from: this.rung, fps, steps: 0 } : null;
    if (this.rung === this.last) return null;
    const bar = this.barred.get(this.rung) ?? { until: 0, times: 0 };
    this.barred.set(this.rung, { until: this.clock + BACKOFF_SECONDS * pow(2, bar.times), times: bar.times + 1 });
    return this.step(this.rung + 1);
  }

  private step(rung: number): number {
    this.rung = rung;
    this.held = 0;
    this.reset();
    return rung;
  }
}

/** Where the picture is drawn: the menu (the title screen's pad) or a running round. */
export type Scene = 'menu' | 'round';

/**
 * A governor each for the menu and for a running round: the title screen's pad costs what a
 * fight does not and the other way round, so what one finds (its rung, the rungs it left for
 * slow, a capped screen) never decides the other's. Only the round's rung is named stable,
 * the device's start next time.
 */
export class Governors {
  private readonly governors: Record<Scene, Governor>;
  /** Called once the round's rung held STABLE_SECONDS (see Governor.stable). */
  stable: (rung: number) => void = () => {};

  constructor(
    rung: number,
    tuning?: { downSeconds: number; upSeconds: number },
    public scene: Scene = 'menu',
  ) {
    this.governors = { menu: new Governor(rung, undefined, tuning), round: new Governor(rung, undefined, tuning) };
    this.governors.round.stable = (held) => this.stable(held);
  }

  /** The screen's own pixels per CSS pixel (see Governor.screen). */
  set screen(ratio: number) {
    this.governors.menu.screen = this.governors.round.screen = ratio;
  }

  /** The round's rung, the device's as far as it is known. */
  get round() {
    return this.governors.round.rung;
  }

  /** One frame drawn in `scene`: the rung to switch to (the scene's own when it changed), or null to keep the current one. */
  sample(dt: number, busy: number, scene: Scene): number | null {
    if (scene === this.scene) return this.governors[scene].sample(dt, busy);
    this.scene = scene;
    const governor = this.governors[scene];
    governor.reset();
    return governor.rung;
  }

  /** Starts the current scene's watch anew (see Governor.reset). */
  reset() {
    this.governors[this.scene].reset();
  }
}

/**
 * What the benchmark (bench.ts) switches, one at a time, to see what each costs: the passes
 * after the scene (all of them, or one), the knobs of the ladder, the scene's parts, the DOM
 * and canvas overlays, the sound; the occasional effects (glitch, datamosh) it switches on.
 * Over a world, `ground` is its ground (with what lies on it) apart from the field's other
 * pieces, and `traces` the fine traces on it. `mirrors` is all that rung switches with it: the
 * ships in everything polished, the reflections in the camera's lens, the veil of ice grains.
 */
export const BENCH_FEATURES = ['post', 'bloom', 'lens', 'resolution', 'shadows', 'lacquer', 'mirrors', 'detail', 'field', 'ground', 'traces', 'belt', 'landmark', 'sky', 'dust', 'particles', 'ships', 'wrecks', 'guide', 'hud', 'radar', 'attitude', 'streaks', 'audio', 'showcase', 'glitch', 'datamosh'] as const;
export type BenchFeature = (typeof BENCH_FEATURES)[number];
/** The benchmark's features that are switched on to measure them; all others are switched off. */
export const BENCH_ON: readonly BenchFeature[] = ['glitch', 'datamosh'];
