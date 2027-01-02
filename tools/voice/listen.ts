/**
 * Listens to every spoken line as the game plays it: each clip of a language's sprite is cut out
 * and transcribed by whisper.cpp on this machine, and whatever came across as another word than the
 * script's is named ("Host" heard as "Horst"). A hint where to listen, never a verdict: Whisper
 * mishears names, and it hears no accent. What it heard of a clip is kept in the build cache, so a
 * run hears only what is new. The announcer, a machine's voice on purpose, is left out.
 *
 * usage: npm run voice:listen [-- <language> [speaker]] (after npm run voice)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolCache } from '../pinned.ts';
import { ffmpegBinary } from './ffmpeg.ts';
import { misheard } from './hearing.ts';

const MODEL = join(homedir(), '.cache/whisper-cpp/ggml-large-v3-turbo.bin');
/** Whisper hears at this rate (Hz). */
const RATE = 16000;
/** Silence round a clip (samples, 0.4 s): Whisper loses words at a file's very edge. */
const AROUND = RATE * 0.4;
/** Clips transcribed by one start of Whisper, and the threads it takes: the machine is shared. */
const BATCH = 40;
const THREADS = 4;

const [only, speaker] = process.argv.slice(2);
if (spawnSync('whisper-cli', ['--help']).error || !existsSync(MODEL)) {
  console.log('whisper-cli or its model is not on this machine: nobody listened');
  process.exit(0);
}
const voices = join(dirname(fileURLToPath(import.meta.url)), '../../public/assets/voice');
const cache = process.env.VOICE_CACHE ?? toolCache();
mkdirSync(join(cache, 'ffmpeg'), { recursive: true });
mkdirSync(join(cache, 'heard'), { recursive: true });
const ffmpeg = await ffmpegBinary(join(cache, 'ffmpeg'));

/** 16-bit mono samples as a WAV file, silence round them. */
function wav(pcm: Buffer): Buffer {
  const quiet = Buffer.alloc(AROUND * 2);
  const size = pcm.length + 2 * quiet.length;
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + size, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(size, 40);
  return Buffer.concat([head, quiet, pcm, quiet]);
}

for (const locale of only ? [only] : ['en', 'de', 'es', 'fr']) {
  const { clips } = JSON.parse(readFileSync(join(voices, `voice-${locale}.json`), 'utf8')) as { clips: Record<string, [number, number]> };
  const keys = Object.keys(clips).filter((key) => (speaker ? key.startsWith(`${speaker}:`) : !key.startsWith('mod:')));
  const kept = join(cache, 'heard', `${locale}.json`);
  const heard: Record<string, string> = existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : {};
  // a line spoken anew is hardly ever as long to the sample as it was
  const name = (key: string) => `${clips[key][1].toFixed(4)} ${key}`;
  const fresh = keys.filter((key) => heard[name(key)] === undefined);
  if (fresh.length) {
    const sound = spawnSync(ffmpeg, ['-v', 'error', '-i', join(voices, `voice-${locale}.mp3`), '-f', 's16le', '-ac', '1', '-ar', String(RATE), 'pipe:1'], { maxBuffer: 1 << 30 });
    if (sound.status !== 0) throw new Error(`ffmpeg failed: ${sound.stderr}`);
    const folder = mkdtempSync(join(tmpdir(), 'listen-'));
    for (let from = 0; from < fresh.length; from += BATCH) {
      const batch = fresh.slice(from, from + BATCH);
      const files = batch.map((key, i) => {
        const [at, length] = clips[key];
        const file = join(folder, `${from + i}`);
        writeFileSync(`${file}.wav`, wav(sound.stdout.subarray(Math.round(at * RATE) * 2, Math.round((at + length) * RATE) * 2)));
        return file;
      });
      const run = spawnSync('whisper-cli', ['-m', MODEL, '-l', locale, '-t', String(THREADS), '-mc', '0', '-np', '-nt', '-otxt', ...files.flatMap((file) => ['-f', `${file}.wav`, '-of', file])], { maxBuffer: 1 << 28 });
      if (run.status !== 0) throw new Error(`whisper-cli failed: ${run.stderr}`);
      batch.forEach((key, i) => (heard[name(key)] = readFileSync(`${files[i]}.txt`, 'utf8').replace(/\s+/g, ' ').trim()));
      writeFileSync(kept, JSON.stringify(heard, null, 1) + '\n');
      console.log(`${locale}: ${Math.min(from + BATCH, fresh.length)} of ${fresh.length} heard`);
    }
    rmSync(folder, { recursive: true });
  }
  let lines = 0;
  for (const key of keys) {
    const [who, line] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    const wrong = misheard(line, heard[name(key)]);
    if (!wrong.length) continue;
    lines++;
    console.log(`${locale} ${who}${fresh.includes(key) ? ' (new)' : ''}: ${wrong.map(({ said, heard: got }) => `"${said}" heard as "${got}"`).join(', ')} | ${line}`);
  }
  console.log(`${locale}: ${lines} of ${keys.length} lines came across with another word`);
}
