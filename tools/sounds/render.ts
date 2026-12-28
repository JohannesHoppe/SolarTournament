/**
 * Mixes the big moments (cues.ts) from the recorded sounds and writes them as one MP3 with an
 * index of where each lies into public/assets/sounds/epic/ (npm run sounds, before every dev
 * server and build). Without the sounds (see source.ts) it writes nothing, and the game is silent
 * in those places. A render whose inputs did not change is kept.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256, toolCache, writeWhole } from '../pinned.ts';
import { ffmpegBinary, ffmpegHash } from '../voice/ffmpeg.ts';
import { CUES, type Cue } from './cues.ts';
import { mixCue, RATE } from './mix.ts';
import { openSounds } from './source.ts';

/** Silence between two cues in the file (s), longer than what the encoder smears over an edge. */
const GAP = 0.3;
const BITRATE = '160k';
/** The mixes' level before the master: room for all layers of a hit at once. */
const HEADROOM = 0.35;
const MASTER = 'volume=9.1dB,acompressor=threshold=-14dB:ratio=2:attack=12:release=180,alimiter=limit=0.89:attack=3:release=120:level=disabled';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'public', 'assets', 'sounds', 'epic');
const audioFile = join(out, 'epic.mp3');
const indexFile = join(out, 'epic.json');

/**
 * The recordings, or null. A key that does not work stops a build everywhere but on Cloudflare,
 * whose build comes after the workflow CI mixed them with the same key: what fails there is
 * Cloudflare's own way to them, and a site without these sounds is better than no new site.
 */
function recordings() {
  try {
    return openSounds(root);
  } catch (error) {
    if (!process.env.CF_PAGES) throw error;
    console.warn(String(error));
    return null;
  }
}

const source = recordings();
if (!source) {
  // what an earlier render left would be a file nobody can account for
  rmSync(out, { recursive: true, force: true });
  console.log('The recorded sounds are not here (see tools/sounds/README.md): the game goes without them');
  process.exit(0);
}

try {
  const files = readdirSync(source.folder).filter((file) => file.endsWith('.flac')).sort();
  const hash = createHash('sha256');
  for (const file of ['render.ts', 'mix.ts', 'cues.ts']) hash.update(readFileSync(new URL(file, import.meta.url)));
  for (const file of files) hash.update(file).update(readFileSync(join(source.folder, file)));
  const inputs = hash.update(ffmpegHash() ?? 'no ffmpeg').digest('hex').slice(0, 12);
  if (existsSync(audioFile) && existsSync(indexFile) && JSON.parse(readFileSync(indexFile, 'utf8')).inputs === inputs) {
    console.log('The big moments\' sounds are up to date');
  } else {
    await render(source.folder, files, inputs);
  }
} finally {
  source.close();
}

async function render(folder: string, files: readonly string[], inputs: string) {
  const ffmpeg = await ffmpegBinary(join(process.env.VOICE_CACHE ?? toolCache(), 'ffmpeg'));
  const run = (args: string[], input?: Uint8Array) => {
    const done = spawnSync(ffmpeg, ['-v', 'error', ...args], { input, maxBuffer: 1 << 30 });
    if (done.status !== 0) throw new Error('ffmpeg failed: ' + (done.stderr || done.error));
    return done.stdout;
  };
  const recorded = new Map<string, Float32Array>();
  const sound = (name: string): Float32Array => {
    const known = recorded.get(name);
    if (known) return known;
    const found = files.filter((file) => file.includes(name));
    if (found.length !== 1) throw new Error(`"${name}" names ${found.length} sounds`);
    const bytes = run(['-i', join(folder, found[0]), '-f', 'f32le', '-ac', '2', '-ar', String(RATE), 'pipe:1']);
    const samples = new Float32Array(new Uint8Array(bytes).buffer);
    recorded.set(name, samples);
    return samples;
  };
  const gap = 2 * Math.round(GAP * RATE);
  const mixes = Object.entries<Cue>(CUES).map(([name, cue]) => ({ name, mix: mixCue(cue, sound) }));
  const whole = new Float32Array(mixes.reduce((sum, { mix }) => sum + mix.length + gap, gap));
  const cues: Record<string, [start: number, length: number]> = {};
  let at = gap;
  for (const { name, mix } of mixes) {
    for (let i = 0; i < mix.length; i++) whole[at + i] = mix[i] * HEADROOM;
    cues[name] = [at / 2 / RATE, mix.length / 2 / RATE];
    at += mix.length + gap;
  }
  const audio = run(['-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', 'pipe:0', '-af', MASTER, '-map_metadata', '-1', '-b:a', BITRATE, '-f', 'mp3', 'pipe:1'], new Uint8Array(whole.buffer));
  mkdirSync(out, { recursive: true });
  writeWhole(audioFile, audio);
  writeWhole(indexFile, Buffer.from(JSON.stringify({ inputs, version: sha256(audio).slice(0, 12), cues }, null, 1) + '\n'));
  console.log(`The big moments' sounds: ${mixes.length} mixes, ${(whole.length / 2 / RATE).toFixed(1)} s, ${Math.round(audio.length / 1024)} KB`);
}
