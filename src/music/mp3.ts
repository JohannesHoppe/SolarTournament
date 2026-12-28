/**
 * Cuts a stretch out of an MP3 file as an MP3 file of its own, reading only that part of the file:
 * the voices of a language are up to two hours long, 20 MB to download and half a gigabyte decoded.
 *
 * The file has one bit rate throughout (tools/voice/render.ts encodes it so), so where a frame lies
 * follows from its number. The stretch keeps the file's first frame, the encoder's tag: it tells a
 * decoder how many samples of the encoder's delay to drop, so a stretch comes out of a decoder
 * exactly as the same frames of the whole file would. Its count of frames and bytes is set to the
 * stretch's.
 */

/** Frames before a stretch that are decoded with it and dropped: a frame borrows data from those before it (at most 511 bytes) and its samples overlap the last one's. */
const LEAD_FRAMES = 10;
/** Frames after a stretch: the decoder's delay moves its samples back by two to three frames. */
const TAIL_FRAMES = 4;
/** How far a frame may start from where its number puts it (bytes): a frame is padded to whole bytes. */
const SLACK = 2;
/** The bytes that hold the encoder's tag, at the file's start. */
export const HEAD_BYTES = 2048;

/** Bit rates (kbit/s) of layer III by their index, for MPEG 1 and for MPEG 2 and 2.5. */
const RATES_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES_1 = [44100, 48000, 32000];

interface Header {
  /** The frame's length without its padding, as a fraction of bytes, and with it in whole ones. */
  exact: number;
  length: number;
  samples: number;
  sampleRate: number;
  /** Bytes from the frame's start to its tag, if it holds one (behind its header and side information). */
  tagAt: number;
}

/** The frame that starts at `at`, or null where none does. */
function header(bytes: Uint8Array, at: number): Header | null {
  if (at + 4 > bytes.length || bytes[at] !== 0xff || (bytes[at + 1] & 0xe0) !== 0xe0) return null;
  const version = (bytes[at + 1] >> 3) & 3; // 3: MPEG 1, 2: MPEG 2, 0: MPEG 2.5
  const layer = (bytes[at + 1] >> 1) & 3; // 1: layer III
  const rate = bytes[at + 2] >> 4;
  const sampling = (bytes[at + 2] >> 2) & 3;
  if (version === 1 || layer !== 1 || rate === 0 || rate === 15 || sampling === 3) return null;
  const first = version === 3;
  const sampleRate = SAMPLE_RATES_1[sampling] / (first ? 1 : version === 2 ? 2 : 4);
  const samples = first ? 1152 : 576;
  const mono = bytes[at + 3] >> 6 === 3;
  const exact = ((samples / 8) * (first ? RATES_1 : RATES_2)[rate] * 1000) / sampleRate;
  return { exact, length: Math.floor(exact) + ((bytes[at + 2] >> 1) & 1), samples, sampleRate, tagAt: 4 + (first ? (mono ? 17 : 32) : mono ? 9 : 17) };
}

/** A stretch as a file of its own; the wanted part starts `offset` seconds into it. */
export interface Stretch {
  file: ArrayBuffer;
  offset: number;
}

export class Mp3 {
  private readonly tag: Uint8Array;
  private readonly tagAt: number;
  /** The first frame of sound; the tag's own frame may have another bit rate. */
  private readonly sound: Header;
  /** Where the frames of sound start (bytes), and how many there are. */
  private readonly soundAt: number;
  private readonly count: number;
  private readonly read: (from: number, to: number) => Promise<Uint8Array>;

  /** `head`: the file's first HEAD_BYTES; `read` gives the file's bytes from `from` up to `to`. Throws where the head is no MP3's with an encoder's tag of one bit rate. */
  constructor(head: Uint8Array, read: (from: number, to: number) => Promise<Uint8Array>) {
    this.read = read;
    // an ID3 tag in front, its size in four times seven bits
    const id3 = head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33;
    const at = id3 ? 10 + ((head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9]) : 0;
    const first = header(head, at);
    // the encoder names its tag 'Info' where the bit rate is one throughout, and counts the frames (flag 1)
    if (!first || String.fromCharCode(...head.subarray(at + first.tagAt, at + first.tagAt + 4)) !== 'Info' || !(head[at + first.tagAt + 7] & 1)) throw new Error("no MP3 of one bit rate with an encoder's tag");
    this.tag = head.slice(at, at + first.length);
    this.tagAt = first.tagAt;
    this.soundAt = at + first.length;
    const sound = header(head, this.soundAt);
    if (!sound) throw new Error("no sound behind the encoder's tag");
    this.sound = sound;
    this.count = new DataView(this.tag.buffer).getUint32(first.tagAt + 8);
  }

  /** The frames a stretch needs, from the first up to the one after the last. */
  private frames(start: number, length: number): [number, number] {
    const seconds = this.sound.samples / this.sound.sampleRate;
    const from = Math.min(this.count, Math.max(0, Math.floor(start / seconds) - LEAD_FRAMES));
    return [from, Math.min(this.count, Math.ceil((start + length) / seconds) + TAIL_FRAMES)];
  }

  /** The bytes of the file that hold a stretch. */
  span(start: number, length: number): [number, number] {
    const [from, to] = this.frames(start, length);
    const at = (frame: number) => this.soundAt + frame * this.sound.exact;
    return [Math.max(this.soundAt, Math.floor(at(from)) - SLACK), Math.ceil(at(to)) + SLACK];
  }

  /** The stretch from `start` on, `length` long (both in seconds of the decoded file). */
  async cut(start: number, length: number): Promise<Stretch> {
    const [from, to] = this.frames(start, length);
    const bytes = await this.read(...this.span(start, length));
    // the first frame lies within the slack on either side of where its number puts it
    let begin = 0;
    while (begin <= 2 * SLACK + 1 && !this.follows(bytes, begin)) begin++;
    let end = begin;
    for (let frame = from; frame < to; frame++) {
      const next = header(bytes, end);
      if (!next || end + next.length > bytes.length) throw new Error(`no frame ${frame} where it should lie`);
      end += next.length;
    }
    const file = new Uint8Array(this.tag.length + end - begin);
    file.set(this.tag);
    file.set(bytes.subarray(begin, end), this.tag.length);
    // behind the tag's name and flags: the frames and, where its flag says so, the bytes it counts
    const view = new DataView(file.buffer);
    view.setUint32(this.tagAt + 8, to - from);
    if (view.getUint32(this.tagAt + 4) & 2) view.setUint32(this.tagAt + 12, file.length);
    return { file: file.buffer, offset: start - (from * this.sound.samples) / this.sound.sampleRate };
  }

  /** Whether a frame starts at `at` with another right behind it (or the bytes' end), so no sound that looks like a header is taken for one. */
  private follows(bytes: Uint8Array, at: number): boolean {
    const frame = header(bytes, at);
    return !!frame && (at + frame.length + 4 > bytes.length || !!header(bytes, at + frame.length));
  }
}
