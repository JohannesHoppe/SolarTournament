import { exp, pow } from '../detmath';

/**
 * Thunder in a planet's air, from recordings of real storms (public/assets/sounds/thunder, cut by
 * tools/sounds/places.ts): strikes close by that crack, thunder from a way off, and the long roll
 * of a far storm. Which one a bolt gets is by its distance and by chance, never the last one
 * again, each time at a slightly other pitch. The nearer, the louder and the brighter, since air
 * swallows the high sound first; close by it gets through the hull sharp.
 */
export const THUNDER = { near: ['near-1', 'near-2', 'near-3'], middle: ['middle-1', 'middle-2', 'middle-3'], far: ['far-1', 'far-2', 'far-3', 'far-4'] } as const;
/** Up to these distances a bolt sounds near, then a way off (units, 900 m and 2.2 km). */
const NEAR = 18000;
const MIDDLE = 44000;
/** At this distance a thunder is half as loud as right beside the ship (units, 1.2 km). */
const HALF = 24000;

export type ThunderRange = keyof typeof THUNDER;
export const thunderRange = (distance: number): ThunderRange => (distance < NEAR ? 'near' : distance < MIDDLE ? 'middle' : 'far');
/** How loud a thunder is `distance` units off (0..1). */
export const thunderVolume = (distance: number) => 1 / (1 + pow(distance / HALF, 1.3));
/** Up to which pitch it still carries that far (Hz). */
export const thunderBright = (distance: number) => 400 + 9000 * exp(-distance / 30000);

export class Thunder {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly out: GainNode[] = [];
  private asked = false;
  private last = '';

  constructor(
    private readonly context: BaseAudioContext,
    /** Heard through the hull, and what gets through it sharp. */
    private readonly hull: AudioNode,
    private readonly open: AudioNode,
    private readonly get: (url: string) => Promise<Response> = (url) => fetch(url),
  ) {}

  /** Fetches the recordings, once, as a ship first comes into an air; those that cannot be had stay silent. */
  async load() {
    if (this.asked) return;
    this.asked = true;
    await Promise.all(
      Object.values(THUNDER).flat().map(async (name) => {
        try {
          const file = await this.get(`${import.meta.env.BASE_URL}assets/sounds/thunder/${name}.mp3`);
          if (!file.ok) throw new Error(`${name}: HTTP ${file.status}`);
          this.buffers.set(name, await this.context.decodeAudioData(await file.arrayBuffer()));
        } catch (error) {
          console.warn('A thunder stays silent', error);
          this.asked = false;
        }
      }),
    );
  }

  /** The thunder of a bolt `distance` units off, `delay` seconds from now; the recording it got, or null. */
  play(distance: number, delay: number): string | null {
    const fresh = THUNDER[thunderRange(distance)].filter((name) => name !== this.last && this.buffers.has(name));
    if (!fresh.length) return null;
    const name = fresh[Math.floor(Math.random() * fresh.length)];
    this.last = name;
    const source = this.context.createBufferSource();
    source.buffer = this.buffers.get(name)!;
    source.playbackRate.value = 0.86 + 0.24 * Math.random();
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.4;
    filter.frequency.value = thunderBright(distance);
    const volume = thunderVolume(distance);
    source.connect(filter);
    const sharp = 0.7 * exp(-distance / 16000);
    const gains = ([[this.hull, volume], [this.open, volume * sharp]] as const).map(([to, loud]) => {
      const gain = this.context.createGain();
      gain.gain.value = loud;
      filter.connect(gain).connect(to);
      return gain;
    });
    this.out.push(...gains);
    source.onended = () => {
      for (const gain of gains) {
        gain.disconnect();
        const at = this.out.indexOf(gain);
        if (at >= 0) this.out.splice(at, 1);
      }
    };
    source.start(this.context.currentTime + delay);
    return name;
  }

  /** What is still on its way or rolling is heard no more: the ship is out of that air. */
  hush() {
    for (const gain of this.out.splice(0)) gain.disconnect();
  }
}
