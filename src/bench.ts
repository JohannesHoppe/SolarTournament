import type * as THREE from 'three';
import { Vector3 } from 'three';
import type { SceneName } from './campaign/scenes';
import type { Game } from './game/game';
import type { RoundMode } from './game/race';
import { t } from './i18n/i18n';
import { BENCH_FEATURES, BENCH_ON, LADDER, tierOf, TIER_NAMES, type BenchFeature, type Tier } from './view/quality';
import { FIELD_RADIUS } from './world/asteroids';
import { ARENAS, FIGHT_WORLDS, PLACES, RACE_WORLDS, type ArenaId } from './world/arenas';
import { cos, sin } from './detmath';

/**
 * The benchmark (`?bench`, `?bench=<seconds per measurement>`, `&only=<sections>`): it plays a fixed scene (a solo
 * round of the default rivals, the Host's clone watching, the camera on a fixed circle around
 * the field) and measures the frame time with everything on, then with each feature switched off
 * on its own (the occasional effects, glitch and datamosh, switched on), every rung of the
 * quality ladder, every arena with and without its landmark, the modes with their scenery, and the
 * worlds flown over (the race worlds' tracks, the worlds fought over) low over their ground, the campaign's places
 * the same way (their scenery with a round's ships in it, without the hulls and people a job sets out), the rooms the clone stands in in person, and
 * over each world what its parts cost (WORLD_PARTS). Between two features it measures everything on again, and a feature's cost is the difference
 * to the mean of the two around it, so a fight that grows or calms down does not count as a
 * cost. The table shows on screen at the end (a phone runs it too), in the console, and as JSON
 * on `window.benchResult` and to copy or download. Everything but the ladder is drawn at the top rung,
 * or at the one `&rung=<n>` names: a phone's worlds are measured at the rungs a phone plays them on.
 *
 * The frame time is the time between two frames the browser shows: it includes waiting for the
 * GPU, but never drops below the screen's refresh (16.7 ms at 60 Hz), so on a fast device the
 * script's own work and the GPU time (where the browser can time the GPU) say more.
 */

/** One measurement: its frame time and what the frame did. */
export interface Measurement {
  section: string;
  label: string;
  /** The median time between frames (ms), so a single stall (a garbage collection, a busy machine) does not count, and the frame rate it makes. */
  frameMs: number;
  fps: number;
  /** The frame's own work (ms): script, simulation, submitting the draw calls. */
  scriptMs: number;
  /** The GPU's time per frame (ms) where the browser can time it, else null. */
  gpuMs: number | null;
  calls: number;
  triangles: number;
  /** A feature's cost: the frame time it adds (ms) and as a share of the frame with everything on (%). */
  costMs?: number;
  costShare?: number;
}

export interface BenchResult {
  device: { renderer: string; pixelRatio: number; viewport: [number, number]; cores: number; memory: number; touch: boolean; guessed: string; gpuTimer: boolean; userAgent: string };
  seconds: number;
  /** The quality ladder's rung everything but the ladder's own section was drawn at. */
  rung: number;
  measurements: Measurement[];
}

/** The benchmark's sections; `&only=quality,arenas` runs only those. */
export const BENCH_SECTIONS = ['menu', 'features', 'quality', 'arenas', 'modes', 'worlds', 'places', 'rooms', 'parts'] as const;
export type BenchSection = (typeof BENCH_SECTIONS)[number];

/**
 * What a world's picture is made of, switched one at a time over each world (section `parts`):
 * the resolution and the shadows say whether its pixels or its geometry cost, the field, its
 * ground and the fine traces on it, the landmarks beyond (the moon's land and the planet over
 * it), the sky, and the passes after the scene. The field's pieces besides the ground cost what
 * `field` costs less `ground`.
 */
const WORLD_PARTS: readonly BenchFeature[] = ['resolution', 'shadows', 'lacquer', 'mirrors', 'field', 'ground', 'traces', 'landmark', 'sky', 'bloom', 'post'];
/** The features that only a world has; the belt's deathmatch, where the features are measured, has none of them. */
const WORLD_ONLY: readonly BenchFeature[] = ['ground', 'traces'];

/** The rooms the clone stands in in person (section `rooms`), each over the place it lies in; the galley's visitors change little of what it costs. */
const ROOMS: readonly (readonly [SceneName, ArenaId])[] = [['office', 'boneyard'], ['galley', 'rheasilvia'], ['gullet', 'occator'], ['ballroom', 'ballroom'], ['couch', 'ballroom']];

/** Seconds of warm-up before each measurement: a switched feature compiles its shaders, buffers are made anew. */
const WARMUP = 1;
/** A scene is measured in for at most this long (s), well within its round of 300 s: after the round's end neither the simulation nor the HUD runs. */
const SCENE_SECONDS = 220;
/** Seconds the title screen runs before its first measurement. */
const SETTLE = 3;
/**
 * Seconds a bench round runs before its first measurement: the clones are printed, the bots find
 * each other, and the frame's GPU time comes down to where it stays, which in the test browser
 * takes some ten seconds after an arena is loaded (Jupiter's, the Belt's, the derelict's); a
 * measurement before reads far dearer than the same scene afterwards. Why it takes so long is not
 * measured.
 */
const SCENE_SETTLE = 12;
/** The camera's circle around the field's middle (units) and how high above its plane. */
const PATH_RADIUS = FIELD_RADIUS * 0.7;
const PATH_HEIGHT = FIELD_RADIUS * 0.12;
/**
 * The camera's ride over a world: at a racer's speed (3,000 units/s, 150 m/s) along the race's
 * racing line, RIDE_ABOVE over it, or over a world fought over on a circle of half its edge's
 * radius, RIDE_HEIGHT over the ground, looking RIDE_LOOK ahead along the way, there RIDE_AIM over
 * the ground or the line, as a chase camera looks a little down past its ship. A fixed path, not a
 * bot's flight, so that every run sees the same ground (a bot's flight scattered a world's
 * triangles by a fifth from run to run).
 */
const RIDE_SPEED = 3000;
const RIDE_ABOVE = 200;
const RIDE_HEIGHT = 600;
const RIDE_LOOK = 8000;
const RIDE_AIM = -200;
/** Where a point is measured down to the ground from (units over the field's plane, 2 km): above every world's ground. */
const RIDE_PROBE = 40000;

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

/** Times the GPU frame by frame where the browser offers it (EXT_disjoint_timer_query_webgl2). */
class GpuTimer {
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private active: WebGLQuery | null = null;
  private readonly waiting: WebGLQuery[] = [];
  readonly times: number[] = [];

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  get available() {
    return !!this.ext;
  }

  /** Called once a frame, after the game drew it: closes the frame's query and opens the next one's. */
  tick() {
    const { gl, ext } = this;
    if (!ext) return;
    if (this.active) {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      this.waiting.push(this.active);
    }
    this.active = gl.createQuery();
    if (this.active) gl.beginQuery(ext.TIME_ELAPSED_EXT, this.active);
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (this.waiting.length && gl.getQueryParameter(this.waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = this.waiting.shift()!;
      if (!disjoint) this.times.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
    }
  }
}

/** Runs the benchmark on the game, with an overlay that shows its progress and, at the end, its table. */
export async function runBench(game: Game, seconds: number, only: BenchSection[] = [], atRung = 0): Promise<BenchResult> {
  const home = Math.max(0, Math.min(LADDER.length - 1, Math.floor(atRung) || 0));
  const runs = (section: BenchSection) => !only.length || only.includes(section);
  const panel = Object.assign(document.createElement('div'), { className: 'bench' });
  const status = Object.assign(document.createElement('p'), { className: 'bench-status' });
  panel.append(Object.assign(document.createElement('h2'), { textContent: t('Benchmark') }), status);
  document.body.append(panel);
  const gpu = new GpuTimer(game.renderer);
  const graphics = game.graphics;
  graphics.hold = true;
  const result: BenchResult = {
    device: {
      renderer: graphics.renderer,
      pixelRatio: window.devicePixelRatio,
      viewport: [window.innerWidth, window.innerHeight],
      cores: navigator.hardwareConcurrency ?? 0,
      memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0,
      touch: window.matchMedia('(pointer: coarse)').matches,
      guessed: graphics.guessed,
      gpuTimer: gpu.available,
      userAgent: navigator.userAgent,
    },
    seconds,
    rung: home,
    measurements: [],
  };

  // the camera flies the same arc in every measurement: the same rocks, the same sky
  let pathStart = 0;
  const fly = (camera: THREE.PerspectiveCamera) => {
    const angle = ((performance.now() - pathStart) / 1000 / (seconds + WARMUP)) * Math.PI * 0.5;
    camera.position.set(cos(angle) * PATH_RADIUS, PATH_HEIGHT, sin(angle) * PATH_RADIUS);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  };

  // over a world the camera rides the same way in every run: along the racing line, or round the middle
  const eye = new Vector3();
  const ahead = new Vector3();
  const down = new Vector3(0, -1, 0);
  // straight down onto whatever lies under the point, the ground or what stands on it
  const lift = (point: Vector3, over: number) => {
    point.y = RIDE_PROBE;
    const hit = game.field.raycast(point, down, RIDE_PROBE * 4);
    point.y = (hit ? RIDE_PROBE - hit.distance : 0) + over;
  };
  const ride = (camera: THREE.PerspectiveCamera) => {
    const travelled = ((performance.now() - pathStart) / 1000) * RIDE_SPEED;
    const { line, bounds } = game.benchRide();
    if (line) {
      line.point(travelled % line.length, eye).y += RIDE_ABOVE;
      line.point((travelled + RIDE_LOOK) % line.length, ahead).y += RIDE_AIM;
    } else {
      const radius = Math.min(bounds?.radius ?? FIELD_RADIUS, FIELD_RADIUS) / 2;
      const angle = travelled / radius;
      lift(eye.set(cos(angle) * radius, 0, sin(angle) * radius), RIDE_HEIGHT);
      const aim = angle + RIDE_LOOK / radius;
      lift(ahead.set(cos(aim) * radius, 0, sin(aim) * radius), RIDE_HEIGHT + RIDE_AIM);
    }
    camera.position.copy(eye);
    camera.lookAt(ahead);
    camera.updateMatrixWorld();
  };

  const counts: Record<BenchSection, number> = { menu: 3, features: (BENCH_FEATURES.length - 3 - WORLD_ONLY.length) * 2, quality: LADDER.length, arenas: ARENAS.length * 3 + 2, modes: 3 + 2, worlds: RACE_WORLDS.length + FIGHT_WORLDS.length, places: PLACES.length, rooms: ROOMS.length, parts: (RACE_WORLDS.length + FIGHT_WORLDS.length) * (1 + WORLD_PARTS.length * 2) };
  // the round of the features and the ladder starts with one measurement of everything on
  const total = BENCH_SECTIONS.filter(runs).reduce((sum, section) => sum + counts[section], runs('features') || runs('quality') ? 1 : 0);
  let done = 0;
  const measure = async (section: string, label: string): Promise<Measurement> => {
    status.textContent = t('Measuring {what} ({n} of {total})', { what: `${section}: ${label}`, n: ++done, total });
    pathStart = performance.now();
    for (let waited = 0; waited < WARMUP; ) {
      const before = performance.now();
      await nextFrame();
      gpu.tick();
      waited += (performance.now() - before) / 1000;
    }
    gpu.times.length = 0;
    let frames = 0;
    let script = 0;
    let calls = 0;
    let triangles = 0;
    const start = performance.now();
    let last = start;
    const intervals: number[] = [];
    while (last - start < seconds * 1000) {
      const now = await nextFrame();
      intervals.push(now - last);
      last = now;
      gpu.tick();
      frames++;
      script += game.lastFrameMs;
      calls += game.renderer.info.render.calls;
      triangles += game.renderer.info.render.triangles;
    }
    const frameMs = intervals.sort((a, b) => a - b)[Math.floor(intervals.length / 2)];
    const measurement: Measurement = {
      section,
      label,
      frameMs,
      fps: 1000 / frameMs,
      scriptMs: script / frames,
      gpuMs: gpu.times.length ? gpu.times.reduce((a, b) => a + b, 0) / gpu.times.length : null,
      calls: Math.round(calls / frames),
      triangles: Math.round(triangles / frames),
    };
    result.measurements.push(measurement);
    return measurement;
  };
  const wait = async (s: number) => {
    const until = performance.now() + s * 1000;
    while (performance.now() < until) await nextFrame();
  };
  /**
   * A feature's cost against the mean of `bases`: what it adds per frame. Measured in GPU time
   * where every measurement compared has it, since the frame time snaps to the screen's
   * refresh; in frame time otherwise, and always for the title screen's pad, which draws in a
   * context of its own that the GPU timer does not see.
   */
  const cost = (m: Measurement, bases: Measurement[], on: boolean, byFrame = false) => {
    const all = [m, ...bases];
    const times = !byFrame && all.every((x) => x.gpuMs !== null) ? all.map((x) => x.gpuMs!) : all.map((x) => x.frameMs);
    const base = times.slice(1).reduce((sum, x) => sum + x, 0) / bases.length;
    m.costMs = on ? times[0] - base : base - times[0];
    m.costShare = (m.costMs / base) * 100;
  };
  /** Measures `feature` switched, against the mean of everything on before and after. */
  const compare = async (section: string, feature: BenchFeature, before: Measurement) => {
    const on = BENCH_ON.includes(feature);
    game.setBench(feature, true);
    const switched = await measure(section, on ? `+ ${feature}` : `− ${feature}`);
    game.setBench(feature, false);
    const after = await measure(section, t('everything on'));
    cost(switched, [before, after], on, feature === 'showcase');
    return after;
  };

  graphics.rung = home;
  graphics.apply(true, true);
  // the title screen, with and without the pad
  if (runs('menu')) {
    game.benchMenu();
    await wait(SETTLE);
    const menu = await measure(t('menu'), t('everything on'));
    await compare(t('menu'), 'showcase', menu);
  }

  // the features, one by one, in the belt's deathmatch, and the ladder, rung by rung
  if (runs('features') || runs('quality')) {
    // a round ends: before it does, the scene starts anew, with a new base to compare with
    let began = performance.now();
    const fresh = async () => {
      if (performance.now() - began < SCENE_SECONDS * 1000) return false;
      await scene('belt', 'deathmatch');
      began = performance.now();
      return true;
    };
    await scene('belt', 'deathmatch');
    let base = await measure(t('features'), t('everything on'));
    if (runs('features')) {
      for (const feature of BENCH_FEATURES) {
        if (feature === 'showcase' || feature === 'guide' || feature === 'lens' || WORLD_ONLY.includes(feature)) continue;
        if (await fresh()) base = await measure(t('features'), t('everything on'));
        base = await compare(t('features'), feature, base);
      }
    }
    if (runs('quality')) {
      for (let rung = 0; rung < LADDER.length; rung++) {
        if (await fresh()) {
          graphics.rung = home;
          graphics.apply(true, true);
          base = await measure(t('quality'), t('everything on'));
        }
        graphics.rung = rung;
        graphics.apply(true, true);
        const m = await measure(t('quality'), `${rung} (${t(TIER_NAMES[tierOf(rung)])})`);
        cost(m, [base], false);
      }
      graphics.rung = home;
      graphics.apply(true, true);
    }
  }

  // every arena, and what its landmark costs; the black hole's lens too
  if (runs('arenas')) {
    for (const arena of ARENAS) {
      await scene(arena.id, 'deathmatch');
      const all = await measure(t('arenas'), arena.id);
      const after = await compare(t('arenas'), 'landmark', all);
      if (arena.id === 'hole') await compare(t('arenas'), 'lens', after);
    }
  }

  // the modes with their scenery: gates and the racing line, the bases, the battleship
  if (runs('modes')) {
    for (const mode of ['race', 'flag', 'fleet'] as RoundMode[]) {
      await scene('belt', mode);
      const all = await measure(t('modes'), mode);
      if (mode === 'race') await compare(t('modes'), 'guide', all);
    }
  }

  // the worlds flown low over their ground, the race worlds' tracks and the worlds fought over: the
  // camera rides low as the Host's chase camera does (see ride), since a circle around the middle
  // would see neither the track nor the ground a Host flies over
  const worlds: [ArenaId, RoundMode][] = [...RACE_WORLDS.map((world): [ArenaId, RoundMode] => [world.id, 'race']), ...FIGHT_WORLDS.map((world): [ArenaId, RoundMode] => [world.id, 'deathmatch'])];
  if (runs('worlds')) {
    for (const [arena, mode] of worlds) {
      await scene(arena, mode, ride);
      await measure(t('worlds'), arena);
    }
  }

  // the campaign's places, never a tournament's, flown the same way with the same ships
  if (runs('places')) {
    for (const place of PLACES) {
      await scene(place.id, 'deathmatch', ride);
      await measure(t('places'), place.id);
    }
  }

  // the rooms in person, looked at as the clone first does
  if (runs('rooms')) {
    for (const [room, place] of ROOMS) {
      await scene(place, 'deathmatch', null, room);
      await measure(t('rooms'), room);
    }
  }

  // what each world's parts cost, on the same ride
  if (runs('parts')) {
    for (const [arena, mode] of worlds) {
      await scene(arena, mode, ride);
      let base = await measure(arena, t('everything on'));
      for (const part of WORLD_PARTS) base = await compare(arena, part, base);
    }
  }

  async function scene(arena: ArenaId, mode: RoundMode, camera: typeof fly | null = fly, room: SceneName | null = null) {
    game.benchRound(arena, mode, room);
    if (game.venue.id !== arena) throw new Error(`the benchmark's round started in ${game.venue.id}, not in ${arena}`);
    pathStart = performance.now();
    game.benchCamera = camera;
    await wait(SCENE_SETTLE);
  }

  game.benchCamera = null;
  graphics.release();
  game.benchMenu();
  status.textContent = t('Done: {n} measurements of {seconds} s each.', { n: result.measurements.length, seconds });
  report(panel, result);
  Object.assign(window, { benchResult: result });
  console.table(result.measurements);
  return result;
}

/** The table on screen, and the JSON to copy or download. */
function report(panel: HTMLElement, result: BenchResult) {
  const device = Object.assign(document.createElement('p'), {
    className: 'bench-device',
    textContent: `${result.device.renderer} · ${result.device.viewport.join('×')} @ ${result.device.pixelRatio} · ${result.device.cores} ${t('cores')} · ${t('guessed tier: {tier}', { tier: t(TIER_NAMES[result.device.guessed as Tier]) })} · ${result.device.gpuTimer ? t('GPU timer') : t('no GPU timer')}`,
  });
  const table = document.createElement('table');
  const heads = [t('Section'), t('What'), t('ms per frame'), t('fps'), t('cost (ms)'), t('cost (%)'), t('script (ms)'), t('GPU (ms)'), t('draw calls'), t('triangles')];
  const row = (cells: string[], tag: 'th' | 'td') => {
    const tr = document.createElement('tr');
    tr.append(...cells.map((text) => Object.assign(document.createElement(tag), { textContent: text })));
    return tr;
  };
  const fixed = (value: number | null | undefined, digits = 1) => (value === null || value === undefined ? '' : value.toFixed(digits));
  table.append(row(heads, 'th'), ...result.measurements.map((m) => row([m.section, m.label, fixed(m.frameMs), fixed(m.fps, 0), fixed(m.costMs), fixed(m.costShare, 0), fixed(m.scriptMs), fixed(m.gpuMs), String(m.calls), String(m.triangles)], 'td')));
  const json = JSON.stringify(result, null, 1);
  const copy = Object.assign(document.createElement('button'), { type: 'button', textContent: t('Copy JSON') });
  copy.addEventListener('click', () => void navigator.clipboard?.writeText(json));
  const download = Object.assign(document.createElement('a'), { textContent: t('Download JSON'), download: 'solartournament-bench.json', href: URL.createObjectURL(new Blob([json], { type: 'application/json' })) });
  const close = Object.assign(document.createElement('button'), { type: 'button', textContent: t('Close') });
  close.addEventListener('click', () => panel.remove());
  const actions = Object.assign(document.createElement('p'), { className: 'bench-actions' });
  actions.append(copy, download, close);
  panel.append(device, Object.assign(document.createElement('div'), { className: 'bench-table' }), actions);
  panel.querySelector('.bench-table')!.append(table);
}

/**
 * The frame meter (`?fps`, and while the benchmark runs): frame rate, the frame's own work and
 * the rung of the quality ladder the picture is on, so the governor can be watched at work.
 */
export function showMeter(game: Game) {
  const meter = Object.assign(document.createElement('p'), { className: 'bench-meter' });
  document.body.append(meter);
  const graphics = game.graphics;
  setInterval(() => {
    meter.textContent = t('{fps} fps · {ms} ms · step {rung} of {rungs} ({tier})', {
      fps: graphics.fps.toFixed(0),
      ms: graphics.busy.toFixed(1),
      rung: graphics.rung,
      rungs: LADDER.length - 1,
      tier: t(TIER_NAMES[tierOf(graphics.rung)]),
    });
  }, 500);
}
