/**
 * Packs a speaker's recorded takes of a language into their store (see takes.ts): one FLAC of all of
 * them with a short silence between and its index, written into the build cache, where the next
 * `npm run voice` on this machine takes them from, and into the folder `store/` beside the takes, to
 * upload to the release. The folder holds `log.jsonl`, a row per take with the line as it is
 * spoken (`text`) and its file (`<key>.wav`, 16 bit, mono); of two takes of a line the later one
 * counts. A line the game says that has no take is named.
 *
 * usage: node tools/voice/pack.ts <speaker> <language> <folder>
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { allLines } from '../../src/music/lines.ts';
import { sha256, toolCache, writeWhole } from '../pinned.ts';
import { keepStore, pruneStores } from './clonestore.ts';
import { ffmpegBinary } from './ffmpeg.ts';
import { audioName, SPEAKERS, speakerLines, type Cloned, type Speaker } from './nicole.ts';
import { isRecorded, takeKey, takesName } from './takes.ts';

/** The silence between two takes (s). */
const GAP = 0.25;
/** The size of a WAV file's header, where the samples begin (bytes). */
const HEADER = 44;

const [who, locale, folder] = process.argv.slice(2) as [Speaker, 'en' | Cloned, string];
if (!folder || !SPEAKERS[who] || !isRecorded(who, locale)) throw new Error('usage: pack.ts <speaker> <language> <folder> (who and which languages: see TAKES in takes.ts)');
const rows = readFileSync(join(folder, 'log.jsonl'), 'utf8').trim().split('\n').map((row) => JSON.parse(row) as { key: string; text: string });
const files = new Map(rows.map(({ key, text }) => [text, join(folder, `${key}.wav`)]));

const parts: Buffer[] = [];
const clips: Record<string, [number, number]> = {};
let sampleRate = 0;
let position = 0;
const lines = locale === 'en' ? [...new Set(allLines(SPEAKERS[who].language))] : speakerLines(who, locale);
for (const line of lines) {
  const file = files.get(line);
  if (!file) {
    console.warn(`no take of: ${line}`);
    continue;
  }
  const wav = readFileSync(file);
  sampleRate ||= wav.readUInt32LE(24);
  if (wav.readUInt16LE(22) !== 1 || wav.readUInt16LE(34) !== 16 || wav.readUInt32LE(24) !== sampleRate) throw new Error(`${file}: not 16 bit, mono, at ${sampleRate} Hz`);
  const pcm = wav.subarray(HEADER);
  clips[takeKey(line)] = [position, pcm.length >> 1];
  const gap = Math.round(GAP * sampleRate);
  parts.push(pcm, Buffer.alloc(gap * 2));
  position += (pcm.length >> 1) + gap;
}

const cache = process.env.VOICE_CACHE ?? toolCache();
mkdirSync(join(cache, 'ffmpeg'), { recursive: true });
const packed = spawnSync(await ffmpegBinary(join(cache, 'ffmpeg')), ['-v', 'error', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1', '-i', 'pipe:0', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'flac', 'pipe:1'], { input: Buffer.concat(parts), maxBuffer: 1 << 30 });
if (packed.status !== 0) throw new Error('ffmpeg failed: ' + packed.stderr);
const store = takesName(who, locale);
const audio = sha256(packed.stdout);
const index = JSON.stringify({ sampleRate, audio, clips }) + '\n';

const upload = join(folder, 'store');
mkdirSync(upload, { recursive: true });
writeFileSync(join(upload, audioName(store, audio)), packed.stdout);
writeFileSync(join(upload, `${store}.json`), index);
const clones = join(cache, 'clones');
mkdirSync(clones, { recursive: true });
keepStore(clones, store, audio, packed.stdout);
pruneStores(clones, store, audio);
writeWhole(join(clones, `${store}.json`), Buffer.from(index));
console.log(`${store}: ${Object.keys(clips).length} of ${lines.length} lines, ${(position / sampleRate).toFixed(0)} s, ${(packed.stdout.length / 1e6).toFixed(1)} MB`);
