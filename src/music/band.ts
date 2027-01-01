import type * as ToneLib from 'tone';
import { clipKey, phraseKey, phrases, words, type Language } from './lines';
import * as i18n from '../i18n/i18n';
import { barSeconds, GLITCH_MAX, glitchSteps, hash, stepEvents, STEPS_PER_BAR, type BarInfo, type KickDesign, type Song, type VoiceLine } from './songs';
import { atan, cos, exp, log, pow, sin, tanh } from '../detmath';

type Tone = typeof ToneLib;

const midiToHz = (note: number) => 440 * pow(2, (note - 69) / 12);

/** A waveshaper curve normalised to ±1, so distortion adds grit without losing level. */
const saturate = (k: number) => (x: number) => tanh(k * x) / tanh(k);
/** The gabber kick's double saturation (Sonic Pi "gabberkick": tanh, then atan). */
const gabber = (x: number) => atan(5.1 * tanh(10 * x)) / atan(5.1);

/** Sampled waveshaper curve of a function on -1..1. */
function curve(shape: (x: number) => number, size = 4096): Float32Array {
  return Float32Array.from({ length: size }, (_, i) => shape((i / (size - 1)) * 2 - 1));
}

/** The kick's distortion characters (see KickDesign.shape). */
const KICK_CURVES: Record<KickDesign['shape'], Float32Array> = {
  gabber: curve(gabber),
  hard: curve((x) => Math.max(-1, Math.min(1, 4 * x))),
  soft: curve(saturate(2.5)),
  fold: curve((x) => sin(Math.PI * 1.6 * x)),
};

/** How far the french filter is open at a point of its eight-bar sweep (0..1): up over the first half, down over the second. */
const opening = (sweep: number) => (sweep < 0.5 ? sweep * 2 : 2 - sweep * 2);
/** Master filter cutoff for a brightness of 0..1: 200 Hz to 18 kHz. */
const cutoff = (brightness: number) => 200 * pow(90, Math.max(0, Math.min(1, brightness)));
/**
 * The pedal bass, after a synthesizer player's basslines as measured (bright, full saws, a filter
 * snapping open on every note and falling back within about a tenth of a second, never closed
 * dark; no distortion to speak of; notes running into each other):
 * - its filter's sustain follows the note (key tracking): PEDAL_TRACK[0] times the note's
 *   frequency with the track's timbre closed (BarInfo.tone 0, some 600 Hz on its root), up to
 *   PEDAL_TRACK[1] times wide open (some 1.9 kHz); on every note it snaps up PEDAL_SNAP octaves
 *   (to some 10 kHz open) and falls back in a straight line in Hz over PEDAL_DECAY (s);
 * - its resonance PEDAL_Q, PEDAL_Q_UP at a peak, where the cutoff also sweeps PEDAL_SWEEP
 *   octaves up and down over PEDAL_SWEEP_BARS bars;
 * - its two saws run the track's spread apart (12 to 16 cents in all: steady, a slow beat), every note's pitch
 *   off by up to PEDAL_DRIFT cents (seeded, the same on every browser), the track's tuning off by
 *   up to PEDAL_TUNING cents: a free-running analog oscillator is never quite in tune;
 * - its notes sound PEDAL_GATE of their sixteenth and ring out over the track's release, so the
 *   gallop runs on and the filter, not the gate, shapes every note;
 * - the flanger's delay swings between PEDAL_FLANGE (s); each effect's wet when it is on
 *   (PEDAL_WET; the chorus shallow, PEDAL_CHORUS_DEPTH, so it never smears the pitch).
 */
const PEDAL_TRACK = [8, 24] as const;
const PEDAL_SNAP = 2.5;
const PEDAL_DECAY = 0.13;
const PEDAL_Q = 0.7;
const PEDAL_Q_UP = 6;
const PEDAL_SWEEP = 0.7;
const PEDAL_SWEEP_BARS = 4;
const PEDAL_DRIFT = 7;
const PEDAL_TUNING = 5;
const PEDAL_GATE = 0.95;
const PEDAL_FLANGE = [0.001, 0.005] as const;
const PEDAL_WET = { chorus: 0.3, phaser: 0.5, flanger: 0.5 } as const;
const PEDAL_CHORUS_DEPTH = 0.15;
/** The pedal bass's filter can never open past this (Hz). */
const PEDAL_TOP = 16000;
/** The level of a pedal note at full velocity. */
const PEDAL_LEVEL = 0.55;

/**
 * Drive's clap, after a drum machine's as measured: a dense plateau of noise, not a click. Four
 * bursts DRIVE_CLAP.spacing (s) apart, then one body of LENGTH (s) dying away in a straight line,
 * band-passed wide (Q) around 1.25 kHz at LEVEL (dB, 4 dB over the other flavors' clap), a
 * sizzle above 2 kHz SIZZLE dB under it, and only ROOM of the usual reverb send: a short room,
 * not a long wash. It stands out over the kick's mid, which drive keeps low.
 */
const DRIVE_CLAP = { spacing: 0.009, length: 0.1, Q: 0.6, level: -7, sizzle: 5, room: 0.25 } as const;
/** The other flavors' clap: three bursts a few milliseconds apart into its body, its level, its reverb. */
const CLAP = { offsets: [0, 0.011, 0.023], length: 0.11, Q: 1, level: -11, room: 1 } as const;

/**
 * How the kick's distortion and the master's soft clip are oversampled against aliasing: twice
 * puts the folded harmonics of the hardest kick some 60 dB down, and costs a phone's audio thread
 * a third of four times (see README, Performance).
 */
const OVERSAMPLE = '2x';

/** The music ducks under a voice line and comes back over this long (s), without a click. */
const DUCK_RAMP = 0.02;
/** Level of the shared echo and reverb sends, and how much of the echo comes back each time. */
const ECHO_LEVEL = 0.3;
const ECHO_FEEDBACK = 0.25;
const REVERB_LEVEL = 0.5;
/**
 * The announcer: how hard his clips are driven into his compressor, his level on air, and the
 * level the music steps back to while he talks. The track is compressed and clipped loud, so
 * he needs all of it to stand above it instead of getting lost in it.
 */
const ANNOUNCER_DRIVE = 3;
const ANNOUNCER_LEVEL = 2.6;
const ANNOUNCER_DUCK = 0.2;
/**
 * A stammered line (see VoiceLine): its first word's opening is restarted STAMMER_HITS times, a
 * sixteenth apart, each cut to STAMMER_CUT of a sixteenth, and the line follows STAMMER_STEPS
 * sixteenths after the first.
 */
const STAMMER_HITS = 6;
const STAMMER_CUT = 0.8;
const STAMMER_STEPS = 8;
/** A glitch's bursts of noise (see glitchSteps): the band each burst of a storm sounds in, the first one lowest (Hz), and its length (share of a sixteenth). */
const GLITCH_BANDS = [600, 1200, 2400, 4800];
const GLITCH_BURST = 0.9;

/**
 * A connection only some tracks need (see Band.wire): a part of the band that a track never plays
 * is left out of the mix, so the audio thread does not work on its silence. A started oscillator,
 * a chorus's or phaser's sweep and a waveshaper run on every block while anything listens to
 * them, played or not; a phone's audio thread cannot afford the band's every part at once. A
 * connection taken out waits until `offAt` (audio time, Infinity while none is due), so the notes
 * of the track before ring out through it.
 */
interface Link {
  from: ToneLib.ToneAudioNode;
  to: ToneLib.InputNode;
  on: boolean;
  offAt: number;
}

/** What `onTime` reaches into: PolySynth's own scheduling of a note's attack and release. */
interface PolyScheduling {
  _scheduleEvent(type: 'attack' | 'release', notes: ToneLib.Unit.Frequency[], time: number, velocity?: number): void;
  _triggerAttack(notes: ToneLib.Unit.Frequency[], time: number, velocity?: number): void;
  _triggerRelease(notes: ToneLib.Unit.Frequency[], time: number): void;
}

/**
 * Firefox has no cancelAndHoldAtTime, and Tone.js calls it all the same: the call throws, and the
 * rest of the step it stands in would never play. What is scheduled up to the moment stays there,
 * what comes after goes; Tone.js then sets the value it held itself.
 */
export function holdable(param: { prototype: AudioParam } | undefined = globalThis.AudioParam) {
  if (!param || typeof param.prototype.cancelAndHoldAtTime === 'function') return;
  param.prototype.cancelAndHoldAtTime = function (time: number) {
    return this.cancelScheduledValues(time + 1e-6);
  };
}

/** The most notes a PolySynth holds at once. */
const VOICES = 64;

/**
 * A PolySynth that hands every note to the audio clock the moment it is played, as the band's
 * other instruments do. Tone.js's own holds a note back until it is within the context's
 * lookahead of the audio clock (0.1 s) and starts it from a timer on the main thread, so a long
 * frame would start it late or, cut short to the audio clock, not at all; the radio's scheduler
 * already plays every step ahead of the clock by as much as the main thread's gaps ask (see
 * radio.ts). Its voices are taken when a note is played: one stays taken from then until its
 * note has rung out.
 */
export function onTime<P extends ToneLib.PolySynth>(poly: P): P {
  // a rendering plays a stretch ahead before its clock runs, so no voice comes free meanwhile: room for all its notes (Tone.js drops what is beyond)
  poly.maxPolyphony = VOICES;
  const own = poly as unknown as PolyScheduling;
  own._scheduleEvent = (type, notes, time, velocity) => {
    if (type === 'attack') own._triggerAttack(notes, time, velocity);
    else own._triggerRelease(notes, time);
  };
  return poly;
}

/** A connection, not wired yet (see Band.wire). */
const link = (from: ToneLib.ToneAudioNode, to: ToneLib.InputNode): Link => ({ from, to, on: false, offAt: Infinity });

/**
 * How long a part a new track does not play stays in the mix after the old track's last step
 * (s): longer than the longest note the old track can have started by then (drive's last hit,
 * held a bar: some 2 s at its slowest tempo) and its ring-out.
 */
const LINK_TAIL = 3;

/** Points of a crusher's staircase over its reach: each step's edge a ramp of reach/32768. */
const CRUSH_POINTS = 65537;
/**
 * The voice's crusher reaches to ±2: a waveshaper holds whatever lies beyond its curve at the
 * curve's ends, and the voice, lifted 4 dB around 2.5 kHz before it, peaks up to some 1.13.
 */
const VOICE_REACH = 2;
/** The depth the hats are crushed to in a track that crushes them (bits). */
const HAT_BITS = 6;

/**
 * A bit crusher made of the browser's own nodes: the signal rounded to the nearest of 2^(bits-1)
 * steps a unit, as Tone's BitCrusher rounds it (whose audio worklet would move all of the page's
 * audio onto a thread of its own, see README, Performance), out to ±`reach`, mixed into the dry
 * signal by `wet` (an equal-power crossfade, as Tone's effects mix). Each depth it can take is a
 * waveshaper of its own; one sounds at a time, switched at an audio time (see depth), so a depth
 * falling over a bar steps down bit by bit. A depth's waveshaper works only while its link is
 * wired (see Band.wire).
 */
class Crusher {
  readonly input: ToneLib.Gain;
  readonly output: ToneLib.CrossFade;
  readonly wet: ToneLib.Signal<'normalRange'>;
  private readonly levels = new Map<number, ToneLib.Gain>();
  private readonly links = new Map<number, Link>();

  constructor(T: Tone, depths: number[], bits: number, wet: number, reach = 1) {
    this.input = new T.Gain(1);
    this.output = new T.CrossFade(wet);
    this.wet = this.output.fade;
    this.input.connect(this.output.a);
    // the staircase's curve spans ±reach, so the signal is scaled into the waveshaper's ±1
    const scaled = reach === 1 ? this.input : new T.Gain(1 / reach);
    if (scaled !== this.input) this.input.connect(scaled);
    for (const depth of depths) {
      const step = pow(0.5, depth - 1);
      const level = new T.Gain(depth === bits ? 1 : 0).connect(this.output.b);
      const shaper = new T.WaveShaper(curve((x) => step * Math.floor((x * reach) / step + 0.5), CRUSH_POINTS)).connect(level);
      this.links.set(depth, link(scaled, shaper));
      this.levels.set(depth, level);
    }
  }

  /** The link of a depth's waveshaper. */
  link(depth: number): Link {
    return this.links.get(depth)!;
  }

  /** The links of every depth but `depth`. */
  others(depth: number): Link[] {
    return [...this.links].filter(([d]) => d !== depth).map(([, l]) => l);
  }

  /** From audio time `t` on the signal is crushed to `bits` (one of the depths it was made with). */
  depth(bits: number, t: number) {
    for (const [depth, level] of this.levels) level.gain.setValueAtTime(depth === bits ? 1 : 0, t);
  }
}

/** The rumble's reverb: its decay and pre-delay (s). */
const RUMBLE_DECAY = 3.5;
const RUMBLE_PREDELAY = 0.01;

/**
 * A reverb with one channel: white noise falling away over `decay` seconds after RUMBLE_PREDELAY,
 * the impulse response Tone's Reverb renders (a curve towards silence, its time constant
 * ln(decay + 1) / ln 200, cut to silence in a straight line over the last tenth), in one channel
 * instead of two. The rumble is mono anyway (see Band); a convolution of one channel costs the
 * audio thread half of two, and its 3.5 s are the band's longest. Its input is mixed down to one
 * channel (the kick's click is stereo noise), else the browser convolves each of two.
 */
function monoReverb(T: Tone, decay: number): ConvolverNode {
  const context = T.getContext();
  const rate = context.sampleRate;
  const length = Math.ceil((decay + RUMBLE_PREDELAY) * rate);
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const constant = log(decay + 1) / log(200);
  const hold = RUMBLE_PREDELAY + 0.9 * decay;
  const held = exp(-(0.9 * decay) / constant);
  for (let i = Math.round(RUMBLE_PREDELAY * rate); i < length; i++) {
    const t = i / rate;
    const envelope = t < hold ? exp(-(t - RUMBLE_PREDELAY) / constant) : held * Math.max(0, (RUMBLE_PREDELAY + decay - t) / (0.1 * decay));
    data[i] = (Math.random() * 2 - 1) * envelope;
  }
  const reverb = context.createConvolver();
  reverb.channelCount = 1;
  reverb.channelCountMode = 'explicit';
  reverb.buffer = buffer;
  return reverb;
}

/** The rendered words of the voices (see tools/voice/render.ts). */
export interface Voice {
  /** The regime's words and the announcer's, decoded: the radio places them on its beat. */
  buffer: AudioBuffer;
  /** Where in the buffer each of them lies (start and length, s). */
  clips: Record<string, [number, number]>;
  /** How long each line of the flight computer and the campaign's people is (s). */
  lines: Record<string, number>;
  /** One of those lines, fetched and decoded as it is wanted; it starts `offset` seconds into the buffer. */
  line(key: string): Promise<{ buffer: AudioBuffer; offset: number }>;
  /** The lines recorded in a voice of their own (see tools/voice/takes.ts): played as they are, never at a rate of the cast's. */
  recorded: ReadonlySet<string>;
  /** Only the radio's sprite: the language's failed to load and is tried again (see loadVoice). */
  partial?: boolean;
}

/** A word on its way out, for the subtitles. */
export interface Spoken {
  line: string;
  language: Language;
  time: number;
  duration: number;
}

/**
 * The instruments of Radio 2584 and how one sixteenth step of a track is played on them.
 * Works on whatever Tone context is active, live or offline.
 *
 * The kick is a sine with a two-stage pitch drop, saturated hard, plus a noise click. A copy
 * of it feeds the rumble: a long reverb, distorted, low-passed to the sub range, ducked by
 * every kick so it swells in between. Bass and harmony pump with the kick as well. The
 * master ends in a soft clipper: loud, dense, never harsh digital clipping. The voice of the
 * regime and the announcer bypass the master filter, so they cut through every breakdown.
 */
export class Band {
  readonly output: ToneLib.Gain;
  /** Called when a voice line is scheduled, with its audio start time. */
  onSpeak: (spoken: Spoken) => void = () => {};

  private readonly T: Tone;
  private readonly glue: ToneLib.Compressor;
  private readonly voiceBus: ToneLib.Gain;
  private readonly master: ToneLib.Filter;
  private readonly musicLevel: ToneLib.Gain;
  private readonly pump: ToneLib.Gain;
  private readonly fxSend: ToneLib.Gain;
  private readonly echo: ToneLib.FeedbackDelay;
  private readonly echoSend: ToneLib.Gain;
  private readonly reverbs: ToneLib.Reverb[] = [];
  /** The connections a track's parts need, each wired only while the track plays the part (see wire). */
  private readonly links = {
    pedal: [] as Link[],
    chorus: [] as Link[],
    phaser: [] as Link[],
    flanger: [] as Link[],
    hoover: [] as Link[],
    french: [] as Link[],
    crush: [] as Link[],
    plainHats: [] as Link[],
    // the hats' crusher at its own depth, and at every other depth of a bit drop's fall
    crushDepth: [] as Link[],
    bitDrop: [] as Link[],
  };
  /** Links taken out of the mix whose notes are still ringing out (see Link.offAt). */
  private readonly leaving: Link[] = [];

  private readonly kickOsc: ToneLib.Oscillator;
  private readonly kickDrive: ToneLib.Gain;
  private readonly kickAmp: ToneLib.AmplitudeEnvelope;
  private readonly kickHighpass: ToneLib.Filter;
  private readonly kickShaper: ToneLib.WaveShaper;
  private readonly kickTone: ToneLib.Filter;
  private readonly rumbleLow: ToneLib.Filter;
  private readonly rumbleLevel: ToneLib.Gain;
  private readonly click: ToneLib.NoiseSynth;
  private readonly rumbleSend: ToneLib.Gain;
  private readonly rumbleDuck: ToneLib.Gain;

  private readonly hat: ToneLib.NoiseSynth;
  private readonly openHat: ToneLib.NoiseSynth;
  private readonly crush: Crusher;
  private readonly ride: ToneLib.NoiseSynth;
  private readonly clap: ToneLib.NoiseSynth;
  private readonly clapBody: ToneLib.Filter;
  private readonly clapSizzle: ToneLib.NoiseSynth;
  /** How much of the clap goes into the shared reverb. */
  private readonly clapRoom: ToneLib.Gain;
  private readonly perc: ToneLib.MembraneSynth;
  private readonly percCrush: Crusher;
  private readonly cowbell: ToneLib.PolySynth;
  private readonly clave: ToneLib.Synth;

  private readonly bass: ToneLib.MonoSynth;
  private readonly bassDrive: ToneLib.Gain;
  private readonly bassHighpass: ToneLib.Filter;
  private readonly bassEcho: ToneLib.FeedbackDelay;
  private readonly pedalSaws: [ToneLib.Oscillator, ToneLib.Oscillator];
  private readonly pedalFilter: ToneLib.Filter;
  private readonly pedalAmp: ToneLib.Gain;
  /** The pedal bass's timbre of the bar being played: the filter's tracking (times the note's frequency) and its sweep at a peak. */
  private pedalTrack: number = PEDAL_TRACK[0];
  private readonly pedalChorus: ToneLib.Chorus;
  private readonly pedalPhaser: ToneLib.Phaser;
  private readonly pedalFlanger: ToneLib.FeedbackDelay;
  private readonly pedalSub: ToneLib.MonoSynth;
  private readonly hook: ToneLib.MonoSynth;
  private readonly acid: ToneLib.MonoSynth;
  private readonly acidFilter: ToneLib.Filter;
  private readonly acidDrive: ToneLib.Gain;
  private readonly stab: ToneLib.PolySynth;
  private readonly stabDrive: ToneLib.Gain;
  private readonly french: ToneLib.PolySynth;
  private readonly frenchFilter: ToneLib.Filter;
  private readonly pad: ToneLib.PolySynth;
  private readonly hoover: ToneLib.MonoSynth;
  private readonly bell: ToneLib.FMSynth;
  private readonly arp: ToneLib.Synth;
  private readonly siren: ToneLib.Synth;
  private readonly glitchNoise: ToneLib.NoiseSynth;
  private readonly glitchBand: ToneLib.Filter;
  private readonly bomb: ToneLib.MembraneSynth;
  private readonly riser: ToneLib.NoiseSynth;
  private readonly riserFilter: ToneLib.Filter;
  private readonly impact: ToneLib.NoiseSynth;

  private readonly voiceIn: ToneLib.Gain;
  private readonly voiceEcho: ToneLib.Gain;
  private readonly announcerIn: ToneLib.Gain;
  private readonly announcerStatic: ToneLib.NoiseSynth;
  /** Until when the announcer's static is scheduled (s): its noise source only takes start times in order. */
  private staticUntil = 0;
  private voice: Voice | null = null;
  /** Until when a voice line (the regime's or the announcer's) is scheduled (audio time, s). */
  voiceUntil = 0;

  private flavor = '';
  /** Highpass of the bass; a breakdown lifts it, so the bass goes on without its low end. */
  private bassFloor = 60;

  constructor(T: Tone) {
    this.T = T;
    // master: filter -> level -> glue compressor -> soft clipper -> -1 dB ceiling
    this.output = new T.Gain(T.dbToGain(-1));
    const clipper = new T.WaveShaper(saturate(1.6), 4096).connect(this.output);
    clipper.oversample = OVERSAMPLE;
    // voices join after the glue compressor, so the music cannot squash them
    this.voiceBus = new T.Gain(1).connect(clipper);
    this.glue = new T.Compressor({ threshold: -14, ratio: 4, attack: 0.02, release: 0.12, knee: 6 }).connect(new T.Gain(0.9).connect(this.voiceBus));
    this.musicLevel = new T.Gain(1).connect(this.glue);
    this.master = new T.Filter({ frequency: 18000, type: 'lowpass', rolloff: -24, Q: 0 }).connect(this.musicLevel);
    this.pump = new T.Gain(1).connect(this.master);

    // shared effects: a reverb for space, a dotted-eighth echo. Both sit well behind the dry
    // parts: an echo as loud as its source smears every note across the beat. The echo
    // repeats twice audibly, and only above the bass.
    const space = this.reverb(T, 2.4);
    space.connect(this.master);
    this.fxSend = new T.Gain(REVERB_LEVEL).connect(space);
    this.echo = new T.FeedbackDelay({ delayTime: '8n.', feedback: ECHO_FEEDBACK, wet: 1 }).connect(new T.Filter({ type: 'highpass', frequency: 300, Q: 0 }).connect(this.master));
    this.echoSend = new T.Gain(ECHO_LEVEL).connect(this.echo);

    // kick: sine -> drive -> gabber shaper -> tame the fizz -> amplitude envelope
    const kickBus = new T.Gain(0.9).connect(this.master);
    this.kickHighpass = new T.Filter({ type: 'highpass', frequency: 10, Q: 0 }).connect(kickBus);
    this.kickAmp = new T.AmplitudeEnvelope({ attack: 0.001, decay: 0.01, sustain: 0.75, release: 0.03 }).connect(this.kickHighpass);
    this.kickTone = new T.Filter({ type: 'lowpass', frequency: 7900, Q: 0 }).connect(this.kickAmp);
    this.kickShaper = new T.WaveShaper(gabber, 4096).connect(this.kickTone);
    this.kickShaper.oversample = OVERSAMPLE;
    this.kickDrive = new T.Gain(1).connect(this.kickShaper);
    this.kickOsc = new T.Oscillator({ type: 'sine', frequency: 55 }).connect(this.kickDrive);
    this.kickOsc.start();
    this.click = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.0005, decay: 0.012, sustain: 0 }, volume: -14 })
      .connect(new T.Filter({ type: 'bandpass', frequency: 3000, Q: 1 }).connect(this.kickHighpass));

    // rumble: kick -> long reverb -> distortion -> sub band -> mono -> ducked by the kick
    this.rumbleLevel = new T.Gain(0.75).connect(this.master);
    this.rumbleDuck = new T.Gain(1).connect(this.rumbleLevel);
    // the mono reverb's one tail, distorted, sounds as loud as the mean of a stereo reverb's two
    // decorrelated tails distorted each (the level the rumble is tuned to) only 3 dB down
    const rumbleMono = new T.Mono().connect(new T.Gain(Math.SQRT1_2).connect(this.rumbleDuck));
    const rumbleHigh = new T.Filter({ type: 'highpass', frequency: 30, Q: 0 }).connect(rumbleMono);
    this.rumbleLow = new T.Filter({ type: 'lowpass', frequency: 170, rolloff: -24, Q: 0 }).connect(rumbleHigh);
    const rumbleGrit = new T.WaveShaper(saturate(6), 2048).connect(this.rumbleLow);
    const rumbleVerb = monoReverb(T, RUMBLE_DECAY);
    rumbleVerb.connect(new T.Gain(3).connect(rumbleGrit).input);
    this.rumbleSend = new T.Gain(0);
    this.rumbleSend.connect(rumbleVerb);
    kickBus.connect(this.rumbleSend);

    // hats, ride, clap, percussion, metal
    const hatBus = new T.Gain(1).connect(this.master);
    // the hats' crusher: HAT_BITS, and every depth from 12 to 3 for a bit drop's fall (see surprise)
    this.crush = new Crusher(T, [12, 11, 10, 9, 8, 7, 6, 5, 4, 3], HAT_BITS, 0);
    // the hats run through the crusher only in a track that crushes them (see prepare)
    const hatTone = new T.Filter({ type: 'highpass', frequency: 8200, Q: 0 });
    const openHatTone = new T.Filter({ type: 'highpass', frequency: 7600, Q: 0 });
    this.hat = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.03, sustain: 0 }, volume: -15 }).connect(hatTone);
    this.openHat = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.002, decay: 0.24, sustain: 0 }, volume: -17 }).connect(openHatTone);
    this.links.crush.push(link(hatTone, this.crush.input), link(openHatTone, this.crush.input), link(this.crush.output, hatBus));
    this.links.plainHats.push(link(hatTone, hatBus), link(openHatTone, hatBus));
    this.links.crushDepth.push(this.crush.link(HAT_BITS));
    this.links.bitDrop.push(...this.crush.others(HAT_BITS));
    // ride: noise through two resonant bands, a metallic shimmer that can retrigger any time
    this.ride = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.35, sustain: 0 }, volume: -12 });
    this.ride.fan(
      new T.Filter({ type: 'bandpass', frequency: 5200, Q: 6 }).connect(hatBus),
      new T.Filter({ type: 'bandpass', frequency: 7400, Q: 8 }).connect(hatBus),
    );

    const clapDrive = new T.WaveShaper(saturate(3), 1024).connect(this.master);
    this.clapRoom = new T.Gain(1).connect(this.fxSend);
    clapDrive.connect(this.clapRoom);
    this.clapBody = new T.Filter({ type: 'bandpass', frequency: 1250, Q: 1 }).connect(clapDrive);
    this.clap = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.11, sustain: 0 }, volume: -11 }).connect(this.clapBody);
    // drive's clap has a sizzle above its body, up to 14 kHz (see DRIVE_CLAP)
    this.clapSizzle = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: DRIVE_CLAP.length, sustain: 0, decayCurve: 'linear' }, volume: DRIVE_CLAP.level - DRIVE_CLAP.sizzle })
      .connect(new T.Filter({ type: 'highpass', frequency: 2000, Q: 0 }).connect(clapDrive));

    this.percCrush = new Crusher(T, [5], 5, 0);
    this.wire([this.percCrush.link(5)], true);
    this.percCrush.output.connect(this.master);
    this.percCrush.output.connect(this.echoSend);
    this.perc = new T.MembraneSynth({ pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 }, volume: -15 })
      .connect(new T.Filter({ type: 'highpass', frequency: 120, Q: 0 }).connect(this.percCrush.input));
    // 808-style cowbell: two square tones at 587 and 845 Hz through a band at 2.64 kHz
    const metalBand = new T.Filter({ type: 'bandpass', frequency: 2640, Q: 3 }).connect(this.percCrush.input);
    this.cowbell = onTime(new T.PolySynth(T.Synth, { oscillator: { type: 'square' }, envelope: { attack: 0.001, decay: 0.22, sustain: 0, release: 0.05 }, volume: -22 })).connect(metalBand);
    // clave: a short triangle click, woody
    this.clave = new T.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.01 }, volume: -14 }).connect(this.percCrush.input);

    // bass: saw -> filter envelope -> highpass (the rumble owns the sub) -> drive; a 16th echo for moroder pulses
    const bassShaper = new T.WaveShaper(saturate(3), 2048).connect(this.pump);
    this.bassEcho = new T.FeedbackDelay({ delayTime: '16n', feedback: 0, wet: 0 }).connect(bassShaper);
    this.bassDrive = new T.Gain(1).connect(this.bassEcho);
    this.bassHighpass = new T.Filter({ type: 'highpass', frequency: 60, Q: 0 }).connect(this.bassDrive);
    this.bass = new T.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', rolloff: -24, Q: 2 },
      envelope: { attack: 0.002, decay: 0.15, sustain: 0.5, release: 0.04 },
      filterEnvelope: { attack: 0.002, decay: 0.12, sustain: 0.2, release: 0.05, baseFrequency: 140, octaves: 3.5 },
      volume: -9,
    }).connect(this.bassHighpass);

    // the pedal bass (drive's analog bassline, see PEDAL_TRACK): two free-running saws through a
    // steep low-pass that every note snaps open, into its amplitude, then one effect of three
    // (chorus, phaser, a flanger: a short delay swept slowly) and hardly any drive
    // (the one effect of the track, see Song.fx: the others are never wet in it and left out of
    // the mix, their inputs and their outputs)
    const pedalWarmth = new T.WaveShaper(saturate(1.3), 2048);
    this.links.pedal.push(link(pedalWarmth, this.pump));
    this.pedalFlanger = new T.FeedbackDelay({ delayTime: PEDAL_FLANGE[1], feedback: 0.6, wet: 0 });
    new T.LFO({ frequency: 0.3, min: PEDAL_FLANGE[0], max: PEDAL_FLANGE[1] }).connect(this.pedalFlanger.delayTime).start();
    this.pedalPhaser = new T.Phaser({ frequency: 0.2, octaves: 3, baseFrequency: 400, Q: 6, wet: 0 });
    this.pedalChorus = new T.Chorus({ frequency: 0.8, delayTime: 3.5, depth: PEDAL_CHORUS_DEPTH, spread: 180, wet: 0 });
    this.pedalChorus.start();
    this.pedalAmp = new T.Gain(0);
    this.links.chorus.push(link(this.pedalAmp, this.pedalChorus), link(this.pedalChorus, pedalWarmth));
    this.links.phaser.push(link(this.pedalAmp, this.pedalPhaser), link(this.pedalPhaser, pedalWarmth));
    this.links.flanger.push(link(this.pedalAmp, this.pedalFlanger), link(this.pedalFlanger, pedalWarmth));
    this.pedalFilter = new T.Filter({ type: 'lowpass', frequency: 600, rolloff: -24, Q: PEDAL_Q }).connect(this.pedalAmp);
    const sawLevel = new T.Gain(0.5).connect(this.pedalFilter);
    this.pedalSaws = [0, 1].map(() => new T.Oscillator({ type: 'sawtooth', frequency: 65 }).connect(sawLevel).start()) as [ToneLib.Oscillator, ToneLib.Oscillator];
    // drive's hook in its finale: a bright, brassy lead (three detuned saws whose filter swells
    // open a little late on every note, as a brass section's does), through a slow chorus, with
    // echo and some reverb
    // (only a pedal bass's loop has a hook: its melody notes)
    const hookOut = new T.Chorus({ frequency: 0.6, delayTime: 4, depth: 0.3, spread: 180, wet: 0.4 });
    hookOut.start();
    this.links.pedal.push(link(hookOut, this.pump), link(hookOut, this.echoSend), link(hookOut, this.fxSend));
    this.hook = new T.MonoSynth({
      oscillator: { type: 'fatsawtooth', count: 3, spread: 20 },
      portamento: 0.02,
      filter: { type: 'lowpass', rolloff: -24, Q: 1 },
      envelope: { attack: 0.03, decay: 0.3, sustain: 0.8, release: 0.25 },
      filterEnvelope: { attack: 0.04, decay: 0.4, sustain: 0.6, release: 0.3, baseFrequency: 500, octaves: 3.5 },
      volume: -15,
    }).connect(hookOut);

    // its lower wave: a square an octave under the pedal, only the sub range of it
    this.pedalSub = new T.MonoSynth({
      oscillator: { type: 'square' },
      filter: { type: 'lowpass', rolloff: -24, Q: 0 },
      envelope: { attack: 0.003, decay: 0.2, sustain: 0.8, release: 0.05 },
      filterEnvelope: { attack: 0.003, decay: 0.1, sustain: 1, release: 0.05, baseFrequency: 220, octaves: 0 },
      volume: -11,
    });
    const subLow = new T.Filter({ type: 'highpass', frequency: 30, Q: 0 });
    this.pedalSub.connect(subLow);
    this.links.pedal.push(link(subLow, this.pump));

    // acid: saw/square -> resonant squelch filter -> drive, with echo
    const acidShaper = new T.WaveShaper(saturate(4), 2048).connect(this.pump);
    acidShaper.connect(this.echoSend);
    this.acidDrive = new T.Gain(1).connect(acidShaper);
    this.acidFilter = new T.Filter({ type: 'lowpass', frequency: 800, rolloff: -24, Q: 9 }).connect(new T.Filter({ type: 'highpass', frequency: 140, Q: 0 }).connect(this.acidDrive));
    this.acid = new T.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', Q: 0, rolloff: -12 },
      envelope: { attack: 0.003, decay: 0.2, sustain: 0.6, release: 0.03 },
      filterEnvelope: { attack: 0.001, decay: 0.1, sustain: 1, release: 0.1, baseFrequency: 20000, octaves: 0 },
      volume: -13,
    }).connect(this.acidFilter);

    // stabs: fat saws -> drive -> echo and reverb
    const stabShaper = new T.WaveShaper(saturate(3), 2048).connect(new T.Filter({ type: 'lowpass', frequency: 3800, Q: 0 }).connect(this.pump));
    stabShaper.connect(this.echoSend);
    stabShaper.connect(this.fxSend);
    this.stabDrive = new T.Gain(1).connect(stabShaper);
    this.stab = onTime(new T.PolySynth(T.Synth, { oscillator: { type: 'fatsawtooth', count: 3, spread: 30 }, envelope: { attack: 0.002, decay: 0.17, sustain: 0, release: 0.1 }, volume: -19 })).connect(this.stabDrive);

    // french touch: a chord loop through a phaser and a filter that opens and closes over 8 bars
    this.frenchFilter = new T.Filter({ type: 'lowpass', frequency: 600, rolloff: -24, Q: 4 });
    this.links.french.push(link(this.frenchFilter, this.pump));
    const phaser = new T.Phaser({ frequency: 0.3, octaves: 3, baseFrequency: 350, wet: 0.5 }).connect(this.frenchFilter);
    this.french = onTime(new T.PolySynth(T.Synth, { oscillator: { type: 'fatsawtooth', count: 2, spread: 18 }, envelope: { attack: 0.004, decay: 0.2, sustain: 0.35, release: 0.08 }, volume: -16 })).connect(phaser);

    // motorik pad: slow, wide, under the machines
    const padTone = new T.Filter({ type: 'lowpass', frequency: 1800, Q: 0 }).connect(this.pump);
    padTone.connect(this.fxSend);
    this.pad = onTime(new T.PolySynth(T.Synth, { oscillator: { type: 'fatsawtooth', count: 3, spread: 24 }, envelope: { attack: 0.8, decay: 0.5, sustain: 0.7, release: 1.5 }, volume: -25 })).connect(padTone);

    // hoover: pulse width modulation, gliding, chorus
    const chorus = new T.Chorus({ frequency: 1.5, delayTime: 3.5, depth: 0.7, spread: 180, wet: 0.5 });
    this.links.hoover.push(link(chorus, this.pump), link(chorus, this.fxSend));
    chorus.start();
    this.hoover = new T.MonoSynth({
      oscillator: { type: 'pwm', modulationFrequency: 6 },
      portamento: 0.12,
      filter: { type: 'lowpass', Q: 1, rolloff: -12 },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.8, release: 0.25 },
      filterEnvelope: { attack: 0.02, decay: 0.4, sustain: 0.6, release: 0.3, baseFrequency: 900, octaves: 2.5 },
      volume: -17,
    }).connect(chorus);

    // FM bell: inharmonic partials that die away fast, with echo
    const bellOut = new T.Gain(1).connect(this.pump);
    bellOut.connect(this.echoSend);
    this.bell = new T.FMSynth({
      harmonicity: 3.5,
      modulationIndex: 14,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.6, sustain: 0, release: 0.4 },
      modulationEnvelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.2 },
      volume: -14,
    }).connect(bellOut);

    // motorik arpeggio: short square plings
    const arpOut = new T.Filter({ type: 'lowpass', frequency: 4200, Q: 0 }).connect(this.pump);
    arpOut.connect(this.echoSend);
    this.arp = new T.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.002, decay: 0.09, sustain: 0.05, release: 0.05 }, volume: -20 }).connect(arpOut);

    // surprises: an air-raid siren, a bomb into the reverb
    const sirenOut = new T.Gain(1).connect(this.master);
    sirenOut.connect(this.echoSend);
    this.siren = new T.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.05, decay: 0.1, sustain: 1, release: 0.3 }, volume: -22 }).connect(sirenOut);
    const bombOut = new T.Gain(1).connect(this.master);
    bombOut.connect(new T.Gain(2).connect(this.fxSend));
    this.bomb = new T.MembraneSynth({ pitchDecay: 0.3, octaves: 6, envelope: { attack: 0.001, decay: 1.2, sustain: 0, release: 0.3 }, volume: -6 }).connect(bombOut);
    // a glitch: bursts of white noise through a band that climbs as they follow each other
    this.glitchBand = new T.Filter({ type: 'bandpass', frequency: GLITCH_BANDS[0], Q: 1.2 }).connect(this.master);
    this.glitchBand.connect(new T.Gain(0.5).connect(this.echoSend));
    this.glitchNoise = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.02, sustain: 1, release: 0.01 }, volume: -16 }).connect(this.glitchBand);

    // transitions: a noise riser into the drop, a crash on the first beat after it
    this.riserFilter = new T.Filter({ type: 'highpass', frequency: 1000, Q: 1 }).connect(this.master);
    this.riserFilter.connect(this.fxSend);
    this.riser = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 3, decay: 0.1, sustain: 1, release: 0.05 }, volume: -20 }).connect(this.riserFilter);
    const impactTone = new T.Filter({ type: 'lowpass', frequency: 6000, Q: 0 }).connect(this.master);
    impactTone.connect(this.fxSend);
    this.impact = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 1.3, sustain: 0, release: 0.1 }, volume: -13 }).connect(impactTone);

    // the regime's voice: the clear voice carries the words, a little ring modulation, crush and
    // grit only color it. A compressor makes it loud instead of the master clipper, which would
    // smear the consonants. Past the master filter; echo throws on the last word.
    const voiceOut = new T.Gain(1.6).connect(this.voiceBus);
    const voiceLevel = new T.Compressor({ threshold: -26, ratio: 4, attack: 0.003, release: 0.08, knee: 6 }).connect(voiceOut);
    const voiceGrit = new T.Chebyshev({ order: 3, wet: 0.1 }).connect(voiceLevel);
    voiceGrit.connect(new T.Gain(0.25).connect(this.fxSend));
    const voiceCrush = new Crusher(T, [8], 8, 0.1, VOICE_REACH);
    this.wire([voiceCrush.link(8)], true);
    voiceCrush.output.connect(voiceGrit);
    // presence around 2.5 kHz, where the consonants live
    const voicePresence = new T.Filter({ type: 'peaking', frequency: 2500, Q: 0.9, gain: 4 }).connect(voiceCrush.input);
    const voiceHigh = new T.Filter({ type: 'highpass', frequency: 160, Q: 0 }).connect(voicePresence);
    const ring = new T.Gain(0).connect(new T.Gain(0.15).connect(voiceHigh));
    new T.Oscillator({ type: 'square', frequency: 62 }).connect(ring.gain).start();
    this.voiceIn = new T.Gain(0.8);
    this.voiceIn.connect(ring);
    this.voiceIn.connect(voiceHigh);
    this.voiceEcho = new T.Gain(0).connect(this.echoSend);
    voiceGrit.connect(this.voiceEcho);

    // the announcer: a radio band, a touch of drive, static at the start and the end. His
    // clips are rendered quieter than the music: he is driven hard into his compressor and
    // stands well above the track, which steps far back while he talks (see announce)
    const announcerOut = new T.Gain(ANNOUNCER_LEVEL).connect(this.voiceBus);
    const announcerLevel = new T.Compressor({ threshold: -30, ratio: 6, attack: 0.003, release: 0.08, knee: 6 }).connect(announcerOut);
    const announcerBand = new T.Filter({ type: 'lowpass', frequency: 4500, Q: 0.5 }).connect(new T.WaveShaper(saturate(1.3), 1024).connect(announcerLevel));
    this.announcerIn = new T.Gain(ANNOUNCER_DRIVE).connect(new T.Filter({ type: 'highpass', frequency: 300, Q: 0 }).connect(announcerBand));
    this.announcerStatic = new T.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.005, decay: 0.25, sustain: 0, release: 0.05 }, volume: -18 })
      .connect(new T.Filter({ type: 'bandpass', frequency: 2500, Q: 1.5 }).connect(announcerOut));
  }

  private reverb(T: Tone, decay: number) {
    const reverb = new T.Reverb({ decay, preDelay: 0.01, wet: 1 });
    this.reverbs.push(reverb);
    return reverb;
  }

  /** Resolves when the reverbs' impulse responses are rendered. */
  async ready(): Promise<void> {
    await Promise.all(this.reverbs.map((r) => r.ready));
  }

  setVoice(voice: Voice) {
    this.voice = voice;
  }

  /** Sets the sound of a track's flavor; the old track's last notes end by audio time `from`. */
  prepare(song: Song, from = 0) {
    // the echoes sit on the track's own grid: a dotted eighth, and a sixteenth for the bass
    const beat = 60 / song.bpm;
    this.echo.delayTime.value = beat * 0.75;
    this.bassEcho.delayTime.value = beat / 4;
    // every track has its own kick and rumble
    this.kickShaper.curve = KICK_CURVES[song.kick.shape];
    this.kickTone.frequency.value = song.kick.tone;
    this.rumbleLow.frequency.value = song.kick.rumbleCut;
    this.rumbleLevel.gain.value = 0.75 * song.kick.rumbleLevel;
    // a drive kick's body dies away in a long sub tail, the others stop short
    this.kickAmp.release = song.kick.release;
    // drive's clap is a plateau that stands out, the others' a short burst into the reverb
    const drive = song.flavor === 'drive';
    this.clap.envelope.decay = drive ? DRIVE_CLAP.length : CLAP.length;
    this.clap.envelope.decayCurve = drive ? 'linear' : 'exponential';
    this.clap.volume.value = drive ? DRIVE_CLAP.level : CLAP.level;
    this.clapBody.Q.value = drive ? DRIVE_CLAP.Q : CLAP.Q;
    this.clapRoom.gain.value = drive ? DRIVE_CLAP.room : CLAP.room;
    // only the parts the track plays are in the mix; a part it does not play rings out the old
    // track's notes first. A sound that only changes its way (the pedal's effect, the hats with or
    // without the crusher) changes it at once: both ways open would double it.
    const tail = from + LINK_TAIL;
    const pedal = song.bassStyle === 'pedal';
    this.wire(this.links.pedal, pedal, tail);
    for (const fx of ['chorus', 'phaser', 'flanger'] as const) this.wire(this.links[fx], pedal && song.fx === fx, pedal ? -Infinity : tail);
    this.wire(this.links.hoover, song.lead === 'hoover', tail);
    this.wire(this.links.french, song.flavor === 'french', tail);
    const crushed = song.flavor === 'industrial' || song.flavor === 'ebm' || song.surprises.some((s) => s.type === 'bitDrop');
    this.wire(this.links.crush, crushed);
    this.wire(this.links.plainHats, !crushed);
    this.wire(this.links.crushDepth, crushed, tail);
    this.wire(this.links.bitDrop, false, tail);
    if (this.flavor === song.flavor) return;
    this.flavor = song.flavor;
    this.crush.wet.value = this.hatCrush();
    this.percCrush.wet.value = this.hatCrush() > 0 || song.flavor === 'schranz' ? 0.8 : 0.2;
    this.acid.oscillator.type = song.flavor === 'acid' ? 'sawtooth' : 'square';
    // when the acid carries the track, the bass makes room above the rumble
    this.bassFloor = song.flavor === 'acid' ? 150 : 60;
  }

  /** Wires the connections into the mix at once, or out of it from audio time `at` on (at once without one). */
  private wire(links: Link[], on: boolean, at = -Infinity) {
    for (const l of links) {
      if (on) {
        l.offAt = Infinity;
        if (!l.on) l.from.connect(l.to);
        l.on = true;
      } else if (l.on && at < l.offAt) {
        if (l.offAt === Infinity) this.leaving.push(l);
        l.offAt = at;
      }
    }
    if (!on) this.unwire(this.clock);
  }

  /** The audio clock of the context the band plays in (s). */
  private get clock(): number {
    return (this.output.context.rawContext as BaseAudioContext).currentTime;
  }

  /** Takes the links whose notes have rung out by audio time `now` out of the mix. */
  private unwire(now: number) {
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const l = this.leaving[i];
      if (l.offAt > now && l.offAt !== Infinity) continue;
      // wired in again meanwhile, it stays
      if (l.offAt !== Infinity) {
        l.from.disconnect(l.to);
        l.on = false;
        l.offAt = Infinity;
      }
      this.leaving.splice(i, 1);
    }
  }

  /** How much of the hats goes through the bit crusher: much in the industrial flavors, none in the rest. */
  private hatCrush() {
    return this.flavor === 'industrial' || this.flavor === 'ebm' ? 0.55 : 0;
  }

  /** Plays sixteenth number `step` of the track at audio time `time`. */
  play(song: Song, step: number, time: number) {
    const events = stepEvents(song, step);
    const info = events.info;
    const pos = step % STEPS_PER_BAR;
    const bar = barSeconds(song);
    const sixteenth = bar / STEPS_PER_BAR;
    const beat = sixteenth * 4;
    const t = time + (pos % 2 === 1 ? song.swing * sixteenth : 0);
    if (this.leaving.length) this.unwire(this.clock);

    if (pos === 0) this.startBar(song, info, time, bar);
    if (info.fill?.type === 'tapeStop' && pos === info.fill.from) this.tapeStop(time, beat * 2);

    if (events.kick) {
      this.kick(song, t, events.kick, info.drive, info.fill?.type === 'stutter' && pos >= 12 ? (pos - 11) * -200 : 0);
      // rumble and harmony duck under the kick and swell back before the next one
      this.rumbleDuck.gain.cancelAndHoldAtTime(t);
      this.rumbleDuck.gain.linearRampToValueAtTime(0, t + 0.004);
      this.rumbleDuck.gain.linearRampToValueAtTime(1, t + song.kick.swell * beat);
      this.pump.gain.cancelAndHoldAtTime(t);
      this.pump.gain.linearRampToValueAtTime(song.pump, t + 0.004);
      this.pump.gain.linearRampToValueAtTime(1, t + 0.45 * beat);
    }
    if (events.clap) {
      // a clap is several hands: bursts a few milliseconds apart (see CLAP, DRIVE_CLAP)
      if (song.flavor === 'drive') {
        for (let i = 0; i < 4; i++) this.clap.triggerAttackRelease(0.1, t + i * DRIVE_CLAP.spacing, events.clap);
        this.clapSizzle.triggerAttackRelease(DRIVE_CLAP.length, t, events.clap);
      } else for (const offset of CLAP.offsets) this.clap.triggerAttackRelease(0.1, t + offset, events.clap);
    }
    if (events.hat) this.hat.triggerAttackRelease(0.03, t, events.hat);
    if (events.openHat) this.openHat.triggerAttackRelease(0.2, t + 0.004, events.openHat);
    if (events.ride) this.ride.triggerAttackRelease(0.1, t, events.ride);
    if (events.perc) this.perc.triggerAttackRelease(midiToHz(events.perc.note), 0.1, t, events.perc.velocity);
    if (events.metal) {
      if (events.metal.kind === 'cowbell') this.cowbell.triggerAttackRelease([587, 845], 0.08, t, events.metal.velocity);
      else this.clave.triggerAttackRelease(2500, 0.03, t, events.metal.velocity);
    }

    if (events.bass && info.bassStyle === 'pedal') {
      const hit = events.bass;
      this.pedalNote(song, step, info, midiToHz(hit.note), sixteenth * hit.length * PEDAL_GATE, t, hit.velocity);
    } else if (events.bass) this.bass.triggerAttackRelease(midiToHz(events.bass.note), sixteenth * (info.bassStyle === 'ebm' ? 0.6 : 0.8), t, events.bass.velocity);
    if (events.sub) this.pedalSub.triggerAttackRelease(midiToHz(events.sub.note), sixteenth * events.sub.length * PEDAL_GATE, t, events.sub.velocity);
    if (events.acid) this.playAcid(song, events.acid.note, events.acid.accent, events.acid.slide, step, t, sixteenth, info);

    if (events.chord) {
      const notes = events.chord.notes.map(midiToHz);
      const length = sixteenth * events.chord.length;
      if (song.flavor === 'french' && info.layers.chords) this.french.triggerAttackRelease(notes, length, t, events.chord.velocity);
      else if (events.chord.length > 4) this.pad.triggerAttackRelease(notes, length, t, events.chord.velocity);
      else this.stab.triggerAttackRelease(notes, length, t, events.chord.velocity);
    }
    if (events.lead) {
      const frequency = midiToHz(events.lead.note);
      const length = sixteenth * events.lead.length * 0.95;
      if (events.lead.melody) this.hook.triggerAttackRelease(frequency, length, t, events.lead.velocity);
      else if (song.lead === 'hoover') this.hoover.triggerAttackRelease(frequency, length, t, events.lead.velocity);
      else if (song.lead === 'bell') this.bell.triggerAttackRelease(frequency, length, t, events.lead.velocity);
      else this.arp.triggerAttackRelease(frequency, sixteenth * 0.8, t, events.lead.velocity);
    }
  }

  /**
   * Joins a track in the middle of a bar (a start, a jump of the shared clock): the bar's
   * sound is set up from now on, its downbeat events (voice, riser, surprise) are gone.
   */
  joinBar(song: Song, step: number, time: number) {
    const bar = barSeconds(song);
    const rest = bar * (1 - (step % STEPS_PER_BAR) / STEPS_PER_BAR);
    this.setUpBar(song, stepEvents(song, step).info, time, rest);
  }

  private startBar(song: Song, info: BarInfo, t: number, bar: number) {
    this.setUpBar(song, info, t, bar);
    if (info.riserBars) {
      const length = bar * info.riserBars;
      this.riserFilter.frequency.setValueAtTime(1000, t);
      this.riserFilter.frequency.exponentialRampToValueAtTime(10000, t + length);
      this.riser.triggerAttackRelease(length - bar / 4, t, 0.9);
    }
    if (info.impact) this.impact.triggerAttackRelease(1.2, t, 1);
    if (info.surprise) this.surprise(song, info, t, bar);
    // one voice at a time: a line planned while another still talks (the station's name, late
    // on joining a track) is left out
    if (info.voice && t >= this.voiceUntil) this.speak(info.voice, t, bar / 8);
  }

  /** The sound of a bar from t on, for the `bar` seconds it has left: filters, drive, sends. */
  private setUpBar(song: Song, info: BarInfo, t: number, bar: number) {
    // the pedal bass's timbre: how far its filter tracks over the note (see PEDAL_TRACK), its
    // resonance up at a peak; its effect on or off (see BarInfo.tone)
    this.pedalTrack = PEDAL_TRACK[0] + (PEDAL_TRACK[1] - PEDAL_TRACK[0]) * Math.max(0, Math.min(1, info.tone));
    this.pedalFilter.Q.setValueAtTime(info.resonance ? PEDAL_Q_UP : PEDAL_Q, t);
    this.pedalChorus.wet.setValueAtTime(info.fx && song.fx === 'chorus' ? PEDAL_WET.chorus : 0, t);
    this.pedalPhaser.wet.setValueAtTime(info.fx && song.fx === 'phaser' ? PEDAL_WET.phaser : 0, t);
    this.pedalFlanger.wet.setValueAtTime(info.fx && song.fx === 'flanger' ? PEDAL_WET.flanger : 0, t);
    this.master.frequency.cancelAndHoldAtTime(t);
    this.master.frequency.exponentialRampToValueAtTime(cutoff(info.brightness), t + bar);
    this.bassHighpass.frequency.setValueAtTime(info.section.kind === 'break' ? 380 : this.bassFloor, t);
    // a fake drop: the kick comes back without its low end
    this.kickHighpass.frequency.setValueAtTime(info.section.fake ? 250 : 10, t);
    this.rumbleSend.gain.setValueAtTime(info.section.fake ? 0 : info.layers.rumble ? 1 : 0, t);
    this.bassEcho.wet.setValueAtTime(info.bassStyle === 'moroder' ? 0.6 : 0, t);
    const drive = info.drive;
    this.kickDrive.gain.setValueAtTime(0.25 + 0.75 * drive, t);
    this.bassDrive.gain.setValueAtTime(0.5 + 1.5 * drive, t);
    this.acidDrive.gain.setValueAtTime(0.6 + 1.6 * drive, t);
    this.stabDrive.gain.setValueAtTime(0.6 + 1.4 * drive, t);
    // the french filter opens over four bars and closes over the next four
    const open = opening(info.sweep);
    const next = opening(info.sweep + 1 / 8);
    this.frenchFilter.frequency.setValueAtTime(400 + 5200 * open * open, t);
    this.frenchFilter.frequency.linearRampToValueAtTime(400 + 5200 * next * next, t + bar);
  }

  private surprise(song: Song, info: BarInfo, t: number, bar: number) {
    const s = info.surprise!;
    switch (s.type) {
      case 'delayThrow':
        // the echo swells into feedback over the bar and is cut on the next downbeat
        this.echo.feedback.setValueAtTime(ECHO_FEEDBACK, t);
        this.echo.feedback.linearRampToValueAtTime(0.8, t + bar);
        this.echoSend.gain.setValueAtTime(ECHO_LEVEL, t);
        this.echoSend.gain.linearRampToValueAtTime(ECHO_LEVEL * 3, t + bar);
        this.echo.feedback.setValueAtTime(ECHO_FEEDBACK, t + bar + 0.1);
        this.echoSend.gain.setValueAtTime(ECHO_LEVEL, t + bar + 0.1);
        break;
      case 'siren': {
        // an air-raid siren rising and falling over two bars
        const base = midiToHz(song.root + 48);
        this.siren.triggerAttackRelease(base, bar * 2, t, 0.8);
        for (let i = 0; i < 4; i++) {
          this.siren.frequency.linearRampToValueAtTime(base * 1.6, t + (i + 0.5) * (bar / 2));
          this.siren.frequency.linearRampToValueAtTime(base, t + (i + 1) * (bar / 2));
        }
        break;
      }
      case 'bomb':
        this.bomb.triggerAttackRelease(midiToHz(song.root - 12), 1, t, 1);
        break;
      case 'glitch': {
        const sixteenth = bar / STEPS_PER_BAR;
        let storm = 0;
        for (let b = 0; b < s.bars; b++) {
          glitchSteps(song, s.bar + b).forEach((intensity, step) => {
            if (intensity < GLITCH_MAX) {
              storm = 0;
              return;
            }
            const at = t + (b * STEPS_PER_BAR + step) * sixteenth;
            this.glitchBand.frequency.setValueAtTime(GLITCH_BANDS[Math.min(storm++, GLITCH_BANDS.length - 1)], at);
            this.glitchNoise.triggerAttackRelease(sixteenth * GLITCH_BURST, at, 0.8);
          });
        }
        break;
      }
      case 'bitDrop':
        // the drums lose their bits for a bar: from 12 down to 3, a bit at a time over three quarters of it
        // its depths are in the mix for the bar alone
        this.wire(this.links.bitDrop, true);
        this.wire(this.links.bitDrop, false, t + bar + 0.1);
        this.crush.wet.setValueAtTime(1, t);
        for (let bits = 12; bits >= 3; bits--) this.crush.depth(bits, t + ((12 - bits) / 9) * bar * 0.75);
        this.crush.depth(HAT_BITS, t + bar);
        this.crush.wet.setValueAtTime(this.hatCrush(), t + bar);
        break;
      default:
        break;
    }
  }

  /** The tape stop that runs or ran last (context time, s): a pedal note struck in it starts as low as the record is by then. */
  private slide = { from: Infinity, until: Infinity };

  /** The record slows down: every tonal part slides two octaves down, the level falls away. */
  private tapeStop(t: number, length: number) {
    this.slide = { from: t, until: t + length };
    const tonal = [this.bass, ...this.pedalSaws, this.pedalSub, this.hook, this.acid, this.hoover, this.bell, this.arp];
    for (const synth of tonal) {
      // cents are already logarithmic: a straight line in cents is the slowing record
      synth.detune.setValueAtTime(0, t);
      synth.detune.linearRampToValueAtTime(-2400, t + length);
    }
    this.musicLevel.gain.setValueAtTime(1, t);
    this.musicLevel.gain.linearRampToValueAtTime(0, t + length);
    this.master.frequency.cancelAndHoldAtTime(t);
    this.master.frequency.exponentialRampToValueAtTime(200, t + length);
    // the next bar starts in tune and at full level again
    for (const synth of tonal) synth.detune.setValueAtTime(0, t + length);
    this.musicLevel.gain.setValueAtTime(1, t + length);
  }

  /**
   * One note of the pedal bass (see PEDAL_TRACK) at `frequency`, sounding `gate` seconds: both
   * saws on the note, a little off it as a free-running oscillator is (seeded by the step, so
   * every browser plays the same), the filter snapped open over the track's tracking of the note
   * and falling back in a straight line, the level held through the gate and ringing out over the
   * track's release into the next note.
   */
  private pedalNote(song: Song, step: number, info: BarInfo, frequency: number, gate: number, t: number, velocity: number) {
    const drift = (hash(song.seed, 77, step) / 4294967296 - 0.5) * 2 * PEDAL_DRIFT + (hash(song.seed, 78) / 4294967296 - 0.5) * 2 * PEDAL_TUNING;
    const { from, until } = this.slide;
    const sliding = t >= from && t < until;
    const [a, b] = this.pedalSaws;
    for (const [saw, side] of [[a, 1], [b, -1]] as const) {
      const off = drift + (side * song.pedalVoice.spread) / 2;
      saw.frequency.setValueAtTime(frequency, t);
      saw.detune.setValueAtTime(off + (sliding ? (-2400 * (t - from)) / (until - from) : 0), t);
      if (sliding) saw.detune.linearRampToValueAtTime(-2400, until);
    }
    // at a peak the filter sweeps slowly up and down over PEDAL_SWEEP_BARS bars
    const position = info.bar + (step % STEPS_PER_BAR) / STEPS_PER_BAR;
    const sweep = info.resonance ? pow(2, PEDAL_SWEEP * sin((2 * Math.PI * position) / PEDAL_SWEEP_BARS)) : 1;
    const hold = Math.min(PEDAL_TOP / 4, frequency * this.pedalTrack * sweep);
    const cutoff = this.pedalFilter.frequency;
    cutoff.cancelAndHoldAtTime(t);
    cutoff.setValueAtTime(Math.min(PEDAL_TOP, hold * pow(2, PEDAL_SNAP)), t);
    cutoff.linearRampToValueAtTime(hold, t + PEDAL_DECAY);
    const level = PEDAL_LEVEL * velocity;
    const amp = this.pedalAmp.gain;
    amp.cancelAndHoldAtTime(t);
    amp.linearRampToValueAtTime(level, t + 0.003);
    amp.setValueAtTime(level, t + gate);
    amp.linearRampToValueAtTime(0, t + gate + song.pedalVoice.release);
  }

  /** Two-stage pitch drop: a fast click of pitch, then the body falls to the fundamental. */
  private kick(song: Song, t: number, velocity: number, drive: number, detune: number) {
    const fundamental = midiToHz(song.root + song.kick.pitch) * pow(2, detune / 1200);
    const frequency = this.kickOsc.frequency;
    frequency.cancelAndHoldAtTime(t);
    const design = song.kick;
    frequency.setValueAtTime(fundamental * design.start, t);
    frequency.exponentialRampToValueAtTime(fundamental * design.middle, t + design.snap);
    frequency.exponentialRampToValueAtTime(fundamental, t + design.snap + design.fall);
    this.kickAmp.triggerAttackRelease((60 / song.bpm) * design.length, t, velocity);
    this.click.triggerAttackRelease(0.012, t, velocity * design.click * (0.5 + 0.5 * drive));
  }

  /** The 303: accents open the squelch filter wide, slides glide without a new attack. */
  private playAcid(song: Song, note: number, accent: boolean, slide: boolean, step: number, t: number, sixteenth: number, info: BarInfo) {
    const frequency = midiToHz(note);
    // a slide starts from the track's previous acid note, not from whatever this browser
    // played last, so a Host who joins late hears the same glide
    let previous: number | null = null;
    for (let back = 1; back <= STEPS_PER_BAR && previous === null; back++) {
      const earlier = step - back >= 0 ? stepEvents(song, step - back).acid : null;
      if (earlier) previous = midiToHz(earlier.note);
    }
    if (slide && previous !== null) {
      this.acid.frequency.setValueAtTime(previous, t);
      this.acid.frequency.exponentialRampToValueAtTime(frequency, t + 0.06);
    } else {
      // hold the note through the slides that follow it
      let length = 1;
      while (length < 4 && stepEvents(song, step + length).acid?.slide) length++;
      this.acid.triggerAttackRelease(frequency, sixteenth * (length - 0.45), t, accent ? 1 : 0.75);
    }
    // the cutoff wanders over 16 bars and opens with the energy
    const wander = 0.5 - 0.5 * cos((2 * Math.PI * (info.bar + (step % STEPS_PER_BAR) / STEPS_PER_BAR)) / 16);
    const rest = 220 + 1400 * wander * info.energy;
    const peak = rest * (accent ? 6 : 3);
    const filter = this.acidFilter.frequency;
    filter.cancelAndHoldAtTime(t);
    filter.setValueAtTime(Math.min(12000, peak), t);
    filter.exponentialRampToValueAtTime(rest, t + (accent ? 0.12 : 0.22));
  }

  /**
   * The regime speaks. "speech": sentence after sentence, each one rendered whole, so it keeps
   * its melody. "chop": every word on its own eighth, like a vocoder hook. The last clip is
   * thrown into the echo.
   */
  speak(line: VoiceLine, t: number, eighth: number) {
    if (!this.voice) return;
    const chopped = line.style !== 'speech';
    const list = this.clips(line.language, line.text, chopped);
    // a line without a single clip (its sprite not loaded) is not on air: no duck, no transmission
    if (!list.length) return;
    // a stammer: the first word's opening on every sixteenth, then the line from half a bar on
    let from = t;
    if (line.style === 'stammer') {
      const sixteenth = eighth / 2;
      const [offset, duration] = list[0].clip;
      for (let k = 0; k < STAMMER_HITS; k++) this.playClip([offset, Math.min(duration, sixteenth * STAMMER_CUT)], t + k * sixteenth, this.voiceIn);
      from = t + STAMMER_STEPS * sixteenth;
    }
    let position = from;
    list.forEach(({ clip, stop }, i) => {
      const start = chopped ? from + Math.ceil((position - from) / eighth - 1e-6) * eighth : position;
      this.playClip(clip, start, this.voiceIn);
      if (i === list.length - 1) {
        this.voiceEcho.gain.setValueAtTime(0.9, start);
        this.voiceEcho.gain.setValueAtTime(0, start + clip[1]);
      }
      position = start + clip[1] + (chopped ? 0.02 : 0.05) + (stop ? eighth : 0);
    });
    // the music steps back while the voice talks
    // short ramps instead of steps, so the duck does not click
    this.musicLevel.gain.setValueAtTime(1, t);
    this.musicLevel.gain.linearRampToValueAtTime(0.4, t + DUCK_RAMP);
    this.musicLevel.gain.setValueAtTime(0.4, position);
    this.musicLevel.gain.linearRampToValueAtTime(1, position + DUCK_RAMP);
    this.onSpeak({ line: line.text, language: line.language, time: t, duration: position - t });
    this.voiceUntil = Math.max(this.voiceUntil, position);
  }

  /** The announcer cuts in over the radio: static, the words, static. */
  announce(text: string, name: string | null, t: number) {
    if (!this.voice) return;
    // a Host's clone is called "pilot", in the Host's language
    const list = this.clips('mod', text, false, name ?? i18n.t('pilot'));
    // without a clip of the line (the language's sprite not loaded) the announcer stays off air
    if (!list.length) return;
    this.crackle(0.15, t, 0.9);
    let position = t + 0.18;
    for (const { clip, stop } of list) {
      this.playClip(clip, position, this.announcerIn);
      position += clip[1] + 0.03 + (stop ? 0.22 : 0);
    }
    this.crackle(0.1, position + 0.05, 0.7);
    this.musicLevel.gain.cancelAndHoldAtTime(t);
    this.musicLevel.gain.linearRampToValueAtTime(ANNOUNCER_DUCK, t + 0.1);
    this.musicLevel.gain.setValueAtTime(ANNOUNCER_DUCK, position);
    this.musicLevel.gain.linearRampToValueAtTime(1, position + 0.4);
    this.onSpeak({ line: text, language: 'mod', time: t, duration: position - t });
    this.voiceUntil = Math.max(this.voiceUntil, position);
  }

  /**
   * A burst of radio static around an announcement. An announcement that starts while the
   * last one's closing static is still scheduled skips its opening burst instead of
   * scheduling noise back in time.
   */
  private crackle(duration: number, t: number, velocity: number) {
    if (t <= this.staticUntil) return;
    this.announcerStatic.triggerAttackRelease(duration, t, velocity);
    // the release follows the duration; a little margin keeps the next start clear of it
    this.staticUntil = t + duration + 0.1;
  }

  /**
   * The clips a text is spoken with: word by word when chopped, otherwise whole pieces, with
   * the words of a piece as fallback when it is not rendered (a track title). A {name} piece
   * becomes the name.
   */
  private clips(language: Language, text: string, chop: boolean, name = 'pilot') {
    const clips = this.voice!.clips;
    const wordClips = (piece: string) =>
      words(piece).flatMap(({ word, stop }) => (clips[clipKey(language, word)] ? [{ clip: clips[clipKey(language, word)], stop }] : []));
    if (chop) return wordClips(text);
    return phrases(text).flatMap((piece) => {
      if (piece === '{name}') return wordClips(name);
      const clip = clips[clipKey(language, phraseKey(piece))];
      return clip ? [{ clip, stop: /[.?!]$/.test(piece) }] : wordClips(piece);
    });
  }

  /**
   * One word: a native buffer source, which the browser discards by itself once it has played.
   * It is made in the band's own context: an offline render swaps Tone's global context while
   * it runs, and a source from another context cannot be connected.
   */
  private playClip([offset, duration]: [number, number], time: number, destination: ToneLib.InputNode) {
    const source = (this.voiceIn.context.rawContext as BaseAudioContext).createBufferSource();
    source.buffer = this.voice!.buffer;
    this.T.connect(source, destination);
    source.start(time, offset, duration);
  }
}
