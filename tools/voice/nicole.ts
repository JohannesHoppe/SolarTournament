/**
 * The voices made of Kokoro and cloned into the other languages: Nicole, the flight computer, and
 * the campaign's people (Rask, Pim, Hedda). What each is made of, shared by the voice tool
 * (render.ts) and the tools that clone them (clone/). See README.md in this folder for the whole
 * pipeline.
 */
import { createHash } from 'node:crypto';
import { allLines } from '../../src/music/lines.ts';
import { DE } from '../../src/i18n/de.ts';
import { ES } from '../../src/i18n/es.ts';
import { FR } from '../../src/i18n/fr.ts';

/**
 * Nicole in English: Kokoro's breathy, intimate af_nicole, a little faster than she talks by
 * herself. The model is pinned to one revision, so the same inputs always render the same voice.
 */
export const COMPUTER_VOICE = { model: 'onnx-community/Kokoro-82M-v1.0-ONNX', revision: '1939ad2a8e416c0acfeecc08a694d14ef25f2231', voice: 'af_nicole', speed: 1.3 } as const;

/** The languages Nicole is cloned into (English is Kokoro's own). */
export const CLONED = ['de', 'es', 'fr'] as const;
export type Cloned = (typeof CLONED)[number];

/** Each cloned language's translations of the lines. */
export const CATALOGS: Record<Cloned, Readonly<Record<string, string>>> = { de: DE, es: ES, fr: FR };

/**
 * How Nicole is cloned: Chatterbox Multilingual V3 (Resemble AI, MIT), its code and model pinned,
 * with the settings the maintainer chose by ear ("variant D": robotic, cool, with feeling).
 * `exaggeration` is how much emotion she puts in, `cfg` how closely she keeps to the text over
 * the reference's English accent, `temperature` how freely each line is sampled. Changing any
 * of these renders every line again (see cloneKey).
 */
export const CLONE = {
  code: 'git+https://github.com/resemble-ai/chatterbox@5de7a54aa4e5e2baadb0182dde554908b48b85c2',
  model: 'ResembleAI/chatterbox',
  revision: '5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18',
  t3: 't3_mtl23ls_v3.safetensors',
  exaggeration: 0.8,
  cfg: 0.3,
  temperature: 0.8,
} as const;

/**
 * What checks the clone's work (see clone/clone.py): Whisper small (OpenAI, Apache-2.0) at a
 * pinned revision, and the Python package that reads and writes the store. They pick a take but
 * shape no voice, so they are not part of a line's key.
 */
export const CHECK = { whisper: 'openai/whisper-small', revision: '973afd24965f72e36ca33b3055d56a652f456b4d', soundfile: '0.14.0' } as const;

/** What the English Nicole says to give the clone her voice: about 18 seconds, Kokoro at her own pace. */
export const REFERENCE = {
  text: 'Beautiful flying. You are doing very well, darling. Feel that pull? Come back to the field, darling. Round over. You were wonderful. Your first kill. The President is proud of you.',
  speed: 1,
} as const;

/**
 * Who is cloned: each speaker's English voice in Kokoro (rendered at `speed`), what they say to
 * give the clone their voice (`reference`: about ten to twenty seconds of their own lines), and
 * the lines of theirs the game speaks (a Language of src/music/lines). Nicole is the flight
 * computer; the others are the campaign's people, played by the game at a pitch of their own
 * (see CAST_VOICES in src/sound/speaker.ts).
 */
/** What Spare says in his reference. */
const SPARE_REFERENCE = "Hello, Host. Don't shoot. You'd only be killing yourself. Again. Hi, Nicole. You sound better. They call us strays. I call myself Spare.";
export const SPEAKERS = {
  nicole: { voice: COMPUTER_VOICE.voice, speed: COMPUTER_VOICE.speed, reference: REFERENCE, language: 'sys' },
  rask: {
    voice: 'am_onyx',
    speed: 1.05,
    reference: { text: "Good morning, Host! Rise and shine! The printer's warm, and so's your debt. There you are, darling. Stay in the cockpit, we'll talk from here. Time is money, and yours is mine.", speed: 1 },
    language: 'rask',
  },
  pim: {
    voice: 'af_jessica',
    speed: 1.15,
    reference: { text: "Oi! Lot seven thousand whatever! That's my pad you're parked on. Wait. You're the one Rask sold the junk computer to? Mint. Hold still, I'm welding your thrusters.", speed: 1 },
    language: 'pim',
  },
  hedda: {
    voice: 'af_kore',
    speed: 0.95,
    reference: { text: "Patience here. Captain Kroll. You the nobody who cleared my lane? Right. I need a gunner who works for food and a bunk. Your gun's a joke. You'll do anyway.", speed: 1 },
    language: 'hedda',
  },
  saw: {
    voice: 'am_puck',
    speed: 1.1,
    reference: { text: "Oh look, brothers, a scrap heap with a gun! Hee hee! Keep sawing, it can't hurt us! Okay, okay! We're going! It was a lousy rig anyway!", speed: 1 },
    language: 'saw',
  },
  tally: {
    voice: 'bf_emma',
    speed: 0.95,
    reference: { text: 'Host of hull seven seven three one. This is Ma Tally, for the Tallymen, holders of your paper. Noted. Your arrears have been increased accordingly. We will see you on your next statement.', speed: 1 },
    language: 'tally',
  },
  navy: {
    voice: 'bm_george',
    speed: 1,
    reference: { text: 'Tallymen, this is Navy cutter Restraint. That paper has been bought in full, by a party who wishes to remain anonymous. Stand down and clear the lane.', speed: 1 },
    language: 'navy',
  },
  jack: {
    voice: 'am_michael',
    speed: 0.95,
    reference: { text: "Afternoon, Host. You're the one Lanes Watch is selling, and I'm the one they want you to shoot. Nothing personal. Nice shooting. Nobody's going to print me, you know.", speed: 1 },
    language: 'jack',
  },
  crisp: {
    voice: 'am_eric',
    speed: 1.1,
    reference: { text: "Host! Bellamy Crisp, Director of Excitement, Victory Cola! Taste the win! Here's the deal! Our probes in your rounds, our logo on your hull. Welcome to the family!", speed: 1 },
    language: 'crisp',
  },
  spare: {
    voice: 'am_liam',
    speed: 0.95,
    reference: { text: SPARE_REFERENCE, speed: 1 },
    language: 'spare',
  },
  quill: {
    voice: 'af_sky',
    speed: 1.05,
    reference: { text: "Hello, hello! Commissioner Dolores Quill, Office of Admissions, Ministry of War. Form seventy-seven B: congratulations! Oh, don't mind the face. It's my ninth.", speed: 1 },
    language: 'quill',
  },
  vey: {
    voice: 'bm_lewis',
    speed: 0.9,
    reference: { text: 'Ah, a visitor. Is it the launch already? He said: nobody leaves. A beautiful order. Short. I got a medal. I have had it in forty bodies.', speed: 1 },
    language: 'vey',
  },
  perihelion: {
    voice: 'am_fenrir',
    speed: 1,
    reference: { text: 'Evening, scrap. Nothing personal. They promised me the Games. I have never died. Not once. Not for anyone.', speed: 1 },
    language: 'perihelion',
  },
  kesh: {
    voice: 'bf_isabella',
    speed: 0.95,
    reference: { text: "Welcome to the Gullet, Host. Sit. The first drink's on the house. Nothing after it is. Rumors cost a drink. Lean in. Mind the steps. The last Host who fell down them got reprinted.", speed: 1 },
    language: 'kesh',
  },
  yelka: {
    voice: 'bf_alice',
    speed: 0.85,
    reference: { text: "Come in, come in. Mind your head. It's only a battery. My boy's a long way out, and his radio's got so quiet I can hardly hear him. Sit down. There's soup. It was his favourite.", speed: 1 },
    language: 'yelka',
  },
  // the same throat as Spare's: his reference
  double: {
    voice: 'am_liam',
    speed: 0.95,
    reference: { text: SPARE_REFERENCE, speed: 1 },
    language: 'double',
  },
  velvet: {
    voice: 'af_nova',
    speed: 1,
    reference: { text: "Good evening, handsome. Come in, you're letting the cold in. We have the only heating at the yards. Stay a while. Thank you for your visit. Please rate your stay.", speed: 1 },
    language: 'velvet',
  },
  satin: {
    voice: 'bf_lily',
    speed: 0.95,
    reference: { text: "Real is the brand. I'm at nine percent. It'll do for you. She can hear you. The toaster can't. Everybody gives five. Nobody comes back. Good night. We're always on.", speed: 1 },
    language: 'satin',
  },
  abel: {
    voice: 'bm_fable',
    speed: 0.85,
    reference: { text: "You're on time. I'm Abel. Thank you for coming. Please, sit at the top. Forty-one years. Every ship that landed, I wrote down who was in it. It was good of you to come.", speed: 0.95 },
    language: 'abel',
  },
  osk: {
    voice: 'am_santa',
    speed: 0.85,
    reference: { text: "Again? That was the thirteenth. They took the rig, they took the cable, they left me the hole. Sit down. The coffee is still warm. I will build another one.", speed: 0.95 },
    language: 'osk',
  },
  fresh: {
    voice: 'am_echo',
    speed: 0.9,
    reference: { text: "Good morning. Did he call? I washed, I put on the suit, I sat down. I think that's right. It's my first day. What do people do all day? I can sit. That was a good day.", speed: 0.95 },
    language: 'fresh',
  },
  hotline: {
    voice: 'af_bella',
    speed: 1,
    reference: { text: 'BodyPress contracts, good morning. Your account is in good standing. How can we help? We are sorry to hear that. Is there anything else we can do for you today?', speed: 1 },
    language: 'hotline',
  },
  // the director of Lanes Watch, through a drone: Toma's Kokoro voice, brighter and quicker
  lanes: {
    voice: 'bm_daniel',
    speed: 1.05,
    reference: { text: "Could you do that again? From the left? Lovely. That was wonderful, thank you. Stay just like that. And next week we have somebody who shoots back. Don't look into the camera.", speed: 1 },
    language: 'lanes',
  },
  // the tanker's pilot: Admiral Vey's Kokoro voice, younger and quicker
  tanker: {
    voice: 'bm_lewis',
    speed: 1.02,
    reference: { text: "That was the last green one. Kroll? This pilot of yours. How fast is he? I have a load of ice, a bucket full of red badges and forty minutes. No, I'm fine. I feel warm, that's all.", speed: 1 },
    language: 'tanker',
  },
  // the old couple at Lantern: the officer's and a clerk's Kokoro voices, slower
  walt: {
    voice: 'bm_george',
    speed: 0.9,
    reference: { text: "That's the sun, then. That it's lovely. We've been here a while now. They say it won't be long. She likes to sit by the window. So do I, when the lamp is on.", speed: 0.9 },
    language: 'walt',
  },
  ada: {
    voice: 'bf_isabella',
    speed: 0.9,
    reference: { text: "Higher. A bit to the left. There. What do I tell them? My sister always wanted to see the sea. We put everything into the plot. It'll be worth it, you'll see.", speed: 0.9 },
    language: 'ada',
  },
  // the depot's keeper and the next one, one man thirty years apart: the fresh clone's Kokoro voice, the old one slower
  keeper: {
    voice: 'am_echo',
    speed: 0.88,
    reference: { text: "Key. The lock sticks, so hit it. Cup. There's only the one. Thirty years I've been out here. You get used to the cold. The coffee never got any better. Well. It's all yours.", speed: 0.88 },
    language: 'keeper',
  },
  relief: {
    voice: 'am_echo',
    speed: 1,
    reference: { text: "And the fuel? How long were you here? I see. And where do I sleep? No, it's fine. I only got here an hour ago. Is there anything else I should know?", speed: 1 },
    language: 'relief',
  },
  // the hired bandit: the actor's Kokoro voice of a storyteller, slow and full of feeling
  bandit: {
    voice: 'bm_fable',
    speed: 0.88,
    reference: { text: "Mother? Is that you... Mother? I can see the light. Oh, it is beautiful. It's getting so cold. Tell them... tell them I was brave. No, wait. I am not done yet. So... very... cold.", speed: 0.9 },
    language: 'bandit',
  },
  toma: {
    voice: 'bm_daniel',
    speed: 0.95,
    reference: { text: "Running late, Ma. Don't wait up. The rock's good out here. I'll bring you something. No, I've eaten. I'm warm enough. I'll be home before you know it. Good night.", speed: 1 },
    language: 'toma',
  },
  president: {
    voice: 'am_adam',
    speed: 1,
    reference: { text: 'New Hosts! Tremendous Hosts. I picked them myself. What a ship. Very old. I like old things. I am one thousand years young. Never been better.', speed: 1 },
    language: 'president',
  },
} as const;
export type Speaker = keyof typeof SPEAKERS;
export const SPEAKER_NAMES = Object.keys(SPEAKERS) as Speaker[];

/** Where the cloned lines are kept: assets of one release of the public repository, never in its history. */
export const RELEASE = { repo: 'JohannesHoppe/SolarTournament', tag: 'voice-nicole' } as const;
export const releaseUrl = (file: string, tag: string = RELEASE.tag) => `https://github.com/${RELEASE.repo}/releases/download/${tag}/${file}`;

/** How often a download from a release is tried, and the wait before the first retry (ms, doubled for each after it). */
const RELEASE_TRIES = 4;
const RELEASE_WAIT = 2000;
/**
 * A file of a release, fetched with patience: GitHub's downloads now and then answer a while
 * with a server error (5xx) or not at all for a file that is there, so such an answer is tried
 * again a few times; any other answer (the file, a 404) is returned as it comes. `seconds` bounds
 * each try.
 */
export async function fetchRelease(url: string, seconds: number, get: typeof fetch = fetch): Promise<Response> {
  for (let attempt = 1, wait = RELEASE_WAIT; ; attempt++, wait *= 2) {
    try {
      const answer = await get(url, { signal: AbortSignal.timeout(seconds * 1000) });
      if (answer.status < 500 || attempt === RELEASE_TRIES) return answer;
    } catch (error) {
      if (attempt === RELEASE_TRIES) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}
/** A speaker's store of a language in the release (its index `<name>.json`, see audioName): Nicole's `nicole-de`, Rask's `rask-de`, … */
export const storeName = (speaker: Speaker, locale: Cloned) => `${speaker}-${locale}`;
/** A speaker's voice print as Chatterbox holds it, and the English reference it was taken from (Nicole's reference is plain `reference.wav`). */
export const condsName = (speaker: Speaker) => `${speaker}-conds.pt`;
export const referenceName = (speaker: Speaker) => (speaker === 'nicole' ? 'reference.wav' : `reference-${speaker}.wav`);
/**
 * A store's audio in the release (a speaker's clones or takes of a language), named by its fingerprint (the start of
 * its sha256, which the index names): an index uploaded after its audio, or not at all, never
 * points at another audio, and builds of the older index keep finding theirs.
 */
export const audioName = (store: string, sha256: string) => `${store}-${sha256.slice(0, 16)}.flac`;

/** A line's name in a store of cloned lines: its language, its text, the settings it was cloned with, and (but for Nicole, whose keys came first) its speaker. */
export function cloneKey(locale: Cloned, text: string, speaker: Speaker = 'nicole'): string {
  return createHash('sha256').update(JSON.stringify(speaker === 'nicole' ? [CLONE, locale, text] : [CLONE, locale, text, speaker])).digest('hex').slice(0, 16);
}

/** A speaker's lines in a language, each once, as the game says them. */
export function speakerLines(speaker: Speaker, locale: Cloned): string[] {
  return [...new Set(allLines(SPEAKERS[speaker].language).map((line) => CATALOGS[locale][line] ?? line))];
}
