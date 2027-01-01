import type { Voice } from './band';
import { HEAD_BYTES, Mp3 } from './mp3';
import { PIECE_BYTES, Pieces } from './pieces';
import { ATTACKED, clipKey, COMPUTER } from './lines';
import { currentLocale, t } from '../i18n/i18n';
import { pow } from '../detmath';

/** After the language's sprite failed to load, the next try waits this long (ms), twice as long after each further failure. */
const LANGUAGE_RETRY_MS = 10000;

let loading: Promise<Voice> | null = null;
let radioSprite: Promise<Sprite> | null = null;
/** The voice being loaded or loaded lacks the language's sprite: it is loaded again from languageRetryAt (performance.now(), ms). */
let partial = false;
let languageFailures = 0;
/** Loads started so far: only the latest one's failure counts. */
let attempts = 0;
/** A fetch that neither answers nor fails is given up after this long (ms), as a failed one. */
const FETCH_TIMEOUT_MS = 30000;
let languageRetryAt = 0;

/** A sprite's clips that the radio plays, decoded; the others by where they lie in its file, and how one is had. */
interface Sprite {
  buffer: AudioBuffer;
  clips: Manifest['clips'];
  lines: Manifest['clips'];
  recorded: ReadonlySet<string>;
  line: Voice['line'];
}
type Manifest = { sampleRate: number; version: string; clips: Record<string, [number, number]>; recorded?: string[] };

/** Whether the radio plays a clip (the regime's words and the announcer's, by their key's language); the rest are the Speaker's lines. */
const onRadio = (key: string) => /^(en|de|mod):/.test(key);

/**
 * Loads the rendered voices for the Host's language (fixed for the page: choosing another one
 * reloads it): the radio's sprite (the regime's words, the same in every language) and the
 * sprite of the language (the announcer, the flight computer and the campaign's people), each an
 * MP3 sprite with a manifest of its clips. Only what the radio plays is fetched and decoded at
 * once; the lines of the flight computer and the people, up to two hours of them, stay on the
 * server until they are said (Voice.line), but for the flight's warnings, fetched right after the
 * load since they cannot wait. Loaded once and shared by the radio and the flight computer. A
 * failed load of the radio's sprite is tried again the next time a voice is wanted.
 * Without the language's sprite the regime still speaks: the voice comes back `partial`, and a
 * voice wanted again after a pause (10 s, doubling with each failure) tries the language's
 * sprite once more, so a dropped connection does not leave the flight computer silent.
 */
export function loadVoice(): Promise<Voice> {
  if (loading && partial && performance.now() >= languageRetryAt) loading = null;
  if (loading) return loading;
  partial = false;
  radioSprite ??= load('radio').catch((error) => {
    radioSprite = null;
    throw error;
  });
  const attempt = ++attempts;
  const language = load(currentLocale()).catch((error) => {
    console.warn('Voice of the language unavailable', error);
    // a load that a newer one has overtaken changes nothing about the voice in use
    if (attempt === attempts) {
      partial = true;
      languageRetryAt = performance.now() + LANGUAGE_RETRY_MS * pow(2, languageFailures++);
    }
    return null;
  });
  const voice = Promise.all([radioSprite, language])
    .then(([radio, language]) => join(radio, language))
    .catch((error) => {
      if (loading === voice) loading = null;
      throw error;
    });
  loading = voice;
  return voice;
}

async function load(sprite: string): Promise<Sprite> {
  const base = import.meta.env.BASE_URL + 'assets/voice/';
  const fetchOk = async (file: string, init?: RequestInit) => {
    // given up after FETCH_TIMEOUT_MS without a byte, however long a slow connection takes for the whole
    const silent = new AbortController();
    const giveUp = () => silent.abort(new Error(`${file}: no answer`));
    let timer = setTimeout(giveUp, FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(base + file, { ...init, signal: silent.signal });
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      const parts: BlobPart[] = [];
      const reader = response.body!.getReader();
      for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
        clearTimeout(timer);
        timer = setTimeout(giveUp, FETCH_TIMEOUT_MS);
        parts.push(piece.value);
      }
      return { file: new Blob(parts), whole: response.status !== 206 };
    } finally {
      clearTimeout(timer);
    }
  };
  // the manifest is always asked for anew (a cheap revalidation), the sprite under the
  // manifest's fingerprint of it: a cached older sprite can never play a newer manifest's clips
  const manifest = await fetchOk(`voice-${sprite}.json`, { cache: 'no-cache' }).then(async ({ file }) => JSON.parse(await file.text()) as Manifest);
  const file = `voice-${sprite}.mp3?v=${manifest.version}`;
  const pieces = new Pieces(async (first, last) => {
    const { file: part, whole } = await fetchOk(file, { headers: { Range: `bytes=${first}-${last}` } });
    return { bytes: new Uint8Array(await part.arrayBuffer()), whole };
  });
  const audio = new Mp3(await pieces.read(0, HEAD_BYTES), (from, to) => pieces.read(from, to));
  // decoded at the sprite's own rate (half the memory of 44.1 kHz), usable in the live and in
  // offline contexts alike; playback resamples
  const decode = async (start: number, length: number) => {
    const stretch = await audio.cut(start, length);
    return { buffer: await new OfflineAudioContext(1, 1, manifest.sampleRate).decodeAudioData(stretch.file), offset: stretch.offset };
  };
  const clips: Manifest['clips'] = {};
  const lines: Manifest['clips'] = {};
  for (const [key, clip] of Object.entries(manifest.clips)) (onRadio(key) ? clips : lines)[key] = clip;
  // the radio's clips lie together at the sprite's start (see tools/voice/render.ts)
  const end = Object.values(clips).reduce((last, [start, length]) => Math.max(last, start + length), 0);
  const { buffer } = await decode(0, end);
  for (const line of [COMPUTER, ATTACKED].flatMap((table) => Object.values(table))) {
    const clip = lines[clipKey('sys', t(line))];
    if (clip) pieces.want(...audio.span(...clip));
  }
  return {
    buffer,
    clips,
    lines,
    recorded: new Set(manifest.recorded),
    line: (key) => {
      const clip = lines[key];
      // the lines of one story follow one another in the sprite: the next piece comes along
      const [from, to] = audio.span(...clip);
      const wanted = decode(...clip);
      pieces.want(from, to + PIECE_BYTES);
      return wanted;
    },
  };
}

/** The voice of both sprites: the radio's clips of the second after the first's in one buffer, its lines from its file. */
function join(first: Sprite, second: Sprite | null): Voice {
  if (!second) return { buffer: first.buffer, clips: first.clips, lines: {}, line: first.line, recorded: first.recorded, partial: true };
  const buffer = new AudioBuffer({ length: first.buffer.length + second.buffer.length, sampleRate: first.buffer.sampleRate, numberOfChannels: 1 });
  buffer.copyToChannel(first.buffer.getChannelData(0), 0, 0);
  buffer.copyToChannel(second.buffer.getChannelData(0), 0, first.buffer.length);
  const offset = first.buffer.duration;
  const clips = { ...first.clips };
  for (const [key, [start, length]] of Object.entries(second.clips)) clips[key] = [start + offset, length];
  return { buffer, clips, lines: Object.fromEntries(Object.entries(second.lines).map(([key, [, length]]) => [key, length])), line: second.line, recorded: second.recorded };
}
