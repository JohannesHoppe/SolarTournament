import type { Voice } from '../music/band';
import { CAMPAIGN, type Cast, castOf, clipKey, soberly } from '../music/lines';
import { loadVoice } from '../music/voice';
import { t } from '../i18n/i18n';
import { tanh } from '../detmath';
import { Spoken } from './spoken';
import { CAST_VOICES, TREMBLE_RATE } from './castvoices';

/** A voice that failed to load is tried again after this long (ms), as the radio's. */
const VOICE_RETRY_MS = 5000;

/** A warning or a remark whose sound arrives later than this (s) stays unsaid: it would speak of what is over. A lesson is said however late. */
const LATE = 1.5;
/** The pause between two lines (s). */
const PAUSE = 0.3;

/** Nicole's thin voice (see Speaker.thin): what a second-hand voice board passes, from THIN_LOW to THIN_HIGH (Hz). */
const THIN_LOW = 420;
const THIN_HIGH = 3600;

/**
 * Lines in Nicole's own voice whatever board she speaks through: the old navigator's, slipping out
 * of the salvaged computer while it reboots (Cold Boot's crash), clean under the static.
 */
const CLEAN_LINES: ReadonlySet<string> = new Set([CAMPAIGN.holdCourse]);

/** How a line meets one still being said: see Speaker.say. */
export type Urgency = 'chatter' | 'urgent' | 'lesson';

/**
 * The flight computer reads out what the screen shows, in its own clear voice, independent
 * of the radio. One line at a time; how a new line meets one still being said depends on
 * its urgency (see say).
 */
export class Speaker {
  private voice: Voice | null = null;
  private loading: Promise<void> | null = null;
  /** After a failed load, the next try waits until then (performance.now(), ms). */
  private retryAt = 0;
  private readonly input: GainNode;
  /** The comm the campaign's other voices come in on (see castOf): a narrow radio band, gritty. */
  private readonly comm: GainNode;
  /** The room the campaign's people stand in with the clone in a scene in person: their voices as they are, no comm. */
  private readonly room: GainNode;
  /** The clone stands among the people (a scene in person, see campaign/scenes): their lines come from the room, not the comm. */
  inPerson = false;
  /** Nicole's own voice before the campaign gives it back to her (see Module, 'voice'): thin, through a second-hand voice board's narrow band. */
  private readonly thinInput: GainNode;
  thin = false;
  /** Nicole before the Ministry's variant of her: she never flirts (see soberly in music/lines). */
  sober = false;
  /** The lines playing or waiting to play, by their source. */
  private readonly sources = new Map<AudioBufferSourceNode, string>();
  /** Those of them that play or are set to; the others' sound is on its way. */
  private readonly started = new Set<AudioBufferSourceNode>();
  /** Done once every line given so far has been set to play: lines are heard in the order given, whichever arrives first. */
  private turn: Promise<void> = Promise.resolve();
  /** When the last line set to play is over, with its pause (the context's time, s). */
  private free = 0;
  /** When each of the campaign's people's lines plays (the context's time, s), for whose mouth moves (see talking). */
  private readonly spoken = new Spoken<AudioBufferSourceNode>();
  private busyUntil = 0;
  /** How urgent the line being said is (see say). */
  private saying: Urgency = 'chatter';

  constructor(private readonly context: AudioContext, destination: AudioNode) {
    // a little cockpit speaker: no rumble, the faintest grit
    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 160;
    const grit = context.createWaveShaper();
    grit.curve = Float32Array.from({ length: 1024 }, (_, i) => tanh(1.2 * ((i / 1023) * 2 - 1)) / tanh(1.2));
    const level = context.createGain();
    level.gain.value = 1.1;
    this.input = context.createGain();
    this.input.connect(highpass).connect(grit).connect(level).connect(destination);
    // a second-hand voice board: the lows and the air above the speech cut away
    const board = context.createBiquadFilter();
    board.type = 'highpass';
    board.frequency.value = THIN_LOW;
    const top = context.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = THIN_HIGH;
    this.thinInput = context.createGain();
    this.thinInput.connect(board).connect(top).connect(this.input);
    // a cheap comm from outside the ship: the telephone band, nasal, driven hard into a rasp
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1400;
    band.Q.value = 0.8;
    const nasal = context.createBiquadFilter();
    nasal.type = 'peaking';
    nasal.frequency.value = 1500;
    nasal.Q.value = 1;
    nasal.gain.value = 8;
    const crunch = context.createWaveShaper();
    crunch.curve = Float32Array.from({ length: 1024 }, (_, i) => tanh(4 * ((i / 1023) * 2 - 1)) / tanh(4));
    this.comm = context.createGain();
    this.comm.gain.value = 1.2;
    this.comm.connect(band).connect(nasal).connect(crunch).connect(level);
    // in the room: the voice as the clone's ears hear it, close and plain
    this.room = context.createGain();
    this.room.gain.value = 1.1;
    this.room.connect(destination);
  }

  /** Loads the voice of the Host's language in the background; lines said before it is ready are skipped. */
  prepare() {
    if (this.loading || performance.now() < this.retryAt) return;
    this.loading = loadVoice()
      .then((voice) => {
        this.voice = voice;
        // without the language's lines (Nicole's), asked for again after a pause: loadVoice
        // tries the language's sprite once more when its own pause is over
        if (voice.partial) {
          this.loading = null;
          this.retryAt = performance.now() + VOICE_RETRY_MS;
        }
      })
      .catch((error) => {
        // tried again with a line said after a pause, not with every line of every frame
        this.loading = null;
        this.retryAt = performance.now() + VOICE_RETRY_MS;
        console.warn('Flight computer voice unavailable', error);
      });
  }

  /** Whether a line said now would be heard: the voices loaded, the browser letting them sound. */
  get ready(): boolean {
    this.prepare();
    return !!this.voice && this.context.state === 'running';
  }

  get speaking(): boolean {
    return this.context.currentTime < this.busyUntil || this.sources.size > this.started.size;
  }

  /** Which of the campaign's people is saying a line right now, if one is (Nicole and the announcer are none of them). */
  talking(): Cast | null {
    return this.spoken.at(this.context.currentTime);
  }

  /** Whether one of these lines is being said or waits to be said. */
  sayingAny(lines: ReadonlySet<string>): boolean {
    for (const line of this.sources.values()) if (lines.has(line)) return true;
    return false;
  }

  /**
   * Says lines of the flight computer (see COMPUTER and SCHOOL), one after the other;
   * each line is rendered whole. How it meets a line still being said depends on its
   * urgency: a lesson of the flight school is never cut off, a new lesson waits its turn
   * behind whatever is being said, an urgent line cuts off anything but a lesson, and
   * chatter only speaks into silence. A lesson that is already waiting is not queued twice, so
   * a drill failed again and again does not pile up its line. Returns false when it stayed
   * silent.
   */
  say(lines: string | string[], urgency: Urgency = 'chatter'): boolean {
    this.prepare();
    const voice = this.voice;
    if (!voice || this.context.state !== 'running') return false;
    let position = this.context.currentTime + 0.05;
    const queued = this.speaking && urgency === 'lesson';
    if (queued) position = Math.max(position, this.busyUntil);
    else if (this.speaking && (urgency === 'chatter' || this.saying === 'lesson')) return false;
    else this.stop();
    const waiting = new Set(this.sources.values());
    let said = false;
    for (const given of typeof lines === 'string' ? [lines] : lines) {
      const line = this.sober ? soberly(given) : given;
      // the line in the Host's language: the sprite holds it rendered in each
      const who = castOf(line);
      const key = clipKey(who ?? 'sys', t(line));
      const length = voice.lines[key];
      if (!length) continue;
      said = true;
      if (queued && waiting.has(given)) continue;
      const source = this.context.createBufferSource();
      source.connect(who ? (this.inPerson ? this.room : this.comm) : this.thin && !CLEAN_LINES.has(line) ? this.thinInput : this.input);
      // a voice of the cast lower and heavier than it was rendered, with a tremble in it; one recorded in a voice of its own as it is
      const cast = who && !voice.recorded.has(key) ? CAST_VOICES[who] : null;
      const rate = cast?.rate ?? 1;
      source.playbackRate.value = rate;
      const tremble = (start: number) => {
        if (!cast) return;
        const tremble = this.context.createOscillator();
        tremble.frequency.value = TREMBLE_RATE;
        const depth = this.context.createGain();
        depth.gain.value = cast.tremble;
        tremble.connect(depth).connect(source.detune);
        tremble.start(start);
        tremble.stop(start + length / rate);
      };
      // a finished line leaves the list, so a long flight school does not pile them up
      const done = () => {
        this.sources.delete(source);
        this.started.delete(source);
        this.spoken.remove(source);
      };
      source.onended = done;
      this.sources.set(source, given);
      const due = position;
      const sound = voice.line(key);
      this.turn = Promise.allSettled([sound, this.turn]).then(([sound]) => {
        // cut off while its sound was on its way
        if (!this.sources.has(source)) return;
        const start = Math.max(due, this.free, this.context.currentTime);
        if (sound.status === 'rejected' || (urgency !== 'lesson' && start > due + LATE)) {
          if (sound.status === 'rejected') console.warn('Line unavailable', sound.reason);
          return done();
        }
        source.buffer = sound.value.buffer;
        source.start(start, sound.value.offset, length);
        this.started.add(source);
        tremble(start);
        if (who) this.spoken.add(source, who, start, start + length / rate);
        this.free = start + length / rate + PAUSE;
        this.busyUntil = Math.max(this.busyUntil, this.free);
      });
      position += length / rate + PAUSE;
    }
    if (said) {
      this.busyUntil = position;
      this.saying = urgency;
    } else if (!queued) {
      this.busyUntil = 0;
    }
    return said;
  }

  /** Cuts the current line off. */
  stop() {
    for (const source of this.started) source.stop();
    this.started.clear();
    this.sources.clear();
    this.spoken.clear();
    this.busyUntil = 0;
    this.free = 0;
    // a new line never waits for the sound of one cut off
    this.turn = Promise.resolve();
  }
}
