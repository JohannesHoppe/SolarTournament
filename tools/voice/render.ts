/**
 * Renders the voices into MP3 sprites plus manifests; no speech engine ships with the game.
 * The radio sprite holds the radio's voices from espeak-ng (WebAssembly build, GPL-3.0): every
 * word and every sentence of the regime's lines in src/music/lines.ts, in English and German,
 * because the game speaks sentences whole and places single words on the beat. Each language of
 * the game (see src/i18n) has a sprite of its own with the announcer (espeak-ng in that language)
 * and the voices of Kokoro (neural, Apache-2.0): Nicole, the flight computer, and the campaign's
 * people (see SPEAKERS in nicole.ts). Kokoro speaks English by itself; in the other languages
 * they speak as their clones, made with Chatterbox and kept in a release of the repository (see
 * README.md in this folder), and a line not cloned yet in the phonemes espeak-ng spells it in.
 * The game loads the radio sprite and the sprite of the Host's language.
 *
 * The sprites are not kept in the repository: `npm run build` and `npm run dev` render them into
 * public/assets/voice/ (with a pinned ffmpeg, see ffmpeg.ts), and only when the lines,
 * their translations, the clones, this tool or the speech engines have changed since the
 * last time. Sprites, Kokoro model and clones are kept in a build cache (see cacheRoot), so a
 * fresh checkout copies sprites rendered before instead of rendering them; and so is every clip
 * (see clipcache.ts), so a render after a few lines changed makes only their clips and puts the
 * sprites together from the clips it kept.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { allLines, clipKey, phraseKey, phrases, words, type Language } from '../../src/music/lines.ts';
import { ffmpegBinary, ffmpegHash } from './ffmpeg.ts';
import { sha256, toolCache, writeWhole } from '../pinned.ts';
import { cachedStore, keepStore, pruneStores } from './clonestore.ts';
import { ClipCache } from './clipcache.ts';
import { concat, makeClip, SAMPLE_RATE, type Engines, type Espeak, type EspeakModule, type Kokoro, type Recipe } from './clips.ts';
import { fetchPrebuilt } from './prebuilt.ts';
import { tempoOf } from '../../src/sound/castvoices.ts';
import { audioName, CATALOGS, CLONED, cloneKey, COMPUTER_VOICE, fetchRelease, RELEASE, releaseUrl, SPEAKER_NAMES, SPEAKERS, speakerLines, storeName, type Speaker } from './nicole.ts';
import { isRecorded, takeKey, TAKES_TAG, takesName } from './takes.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(root, 'public/assets/voice');
/** Renders the build cache keeps, the newest first; the clip cache keeps the clips these last renders used. */
const CACHED_RENDERS = 3;
/** Silence between two words in a sprite, so decoder padding never cuts into a word (s). */
const GAP = 0.25;
/** The sprites: the radio's, and one for each language of the game. */
const SPRITES = ['radio', 'en', 'de', 'es', 'fr'] as const;
type Locale = Exclude<(typeof SPRITES)[number], 'radio'>;
/** The regime speaks as a slow robot (espeak's robosoft variant, a narrow pitch range). */
const REGIME: Record<'en' | 'de', Espeak> = {
  en: { voice: 'en-us+robosoft', rate: 140, pitch: 32, range: 15 },
  de: { voice: 'de+robosoft', rate: 135, pitch: 30, range: 15 },
};
/** The announcer talks fast and lively, in every language with the same voice variant. */
const ANNOUNCER = { rate: 170, pitch: 45, range: 60 };
const ANNOUNCER_LANGUAGE: Record<Locale, string> = { en: 'en-us', de: 'de', es: 'es', fr: 'fr' };
/** Every package whose version changes what the sprites sound like: the speech engines, Kokoro's phonemizer and runtime (the encoder, ffmpeg, by its pinned hash). */
const ENGINES = ['kokoro-js', 'phonemizer', '@huggingface/transformers', 'onnxruntime-node', '@echogarden/espeak-ng-emscripten'];

/** The manifest of a sprite. */
const manifest = (sprite: string) => join(out, `voice-${sprite}.json`);
const files = SPRITES.flatMap((sprite) => [`voice-${sprite}.mp3`, `voice-${sprite}.json`]);

// A cache that outlives a checkout: the sprites of these inputs, the Kokoro model and Nicole's
// cloned lines. It sits in npm's cache directory (as npm run reports it, ~/.npm by default)
// because Cloudflare Pages keeps that one between builds (and lets no other directory be kept);
// npm ignores the folder. VOICE_CACHE moves it elsewhere. The cache is a help, never a need:
// where it cannot be written, the voices are rendered all the same.
const cacheRoot = process.env.VOICE_CACHE ?? toolCache();

// the site's build takes the sprites the workflow CI rendered for its commit (see prebuilt.ts)
const commit = process.env.CF_PAGES_COMMIT_SHA;
if (commit) {
  mkdirSync(out, { recursive: true });
  if (await fetchPrebuilt(commit, files, out)) {
    console.log('Voice sprites from the workflow CI');
    process.exit(0);
  }
}
const tryCache = (action: () => void) => {
  try {
    action();
  } catch (error) {
    console.warn('Voice build cache not written:', (error as Error).message);
  }
};

/**
 * A store of clones (its index or its audio) that could not be had: the sprites speak its lines
 * without it, keep no stamp and go into no cache, so the next build tries again. A build for the
 * site (CI, as Cloudflare Pages and GitHub Actions set it) stops instead, so the site never goes
 * out without the clones.
 */
let cloneMissed = false;
const building = Boolean(process.env.CI || process.env.CF_PAGES);
function missClones(store: string, reason: string) {
  const message = `The clones of ${store} not used (${reason})`;
  if (building) {
    // said before it is thrown: once Kokoro's phonemizer has loaded, its handler of uncaught
    // errors throws again and Node prints nothing of this one
    console.error(`${message}; a build for the site does not go out without them`);
    throw new Error(message);
  }
  console.warn(message);
  cloneMissed = true;
}

// the speakers cloned into the other languages (see README.md): the index of each speaker's store
// of a language from the release, or the copy the cache kept of the last one; a line without a
// clone there (new, not cloned yet) is spoken as Kokoro speaks it. A store the release has never
// held (a speaker not cloned into the language yet) is no loss: its lines are spoken by Kokoro.
type CloneIndex = { sampleRate: number; audio: string; clips: Record<string, [number, number]> };
const clonesCache = join(cacheRoot, 'clones');
async function cloneIndex(store: string, tag: string): Promise<CloneIndex | null> {
  const copy = join(clonesCache, `${store}.json`);
  try {
    const answer = await fetchRelease(releaseUrl(`${store}.json`, tag), 20);
    // (one whose index was here before is only missing for now: an upload replaces it by deleting it first)
    if (answer.status === 404 && !store.startsWith('nicole-') && !existsSync(copy)) return null;
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const text = await answer.text();
    const index = JSON.parse(text) as CloneIndex;
    tryCache(() => {
      mkdirSync(clonesCache, { recursive: true });
      writeWhole(copy, Buffer.from(text));
    });
    return index;
  } catch (error) {
    const reason = `index not reachable: ${(error as Error).message}`;
    if (existsSync(copy)) {
      console.warn(`The clones of ${store}: ${reason}, the cached index is used`);
      return JSON.parse(readFileSync(copy, 'utf8')) as CloneIndex;
    }
    missClones(store, reason);
    return null;
  }
}
/** A store's audio in the cache, fetched from the release unless the cache holds it under its fingerprint already; throws where it cannot be had or is not the audio its index names. */
async function storeAudio(store: string, tag: string, index: CloneIndex): Promise<string> {
  let file = cachedStore(clonesCache, store, index.audio);
  if (!file) {
    const answer = await fetchRelease(releaseUrl(audioName(store, index.audio), tag), 120);
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const bytes = Buffer.from(await answer.arrayBuffer());
    // the audio is named by its fingerprint, which its index names; a download cut short is not used
    if (sha256(bytes) !== index.audio) throw new Error('audio and index do not match');
    mkdirSync(clonesCache, { recursive: true });
    file = keepStore(clonesCache, store, index.audio, bytes);
  }
  // the store under any other fingerprint is of no use: removed
  tryCache(() => pruneStores(clonesCache, store, index.audio));
  return file;
}

/**
 * A store's index and its audio, fetched together before anything is rendered: the workflow
 * Voice replaces a store (index and audio) whenever it clones new lines, so audio fetched long
 * after its index may be gone already. Where the audio cannot be had, the index is read once
 * more, since a store replaced in between names its new audio there.
 */
type Store = { index: CloneIndex; file: string };
async function fetchStore(store: string, tag: string): Promise<Store | null> {
  for (let attempt = 1; ; attempt++) {
    const index = await cloneIndex(store, tag);
    if (!index) return null;
    try {
      return { index, file: await storeAudio(store, tag, index) };
    } catch (error) {
      if (attempt === 2) {
        missClones(store, (error as Error).message);
        return null;
      }
    }
  }
}
const LOCALES = ['en', ...CLONED] as const;
/** The stores by their names, the clones' and the takes' (see takes.ts), each with the release it is kept in. */
const stores = SPEAKER_NAMES.flatMap((speaker) => [
  ...CLONED.map((locale) => [storeName(speaker, locale), RELEASE.tag] as const),
  ...LOCALES.filter((locale) => isRecorded(speaker, locale)).map((locale) => [takesName(speaker, locale), TAKES_TAG] as const),
]);
const clones = Object.fromEntries(await Promise.all(stores.map(async ([store, tag]) => [store, await fetchStore(store, tag)] as const))) as Record<string, Store | null>;

// the sprites are rendered again only when what they are made of has changed: the lines and
// their translations, the clones, this tool (with the model revision) and the engines'
// versions; a fresh checkout without cached sprites renders them
const packageVersion = (name: string) => (JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')) as { version: string }).version;
const clipCode = readFileSync(join(root, 'tools/voice/clips.ts'));
const engines = ENGINES.map(packageVersion).join() + '\u0000' + (ffmpegHash() ?? 'no ffmpeg');
const hash = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).update(clipCode).update(readFileSync(join(root, 'tools/voice/nicole.ts'))).update(readFileSync(join(root, 'tools/voice/takes.ts'))).update(engines);
hash.update(readFileSync(join(root, 'src/music/lines.ts')));
// how fast each of the cast is heard against how it is played (see quicken in clips.ts)
hash.update(readFileSync(join(root, 'src/sound/castvoices.ts')));
// of the catalogs only what is spoken: a text of the screen never renders the voice again
for (const locale of CLONED) for (const line of [...allLines('mod'), ...SPEAKER_NAMES.flatMap((speaker) => allLines(SPEAKERS[speaker].language))]) hash.update(`${line}\u0000${CATALOGS[locale][line] ?? ''}\u0000`);
for (const [store] of stores) hash.update(clones[store]?.index.audio ?? '-');
const inputs = hash.digest('hex').slice(0, 12);
const upToDate = SPRITES.every((sprite) => existsSync(manifest(sprite)) && (JSON.parse(readFileSync(manifest(sprite), 'utf8')) as { inputs?: string }).inputs === inputs);
// with a store missed, the key cannot tell what the sprites should hold: neither the stamped
// sprites nor a cached render are trusted
if (upToDate && !cloneMissed) {
  console.log('Voice sprites up to date');
  process.exit(0);
}

const cached = join(cacheRoot, 'voice', inputs);
if (!cloneMissed && files.every((file) => existsSync(join(cached, file)))) {
  mkdirSync(out, { recursive: true });
  for (const file of files) cpSync(join(cached, file), join(out, file));
  console.log('Voice sprites from the build cache');
  process.exit(0);
}

// ffmpeg, pinned by its hash, kept in the build cache (see ffmpeg.ts); where the cache cannot be
// written, it lands in node_modules
let ffmpegFolder = join(root, 'node_modules', '.cache', 'solartournament-ffmpeg');
tryCache(() => {
  mkdirSync(join(cacheRoot, 'ffmpeg'), { recursive: true });
  ffmpegFolder = join(cacheRoot, 'ffmpeg');
});
const ffmpeg = await ffmpegBinary(ffmpegFolder);

const espeakPath = join(root,'node_modules/@echogarden/espeak-ng-emscripten/espeak-ng.js');
const { default: init } = (await import(pathToFileURL(espeakPath).href)) as { default: () => Promise<EspeakModule> };
const module = await init();

// every clip a render made, kept under its recipe and the version of what makes it: the code of
// clips.ts, the engines' versions and ffmpeg (see clipcache.ts); where the cache cannot be
// written, every clip is made
let clipFolder: string | null = null;
tryCache(() => {
  mkdirSync(join(cacheRoot, 'clips'), { recursive: true });
  clipFolder = join(cacheRoot, 'clips');
});
const clipCache = new ClipCache(clipFolder, createHash('sha256').update(clipCode).update(engines).digest('hex'));

// Kokoro, loaded only once a clip the cache does not hold needs it. The model lands in the build
// cache too, instead of being downloaded for every build, one folder per revision.
// transformers.js takes any file it finds there as complete, so a folder counts only once a load
// through it has finished (COMPLETE); one without the mark holds an interrupted download and
// starts over.
let kokoro: Promise<Kokoro> | null = null;
async function loadKokoro(): Promise<Kokoro> {
  const { env } = await import('@huggingface/transformers');
  env.remotePathTemplate = `{model}/resolve/${COMPUTER_VOICE.revision}/`;
  const models = join(cacheRoot, 'models', COMPUTER_VOICE.revision);
  const complete = join(models, 'COMPLETE');
  let modelsCached = false;
  tryCache(() => {
    if (!existsSync(complete)) rmSync(models, { recursive: true, force: true });
    mkdirSync(models, { recursive: true });
    // a model of another revision is of no use: removed
    for (const entry of readdirSync(dirname(models))) if (entry !== COMPUTER_VOICE.revision) rmSync(join(dirname(models), entry), { recursive: true, force: true });
    modelsCached = true;
  });
  env.cacheDir = modelsCached ? models : join(root, 'node_modules', '.cache', 'solartournament-models');
  const { KokoroTTS } = await import('kokoro-js');
  const model = await KokoroTTS.from_pretrained(COMPUTER_VOICE.model, { dtype: 'fp32', device: 'cpu' });
  if (modelsCached) tryCache(() => writeFileSync(complete, COMPUTER_VOICE.revision + '\n'));
  return model as unknown as Kokoro;
}

/** The stores of cloned lines as samples, by their audio's fingerprint, each decoded once a clip the cache does not hold is cut from it; null when ffmpeg cannot decode it. */
const storeOf = new Map(Object.entries(clones).flatMap(([store, kept]) => (kept ? [[kept.index.audio, { store, file: kept.file }] as const] : [])));
const cloneSamples = new Map<string, Float32Array | null>();
function cloneAudio(audio: string): Float32Array | null {
  if (cloneSamples.has(audio)) return cloneSamples.get(audio)!;
  const { store, file } = storeOf.get(audio)!;
  const decoded = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', 'pipe:1'], { maxBuffer: 1 << 30 });
  let samples: Float32Array | null = null;
  if (decoded.status !== 0) missClones(store, 'ffmpeg failed: ' + decoded.stderr);
  else samples = new Float32Array(decoded.stdout.buffer, decoded.stdout.byteOffset, decoded.stdout.byteLength / 4);
  cloneSamples.set(audio, samples);
  return samples;
}

const clipEngines: Engines = { ffmpeg, espeak: module, kokoro: () => (kokoro ??= loadKokoro()), clone: cloneAudio };
/** A clip by its recipe, from the clip cache or made (see clips.ts); null for a clone whose store cannot be decoded. */
const clip = (recipe: Recipe) => clipCache.clip(recipe, () => makeClip(recipe, clipEngines));

/** The clips of one sprite, one after the other with a gap between them. */
class Sprite {
  private readonly chunks: Int16Array[] = [];
  readonly clips: Record<string, [number, number]> = {};
  /** The clips that are takes, which the game plays as they are (see takes.ts). */
  private readonly recorded: string[] = [];
  private position = 0;
  private readonly gap = new Int16Array(Math.round(GAP * SAMPLE_RATE));

  add(key: string, pcm: Int16Array, recorded = false) {
    if (recorded) this.recorded.push(key);
    this.clips[key] = [this.position / SAMPLE_RATE, pcm.length / SAMPLE_RATE];
    this.chunks.push(pcm, this.gap);
    this.position += pcm.length + this.gap.length;
  }

  /** Every word of the lines on its own, to place on the beat, and every sentence whole, with its melody; spoken by espeak. */
  async speak(language: Language, lines: readonly string[], settings: Espeak) {
    const texts: [key: string, text: string][] = lines.flatMap((line) => [
      ...words(line.replaceAll('{name}', '')).map(({ word }): [string, string] => [word, word]),
      ...phrases(line).filter((piece) => piece !== '{name}').map((piece): [string, string] => [phraseKey(piece), piece]),
    ]);
    for (const [key, text] of texts) {
      if (this.clips[clipKey(language, key)]) continue;
      this.add(clipKey(language, key), (await clip({ engine: 'espeak', settings, text }))!);
    }
  }

  /** Encodes the sprite as MP3 and writes it with its manifest. */
  write(name: string) {
    const pcm = concat(this.chunks);
    const file = join(out, `voice-${name}.mp3`);
    const encoded = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1', '-i', 'pipe:0', '-b:a', '24k', file], { input: Buffer.from(pcm.buffer) });
    if (encoded.status !== 0) throw new Error('ffmpeg failed: ' + encoded.stderr);
    // the sprite's fingerprint: the game loads the MP3 under it, so a cached older sprite can
    // never meet a newer manifest
    const version = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12);
    writeFileSync(manifest(name), JSON.stringify({ sampleRate: SAMPLE_RATE, version, inputs, recorded: this.recorded, clips: this.clips }, null, 1) + '\n');
    console.log(`${name}: ${Object.keys(this.clips).length} clips, ${(pcm.length / SAMPLE_RATE).toFixed(1)} s`);
  }
}

mkdirSync(out, { recursive: true });
// the regime's voice on the radio, in its own two languages whatever the Host speaks
const radio = new Sprite();
for (const language of ['en', 'de'] as const) await radio.speak(language, allLines(language), REGIME[language]);
radio.write('radio');

const uncloned = new Map<Speaker, number>();

/** A speaker's take of a line (see takes.ts), or null where there is none. */
async function take(speaker: Speaker, locale: Locale, line: string): Promise<Int16Array | null> {
  const index = clones[takesName(speaker, locale)]?.index;
  const at = index?.clips[takeKey(line)];
  return index && at ? clip({ engine: 'clone', audio: index.audio, sampleRate: index.sampleRate, at, tempo: 1 }) : null;
}

/** A speaker without a take of a line says it: English as Kokoro speaks them; any other language as their clone (see README.md), or, where there is no clone of the line yet, in the phonemes espeak spells it in. */
async function speaks(speaker: Speaker, locale: Locale, line: string): Promise<Int16Array> {
  const tempo = speaker === 'nicole' ? 1 : tempoOf(speaker);
  if (locale !== 'en') {
    const index = clones[storeName(speaker, locale)]?.index;
    const at = index?.clips[cloneKey(locale, line, speaker)];
    if (index && at) {
      const cut = await clip({ engine: 'clone', audio: index.audio, sampleRate: index.sampleRate, at, tempo });
      if (cut) return cut;
    }
    uncloned.set(speaker, (uncloned.get(speaker) ?? 0) + 1);
  }
  const { voice, speed } = SPEAKERS[speaker];
  return (await clip({ engine: 'kokoro', model: COMPUTER_VOICE.model, revision: COMPUTER_VOICE.revision, voice, speed, spelledIn: locale === 'en' ? null : ANNOUNCER_LANGUAGE[locale], text: line, tempo }))!;
}

for (const locale of LOCALES) {
  const translate = (line: string) => (locale === 'en' ? line : (CATALOGS[locale][line] ?? line));
  const sprite = new Sprite();
  await sprite.speak('mod', allLines('mod').map(translate), { voice: `${ANNOUNCER_LANGUAGE[locale]}+m3`, ...ANNOUNCER });
  for (const speaker of SPEAKER_NAMES) {
    const lines = locale === 'en' ? [...new Set(allLines(SPEAKERS[speaker].language))] : speakerLines(speaker, locale);
    for (const line of lines) {
      const recorded = await take(speaker, locale, line);
      sprite.add(clipKey(SPEAKERS[speaker].language, line), recorded ?? (await speaks(speaker, locale, line)), !!recorded);
    }
  }
  sprite.write(locale);
}
for (const [speaker, count] of uncloned) console.warn(`${speaker} speaks ${count} lines without a clone (not cloned yet: see the workflow Voice)`);
console.log(`Voice clips: ${clipCache.hits} from the build cache, ${clipCache.made} made`);
// the clips this render used are kept, those none of the last few renders used are removed; the
// clips are what their recipes say whether a store was missed or not
clipCache.finish(CACHED_RENDERS);

// sprites made without a store that was there are not what their inputs promise: no stamp
// (the next build renders them again) and nothing for the cache. The script runs out instead
// of exiting: onnxruntime's threads abort a process.exit() once Kokoro has run.
if (cloneMissed) {
  for (const sprite of SPRITES) {
    const kept = JSON.parse(readFileSync(manifest(sprite), 'utf8')) as { inputs?: string };
    delete kept.inputs;
    writeFileSync(manifest(sprite), JSON.stringify(kept, null, 1) + '\n');
  }
}
// into the build cache, which keeps the newest few renders
else tryCache(() => {
  mkdirSync(cached, { recursive: true });
  for (const file of files) cpSync(join(out, file), join(cached, file));
  const renders = join(cacheRoot, 'voice');
  const old = readdirSync(renders).sort((a, b) => statSync(join(renders, b)).mtimeMs - statSync(join(renders, a)).mtimeMs).slice(CACHED_RENDERS);
  for (const entry of old) rmSync(join(renders, entry), { recursive: true, force: true });
});
