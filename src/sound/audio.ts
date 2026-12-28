import { followStart, RADIO_BACK, type Epic } from './epic';
import { RoomSound } from './places';

/**
 * Sound in vacuum: nothing outside the own ship is audible. What the pilot hears travels
 * through the hull (muffled by a low-pass filter): the own laser, the drive, the thrusters,
 * hits and debris on the own ship. Cockpit beeps from the ship's computer are unfiltered.
 * Inside a planet's air (Jupiter's, Titan's or Venus's, see world/air) sound carries outside too: the wind roaring
 * past the hull, the roar of the plasma around a hull flying hot through it, and thunder after
 * lightning, through the hull like the rest.
 * Low over a world's ground the hover field pushes on the hull against the ground's every bump,
 * and the hull rings with it: a rush rising with the speed (see setGround); a hull gliding on the
 * ground grinds. In air a close pass by anything rushes too, the air between them squeezed.
 */

/**
 * An audio context that plays like a media player: where the browser lets a page say so (the
 * Audio Session API of Safari and every browser on iOS), the page's sound is playback, which the
 * device's silent mode leaves alone; without it iOS mutes Web Audio in silent mode. Its buffer is
 * the browser's balanced one, not the smallest it can play (in desktop Chrome 480 frames instead
 * of 256, 10 ms instead of 5): a block of the band that renders late on a busy phone fits into it
 * instead of breaking the sound up, for a few milliseconds more between a shot and its sound.
 */
export function playbackContext(): AudioContext {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'playback';
  return new AudioContext({ latencyHint: 'balanced' });
}

/** How loud the show of a round's start is over the radio and the stadium. */
const START_VOLUME = 1.55;
/** No mix is played louder than this: the mixes are already full, and more would only clip. */
const CUE_LOUDEST = 1.55;

export class Sound {
  readonly context = playbackContext();
  private readonly master = this.context.createGain();
  private readonly hull = this.context.createBiquadFilter();
  private readonly driveGain = this.context.createGain();
  private readonly thrusterGain = this.context.createGain();
  private readonly windGain = this.context.createGain();
  private readonly windFilter = this.context.createBiquadFilter();
  private readonly plasmaGain = this.context.createGain();
  private readonly plasmaFilter = this.context.createBiquadFilter();
  private readonly rushGain = this.context.createGain();
  private readonly rushFilter = this.context.createBiquadFilter();
  private readonly grindGain = this.context.createGain();
  private buffers: Record<string, AudioBuffer | null> = {};
  /** The recorded sounds of the big moments, once they are loaded and where the build has them (see sound/epic). */
  epic: Epic | null = null;
  /** The radio stands back behind a blow (its share, for so many seconds; see Radio.standBack). */
  onBlow: (share: number, seconds: number) => void = () => {};
  /** The mix of the round's start while it plays: since when on the context's clock its own beginning lies (s). */
  private opening: { source: AudioBufferSourceNode; gain: GainNode; began: number } | null = null;
  /** The room the clone stands in in person (see sound/places). */
  readonly room = new RoomSound(this.context, this.master);
  private loopsStarted = false;
  private whiteNoise: AudioBuffer | null = null;
  /** Brown noise for thunder, made at its first strike. */
  private rumble: AudioBuffer | null = null;

  constructor() {
    this.master.gain.value = 0.6;
    this.master.connect(this.context.destination);
    this.hull.type = 'lowpass';
    this.hull.frequency.value = 900;
    this.hull.Q.value = 0.7;
    this.hull.connect(this.master);
    this.driveGain.gain.value = 0;
    this.thrusterGain.gain.value = 0;
    this.windGain.gain.value = 0;
    this.plasmaGain.gain.value = 0;
    this.rushGain.gain.value = 0;
    this.grindGain.gain.value = 0;
    // Browsers only start audio after a user gesture; for a finger that is its lifting
    // (pointerup, touchend), for a mouse or a key already the press.
    const unlock = () => {
      void this.context.resume();
      this.startLoops();
    };
    for (const gesture of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(gesture, unlock);
  }

  setBuffers(buffers: Record<string, AudioBuffer | null>) {
    this.buffers = buffers;
  }

  /** A sound transmitted through the hull, or heard in the room the clone stands in (`room`). */
  play(name: string, options: { volume?: number; rate?: number; room?: boolean } = {}) {
    const volume = options.volume ?? 1;
    if (this.context.state !== 'running' || volume < 0.02) return;
    const cue = this.epic?.cues[name];
    if (cue) {
      const back = RADIO_BACK[name];
      // a faint one, far off, leaves the radio alone
      if (back && volume > 0.3) this.onBlow(...back);
      this.cut(name, Math.min(CUE_LOUDEST, volume), 0, (options.rate ?? 1) * (0.97 + Math.random() * 0.06));
      return;
    }
    const buffer = this.buffers[name];
    if (!buffer) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = (options.rate ?? 1) * (0.92 + Math.random() * 0.16);
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(options.room ? this.master : this.hull);
    source.start();
  }

  /**
   * A big moment's mix from `from` seconds into it on, whole and not through the hull's muffling:
   * it is the clone's own body struck, or the broadcast's show in the headset.
   */
  private cut(name: string, volume: number, from: number, rate = 1) {
    const [start, length] = this.epic!.cues[name];
    const source = this.context.createBufferSource();
    source.buffer = this.epic!.buffer;
    source.playbackRate.value = rate;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    source.start(0, start + from, length - from);
    return { source, gain };
  }

  /**
   * The show of a round's start at `t` seconds into the round, called every frame of it: begun
   * where the round stands (a Host who comes late, an intro skipped) and set right when it drifts
   * off the round's clock, so its hit falls on the moment the clamps let go. Returns whether it plays.
   */
  followStart(t: number): boolean {
    if (!this.epic?.cues.start || this.context.state !== 'running') return false;
    const now = this.context.currentTime;
    if (followStart(t, this.opening ? now - this.opening.began : null) === 'play') {
      this.stopStart();
      this.opening = { ...this.cut('start', START_VOLUME, t), began: now - t };
    }
    return this.opening !== null;
  }

  /** The start's show breaks off: the round was left or paused, or it plays anew. */
  stopStart() {
    if (!this.opening) return;
    const { source, gain } = this.opening;
    const now = this.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.03);
    source.stop(now + 0.2);
    this.opening = null;
  }

  /** A short tone from the ship's computer. */
  beep(frequency: number, duration = 0.06, volume = 0.15, delay = 0) {
    if (this.context.state !== 'running') return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  /**
   * Static of the broken link to the clone: a burst of filtered white noise in the pilot's
   * own headset, so it does not pass through the hull.
   */
  crackle(strength: number) {
    if (this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const gain = this.noiseBurst('bandpass', 200 + Math.random() * 600 * (1 + strength), 1.5, 0.5 + Math.random(), this.master, now, 0.08);
    gain.gain.setValueAtTime(0.25 * Math.min(1, strength + 0.3), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  }

  /**
   * A burst of white noise through a filter of `type` at `frequency` (Hz, quality `q`), played at
   * `rate` into `out` from `now` for `length` seconds; its gain, returned, is for the caller to shape.
   */
  private noiseBurst(type: BiquadFilterType, frequency: number, q: number, rate: number, out: AudioNode, now: number, length: number): GainNode {
    const source = this.context.createBufferSource();
    source.buffer = this.whiteNoise ??= this.createWhiteNoise();
    source.playbackRate.value = rate;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.context.createGain();
    source.connect(filter).connect(gain).connect(out);
    source.start(now, Math.random());
    source.stop(now + length);
    return gain;
  }

  /**
   * Dust pattering on the hull: a few grains ticking on the plates in quick succession, heard
   * through the hull, louder the thicker the dust (`strength` 0..1).
   */
  patter(strength: number) {
    if (this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const grains = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < grains; i++) {
      const start = now + Math.random() * 0.04;
      const source = this.context.createBufferSource();
      source.buffer = this.whiteNoise ??= this.createWhiteNoise();
      const filter = this.context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 400 + Math.random() * 400;
      const gain = this.context.createGain();
      gain.gain.setValueAtTime((0.1 + 0.3 * strength) * (0.5 + Math.random() * 0.5), start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.012);
      source.connect(filter).connect(gain).connect(this.hull);
      source.start(start, Math.random());
      source.stop(start + 0.02);
    }
  }

  /**
   * A comet's grit striking the hull at hundreds of meters a second: a hard crack of the plates
   * and a dull knock under it, heard through the hull, the harder the blow (`strength` 0..1).
   */
  grit(strength: number) {
    if (this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const gain = this.noiseBurst('bandpass', 1200 + Math.random() * 1800, 0.8, 1, this.hull, now, 0.07);
    gain.gain.setValueAtTime(0.25 + 0.45 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    const knock = this.context.createOscillator();
    knock.frequency.value = 70 + Math.random() * 30;
    const body = this.context.createGain();
    body.gain.setValueAtTime(0.15 + 0.25 * strength, now);
    body.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    knock.connect(body).connect(this.hull);
    knock.start(now);
    knock.stop(now + 0.14);
  }

  /**
   * A comet's head passing close: the dust of its coma drums on the hull as a low, rolling
   * rumble, louder the closer (`strength` 0..1).
   */
  drum(strength: number) {
    if (this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const gain = this.noiseBurst('lowpass', 90 + 60 * strength, 1, 0.3, this.hull, now, 0.65);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.6 * strength + 0.05, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
  }

  /** Where the cockpit radio plays: straight into the headset, like the beeps. */
  get headset(): AudioNode {
    return this.master;
  }

  /** Drive rumble and thruster hiss of the own ship, 0..1 each. */
  setEngine(drive: number, thrusters: number) {
    const now = this.context.currentTime;
    this.driveGain.gain.setTargetAtTime(drive * 0.9, now, 0.08);
    this.thrusterGain.gain.setTargetAtTime(thrusters * 0.25, now, 0.03);
  }

  /**
   * The wind of a planet's air roaring past the hull: `strength` 0..1 (the air's push on the
   * hull, see RoundFx.airWeather in view/roundfx), `pitch` 0..1 (the speed through it: a deep rumble slow, a howl fast).
   */
  setWind(strength: number, pitch: number) {
    const now = this.context.currentTime;
    this.windGain.gain.setTargetAtTime(strength * 0.7, now, 0.15);
    this.windFilter.frequency.setTargetAtTime(160 + 1100 * pitch, now, 0.2);
  }

  /**
   * The hull low over a world's ground (see CameraRig.feltNear): `rush` 0..1, the hover field's
   * buffeting rung through the plates (and in air the squeeze of a close pass), `pitch` 0..1 the
   * speed (a deep drone slow, a hiss at the speed limit); `grind` 0..1 the hull gliding on the
   * ground, its plates scraping over it, louder the faster.
   */
  setGround(rush: number, pitch: number, grind: number) {
    const now = this.context.currentTime;
    this.rushGain.gain.setTargetAtTime(rush * 0.55, now, 0.1);
    this.rushFilter.frequency.setTargetAtTime(90 + 700 * pitch, now, 0.15);
    this.grindGain.gain.setTargetAtTime(grind * 0.6, now, 0.04);
  }

  /**
   * The plasma around a hull flying hot through a planet's air (see view/reentry), 0..1: a roar
   * that swells and brightens with the heating, the hiss of the shock layer over it; `burning`
   * adds the crackle of the hull's plates ablating, some fifteen ticks a second over a frame of
   * `dt` seconds, as the dust taps on it (see patter).
   */
  setPlasma(strength: number, burning: boolean, dt: number) {
    const now = this.context.currentTime;
    this.plasmaGain.gain.setTargetAtTime(strength * strength * 0.9, now, 0.2);
    this.plasmaFilter.frequency.setTargetAtTime(250 + 650 * strength, now, 0.25);
    if (burning && Math.random() < dt * 15) this.patter(0.6 + 0.4 * strength);
  }

  /**
   * Thunder after lightning, `delay` seconds from now (its sound's way through the air), through
   * the hull: a crack when it is `near` (0..1), then a long rolling rumble, `volume` 0..1.
   */
  thunder(volume: number, delay: number, near: number) {
    if (this.context.state !== 'running' || volume < 0.02) return;
    const start = this.context.currentTime + delay;
    const length = 2.5 + 2 * (1 - near);
    const source = this.context.createBufferSource();
    source.buffer = this.rumble ??= this.noiseBuffer();
    source.playbackRate.value = 0.55 + 0.25 * near;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220 + 900 * near * near;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * (0.5 + 0.5 * near), start + 0.02 + 0.3 * (1 - near));
    // it rolls on: a second swell, then dies away
    gain.gain.exponentialRampToValueAtTime(volume * 0.35, start + length * 0.35);
    gain.gain.exponentialRampToValueAtTime(volume * 0.5, start + length * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(this.hull);
    source.loop = true;
    source.start(start, Math.random());
    source.stop(start + length + 0.05);
  }

  private startLoops() {
    if (this.loopsStarted) return;
    this.loopsStarted = true;
    const noise = this.noiseBuffer();

    const drive = this.context.createBufferSource();
    drive.buffer = noise;
    drive.loop = true;
    const driveFilter = this.context.createBiquadFilter();
    driveFilter.type = 'lowpass';
    driveFilter.frequency.value = 110;
    drive.connect(driveFilter).connect(this.driveGain).connect(this.master);
    drive.start();

    const hiss = this.context.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    hiss.playbackRate.value = 0.7;
    const hissFilter = this.context.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 700;
    hissFilter.Q.value = 0.8;
    hiss.connect(hissFilter).connect(this.thrusterGain).connect(this.hull);
    hiss.start();

    // the wind: white noise through a band that rises with the speed, silent outside any air
    const wind = this.context.createBufferSource();
    wind.buffer = this.whiteNoise ??= this.createWhiteNoise();
    wind.loop = true;
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 160;
    this.windFilter.Q.value = 0.6;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.hull);
    wind.start();

    // the plasma: brown noise's roar and white noise's hiss through a low band that rises with the heat
    const roar = this.context.createBufferSource();
    roar.buffer = noise;
    roar.loop = true;
    roar.playbackRate.value = 1.6;
    const sheet = this.context.createBufferSource();
    sheet.buffer = this.whiteNoise;
    sheet.loop = true;
    const sheetGain = this.context.createGain();
    sheetGain.gain.value = 0.35;
    this.plasmaFilter.type = 'lowpass';
    this.plasmaFilter.frequency.value = 250;
    this.plasmaFilter.Q.value = 1.2;
    roar.connect(this.plasmaFilter);
    sheet.connect(sheetGain).connect(this.plasmaFilter);
    this.plasmaFilter.connect(this.plasmaGain).connect(this.hull);
    roar.start();
    sheet.start(0, 1);

    // the hover field's rush: brown noise through a band rising with the speed
    const rush = this.context.createBufferSource();
    rush.buffer = noise;
    rush.loop = true;
    rush.playbackRate.value = 2.4;
    this.rushFilter.type = 'bandpass';
    this.rushFilter.frequency.value = 90;
    this.rushFilter.Q.value = 0.9;
    rush.connect(this.rushFilter).connect(this.rushGain).connect(this.hull);
    rush.start(0, 0.5);

    // the grind of plates on the ground: white noise in a gritty band, chopped by a fast flutter
    const grind = this.context.createBufferSource();
    grind.buffer = this.whiteNoise;
    grind.loop = true;
    grind.playbackRate.value = 0.6;
    const grit = this.context.createBiquadFilter();
    grit.type = 'bandpass';
    grit.frequency.value = 520;
    grit.Q.value = 2.2;
    const flutter = this.context.createGain();
    flutter.gain.value = 0.6;
    const chop = this.context.createOscillator();
    chop.type = 'square';
    chop.frequency.value = 23;
    const depth = this.context.createGain();
    depth.gain.value = 0.4;
    chop.connect(depth).connect(flutter.gain);
    grind.connect(grit).connect(flutter).connect(this.grindGain).connect(this.hull);
    grind.start(0, 1.3);
    chop.start();
  }

  private createWhiteNoise(): AudioBuffer {
    return this.noise(() => Math.random() * 2 - 1);
  }

  /** Brown noise: integrated white noise, deep and rumbling. */
  private noiseBuffer(): AudioBuffer {
    let last = 0;
    return this.noise(() => {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      return last * 3.5;
    });
  }

  /** Two seconds of noise, each sample from `next`. */
  private noise(next: () => number): AudioBuffer {
    const buffer = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = next();
    return buffer;
  }
}
