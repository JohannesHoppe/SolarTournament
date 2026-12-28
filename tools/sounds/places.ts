/**
 * Mixes the sound of each room the clone stands in in person (src/sound/places.ts) into a loop
 * without a seam, public/assets/sounds/places/<room>.mp3, from CC0 recordings of Freesound named
 * there by their number (npm run places -- <folder with <number>.mp3>). By hand, when a room's
 * recipe changes: the loops are kept in the repository.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOP_EDGE, LOOP_SECONDS, type Room } from '../../src/sound/places.ts';
import { toolCache, writeWhole } from '../pinned.ts';
import { ffmpegBinary } from '../voice/ffmpeg.ts';
import { loop, RATE } from './mix.ts';

/** A recording's part in a room: Freesound's number, its loudness (LUFS), where it begins (s), an ffmpeg filter. */
type Part = readonly [recording: number, loudness: number, from: number, filter?: string];
const RECIPES: Record<Room, readonly Part[]> = {
  // a slow night: a few quiet voices, a buzzing tube, a bass far behind the wall, a drip in the rock
  bar: [[152663, -31, 2, 'lowpass=f=3500'], [870504, -33, 10, 'lowpass=f=120'], [118340, -38, 2, 'highpass=f=90'], [343738, -40, 0, 'lowpass=f=300'], [162116, -42, 5]],
  // the ship's hum, a pot simmering at the back of it
  galley: [[343738, -31, 0, 'lowpass=f=600'], [218339, -47, 12, 'lowpass=f=1500'], [118340, -43, 2]],
  // the yard's workshop behind the wall, a transformer, the tube
  yard: [[337444, -27, 10, 'lowpass=f=4000,aecho=0.8:0.5:120|210:0.3|0.2'], [453445, -37, 1], [118340, -42, 3]],
  // the quartet's waltz from its first bar to its last in the wide rotunda, guests, glasses
  ball: [[543446, -23, 0, 'aecho=0.8:0.6:80|160:0.3|0.2'], [325558, -33, 20], [325195, -42, 8]],
  // the ventilation, one of the sleepers' breathing machines, a heart's monitor
  ward: [[670070, -34, 30], [703025, -32, 3], [137698, -40, 2, 'lowpass=f=2500']],
  // rock that drips, a sleeper breathing by machine, a transformer
  cellar: [[353159, -32, 20], [177958, -32, 6], [703025, -36, 2, 'lowpass=f=1800'], [453445, -39, 2]],
};
/** Every room is brought to this loudness (LUFS); how loud it plays is the game's (src/sound/places.ts). */
const LOUDNESS = -22;

/** Thunder (src/sound/thunder.ts): each a piece of a recording, from its first sound on: Freesound's number, from and how long (s), faded out at its end. */
const THUNDERS: Record<string, readonly [recording: number, from: number, seconds: number]> = {
  'near-1': [574412, 2.3, 12],
  'near-2': [178632, 1.9, 12],
  'near-3': [434359, 1.9, 15],
  'middle-1': [264826, 7.2, 13],
  'middle-2': [616992, 0.9, 17],
  'middle-3': [717907, 0.4, 13],
  'far-1': [574387, 1.2, 14],
  'far-2': [574391, 2.6, 8.5],
  'far-3': [574384, 2.8, 10],
  'far-4': [616980, 4, 14],
};
/** Every thunder's loudness (LUFS); how loud it is heard is the distance's. */
const THUNDER_LOUDNESS = -17;

const folder = process.argv[2];
// one part alone: the rooms, or the thunder
const part = process.argv[3];
if (!folder) throw new Error('npm run places -- <folder with the recordings, <number>.mp3 each> [rooms|thunder]');
const out = join(fileURLToPath(new URL('../..', import.meta.url)), 'public', 'assets', 'sounds', 'places');
const ffmpeg = await ffmpegBinary(join(process.env.VOICE_CACHE ?? toolCache(), 'ffmpeg'));
const run = (args: string[], input?: Uint8Array) => {
  const done = spawnSync(ffmpeg, ['-hide_banner', '-nostats', ...args], { input, maxBuffer: 1 << 30 });
  if (done.status !== 0) throw new Error('ffmpeg failed: ' + (done.stderr || done.error));
  return done;
};
const RAW = ['-f', 'f32le', '-ac', '2', '-ar', String(RATE)];
const loudness = (args: string[], input?: Uint8Array) => {
  const said = String(run([...args, '-af', 'ebur128', '-f', 'null', '-'], input).stderr);
  return Number([...said.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)![1]);
};

mkdirSync(out, { recursive: true });
for (const [room, parts] of part === 'thunder' ? [] : Object.entries(RECIPES)) {
  const seconds = LOOP_SECONDS[room as Room];
  const mix = new Float32Array(2 * Math.round(seconds * RATE));
  for (const [recording, level, from, filter] of parts) {
    const file = join(folder, `${recording}.mp3`);
    const gain = `volume=${(level - loudness(['-i', file])).toFixed(1)}dB`;
    const bytes = run(['-ss', String(from), '-i', file, '-af', filter ? `${filter},${gain}` : gain, ...RAW, 'pipe:1']).stdout;
    const part = loop(new Float32Array(new Uint8Array(bytes).buffer), mix.length / 2);
    for (let i = 0; i < mix.length; i++) mix[i] += part[i];
  }
  // the loop goes on past both its ends, so the encoder's own edges lie outside what is played
  const edge = 2 * Math.round(LOOP_EDGE * RATE);
  const whole = new Float32Array(mix.length + 2 * edge);
  whole.set(mix.subarray(mix.length - edge));
  whole.set(mix, edge);
  whole.set(mix.subarray(0, edge), edge + mix.length);
  const raw = new Uint8Array(whole.buffer);
  const gain = LOUDNESS - loudness([...RAW, '-i', 'pipe:0'], raw);
  const audio = run([...RAW, '-i', 'pipe:0', '-af', `volume=${gain.toFixed(1)}dB,alimiter=limit=0.89:level=disabled`, '-map_metadata', '-1', '-b:a', '96k', '-f', 'mp3', 'pipe:1'], raw).stdout;
  writeWhole(join(out, `${room}.mp3`), audio);
  console.log(`${room}: ${seconds} s, ${Math.round(audio.length / 1024)} KB`);
}

const thunders = join(out, '..', 'thunder');
mkdirSync(thunders, { recursive: true });
for (const [name, [recording, from, seconds]] of part === 'rooms' ? [] : Object.entries(THUNDERS)) {
  const piece = ['-ss', String(from), '-t', String(seconds), '-i', join(folder, `${recording}.mp3`)];
  const gain = THUNDER_LOUDNESS - loudness(piece);
  const { stdout } = run([...piece, '-af', `volume=${gain.toFixed(1)}dB,alimiter=limit=0.95:level=disabled,afade=t=in:d=0.01,afade=t=out:st=${seconds * 0.6}:d=${seconds * 0.4}`, '-ac', '1', '-ar', '44100', '-b:a', '80k', '-map_metadata', '-1', '-f', 'mp3', 'pipe:1']);
  writeWhole(join(thunders, `${name}.mp3`), stdout);
}
