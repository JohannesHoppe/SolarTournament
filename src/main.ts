import { loadAssets } from './assets';
import { Sound } from './sound/audio';
import { loadEpic } from './sound/epic';
import { Game } from './game/game';
import { bakeErodedBodies } from './world/erodedbake';
import { initLocale, t, translatePage } from './i18n/i18n';
import type { BenchSection } from './bench';

async function start() {
  initLocale();
  translatePage();
  const loading = document.getElementById('loading')!;
  if (!document.createElement('canvas').getContext('webgl2')) {
    loading.hidden = true;
    document.getElementById('no-webgl')!.hidden = false;
    return;
  }

  const sound = new Sound();
  const assets = await loadAssets(sound.context, async (share) => {
    loading.style.setProperty('--reach', String(share));
    // the page gets a turn to show it and to answer
    await new Promise((next) => setTimeout(next));
  });
  sound.setBuffers(assets.sounds);
  void sound.loadBlows();
  // the page never waits for the big moments' sounds
  void loadEpic(sound.context).then((epic) => (sound.epic = epic));

  const game = new Game(document.getElementById('game')!, assets, sound);
  // the loading screen stays until the game stands, so a failure still has a place to show
  loading.hidden = true;
  // what the worlds need longest for is reckoned in the background while the Host is in the menu
  void bakeErodedBodies();
  if (import.meta.env.DEV) Object.assign(window, { game });
  // the benchmark and the frame meter, loaded only when the address asks for them (see bench.ts)
  const params = new URLSearchParams(location.search);
  if (params.has('bench') || params.has('fps')) {
    const bench = await import('./bench');
    bench.showMeter(game);
    const only = (params.get('only') ?? '').split(',').filter((section): section is BenchSection => (bench.BENCH_SECTIONS as readonly string[]).includes(section));
    if (params.has('bench')) void bench.runBench(game, Number(params.get('bench')) || BENCH_SECONDS, only, Number(params.get('rung')));
  }
}

/** Seconds per measurement of the benchmark, unless `?bench=<seconds>` says otherwise. */
const BENCH_SECONDS = 3;

start().catch((error) => {
  const loading = document.getElementById('loading')!;
  loading.hidden = false;
  loading.textContent = t('Failed to load: {error}', { error: String(error) });
  console.error(error);
});
