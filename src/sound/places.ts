import type { SceneName } from '../campaign/scenes';

/**
 * How a room sounds that the clone stands in in person: a loop of the room itself, heard with its
 * own ears and not over the radio (public/assets/sounds/places, mixed by tools/sounds/places.ts).
 */
export type Room = 'bar' | 'galley' | 'yard' | 'ball' | 'ward' | 'cellar' | 'hands' | 'table';

/** Which scene sounds like which room; the Wren's cabin has no air in it, and no sound. */
const ROOMS: Record<SceneName, Room | null> = { office: 'yard', galley: 'galley', evening: 'galley', visit: 'galley', sponsor: 'galley', file: 'galley', ballroom: 'ball', gullet: 'bar', couch: 'ward', cellar: 'cellar', hearth: 'galley', wren: null, table: 'table', alone: 'galley', double: 'bar', hands: 'hands', oil: 'galley', party: null, printpoint: 'ward', weld: null, claim: null, stall: null, printroom: 'ward', holdup: null, tanker: 'galley', dinner: null, notice: 'galley', vacant: 'ward', rehearsal: 'ball', onepage: 'ward', soldout: null, otherboot: null, rollcall: null, lastpost: null, shift: null, seaview: null, ninth: null, cover: null, bunk: 'galley' };

/** How long each loop is (s): the waltz from its first note to its last, the others long enough not to be known by heart. */
export const LOOP_SECONDS: Record<Room, number> = { bar: 50, galley: 40, yard: 50, ball: 32.6, ward: 45, cellar: 45, hands: 50, table: 49.6 };
/** Each file goes on past both ends of its loop by so long (s): what is played lies between. */
export const LOOP_EDGE = 0.5;
/** How loud a room is under the voices in it, and how long it takes to come up and to go (s). */
const LEVEL = 0.7;
const COME = 1.2;
const GO = 0.5;

/** Plays the room the clone stands in: each loop fetched when its room is first entered, one at a time. */
export class RoomSound {
  private readonly buffers = new Map<Room, AudioBuffer>();
  private room: Room | null = null;
  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  private readonly context: AudioContext;
  private readonly out: AudioNode;
  private readonly get: typeof fetch;

  // no parameter properties: tools/sounds/places.ts reads this file in Node, which only strips the types
  constructor(context: AudioContext, out: AudioNode, get: typeof fetch = (...request) => fetch(...request)) {
    this.context = context;
    this.out = out;
    this.get = get;
  }

  /** The scene stepped into, or null back in the cockpit. */
  async enter(scene: SceneName | null) {
    const room = scene && ROOMS[scene];
    if (room === this.room) return;
    this.room = room;
    this.leave();
    if (!room) return;
    try {
      let buffer = this.buffers.get(room);
      if (!buffer) {
        const file = await this.get(`${import.meta.env.BASE_URL}assets/sounds/places/${room}.mp3`);
        if (!file.ok) throw new Error(`${room}: HTTP ${file.status}`);
        buffer = await this.context.decodeAudioData(await file.arrayBuffer());
        this.buffers.set(room, buffer);
      }
      // the clone may have left, or gone on to another room, while it loaded
      if (this.room === room && !this.playing) this.play(buffer, LOOP_SECONDS[room]);
    } catch (error) {
      console.warn('The room stays silent', error);
      // asked for again when it is next entered
      if (this.room === room) this.room = null;
    }
  }

  private play(buffer: AudioBuffer, seconds: number) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP_EDGE;
    source.loopEnd = LOOP_EDGE + seconds;
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(LEVEL, now + COME);
    source.connect(gain).connect(this.out);
    source.start(now, LOOP_EDGE);
    this.playing = { source, gain };
  }

  private leave() {
    if (!this.playing) return;
    const { source, gain } = this.playing;
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, GO / 3);
    source.stop(now + 2 * GO);
    this.playing = null;
  }
}
